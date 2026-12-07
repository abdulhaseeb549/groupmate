import { useEffect, useRef } from 'react';
import * as Linking from 'expo-linking';
import { parseSetCode, sharedSetApi } from '../state/sharedSets';

/** Links already opened in this run of the app (a cold-start link is read again on every mount). */
const handled = new Set<string>();

/**
 * A groupmate://set/CODE link (a chapter's MCQs a friend sent on WhatsApp,
 * migration 0042): joins the set with its code and hands over its id.
 * Covers a cold start (getInitialURL) and a link arriving while the app is
 * open (the 'url' event). Signed-in only: mounted by PushNotificationRegistrar.
 */
export function useIncomingSetLinks(onOpen: (quizId: string) => void): void {
  const open = useRef(onOpen);
  open.current = onOpen;

  useEffect(() => {
    let alive = true;
    const take = async (url: string | null) => {
      const code = parseSetCode(url);
      if (!url || !code || handled.has(url)) return;
      handled.add(url);
      const out = await sharedSetApi.join(code);
      if (alive && out.ok) open.current(out.data);
    };
    void Linking.getInitialURL().then(take);
    const subscription = Linking.addEventListener('url', ({ url }) => void take(url));
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);
}
