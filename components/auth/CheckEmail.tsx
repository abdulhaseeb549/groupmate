import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { ErrorNote } from '../study/ui';
import { Rise } from '../intro/motion';
import { font, Glyph, PillButton } from '../intro/parts';
import { useAuth } from '../../state/AuthProvider';
import { savePendingEmail } from '../../state/confirmEmail';
import { colors, look } from '../../theme';
import { openMail } from '../../utils/openMail';

/** Supabase sends one email a minute to an address. */
const AGAIN_MS = 60_000;

type Props = {
  email: string;
  /** Kept in memory from the form, so coming back confirmed signs them in; empty after the app was closed. */
  password: string;
  /** When the last email went; null if none went from here just now. */
  sentAt: number | null;
  /** A wrong address: back to Create account, filled in. */
  onChange: () => void;
  /** To the Sign in form, with the email in it. */
  onSignIn: () => void;
};

/**
 * "Check your email" (22 Dec), the sheet after Create account and when
 * someone signs in before confirming. The link signs them in on this phone;
 * confirmed anywhere else, coming back to the app does.
 */
export function CheckEmail({ email, password, sentAt: firstSentAt, onChange, onSignIn }: Props) {
  const { signIn, resendConfirm } = useAuth();
  const [sentAt, setSentAt] = useState(firstSentAt);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<null | 'send' | 'signIn'>(null);
  const [justSent, setJustSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const left = sentAt === null ? 0 : Math.min(60, Math.ceil((sentAt + AGAIN_MS - now) / 1000));
  const waiting = left > 0;

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  useEffect(() => {
    if (!justSent) return;
    const timer = setTimeout(() => setJustSent(false), 2500);
    return () => clearTimeout(timer);
  }, [justSent]);

  // Back from the email app: if it is confirmed by now, they are in. Quiet when it isn't.
  const trying = useRef(false);
  const quietSignIn = useRef(() => {});
  quietSignIn.current = () => {
    if (!password || trying.current) return;
    trying.current = true;
    void signIn(email, password)
      .catch(() => {})
      .finally(() => {
        trying.current = false;
      });
  };
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setNow(Date.now());
      quietSignIn.current();
    });
    return () => subscription.remove();
  }, []);

  async function open() {
    setError(null);
    if (!(await openMail(email))) setError('Open your email app.');
  }

  async function sendAgain() {
    if (busy || waiting) return;
    setError(null);
    setBusy('send');
    const out = await resendConfirm(email).catch(() => ({ error: 'Could not send it. Try again.' }));
    setBusy(null);
    if (out.error) {
      setError(out.error);
      return;
    }
    const at = Date.now();
    setNow(at);
    setSentAt(at);
    setJustSent(true);
    void savePendingEmail({ email, sentAt: at });
  }

  async function already() {
    if (busy) return;
    if (!password) return onSignIn();
    setError(null);
    setBusy('signIn');
    const out = await signIn(email, password).catch(() => ({ error: 'Could not sign in. Try again.', next: undefined }));
    setBusy(null);
    if (out.next === 'confirm') setError('Not confirmed yet. Tap the link in the email.');
    else if (out.error) onSignIn();
  }

  return (
    <>
      <Rise delay={200}>
        <Text style={s.title} accessibilityRole="header">
          Check your email
        </Text>
      </Rise>
      <Rise delay={300} style={s.first}>
        <View style={s.address}>
          <Glyph name="mail" size={20} color={look.soft} />
          <Text style={s.email} numberOfLines={1} ellipsizeMode="middle">
            {email}
          </Text>
          <Pressable
            onPress={onChange}
            accessibilityRole="button"
            accessibilityLabel="Change email"
            style={({ pressed }) => [s.change, pressed && s.pressed]}
          >
            <Text style={s.link}>Change</Text>
          </Pressable>
        </View>
      </Rise>
      {error ? <ErrorNote text={error} style={s.error} /> : null}
      <Rise delay={400} room style={s.open}>
        <PillButton label="Open email" onPress={() => void open()} />
      </Rise>
      <Rise delay={450} room style={s.again}>
        <Pressable
          onPress={() => void sendAgain()}
          disabled={waiting || busy !== null}
          accessibilityRole="button"
          accessibilityLabel={waiting && !justSent ? `Send again in ${left} seconds` : justSent ? 'Sent' : 'Send again'}
          accessibilityState={{ disabled: waiting, busy: busy === 'send' }}
          style={({ pressed }) => [s.soft, pressed && s.down]}
        >
          {busy === 'send' ? <ActivityIndicator color={colors.ink} size="small" /> : null}
          <Text style={[s.softLabel, waiting && !justSent && s.softWaiting]}>{justSent ? 'Sent' : waiting ? `Send again in ${left} s` : 'Send again'}</Text>
        </Pressable>
      </Rise>
      <Rise delay={550} style={s.foot}>
        <Text style={s.lead}>Confirmed it? </Text>
        <Pressable
          onPress={() => void already()}
          disabled={busy !== null}
          accessibilityRole="button"
          accessibilityState={{ busy: busy === 'signIn' }}
          hitSlop={{ left: 8, right: 8 }}
          style={({ pressed }) => [s.footHit, pressed && s.pressed]}
        >
          <Text style={s.link}>Sign in</Text>
        </Pressable>
      </Rise>
    </>
  );
}

/** The top's picture: a letter coming out of its envelope. */
export function MailArt() {
  return (
    <Svg width={156} height={132} viewBox="0 0 156 132">
      <Rect x={4} y={36} width={148} height={92} rx={18} fill="#DAD4FB" />
      <Rect x={24} y={4} width={108} height={96} rx={12} fill="#FFFFFF" />
      <Rect x={38} y={20} width={44} height={7} rx={3.5} fill={look.periwinkle} opacity={0.85} />
      <Rect x={38} y={35} width={80} height={6} rx={3} fill="#E4E1EC" />
      <Rect x={38} y={48} width={62} height={6} rx={3} fill="#E4E1EC" />
      <Path d="M4 52 L70 92 Q78 97 86 92 L152 52 V110 A18 18 0 0 1 134 128 H22 A18 18 0 0 1 4 110 Z" fill="#F3F0FF" />
      <Path d="M8 120 L62 87 M148 120 L94 87" stroke="#DAD4FB" strokeWidth={2.5} strokeLinecap="round" fill="none" />
      <Circle cx={126} cy={26} r={19} fill={look.sun} />
      <Path d="M117.5 26.5l6 6 11-12" stroke={look.navy} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: font.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.6, color: colors.ink },
  first: { marginTop: 20 },
  address: { height: 60, borderRadius: 20, backgroundColor: look.field, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 6 },
  email: { flex: 1, minWidth: 0, fontFamily: font.medium, fontSize: 16, lineHeight: 22, color: colors.ink },
  change: { height: 48, paddingHorizontal: 12, justifyContent: 'center' },
  link: { fontFamily: font.medium, fontSize: 14.5, lineHeight: 20, color: colors.purple },
  pressed: { opacity: 0.6 },
  down: { transform: [{ scale: 0.97 }] },
  error: { marginTop: 14 },
  open: { marginTop: 18 },
  again: { marginTop: 12 },
  soft: {
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.12), 0 6px 14px rgba(28,22,51,0.05)',
  },
  softLabel: { fontFamily: font.medium, fontSize: 15.5, lineHeight: 21, color: colors.ink, fontVariant: ['tabular-nums'] },
  softWaiting: { color: colors.muted },
  foot: { marginTop: 8, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  footHit: { height: 44, justifyContent: 'center' },
  lead: { fontFamily: font.regular, fontSize: 14.5, lineHeight: 20, color: colors.muted },
});
