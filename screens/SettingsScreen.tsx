import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import Svg, { Circle } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GradientButton } from '../components/GradientButton';
import { KeyboardAvoider } from '../components/KeyboardAvoider';
import { Rise } from '../components/home/homeMotion';
import { font, Group, ListRow, Notice, SoftField, TopBar } from '../components/settings/parts';
import { useAuth } from '../state/AuthProvider';
import { useNavigation } from '../state/NavigationProvider';
import { registerForPushNotificationsAsync, savePushToken } from '../state/pushNotifications';
import { colors, look } from '../theme';
import { checkForUpdate, UpdateCheckResult } from '../utils/checkForUpdate';
import { useHardwareBackHandler } from '../utils/hardwareBack';

type SettingsView = 'list' | 'profile' | 'password';

// Board NSettings: the Profile/Password icon stroke has no token.
const ACCOUNT_INK = '#5A5FD6';

/**
 * Board NSettings. Reached by tapping the avatar on Home. A local `view`
 * stack, not three routed screens, since it's exactly two levels deep and
 * every other multi-step flow in this app (Study, Chat) does the same.
 *
 * Drawn on the board but not here, because the app can't do them yet:
 * the class chip on the card ("CSE 3B · College"), Study time, Paused apps,
 * and Books and syllabus.
 */
export function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { closeSettings } = useNavigation();
  const [view, setView] = useState<SettingsView>('list');

  const back = () => (view === 'list' ? closeSettings() : setView('list'));
  useHardwareBackHandler(back);

  return (
    <KeyboardAvoider style={styles.screen}>
      <ScrollView
        key={view}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 30 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TopBar onBack={back} title={view === 'list' ? 'Settings' : view === 'profile' ? 'Profile' : 'Password'} />

        {view === 'list' ? (
          <SettingsList onOpenProfile={() => setView('profile')} onOpenPassword={() => setView('password')} />
        ) : view === 'profile' ? (
          <ProfileView />
        ) : (
          <ChangePasswordView />
        )}
      </ScrollView>
    </KeyboardAvoider>
  );
}

function SettingsList({ onOpenProfile, onOpenPassword }: { onOpenProfile: () => void; onOpenPassword: () => void }) {
  const { session, profile, signOut } = useAuth();
  const [signOutVisible, setSignOutVisible] = useState(false);
  const notifications = useNotificationStatus();
  const update = useUpdateCheck();

  return (
    <>
      <Rise>
        <View style={[styles.hero, styles.heroGap]}>
          <View style={styles.heroCircles} pointerEvents="none">
            <Svg width={180} height={180} viewBox="0 0 180 180">
              <Circle cx={90} cy={90} r={88} fill="#fff" opacity={0.08} />
              <Circle cx={90} cy={90} r={54} fill="#fff" opacity={0.08} />
            </Svg>
          </View>
          <View style={styles.face}>
            <Text style={styles.faceText}>{profile?.initials ?? '··'}</Text>
          </View>
          <View style={styles.heroText}>
            <Text style={styles.name} numberOfLines={1}>
              {profile?.fullName ?? 'Loading…'}
            </Text>
            <Text style={styles.email} numberOfLines={1}>
              {session?.user.email}
            </Text>
          </View>
        </View>
      </Rise>

      <Rise delay={50}>
        <Group style={styles.group}>
          <ListRow first glyph="person" tile={look.lavender} ink={ACCOUNT_INK} label="Profile" onPress={onOpenProfile} />
          <ListRow glyph="lock" tile={look.lavender} ink={ACCOUNT_INK} label="Password" onPress={onOpenPassword} />
        </Group>
      </Rise>

      <Rise delay={100}>
        <Group style={styles.group}>
          <ListRow
            first
            glyph="bell"
            tile={look.mintPale}
            ink={look.mintInk}
            label="Notifications"
            value={notifications.label}
            onPress={notifications.open}
            accessibilityHint={notifications.hint}
          />
        </Group>
      </Rise>

      {/* Check for update moved here from the bottom of Home when Home got its new look. */}
      <Rise delay={150}>
        <Group style={styles.group}>
          <ListRow
            first
            glyph="download"
            tile={look.field}
            ink={colors.muted}
            label="Check for update"
            value={update.checking ? 'Checking…' : update.version}
            onPress={update.check}
            disabled={update.checking}
          />
          <ListRow
            glyph="logout"
            tile={colors.redSoft}
            ink={colors.red}
            label="Log out"
            danger
            onPress={() => setSignOutVisible(true)}
          />
        </Group>
      </Rise>

      <ConfirmDialog
        visible={signOutVisible}
        title="Log out?"
        message={session?.user.email ? `Signed in as ${session.user.email}` : undefined}
        confirmLabel="Log out"
        destructive
        onConfirm={() => {
          setSignOutVisible(false);
          void signOut();
        }}
        onCancel={() => setSignOutVisible(false)}
      />

      <ConfirmDialog
        visible={update.result !== null}
        title={
          update.result?.status === 'update_available'
            ? 'Update available'
            : update.result?.status === 'up_to_date'
              ? "You're up to date"
              : "Couldn't check"
        }
        message={
          update.result?.status === 'update_available'
            ? `Build ${update.result.latestBuild} is ready. You have build ${update.result.currentBuild}.`
            : update.result?.status === 'up_to_date'
              ? `You already have the latest build (${update.result.currentBuild}).`
              : update.result?.status === 'unknown'
                ? update.result.message
                : undefined
        }
        confirmLabel={update.result?.status === 'update_available' ? 'Update now' : 'OK'}
        cancelLabel={update.result?.status === 'update_available' ? 'Later' : 'Close'}
        onConfirm={() => {
          if (update.result?.status === 'update_available') void Linking.openURL(update.result.downloadUrl);
          update.dismiss();
        }}
        onCancel={update.dismiss}
      />
    </>
  );
}

/** "Check for update": compares this APK's build with the newest release. */
function useUpdateCheck() {
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const appVersion = Constants.expoConfig?.version;

  async function check() {
    if (checking) return;
    setChecking(true);
    const next = await checkForUpdate();
    setChecking(false);
    setResult(next);
  }

  return {
    result,
    checking,
    version: appVersion ? `v ${appVersion}` : undefined,
    check,
    dismiss: () => setResult(null),
  };
}

type PushStatus = 'granted' | 'ask' | 'blocked' | null;

/**
 * The Notifications row shows whether this phone lets GroupMate send push.
 * Off and still askable: tapping asks (the same request sign-in makes) and
 * saves the token. Otherwise it opens the phone's settings for the app,
 * which is where push is really turned on or off. Re-read on return.
 */
function useNotificationStatus() {
  const [status, setStatus] = useState<PushStatus>(null);

  const refresh = useCallback(async () => {
    try {
      const perm = await Notifications.getPermissionsAsync();
      setStatus(perm.status === 'granted' ? 'granted' : perm.canAskAgain ? 'ask' : 'blocked');
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  async function open() {
    if (status === 'ask') {
      const token = await registerForPushNotificationsAsync();
      if (token) await savePushToken(token).catch(() => {});
      void refresh();
      return;
    }
    void Linking.openSettings().catch(() => {});
  }

  return {
    label: status === 'granted' ? 'On' : status === null ? undefined : 'Off',
    hint: status === 'ask' ? 'Asks to turn notifications on' : "Opens your phone's settings for GroupMate",
    open,
  };
}

function ProfileView() {
  const { session, profile, updateProfile } = useAuth();
  const [name, setName] = useState(profile?.fullName ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const canSubmit = name.trim().length > 0 && name.trim() !== profile?.fullName;

  async function submit() {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setError(null);
    setSaved(false);
    const result = await updateProfile(name);
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
    } else {
      setSaved(true);
    }
  }

  return (
    <Rise>
      <View style={styles.form}>
        <View style={styles.bigFaceRow}>
          <View style={[styles.bigFace, { backgroundColor: profile?.avatarBg ?? look.lavender }]}>
            <Text style={[styles.bigFaceText, { color: profile?.avatarFg ?? colors.purple }]}>{profile?.initials ?? '··'}</Text>
          </View>
        </View>

        <View style={styles.fields}>
          <SoftField
            glyph="person"
            value={name}
            onChangeText={(next) => {
              setName(next);
              setSaved(false);
            }}
            placeholder="Your full name"
            accessibilityLabel="Name"
            autoCapitalize="words"
            autoComplete="name"
          />
          <SoftField glyph="mail" value={session?.user.email ?? ''} locked accessibilityLabel="Email, can't be changed" />
        </View>

        {error ? <Notice tone="bad">{error}</Notice> : null}
        {saved ? <Notice tone="good">Profile updated.</Notice> : null}

        <GradientButton label="Save" onPress={submit} disabled={!canSubmit} loading={submitting} style={styles.save} />
      </View>
    </Rise>
  );
}

function ChangePasswordView() {
  const { updatePassword } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const mismatch = confirm.length > 0 && password !== confirm;
  const canSubmit = password.length >= 6 && password === confirm;

  async function submit() {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setError(null);
    const result = await updatePassword(password);
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
    } else {
      setSaved(true);
      setPassword('');
      setConfirm('');
    }
  }

  return (
    <Rise>
      <View style={styles.form}>
        <View style={styles.fields}>
          <SoftField
            glyph="lock"
            value={password}
            onChangeText={(next) => {
              setPassword(next);
              setSaved(false);
            }}
            placeholder="New password, 6 or more"
            accessibilityLabel="New password"
            secureTextEntry
            autoComplete="new-password"
          />
          <SoftField
            glyph="lock"
            value={confirm}
            onChangeText={setConfirm}
            placeholder="Type it again"
            accessibilityLabel="Confirm password"
            secureTextEntry
            autoComplete="new-password"
          />
          {mismatch ? <Text style={styles.fieldError}>Passwords don't match.</Text> : null}
        </View>

        {error ? <Notice tone="bad">{error}</Notice> : null}
        {saved ? <Notice tone="good">Password changed.</Notice> : null}

        <GradientButton label="Save" onPress={submit} disabled={!canSubmit} loading={submitting} style={styles.save} />
      </View>
    </Rise>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  // .a-pad: 20 each side.
  content: {
    paddingHorizontal: 20,
  },
  heroGap: {
    marginTop: 14,
  },
  // .n-hero: periwinkle, radius 28, padding 18, 14 between face and words.
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    borderRadius: 28,
    backgroundColor: look.periwinkle,
    overflow: 'hidden',
  },
  heroCircles: {
    position: 'absolute',
    right: -70,
    top: -70,
  },
  face: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceText: {
    fontFamily: font.semiBold,
    fontSize: 21,
    lineHeight: 26,
    color: colors.purple,
  },
  heroText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 29,
    letterSpacing: -0.5,
    color: '#FFFFFF',
  },
  email: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.85)',
  },
  group: {
    marginTop: 12,
  },
  form: {
    marginTop: 20,
    gap: 16,
  },
  bigFaceRow: {
    alignItems: 'center',
  },
  bigFace: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigFaceText: {
    fontFamily: font.semiBold,
    fontSize: 28,
    lineHeight: 36,
  },
  fields: {
    gap: 10,
  },
  fieldError: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.redText,
    paddingLeft: 4,
  },
  save: {
    marginTop: 4,
  },
});
