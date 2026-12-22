import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Sheet } from '../Sheet';
import { PressScale } from '../home/homeMotion';
import { ShareTarget } from '../../state/sharedSets';
import { colors, gradients, look } from '../../theme';
import { card, ErrorNote, font, Glyph } from '../study/ui';

/**
 * Board ShareSheet: "Share these MCQs". The set (lavender, like the ranking
 * sheet's code card) with "Same questions for all", your classes to pick
 * from, "Share with Batch B", and "Send link on WhatsApp" for friends (his
 * idea, 7 Dec). In no class: only the WhatsApp button, as the main one.
 */

type Props = {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** "Anatomy · 10 MCQs · Medium". */
  meta: string;
  /** Null while loading. */
  targets: ShareTarget[] | null;
  /** Classes it is already shared with, from this sheet. */
  sharedTo: string[];
  sharing: boolean;
  sending: boolean;
  error: string | null;
  onShare: (spaceId: string) => void;
  onWhatsApp: () => void;
};

const ROW_H = 64;
const ROW_TINTS = [
  { bg: look.lavender, fg: look.lavenderInk },
  { bg: look.sky, fg: look.skyInk },
  { bg: look.mintPale, fg: look.mintInk },
  { bg: look.butter, fg: look.butterInk },
  { bg: look.blush, fg: look.blushInk },
];

export function ShareSetSheet({ visible, onClose, title, meta, targets, sharedTo, sharing, sending, error, onShare, onWhatsApp }: Props) {
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<string | null>(null);

  // The first class you haven't shared it with yet.
  useEffect(() => {
    if (!visible || !targets || targets.length === 0) return;
    setPicked((now) => (now && targets.some((t) => t.spaceId === now) ? now : targets[0].spaceId));
  }, [visible, targets]);

  const chosen = targets?.find((t) => t.spaceId === picked) ?? null;
  const done = !!chosen && sharedTo.includes(chosen.spaceId);
  const hasClass = !!targets && targets.length > 0;
  const hasGroup = !!targets && targets.some((t) => t.kind === 'group');
  const onlyGroups = hasGroup && !targets!.some((t) => t.kind === 'class');

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ paddingBottom: Math.max(insets.bottom, 0) + 28 }}>
        <View style={s.head}>
          <Text style={s.h2} accessibilityRole="header" numberOfLines={2}>
            Share these questions
          </Text>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={s.close} hitSlop={4}>
            <Glyph name="close" size={18} color={colors.ink} strokeWidth={2.2} />
          </Pressable>
        </View>

        <View style={s.set}>
          <View style={s.setIcon}>
            <Glyph name="doc" size={24} color={look.lavenderInk} strokeWidth={1.9} />
          </View>
          <View style={s.setText}>
            <Text style={s.setTitle} numberOfLines={2}>
              {title}
            </Text>
            <Text style={s.setMeta} numberOfLines={1}>
              {meta}
            </Text>
            <View style={s.same}>
              <Glyph name="users" size={13} color={look.lavenderInk} strokeWidth={2.1} />
              <Text style={s.sameText}>Same questions for all</Text>
            </View>
          </View>
        </View>

        {targets === null ? (
          <ActivityIndicator color={colors.purple} style={s.loading} />
        ) : hasClass ? (
          <>
            <Text style={s.lab}>{onlyGroups ? 'Group' : hasGroup ? 'Class or group' : 'Class'}</Text>
            <View style={[card, s.classes]} accessibilityRole="radiogroup" accessibilityLabel={onlyGroups ? 'Group' : hasGroup ? 'Class or group' : 'Class'}>
              <ScrollView style={{ maxHeight: ROW_H * 4 }} scrollEnabled={targets.length > 4} showsVerticalScrollIndicator={false}>
                {targets.map((t, i) => {
                  const on = t.spaceId === picked;
                  const tone = ROW_TINTS[i % ROW_TINTS.length];
                  const already = sharedTo.includes(t.spaceId);
                  const size =
                    t.kind === 'group'
                      ? `${t.members} ${t.members === 1 ? 'person' : 'people'}`
                      : `${t.members} ${t.members === 1 ? 'student' : 'students'}`;
                  const sub = `${size}${already ? ' · Shared' : ''}`;
                  return (
                    <Pressable
                      key={t.spaceId}
                      onPress={() => setPicked(t.spaceId)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={`${t.name}, ${sub}`}
                      style={({ pressed }) => [s.row, i > 0 && s.rule, pressed && s.pressed]}
                    >
                      <View style={[s.rowIcon, { backgroundColor: tone.bg }]}>
                        <Glyph name="users" size={19} color={tone.fg} strokeWidth={1.9} />
                      </View>
                      <View style={s.rowText}>
                        <Text style={s.rowName} numberOfLines={1}>
                          {t.name}
                        </Text>
                        <Text style={s.rowMeta} numberOfLines={1}>
                          {sub}
                        </Text>
                      </View>
                      {on ? (
                        <View style={s.radioOn}>
                          <Glyph name="check" size={14} color="#FFFFFF" strokeWidth={3} />
                        </View>
                      ) : (
                        <View style={s.radioOff} />
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </>
        ) : null}

        {error ? <ErrorNote text={error} style={s.error} /> : null}

        <View style={s.actions}>
          {hasClass && chosen ? (
            done ? (
              <View style={s.doneBtn} accessible accessibilityLabel={`Shared with ${chosen.name}`}>
                <Glyph name="check" size={18} color={look.mintInk} strokeWidth={2.4} />
                <Text style={s.doneText} numberOfLines={1}>
                  Shared with {chosen.name}
                </Text>
              </View>
            ) : (
              <PressScale
                onPress={() => onShare(chosen.spaceId)}
                disabled={sharing}
                accessibilityRole="button"
                accessibilityLabel={`Share with ${chosen.name}`}
                accessibilityState={{ busy: sharing }}
                style={s.primary}
              >
                <LinearGradient colors={gradients.purpleDeep} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={s.primaryFill}>
                  {sharing ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Glyph name="share" size={18} color="#FFFFFF" strokeWidth={2.1} />}
                  <Text style={s.primaryText} numberOfLines={1}>
                    Share with {chosen.name}
                  </Text>
                </LinearGradient>
              </PressScale>
            )
          ) : null}
          <PressScale
            onPress={onWhatsApp}
            disabled={sending}
            accessibilityRole="button"
            accessibilityLabel="Send link on WhatsApp"
            accessibilityState={{ busy: sending }}
            style={s.whatsapp}
          >
            {sending ? <ActivityIndicator color={colors.ink} size="small" /> : <WhatsAppMark />}
            <Text style={s.whatsappText}>Send link on WhatsApp</Text>
          </PressScale>
        </View>
      </View>
    </Sheet>
  );
}

/** A speech bubble with a phone: WhatsApp's colour, drawn in our line style (not its logo). */
export function WhatsAppMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      <Path d="M12 3.4a8.6 8.6 0 0 0-7.4 13l-1.2 4.2 4.3-1.1A8.6 8.6 0 1 0 12 3.4z" fill="none" stroke="#25D366" strokeWidth={1.9} strokeLinejoin="round" />
      <Path
        d="M9.1 7.9c.2-.4.4-.4.7-.4h.5c.2 0 .4 0 .6.5l.7 1.6c.1.2.1.4 0 .6l-.4.6c-.1.2-.2.3 0 .6.5.8 1.1 1.5 1.9 2 .3.2.4.1.6-.1l.5-.6c.2-.2.4-.2.6-.1l1.5.7c.3.1.4.3.4.4 0 .5-.1 1-.5 1.4-.4.4-1.2.8-2 .7-1.1-.1-2.6-.7-3.9-2-1.3-1.3-2-2.7-2.1-3.7-.1-.9.3-1.6.6-2.1z"
        fill="#25D366"
      />
    </Svg>
  );
}

const s = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 14,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  h2: {
    flex: 1,
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(21,21,26,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  set: {
    marginHorizontal: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 24,
    backgroundColor: look.lavender,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  setIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  setText: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: 3 },
  setTitle: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.ink },
  setMeta: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 16, color: look.lavenderInk },
  same: {
    marginTop: 4,
    height: 26,
    paddingLeft: 8,
    paddingRight: 10,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.92)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sameText: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, color: look.lavenderInk },
  loading: { marginTop: 28 },
  lab: {
    marginTop: 18,
    marginHorizontal: 22,
    marginBottom: 10,
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  classes: { marginHorizontal: 20, overflow: 'hidden' },
  row: {
    minHeight: ROW_H,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rule: { borderTopWidth: 0.5, borderTopColor: look.hairline },
  pressed: { backgroundColor: colors.surfaceMuted },
  rowIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  rowName: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  rowMeta: { fontFamily: font.regular, fontSize: 12.5, lineHeight: 17, color: colors.muted },
  radioOn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOff: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.75, borderColor: '#C9C4D6' },
  error: { marginHorizontal: 20, marginTop: 14 },
  actions: { paddingTop: 24, paddingHorizontal: 20, gap: 12 },
  primary: {
    height: 56,
    borderRadius: 28,
    boxShadow: '0 12px 24px rgba(88,54,214,0.3)',
  },
  primaryFill: {
    flex: 1,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35)',
  },
  primaryText: { fontFamily: font.semiBold, fontSize: 16, lineHeight: 21, color: '#FFFFFF', flexShrink: 1 },
  doneBtn: {
    height: 56,
    borderRadius: 28,
    backgroundColor: look.mintPale,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  doneText: { fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: look.mintInk, flexShrink: 1 },
  whatsapp: {
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    boxShadow: 'inset 0 0 0 1px #E6E3EE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  whatsappText: { fontFamily: font.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
});
