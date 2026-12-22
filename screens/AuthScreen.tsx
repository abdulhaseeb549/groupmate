import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { CheckEmail, MailArt } from '../components/auth/CheckEmail';
import { GoogleMark } from '../components/GoogleMark';
import { Icon } from '../components/Icon';
import { KeyboardAvoider } from '../components/KeyboardAvoider';
import { Decor, Float, Pop, Rise, Sparkle, Twinkle, useReduceMotion } from '../components/intro/motion';
import { font, Glyph, GlyphName, MiniRing, miniCard, PillButton, tint } from '../components/intro/parts';
import { Halo } from '../components/intro/WelcomeScenes';
import { isGoogleSignInEnabled, supabase } from '../lib/supabase';
import { useAuth } from '../state/AuthProvider';
import { clearPendingEmail, loadPendingEmail, savePendingEmail } from '../state/confirmEmail';
import { colors, look } from '../theme';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { useIncomingInviteCode } from '../utils/inviteLink';
import { MIN_PASSWORD, PASSWORD_RULE } from '../utils/passwordRule';

type Mode = 'signIn' | 'signUp' | 'forgotPassword' | 'checkEmail';
type InviteLookup =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'found'; projectName: string }
  | { status: 'not_found' };

type Props = {
  /** Which form to open on: the score page (StartScreen) opens Create account, "I have an account" opens Sign in. */
  initialMode?: 'signIn' | 'signUp';
  /** An invite code that arrived before this screen mounted (while the welcome was up). */
  initialInviteCode?: string | null;
  /** The app was opened here (App.tsx): back to "Check your email" if this phone is waiting for one. */
  resume?: boolean;
};

/**
 * ESignIn / ESignUp boards. Sign in, Create account, Forgot password and
 * Check your email (components/auth/CheckEmail) share one screen: a
 * periwinkle top with the mark and floating cards,
 * and a sheet over it holding the form.
 */
export function AuthScreen({ initialMode = 'signIn', initialInviteCode = null, resume = false }: Props) {
  const insets = useSafeAreaInsets();
  const { signIn, signUp, signInWithGoogle, resetPassword } = useAuth();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [googleBusy, setGoogleBusy] = useState(false);
  // Hidden until the project confirms Google is actually switched on — the
  // button used to render unconditionally and error on every tap while the
  // provider was still disabled in Supabase.
  const [googleAvailable, setGoogleAvailable] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  // The invite field folds away behind a link until there's a code to show.
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteLookup, setInviteLookup] = useState<InviteLookup>({ status: 'idle' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Check your email: when its last email went, and (once, on opening the app) whether one is being waited for.
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [resuming, setResuming] = useState(resume);
  const sentTo = useRef('');
  const [resetSent, setResetSent] = useState(false);

  // Opened from a shared invite link: jump to Create account with the code
  // already filled in, since joining is the only reason to follow one.
  const linkedCode = useIncomingInviteCode();
  const incomingCode = linkedCode ?? initialInviteCode;
  useEffect(() => {
    if (!incomingCode) return;
    setInviteCode(incomingCode);
    setInviteOpen(true);
    setMode('signUp');
  }, [incomingCode]);

  useEffect(() => {
    if (!resume) return;
    let cancelled = false;
    void loadPendingEmail().then((pending) => {
      if (cancelled) return;
      // A link someone just tapped to join comes first.
      if (pending && !incomingCode) {
        setEmail(pending.email);
        sentTo.current = pending.email;
        setSentAt(pending.sentAt);
        setMode('checkEmail');
      }
      setResuming(false);
    });
    return () => {
      cancelled = true;
    };
    // Once, as the app opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    void isGoogleSignInEnabled().then((enabled) => {
      if (!cancelled) setGoogleAvailable(enabled);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const isSignUp = mode === 'signUp';
  const isForgotPassword = mode === 'forgotPassword';
  const canSubmit = isForgotPassword
    ? email.trim().length > 0
    : email.trim().length > 0 && password.length >= (isSignUp ? MIN_PASSWORD : 6) && (!isSignUp || fullName.trim().length > 0);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setResetSent(false);
    setPasswordTouched(false);
  }

  function toCheckEmail(address: string, at: number | null) {
    void savePendingEmail({ email: address, sentAt: at });
    sentTo.current = address;
    setSentAt(at);
    switchMode('checkEmail');
  }

  /** The address was wrong: the form again, as they filled it in. */
  const changeEmail = useCallback(() => {
    void clearPendingEmail();
    setError(null);
    setMode('signUp');
  }, []);
  useHardwareBackHandler(changeEmail, mode === 'checkEmail');

  // Debounced preview — "You'll join {Project Name}" — so a mistyped code
  // is caught before submitting rather than only surfacing as a silent
  // fallback to a fresh demo project after signup.
  useEffect(() => {
    const code = inviteCode.trim().toUpperCase();
    if (!isSignUp || code.length === 0) {
      setInviteLookup({ status: 'idle' });
      return;
    }
    setInviteLookup({ status: 'checking' });
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { data } = await supabase.rpc('lookup_invite_code', { code });
        if (cancelled) return;
        const projectName = data?.[0]?.project_name as string | undefined;
        setInviteLookup(projectName ? { status: 'found', projectName } : { status: 'not_found' });
      } catch {
        if (!cancelled) setInviteLookup({ status: 'not_found' });
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [inviteCode, isSignUp]);

  async function handleGoogle() {
    if (googleBusy) return;
    setGoogleBusy(true);
    setError(null);
    const result = await signInWithGoogle();
    setGoogleBusy(false);
    if (result.error) setError(result.error);
  }

  async function submit() {
    if (!canSubmit || submitting) return;
    // "Change", then the same address: its email is already on the way, and another is refused for a minute.
    if (isSignUp && sentAt !== null && email.trim() === sentTo.current && Date.now() - sentAt < 60_000) {
      toCheckEmail(sentTo.current, sentAt);
      return;
    }
    setSubmitting(true);
    setError(null);
    const result = isForgotPassword
      ? await resetPassword(email.trim())
      : isSignUp
        ? await signUp(email.trim(), password, fullName.trim(), inviteCode.trim() || undefined)
        : await signIn(email.trim(), password);
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
    } else if (isForgotPassword) {
      setResetSent(true);
    } else if (result.next === 'exists') {
      // Nothing was sent: "Check your email" would leave them waiting for ever.
      switchMode('signIn');
      setPassword('');
      setError('That email has an account. Sign in.');
    } else if (result.next === 'confirm') {
      toCheckEmail(email.trim(), isSignUp ? Date.now() : null);
    }
  }

  // The boards draw the top for a phone whose status bar fits in its first 20 points.
  const topExtra = Math.max(0, insets.top - 20);
  const topHeight = (isSignUp ? 210 : 250) + topExtra;
  const sheetTop = (isSignUp ? 176 : 214) + topExtra;
  const strength = passwordStrength(password);
  const tooShort = isSignUp && passwordTouched && password.length > 0 && password.length < MIN_PASSWORD;
  const showGoogle = googleAvailable && !isForgotPassword;

  if (resuming) return <View style={styles.screen} />;

  if (mode === 'checkEmail') {
    return (
      <View style={styles.screen}>
        <StatusBar style="light" />
        <View style={styles.lowerFill} />
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View key={mode} style={styles.board}>
            <AuthTop height={topHeight} topExtra={topExtra} art="mail" />
            <Rise distance={60} duration={700} style={[styles.sheetWrap, { marginTop: sheetTop }]}>
              <View style={[styles.sheet, { paddingBottom: 30 + insets.bottom }]}>
                <CheckEmail
                  email={email.trim()}
                  password={password}
                  sentAt={sentAt}
                  onChange={changeEmail}
                  onSignIn={() => {
                    setPassword('');
                    switchMode('signIn');
                  }}
                />
              </View>
            </Rise>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <KeyboardAvoider style={styles.screen}>
      <StatusBar style="light" />
      {/* Below the fold the page is the sheet's colour, so an overscroll never shows periwinkle under it. */}
      <View style={styles.lowerFill} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Each mode is its own board, so switching plays its entrance again. */}
        <View key={mode} style={styles.board}>
          <AuthTop height={topHeight} topExtra={topExtra} art={isSignUp ? 'ready' : 'tonight'} />

          <Rise distance={60} duration={700} style={[styles.sheetWrap, { marginTop: sheetTop }]}>
            <View style={[styles.sheet, { paddingBottom: 30 + insets.bottom }]}>
              <Rise delay={200}>
                <Text style={styles.title} accessibilityRole="header">
                  {isForgotPassword ? 'Reset password' : isSignUp ? 'Create your\naccount' : 'Welcome back'}
                </Text>
                {isForgotPassword ? (
                  <Text style={styles.helper}>Enter your account email and we'll send you a link to set a new password.</Text>
                ) : null}
              </Rise>

              <Rise delay={300} style={[styles.fields, { marginTop: isSignUp ? 20 : 22 }]}>
                {isSignUp ? (
                  <SoftField
                    icon="user"
                    placeholder="Your name"
                    value={fullName}
                    onChangeText={setFullName}
                    autoCapitalize="words"
                    autoComplete="name"
                  />
                ) : null}

                <SoftField
                  icon="mail"
                  placeholder="Email"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                />

                {isForgotPassword ? null : (
                  <SoftField
                    icon="lock"
                    placeholder="Password"
                    value={password}
                    onChangeText={setPassword}
                    onBlur={() => setPasswordTouched(true)}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete={isSignUp ? 'new-password' : 'current-password'}
                    trailing={
                      <Pressable
                        onPress={() => setShowPassword((v) => !v)}
                        accessibilityRole="button"
                        accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                        style={({ pressed }) => [styles.eye, pressed && styles.pressed]}
                      >
                        <Glyph name={showPassword ? 'eyeOff' : 'eye'} size={20} color={look.soft} />
                      </Pressable>
                    }
                  />
                )}

                {isSignUp && password.length > 0 ? <StrengthMeter level={strength} /> : null}
                {tooShort ? <Text style={styles.fieldError}>{PASSWORD_RULE}.</Text> : null}

                {isSignUp && inviteOpen ? (
                  <>
                    <SoftField
                      icon="ticket"
                      placeholder="Invite code (optional)"
                      value={inviteCode}
                      onChangeText={setInviteCode}
                      autoCapitalize="characters"
                      autoCorrect={false}
                    />
                    {inviteLookup.status === 'found' ? (
                      <Text style={styles.fieldNote}>
                        You'll join <Text style={styles.foundName}>{inviteLookup.projectName}</Text>
                      </Text>
                    ) : inviteLookup.status === 'not_found' ? (
                      <Text style={styles.fieldError}>No project uses that code — check it and try again.</Text>
                    ) : null}
                  </>
                ) : null}
              </Rise>

              {mode === 'signIn' ? (
                <Rise delay={350} style={styles.forgotRow}>
                  <Pressable
                    onPress={() => switchMode('forgotPassword')}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.forgot, pressed && styles.pressed]}
                  >
                    <Text style={styles.forgotText}>Forgot password?</Text>
                  </Pressable>
                </Rise>
              ) : null}

              <View style={mode === 'signIn' ? null : styles.beforeButton}>
                {error ? (
                  <View style={styles.errorBox} accessibilityLiveRegion="polite">
                    <Icon name="exclamation" size={16} color={colors.redText} strokeWidth={2.4} />
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                ) : null}
                {resetSent ? (
                  <View style={styles.noticeBox} accessibilityLiveRegion="polite">
                    <Icon name="joined" size={16} color={colors.mintText} strokeWidth={2.4} />
                    <Text style={styles.noticeText}>If that email has an account, a reset link is on its way.</Text>
                  </View>
                ) : null}
                <Rise delay={400} room>
                  <PillButton
                    label={isForgotPassword ? 'Send reset link' : isSignUp ? 'Create account' : 'Sign in'}
                    onPress={submit}
                    disabled={!canSubmit}
                    loading={submitting}
                  />
                </Rise>
              </View>

              {showGoogle ? (
                <>
                  <Rise delay={450}>
                    <View style={styles.or} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                      <View style={styles.orLine} />
                      <Text style={styles.orText}>or</Text>
                      <View style={styles.orLine} />
                    </View>
                  </Rise>
                  <Rise delay={500} room>
                    <GoogleButton onPress={handleGoogle} loading={googleBusy} />
                  </Rise>
                </>
              ) : null}

              {/* The boards put this line 22 (18 on Create account) under the button; the 44 tap row takes 12 of it. */}
              <Rise delay={550} style={{ marginTop: isSignUp ? 6 : 10 }}>
                {isForgotPassword ? (
                  <SwitchLine action="Back to sign in" onPress={() => switchMode('signIn')} />
                ) : isSignUp ? (
                  <>
                    <SwitchLine lead="Have an account?" action="Sign in" onPress={() => switchMode('signIn')} />
                    {inviteOpen ? null : <SwitchLine action="Have an invite code?" onPress={() => setInviteOpen(true)} />}
                  </>
                ) : (
                  <SwitchLine lead="New here?" action="Create account" onPress={() => switchMode('signUp')} />
                )}
              </Rise>
            </View>
          </Rise>
        </View>
      </ScrollView>
    </KeyboardAvoider>
  );
}

/** auth_top: the periwinkle band, its halo, the mark, and the floating cards or (Check your email) the envelope. */
function AuthTop({ height, topExtra, art }: { height: number; topExtra: number; art: 'ready' | 'tonight' | 'mail' }) {
  return (
    <View style={[styles.top, { height }]}>
      <Decor style={StyleSheet.absoluteFill}>
        <Halo size={320} inner={98} opacities={[0.08, 0.07]} style={{ right: -110, top: -120 }} />
      </Decor>
      <Rise style={[styles.brand, { top: 40 + topExtra }]}>
        <View style={styles.brandTile}>
          <Sparkle size={20} fill={look.sun} />
        </View>
        <Text style={styles.brandName} accessibilityRole="header">
          CapBuddy
        </Text>
      </Rise>
      <Decor style={StyleSheet.absoluteFill}>
        {art === 'mail' ? (
          <Float style={StyleSheet.absoluteFill}>
            <Pop delay={350} rotate={5} style={[styles.mail, { top: 66 + topExtra }]}>
              <MailArt />
            </Pop>
          </Float>
        ) : (
          <Float style={StyleSheet.absoluteFill}>
            <Pop delay={350} rotate={5} style={[miniCard, styles.readyCard, { top: 96 + topExtra }]}>
              <View style={styles.readyRow}>
                <MiniRing />
                <View>
                  <Text style={styles.readyTitle}>Ready</Text>
                  <Text style={styles.readySub}>Maths</Text>
                </View>
              </View>
            </Pop>
            {art === 'tonight' ? (
              <Pop delay={500} rotate={-6} style={[miniCard, styles.tonightCard, { top: 150 + topExtra }]}>
                <Text style={styles.tonightEyebrow}>TONIGHT · 8 PM</Text>
                <Text style={styles.tonightTitle}>12 questions</Text>
              </Pop>
            ) : null}
          </Float>
        )}
        <Twinkle x={40} y={150 + topExtra} size={16} fill="#FFFFFF" delay={400} />
        <Twinkle x={170} y={70 + topExtra} size={22} fill={look.sun} delay={1000} />
      </Decor>
    </View>
  );
}

type SoftFieldProps = TextInputProps & {
  icon: GlyphName;
  placeholder: string;
  /** Sits at the right end of the field (the show-password button). */
  trailing?: ReactNode;
};

/**
 * .e-f: a 60-high soft field (#F1EFF5, radius 20) with a grey icon. While
 * typing it turns white inside a 2px purple ring, fading over .2s.
 */
function SoftField({ icon, placeholder, trailing, onFocus, onBlur, style, ...input }: SoftFieldProps) {
  const reduce = useReduceMotion();
  const focus = useRef(new Animated.Value(0)).current;

  function fadeTo(value: number) {
    if (reduce) {
      focus.setValue(value);
      return;
    }
    Animated.timing(focus, { toValue: value, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }

  return (
    <View style={styles.field}>
      <Animated.View pointerEvents="none" style={[styles.fieldFocus, { opacity: focus }]} />
      <Glyph name={icon} size={20} color={look.soft} />
      <TextInput
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={look.soft}
        selectionColor={colors.purple}
        {...input}
        onFocus={(e) => {
          fadeTo(1);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          fadeTo(0);
          onBlur?.(e);
        }}
        style={[styles.input, style]}
      />
      {trailing}
    </View>
  );
}

const LEVELS = [
  null,
  { label: 'Weak', bar: colors.red, text: colors.redText },
  { label: 'OK', bar: colors.amber, text: colors.yellowText },
  { label: 'Good', bar: colors.green, text: colors.mintText },
  { label: 'Strong', bar: colors.green, text: colors.mintText },
] as const;

/** 0 = empty; 1–4 = Weak, OK, Good, Strong, from its length and how many kinds of character it mixes. */
function passwordStrength(password: string): 0 | 1 | 2 | 3 | 4 {
  if (password.length === 0) return 0;
  if (password.length < MIN_PASSWORD) return 1;
  const kinds = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  let points = 0;
  if (password.length >= MIN_PASSWORD) points += 1;
  if (password.length >= 12) points += 1;
  if (kinds >= 2) points += 1;
  if (kinds >= 3) points += 1;
  return points <= 1 ? 1 : points === 2 ? 2 : points === 3 ? 3 : 4;
}

/** Four 4-high bars that fill left to right (e-fill, .5s, .15s apart) and the word in the matching colour. */
function StrengthMeter({ level }: { level: number }) {
  const info = LEVELS[level];
  return (
    <View style={styles.meter} accessible accessibilityLabel={info ? `Password strength: ${info.label}` : undefined}>
      {[0, 1, 2, 3].map((i) => (
        <MeterBar key={i} index={i} on={i < level} color={info?.bar ?? tint.track} />
      ))}
      <Text style={[styles.meterLabel, { color: info?.text ?? look.soft }]}>{info?.label ?? ''}</Text>
    </View>
  );
}

function MeterBar({ index, on, color }: { index: number; on: boolean; color: string }) {
  const reduce = useReduceMotion();
  const fill = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) {
      fill.setValue(on ? 1 : 0);
      return;
    }
    const animation = Animated.timing(fill, {
      toValue: on ? 1 : 0,
      duration: on ? 500 : 250,
      // Filling runs left to right, emptying right to left.
      delay: on ? index * 150 : (3 - index) * 60,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [on, index, reduce, fill]);
  return (
    <View style={styles.bar}>
      <Animated.View style={[styles.barFill, { backgroundColor: color, transform: [{ scaleX: fill }] }]} />
    </View>
  );
}

/** .e-g: the white 56-high pill with Google's mark. */
function GoogleButton({ onPress, loading }: { onPress: () => void; loading: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel="Continue with Google"
      accessibilityState={{ busy: loading }}
      style={({ pressed }) => [styles.google, pressed && !loading && styles.googlePressed]}
    >
      {loading ? <ActivityIndicator color={colors.ink} size="small" /> : <GoogleMark size={20} />}
      <Text style={styles.googleLabel}>Continue with Google</Text>
    </Pressable>
  );
}

/** "New here? Create account": grey lead, purple 600 link, in a 44-high tap row. */
function SwitchLine({ lead, action, onPress }: { lead?: string; action: string; onPress: () => void }) {
  return (
    <View style={styles.switchRow}>
      {lead ? <Text style={styles.switchLead}>{lead} </Text> : null}
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        hitSlop={{ left: 8, right: 8 }}
        style={({ pressed }) => [styles.switchHit, pressed && styles.pressed]}
      >
        <Text style={styles.switchAction}>{action}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: look.periwinkle,
  },
  lowerFill: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    bottom: 0,
    backgroundColor: colors.bg,
  },
  content: {
    flexGrow: 1,
  },
  board: {
    flexGrow: 1,
  },
  pressed: {
    opacity: 0.6,
  },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    backgroundColor: look.periwinkle,
    overflow: 'hidden',
  },
  // Brand: 40 navy tile (radius 14) with the sparkle, 10 from Cabinet 22 white.
  brand: {
    position: 'absolute',
    left: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandTile: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.3,
    color: '#FFFFFF',
  },
  mail: {
    position: 'absolute',
    right: 34,
  },
  readyCard: {
    right: 26,
    width: 132,
    backgroundColor: '#FFFFFF',
  },
  readyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  readyTitle: {
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.ink,
  },
  readySub: {
    fontFamily: font.regular,
    fontSize: 11,
    lineHeight: 15,
    color: colors.muted,
  },
  tonightCard: {
    right: 118,
    width: 124,
    backgroundColor: look.sun,
  },
  tonightEyebrow: {
    fontFamily: font.medium,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 0.4,
    color: look.navy,
  },
  tonightTitle: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 19,
    color: look.navy,
    marginTop: 2,
  },
  sheetWrap: {
    flexGrow: 1,
  },
  // .e-sheet: #FAF9F7, 34 top corners, 28 24 30.
  sheet: {
    flexGrow: 1,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    paddingTop: 28,
    paddingHorizontal: 24,
  },
  // Page title: Cabinet Grotesk Bold 26/30 (owner's size rule, 5 Dec).
  title: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  helper: {
    fontFamily: font.medium,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.muted,
    marginTop: 10,
  },
  fields: {
    gap: 10,
  },
  field: {
    height: 60,
    borderRadius: 20,
    backgroundColor: look.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 16,
    paddingRight: 8,
  },
  // :focus-within: white, a 2px purple ring and a soft purple shadow.
  fieldFocus: {
    position: 'absolute',
    // Behind the icon and the text: on web a positioned layer would paint over them.
    zIndex: -1,
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 2px #6C4CE8, 0 10px 22px rgba(108,76,232,0.14)',
  },
  input: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    fontFamily: font.medium,
    fontSize: 16,
    color: colors.ink,
    paddingVertical: 0,
    // The ring is drawn by the field; no browser focus outline on web.
    outlineWidth: 0,
  },
  eye: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Meter: 8 under the password field, inset 4 each side.
  meter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: -2,
    marginHorizontal: 4,
  },
  bar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: tint.track,
    overflow: 'hidden',
  },
  barFill: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 2,
    transformOrigin: 'left',
  },
  // A fixed slot, so the bars don't change length as the word changes.
  meterLabel: {
    minWidth: 38,
    marginLeft: 6,
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
  },
  fieldError: {
    marginTop: -4,
    marginHorizontal: 4,
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.redText,
  },
  fieldNote: {
    marginTop: -4,
    marginHorizontal: 4,
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
  },
  foundName: {
    fontFamily: font.medium,
    color: colors.mintText,
  },
  forgotRow: {
    alignItems: 'flex-end',
  },
  forgot: {
    height: 44,
    justifyContent: 'center',
  },
  forgotText: {
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.purple,
  },
  beforeButton: {
    marginTop: 18,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.redSoft,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  errorText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.redText,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.mint,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  noticeText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.mintText,
  },
  // .e-or: 12.5/600 soft grey between two .5 rules, 16 above and below.
  or: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 16,
  },
  orLine: {
    flex: 1,
    height: 0.5,
    backgroundColor: tint.rule,
  },
  orText: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: look.soft,
  },
  google: {
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    boxShadow: '0 0 0 0.5px rgba(17,17,17,0.12), 0 6px 14px rgba(28,22,51,0.05)',
  },
  googlePressed: {
    transform: [{ scale: 0.97 }],
  },
  googleLabel: {
    fontFamily: font.medium,
    fontSize: 15.5,
    lineHeight: 21,
    color: colors.ink,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  switchLead: {
    fontFamily: font.regular,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.muted,
  },
  switchHit: {
    height: 44,
    justifyContent: 'center',
  },
  switchAction: {
    fontFamily: font.medium,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.purple,
  },
});
