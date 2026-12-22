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
import { font, Group, ListRow, Notice, SoftField, SwitchRow, TopBar } from '../components/settings/parts';
import { useMorningSummary } from '../state/morningSummary';
import { useAuth } from '../state/AuthProvider';
import { useNavigation } from '../state/NavigationProvider';
import { registerForPushNotificationsAsync, savePushToken } from '../state/pushNotifications';
import { booksApi } from '../state/books';
import { aboutChip, loadAboutYou, trackLabel } from '../state/aboutYou';
import { DEFAULT_LEARN_REMINDER, loadClasses, loadLearnReminder, reminderLabel } from '../state/learnReminder';
import { SetupFlow } from '../components/setup/SetupScreens';
import { ClassScreen } from './ClassScreen';
import { StudyTimeGroup } from '../components/focus/StudyTimeGroup';
import { colors, look } from '../theme';
import { checkForUpdate, UpdateCheckResult } from '../utils/checkForUpdate';
import { useHardwareBackHandler } from '../utils/hardwareBack';
import { MIN_PASSWORD, PASSWORD_RULE } from '../utils/passwordRule';
import { StatusScrim } from '../components/StatusScrim';
import { BlockedPeopleView, useBlockedCount } from '../components/settings/BlockedPeople';

type SettingsView = 'list' | 'profile' | 'password' | 'blocked';

const VIEW_TITLE: Record<SettingsView, string> = {
  list: 'Settings',
  profile: 'Profile',
  password: 'Password',
  blocked: 'Blocked people',
};

// Board NSettings: the Profile/Password icon stroke has no token.
const ACCOUNT_INK = '#5A5FD6';
const BOOKS_INK = '#2B5FB0';

/**
 * Board NSettings. Reached by tapping the avatar on Home. A local `view`
 * stack, not three routed screens, since it's exactly two levels deep and
 * every other multi-step flow in this app (Study, Chat) does the same.
 *
 * Drawn on the board but not here, because the app can't do them yet:
 * Study time and Paused apps. The class chip on the card comes from the
 * first-run About you (state/aboutYou.ts). Books and syllabus opens the
 * books screen over this one; Class opens the class space (NClass).
 * What you study opens the setup again from its first step (an account can
 * switch to MBBS and get the NMC syllabus); Daily snap reminder opens LSnap.
 */
export function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { closeSettings, packRoute } = useNavigation();
  const [view, setView] = useState<SettingsView>('list');
  // Settings › Class opens the class space (board NClass) over this screen.
  const [classOpen, setClassOpen] = useState(false);
  // What you study / Daily snap reminder: the setup's pages over this screen.
  const [setupOpen, setSetupOpen] = useState<'about' | 'reminder' | null>(null);
  const [setupKey, setSetupKey] = useState(0);
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const closeSetup = useCallback(() => {
    setSetupOpen(null);
    setSetupKey((k) => k + 1);
  }, []);

  const back = () => (view === 'list' ? closeSettings() : setView('list'));
  // The books screen (opened from here) handles back while it is open.
  useHardwareBackHandler(back, packRoute === null && !classOpen && setupOpen === null);

  return (
    <KeyboardAvoider style={styles.screen}>
      <ScrollView
        key={view}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 30 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TopBar onBack={back} title={VIEW_TITLE[view]} />

        {view === 'list' ? (
          <SettingsList
            onOpenProfile={() => setView('profile')}
            onOpenPassword={() => setView('password')}
            onOpenBlocked={() => setView('blocked')}
            onOpenClass={() => setClassOpen(true)}
            onOpenSetup={setSetupOpen}
            refreshKey={setupKey}
          />
        ) : view === 'profile' ? (
          <ProfileView />
        ) : view === 'blocked' ? (
          <BlockedPeopleView />
        ) : (
          <ChangePasswordView />
        )}
      </ScrollView>
      {/* Behind the clock: nothing scrolls under the battery and time. */}
      <StatusScrim />
      {classOpen ? (
        <View style={StyleSheet.absoluteFill}>
          <ClassScreen onClose={() => setClassOpen(false)} />
        </View>
      ) : null}
      {setupOpen && userId ? (
        <View style={StyleSheet.absoluteFill}>
          <SetupFlow userId={userId} mode="settings" start={setupOpen} onClose={closeSetup} />
        </View>
      ) : null}
    </KeyboardAvoider>
  );
}

function SettingsList({
  onOpenProfile,
  onOpenPassword,
  onOpenBlocked,
  onOpenClass,
  onOpenSetup,
  refreshKey,
}: {
  onOpenProfile: () => void;
  onOpenPassword: () => void;
  onOpenBlocked: () => void;
  onOpenClass: () => void;
  onOpenSetup: (start: 'about' | 'reminder') => void;
  /** Changes when the setup pages close: read the chip and the reminder again. */
  refreshKey: number;
}) {
  const { session, profile, signOut } = useAuth();
  // The "CSE 3B · College" chip: from the first-run About you, kept on this phone.
  const [chip, setChip] = useState<string | null>(null);
  const [track, setTrack] = useState<string | null>(null);
  const [reminder, setReminder] = useState<string | undefined>(undefined);
  useEffect(() => {
    const id = session?.user.id;
    if (!id) return;
    void loadAboutYou(id).then((a) => {
      setChip(aboutChip(a));
      setTrack(trackLabel(a));
    });
    void Promise.all([loadLearnReminder(id), loadClasses()]).then(([r, classes]) => setReminder(reminderLabel(r ?? DEFAULT_LEARN_REMINDER, !!classes?.length)));
  }, [session?.user.id, refreshKey]);
  const [signOutVisible, setSignOutVisible] = useState(false);
  const notifications = useNotificationStatus();
  const morning = useMorningSummary(session?.user.id);
  const update = useUpdateCheck();
  // Study groups' blocks (0043); the row stays hidden until groups are on the server.
  const blocked = useBlockedCount();
  const { openPack, packRoute } = useNavigation();
  const [bookCount, setBookCount] = useState<number | null>(null);
  useEffect(() => {
    if (packRoute !== null) return;
    let alive = true;
    booksApi
      .list()
      .then((out) => alive && out.ok && setBookCount(out.data.length))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [packRoute]);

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
            {chip ? (
              <View style={styles.heroChip}>
                <Text style={styles.heroChipText} numberOfLines={1}>
                  {chip}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </Rise>

      <Rise delay={50}>
        <Group style={styles.group}>
          <ListRow first glyph="person" tile={look.lavender} ink={ACCOUNT_INK} label="Profile" onPress={onOpenProfile} />
          <ListRow glyph="lock" tile={look.lavender} ink={ACCOUNT_INK} label="Password" onPress={onOpenPassword} />
          {blocked === 'off' ? null : (
            <ListRow
              glyph="block"
              tile={look.lavender}
              ink={ACCOUNT_INK}
              label="Blocked people"
              value={typeof blocked === 'number' && blocked > 0 ? String(blocked) : undefined}
              onPress={onOpenBlocked}
            />
          )}
        </Group>
      </Rise>

      <Rise delay={75}>
        <Group style={styles.group}>
          <ListRow
            first
            glyph="pencil"
            tile={look.peach}
            ink={look.peachInk}
            label="What you study"
            value={track ?? undefined}
            onPress={() => onOpenSetup('about')}
          />
          <ListRow
            glyph="camera"
            tile={look.blush}
            ink={look.blushInk}
            label="Prep reminder"
            value={reminder}
            onPress={() => onOpenSetup('reminder')}
          />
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
          <SwitchRow
            glyph="sun"
            tile={look.peach}
            ink={look.peachInk}
            label="Morning summary"
            value={morning.on}
            onChange={morning.set}
          />
          <ListRow
            glyph="book"
            tile={look.sky}
            ink={BOOKS_INK}
            label="Books and syllabus"
            value={bookCount === null ? undefined : `${bookCount} ${bookCount === 1 ? 'book' : 'books'}`}
            onPress={() => openPack({ name: 'books' })}
          />
          <ListRow glyph="team" tile={look.butter} ink={look.butterInk} label="Class" onPress={onOpenClass} />
        </Group>
      </Rise>

      {/* Study time and Focus (board FFocusSet), phase 4. */}
      <StudyTimeGroup />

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
    hint: status === 'ask' ? 'Asks to turn notifications on' : "Opens your phone's settings for CapBuddy",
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
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const mismatch = confirm.length > 0 && password !== confirm;
  const tooShort = passwordTouched && password.length > 0 && password.length < MIN_PASSWORD;
  const canSubmit = password.length >= MIN_PASSWORD && password === confirm;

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
            onBlur={() => setPasswordTouched(true)}
            placeholder={`New password, ${MIN_PASSWORD} or more`}
            accessibilityLabel="New password"
            secureTextEntry
            autoComplete="new-password"
          />
          {tooShort ? <Text style={styles.fieldError}>{PASSWORD_RULE}.</Text> : null}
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
    fontFamily: font.medium,
    fontSize: 18,
    lineHeight: 22,
    color: colors.purple,
  },
  heroText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.2,
    color: '#FFFFFF',
  },
  email: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.85)',
  },
  heroChip: {
    alignSelf: 'flex-start',
    marginTop: 6,
    height: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
  },
  heroChipText: {
    fontFamily: font.regular,
    fontSize: 12,
    lineHeight: 16,
    color: '#FFFFFF',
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
    fontFamily: font.medium,
    fontSize: 22,
    lineHeight: 28,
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
