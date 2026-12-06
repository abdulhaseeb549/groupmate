import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Modal, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConfirmDialog } from './ConfirmDialog';
import { PressScale } from './home/homeMotion';
import { Decor, Pop, Rise, useReduceMotion } from './intro/motion';
import { Halo } from './intro/WelcomeScenes';
import {
  ActionButton,
  BottomFade,
  CircleButton,
  ErrorNote,
  FaceStack,
  font,
  startCard,
  StartGlyph,
  startTint,
  startType,
  TickNote,
} from './start/parts';
import { useProject } from '../state/ProjectRepository';
import { colors, look } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
};

/** Deep link that opens the app straight into joining this project (see app.json's scheme). */
export function inviteLink(code: string): string {
  return `groupmate://join/${code}`;
}

/** Eight characters read best as two fours, one under the other (the board's "7F3K / Q9LP"). */
function splitCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}\n${code.slice(4)}` : code;
}

/**
 * NInvite board: a full page with the project's invite code on a sun card
 * (with a copy button), who is in the team so far, "Share invite" through
 * the OS share sheet, and a way to make a fresh code.
 */
export function InviteModal({ visible, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const { project, members, regenerateInviteCode } = useProject();
  const [confirmingRegenerate, setConfirmingRegenerate] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    []
  );

  async function share() {
    try {
      // A tappable link, not just the code: on a phone that has GroupMate the
      // groupmate:// scheme opens it straight into joining, and on one that
      // doesn't the message still carries the code to type in by hand. Sent
      // through the OS share sheet so it lands in WhatsApp, SMS, anywhere.
      await Share.share({
        message:
          `Join my "${project.name}" group on GroupMate:\n${inviteLink(project.inviteCode)}\n\n` +
          `No app yet? Install it, then enter code ${project.inviteCode} when you sign up.`,
      });
    } catch {
      // User dismissed the share sheet — nothing to handle.
    }
  }

  async function copy() {
    try {
      await Clipboard.setStringAsync(project.inviteCode);
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 1600);
      AccessibilityInfo.announceForAccessibility?.('Code copied');
    } catch {
      // No clipboard here: the code is selectable, and Share invite carries it too.
    }
  }

  async function confirmRegenerate() {
    setConfirmingRegenerate(false);
    setRegenerating(true);
    setError(null);
    const result = await regenerateInviteCode();
    setRegenerating(false);
    if (result.error) setError(result.error);
  }

  const memberCount = members.length;

  return (
    <Modal visible={visible} animationType={reduce ? 'none' : 'slide'} statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.screen} accessibilityViewIsModal>
        <StatusBar style="dark" />
        <ScrollView
          contentContainerStyle={[
            styles.pad,
            { paddingTop: Math.max(insets.top, 20) + 20, paddingBottom: 26 + 56 + 4 + 48 + 24 + insets.bottom },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topBar}>
            <CircleButton icon="back" label="Back" onPress={onClose} />
          </View>

          <Rise>
            <Text style={[startType.h1, styles.title]} accessibilityRole="header">
              {'Invite\nteammates'}
            </Text>
          </Rise>

          {/* Pops again whenever a new code is made. */}
          <Pop key={project.inviteCode} delay={80} style={styles.codeCard}>
            <View style={styles.codeInner}>
              <Decor style={StyleSheet.absoluteFill}>
                <Halo size={220} inner={66} opacities={[0.3, 0.3]} style={{ right: -80, top: -90 }} />
              </Decor>
              <Text style={styles.eyebrow} numberOfLines={1}>
                {`${project.name.toUpperCase()} · CODE`}
              </Text>
              <View style={styles.codeRow}>
                <Text
                  style={styles.code}
                  selectable
                  accessibilityLabel={`Invite code ${project.inviteCode.split('').join(' ')}`}
                >
                  {splitCode(project.inviteCode)}
                </Text>
                <PressScale
                  onPress={copy}
                  accessibilityRole="button"
                  accessibilityLabel={copied ? 'Code copied' : 'Copy the code'}
                  style={styles.copy}
                >
                  <StartGlyph name={copied ? 'check' : 'copy'} size={22} strokeWidth={copied ? 2.6 : 1.9} color={look.sun} />
                </PressScale>
              </View>
            </View>
          </Pop>

          <Rise delay={160}>
            <View style={[startCard, styles.team]}>
              <FaceStack members={members} size={34} />
              <Text style={styles.teamText}>
                {memberCount === 1 ? '1 member' : `${memberCount} members`}
              </Text>
            </View>
          </Rise>

          {error ? <ErrorNote style={styles.error}>{error}</ErrorNote> : null}

          <Rise delay={220}>
            <TickNote style={styles.tick}>Works at sign-up too</TickNote>
          </Rise>
        </ScrollView>

        <BottomFade height={26 + 56 + 4 + 48 + 30 + insets.bottom} />
        {/* .a-bottom as a column: the main button, then the quiet one under it. */}
        <Rise delay={200} style={[styles.bottom, { bottom: 26 + insets.bottom }]}>
          <ActionButton
            label="Share invite"
            onPress={share}
            leading={<StartGlyph name="share" size={19} strokeWidth={2.2} color="#FFFFFF" />}
            style={styles.stretch}
          />
          <Pressable
            onPress={() => setConfirmingRegenerate(true)}
            disabled={regenerating}
            accessibilityRole="button"
            accessibilityState={{ disabled: regenerating, busy: regenerating }}
            style={({ pressed }) => [styles.newCode, pressed && styles.pressed]}
          >
            <Text style={styles.newCodeText}>{regenerating ? 'Making a new code…' : 'Make a new code'}</Text>
          </Pressable>
        </Rise>

        {/* Inside the page's Modal, so it can show over it on iOS too. */}
        <ConfirmDialog
          visible={confirmingRegenerate}
          title="Generate a new code?"
          message="The current code will stop working right away — anyone who hasn't joined yet will need the new one."
          confirmLabel="Generate"
          destructive
          onConfirm={confirmRegenerate}
          onCancel={() => setConfirmingRegenerate(false)}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  // .a-pad
  pad: {
    paddingHorizontal: 20,
  },
  topBar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    marginTop: 12,
  },
  // The sun card: 30 round, a warm shadow; the halo is clipped by the inner view.
  codeCard: {
    marginTop: 20,
    borderRadius: 30,
    backgroundColor: look.sun,
    boxShadow: `0 16px 30px ${startTint.sunShadow}`,
  },
  codeInner: {
    borderRadius: 30,
    overflow: 'hidden',
    paddingVertical: 22,
    paddingHorizontal: 20,
  },
  // 12/800 in the board; Inclusive Sans 800 isn't bundled, 700 stands in.
  eyebrow: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.5,
    color: look.sunInk,
  },
  codeRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  code: {
    flexShrink: 1,
    fontFamily: font.display,
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: 2,
    color: look.navy,
  },
  copy: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  team: {
    marginTop: 14,
    minHeight: 68,
    borderRadius: 22,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  teamText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  error: {
    marginTop: 14,
  },
  tick: {
    marginTop: 16,
  },
  bottom: {
    position: 'absolute',
    left: 20,
    right: 20,
    alignItems: 'center',
    gap: 4,
  },
  stretch: {
    alignSelf: 'stretch',
  },
  newCode: {
    height: 48,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  newCodeText: {
    fontFamily: font.medium,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.muted,
  },
  pressed: {
    opacity: 0.6,
  },
});
