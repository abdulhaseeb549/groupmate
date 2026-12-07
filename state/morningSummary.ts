import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

/**
 * The 7 AM "Due today: …" notification (the server's daily-digest job).
 * profiles.digest_enabled is the switch; it starts on. Null until loaded,
 * so the row never flashes the wrong state.
 */
export function useMorningSummary(userId: string | undefined) {
  const [on, setOn] = useState<boolean | null>(null);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    supabase
      .from('profiles')
      .select('digest_enabled')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (alive) setOn(data?.digest_enabled ?? true);
      });
    return () => {
      alive = false;
    };
  }, [userId]);

  const set = useCallback(
    (next: boolean) => {
      if (!userId) return;
      setOn(next);
      supabase
        .from('profiles')
        .update({ digest_enabled: next })
        .eq('id', userId)
        .then(({ error }) => {
          if (error) setOn(!next);
        });
    },
    [userId]
  );

  return { on, set };
}
