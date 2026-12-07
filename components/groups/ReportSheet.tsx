import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sheet } from '../Sheet';
import { ErrorNote, font, Glyph, PrimaryButton } from '../study/ui';
import { groupApi, REPORT_REASONS, ReportKind, ReportReason } from '../../state/groups';
import { firstName } from '../../state/sharedSets';
import { colors, look } from '../../theme';
import { g, SheetHead } from './groupParts';

/**
 * Report a message, a shared set or a person (migration 0043, Google
 * Play's rule for apps with chat): a reason, and, for someone else's
 * words, "Also block" so their messages stop showing. The report keeps the
 * words as they were, for a person to read.
 */
export function ReportSheet({
  visible,
  onClose,
  kind,
  targetId,
  title,
  author,
  onBlocked,
}: {
  visible: boolean;
  onClose: () => void;
  kind: ReportKind;
  targetId: string | null;
  title: string;
  /** Whose it is: offers "Also block". */
  author?: { userId: string; name: string } | null;
  onBlocked?: (userId: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setReason(null);
    setAlsoBlock(false);
    setBusy(false);
    setError(null);
    setSent(false);
  }, [visible, targetId]);

  async function send() {
    if (!reason || !targetId) return;
    setBusy(true);
    setError(null);
    const out = await groupApi.report(kind, targetId, reason);
    if (!out.ok) {
      setBusy(false);
      setError(out.error);
      return;
    }
    if (alsoBlock && author) {
      const blocked = await groupApi.block(author.userId);
      if (blocked.ok) onBlocked?.(author.userId);
    }
    setBusy(false);
    setSent(true);
  }

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ paddingBottom: Math.max(insets.bottom, 0) + 28 }}>
        <SheetHead title={sent ? 'Report sent' : title} onClose={onClose} />
        {sent ? (
          <View style={r.sent}>
            <View style={r.sentTile}>
              <Glyph name="check" size={26} color={look.mintInk} strokeWidth={2.6} />
            </View>
            {alsoBlock && author ? <Text style={r.sentText}>{firstName(author.name)} is blocked</Text> : null}
            <PrimaryButton label="Done" onPress={onClose} style={r.sentButton} />
          </View>
        ) : (
          <>
            <View style={g.card} accessibilityRole="radiogroup" accessibilityLabel="Reason">
              {REPORT_REASONS.map((it, i) => {
                const on = it.value === reason;
                return (
                  <Pressable
                    key={it.value}
                    onPress={() => setReason(it.value)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={it.label}
                    style={({ pressed }) => [g.row, r.reasonRow, i > 0 && g.rule, pressed && g.pressed]}
                  >
                    <Text style={g.rowText}>{it.label}</Text>
                    {on ? (
                      <View style={r.radioOn}>
                        <Glyph name="check" size={14} color="#FFFFFF" strokeWidth={3} />
                      </View>
                    ) : (
                      <View style={r.radioOff} />
                    )}
                  </Pressable>
                );
              })}
            </View>

            {author ? (
              <Pressable
                onPress={() => setAlsoBlock((v) => !v)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: alsoBlock }}
                accessibilityLabel={`Also block ${firstName(author.name)}`}
                style={({ pressed }) => [g.card, g.row, r.blockRow, pressed && g.pressed]}
              >
                <Text style={g.rowText}>Also block {firstName(author.name)}</Text>
                <View style={[r.box, alsoBlock && r.boxOn]}>
                  {alsoBlock ? <Glyph name="check" size={14} color="#FFFFFF" strokeWidth={3} /> : null}
                </View>
              </Pressable>
            ) : null}

            {error ? <ErrorNote text={error} style={g.error} /> : null}

            <View style={g.actions}>
              <PrimaryButton label="Send report" onPress={() => void send()} disabled={!reason} loading={busy} />
            </View>
          </>
        )}
      </View>
    </Sheet>
  );
}

const r = StyleSheet.create({
  radioOn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOff: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.75, borderColor: '#C9C4D6' },
  reasonRow: { paddingLeft: 18 },
  blockRow: { marginTop: 12, paddingLeft: 18 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.75, borderColor: '#C9C4D6', alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: look.navy, borderColor: look.navy },
  sent: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 6, gap: 12 },
  sentTile: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: look.mintPale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sentText: { fontFamily: font.regular, fontSize: 15, lineHeight: 20, color: colors.muted },
  sentButton: { alignSelf: 'stretch', marginTop: 10 },
});
