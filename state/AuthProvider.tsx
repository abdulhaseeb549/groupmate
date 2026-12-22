import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../lib/supabase';
import { computeInitials } from '../utils/initials';
import { emailConfirmRedirectUrl, passwordResetRedirectUrl, useIncomingEmailConfirm } from '../utils/passwordRecovery';
import { clearPendingEmail } from './confirmEmail';
import { removeLastPushToken } from './pushNotifications';

// Lets the in-app browser hand control back to the app when the OAuth
// redirect lands, instead of leaving the tab open behind the app.
WebBrowser.maybeCompleteAuthSession();

export type Profile = {
  id: string;
  fullName: string;
  initials: string;
  avatarBg: string;
  avatarFg: string;
};

type AuthResult = {
  error: string | null;
  /** 'confirm': the email isn't confirmed yet. 'exists': that email already has an account (nothing was sent). */
  next?: 'confirm' | 'exists';
};

const isEmailLimit = (e: { status?: number; code?: string }) => e.status === 429 || e.code === 'over_email_send_rate_limit';
const EMAIL_LIMIT = 'Wait a minute, then try again.';

type AuthState = {
  /** Undefined until the first getSession() resolves; null once we know there's no session. */
  session: Session | null | undefined;
  /** The profiles row for the signed-in user. Lags session by one round trip right after sign-up. */
  profile: Profile | null;
  /** inviteCode, if present and valid, joins that project as a member instead of seeding a new demo project — see handle_new_user() in migration 0011. */
  signUp: (email: string, password: string, fullName: string, inviteCode?: string) => Promise<AuthResult>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  /** Sends the "confirm your email" link again. */
  resendConfirm: (email: string) => Promise<AuthResult>;
  /** Opens Google's consent screen in a system browser sheet and exchanges the returned code for a session. Cancelling is not an error. */
  signInWithGoogle: () => Promise<AuthResult>;
  /** Emails a reset link — always resolves without error even for an unregistered address, matching Supabase's own anti-enumeration behavior. */
  resetPassword: (email: string) => Promise<AuthResult>;
  /** Only meaningful with a recovery session already active (see useIncomingPasswordRecovery) — set on a normal session and it just changes that account's password instead. */
  updatePassword: (newPassword: string) => Promise<AuthResult>;
  /** Recomputes initials client-side (see utils/initials.ts) so the avatar never goes stale after a rename. */
  updateProfile: (fullName: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
};

// Exported for dev/PreviewGate only, which supplies a fixture value so the
// real screens can be looked at without a session. Everything else must
// still go through the hook below — it throws outside a provider, which is
// the check worth keeping.
export const AuthContext = createContext<AuthState | null>(null);

function toProfile(row: {
  id: string;
  full_name: string;
  initials: string;
  avatar_bg: string;
  avatar_fg: string;
}): Profile {
  return {
    id: row.id,
    fullName: row.full_name,
    initials: computeInitials(row.full_name ?? '') || row.initials,
    avatarBg: row.avatar_bg,
    avatarFg: row.avatar_fg,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [profile, setProfile] = useState<Profile | null>(null);
  // The "confirm your email" link, opened on this phone, signs them in.
  useIncomingEmailConfirm();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId) {
      setProfile(null);
      return;
    }
    void clearPendingEmail();
    let cancelled = false;
    supabase
      .from('profiles')
      .select('id, full_name, initials, avatar_bg, avatar_fg')
      .eq('id', userId)
      .single()
      .then(({ data }) => {
        if (!cancelled && data) setProfile(toProfile(data));
      });
    return () => {
      cancelled = true;
    };
  }, [session?.user.id]);

  async function signUp(email: string, password: string, fullName: string, inviteCode?: string): Promise<AuthResult> {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, invite_code: inviteCode || undefined },
        // Sign-up needs a confirmed email (10 Dec): the link opens the app.
        emailRedirectTo: emailConfirmRedirectUrl(),
      },
    });
    if (error) return { error: isEmailLimit(error) ? EMAIL_LIMIT : error.message };
    if (data.session) return { error: null };
    // For an email that already has an account Supabase says "fine", sends nothing and lists no way to sign in.
    if (data.user && data.user.identities?.length === 0) return { error: null, next: 'exists' };
    return { error: null, next: 'confirm' };
  }

  async function resendConfirm(email: string): Promise<AuthResult> {
    const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: emailConfirmRedirectUrl() } });
    return { error: error ? (isEmailLimit(error) ? EMAIL_LIMIT : 'Could not send it. Try again.') : null };
  }

  async function signIn(email: string, password: string): Promise<AuthResult> {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error && (error.code === 'email_not_confirmed' || /not confirmed/i.test(error.message))) {
      return { error: null, next: 'confirm' };
    }
    return { error: error?.message ?? null };
  }

  /**
   * Three steps, because a mobile OAuth round trip isn't a redirect the way
   * it is on the web: ask Supabase for the consent URL (skipBrowserRedirect
   * — we open it ourselves), run it in a system browser sheet that returns
   * to our scheme, then trade the `code` it comes back with for a real
   * session. PKCE keeps that code useless to anyone who intercepts it; the
   * verifier never leaves this device (see lib/supabase.ts's flowType).
   */
  async function signInWithGoogle(): Promise<AuthResult> {
    const redirectTo = AuthSession.makeRedirectUri();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error) return { error: error.message };
    if (!data?.url) return { error: 'Could not start Google sign-in.' };

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    // dismiss/cancel is the user backing out, not a failure to report.
    if (result.type !== 'success') return { error: null };

    const code = new URL(result.url).searchParams.get('code');
    if (!code) return { error: 'Google sign-in did not complete.' };

    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    return { error: exchangeError?.message ?? null };
  }

  async function resetPassword(email: string): Promise<AuthResult> {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: passwordResetRedirectUrl(),
    });
    return { error: error?.message ?? null };
  }

  async function updatePassword(newPassword: string): Promise<AuthResult> {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    return { error: error?.message ?? null };
  }

  async function updateProfile(fullName: string): Promise<AuthResult> {
    const userId = session?.user.id;
    if (!userId) return { error: 'Not signed in.' };
    const trimmed = fullName.trim();
    const initials = computeInitials(trimmed);
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: trimmed, initials })
      .eq('id', userId);
    if (error) return { error: error.message };
    setProfile((prev) => (prev ? { ...prev, fullName: trimmed, initials } : prev));
    return { error: null };
  }

  async function signOut() {
    // Before signOut(), not after — unregister_push_token checks
    // auth.uid() against the token's owner, so it needs the still-live
    // session to identify which row to remove.
    await removeLastPushToken().catch(() => {});
    await supabase.auth.signOut();
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        signUp,
        signIn,
        resendConfirm,
        signInWithGoogle,
        resetPassword,
        updatePassword,
        updateProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth() must be called within an AuthProvider');
  }
  return ctx;
}
