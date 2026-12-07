import { ReactNode, useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { colors, type } from '../../theme';
import { ChatFace } from './ChatFace';
import { isReduceMotion } from './chatMotion';

/**
 * The chat bubbles the project chat (screens/ChatScreen) and study groups
 * (screens/GroupChatScreen) share: one look for every thread.
 */

/** The face beside someone else's bubbles. */
export const BUBBLE_AVATAR = 32;

type FaceLike = { initials: string; bg: string; fg: string; avatarUrl?: string | null };

/** The 32px rounded-square face beside someone else's bubbles (board `.av`). */
export function BubbleFace({ member }: { member: FaceLike }) {
  return <ChatFace {...member} size={BUBBLE_AVATAR} radius={11} fontSize={11} />;
}

/** Fades and lifts a newly-arrived message into place. Existing history renders at rest, so scrolling never re-animates it. */
export function MessageEntry({ animate: wantsAnimate, onSettled, children }: { animate: boolean; onSettled: () => void; children: ReactNode }) {
  // Decided once, at mount: reduce motion means it simply appears.
  const animate = useRef(wantsAnimate && !isReduceMotion()).current;
  const progress = useRef(new Animated.Value(animate ? 0 : 1)).current;

  useEffect(() => {
    if (!animate) {
      if (wantsAnimate) onSettled();
      return;
    }
    Animated.timing(progress, { toValue: 1, duration: 240, useNativeDriver: true }).start(onSettled);
    // Mount-only on purpose: this animates a message's arrival, not every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View
      style={{
        opacity: progress,
        transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

/**
 * A stack of bubbles from one person reads as one block: the first bubble
 * keeps its round top, the tail corner (on the speaker's side, at the
 * bottom) stays tight, and every bubble after the first is tight on the
 * speaker's side all the way down.
 */
export function bubbleCorners(isOwn: boolean, first: boolean) {
  // Board classes .of/.om (yours) and .if/.im (theirs): 22 round, 8 tight.
  if (isOwn) {
    return first
      ? { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderBottomRightRadius: 8, borderBottomLeftRadius: 22 }
      : { borderTopLeftRadius: 22, borderTopRightRadius: 8, borderBottomRightRadius: 8, borderBottomLeftRadius: 22 };
  }
  return first
    ? { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderBottomRightRadius: 22, borderBottomLeftRadius: 8 }
    : { borderTopLeftRadius: 8, borderTopRightRadius: 22, borderBottomRightRadius: 22, borderBottomLeftRadius: 8 };
}

/** One message's text bubble: white for others, solid purple for yours. Shared by the list and the hold menu's lifted copy. */
export function TextBubble({ body, isOwn, first, lifted }: { body: string; isOwn: boolean; first: boolean; lifted?: boolean }) {
  const corners = bubbleCorners(isOwn, first);
  if (isOwn) {
    return (
      <View style={[b.bubble, b.own, corners, lifted && b.ownLifted]}>
        <Text style={[b.text, b.onInk]}>{body}</Text>
      </View>
    );
  }
  return (
    <View style={[b.bubble, b.other, corners, lifted && b.otherLifted]}>
      <Text style={[b.text, b.ink]}>{body}</Text>
    </View>
  );
}

/** The white bubble behind someone else's message, for cards that sit in the thread (tasks, files, sets). */
export const otherBubble = {
  backgroundColor: colors.surface,
  borderWidth: 0.5,
  borderColor: 'rgba(17,17,17,0.06)',
  shadowColor: '#1C1633',
  shadowOpacity: 0.06,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 6 },
} as const;

const b = StyleSheet.create({
  bubble: {
    maxWidth: 262,
    paddingHorizontal: 15,
    paddingVertical: 10,
  },
  // No elevation on bubbles: rows fade in, and Android draws a grey box
  // under a fading elevated view. iOS and web get the soft shadow.
  other: otherBubble,
  otherLifted: {
    shadowOpacity: 0.2,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 14 },
    elevation: 10,
  },
  own: {
    backgroundColor: colors.purple,
    shadowColor: '#5836D6',
    shadowOpacity: 0.2,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 8 },
  },
  ownLifted: {
    shadowOpacity: 0.32,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 14 },
    elevation: 10,
  },
  text: {
    fontFamily: type.caption.fontFamily,
    fontSize: 15,
    lineHeight: 21,
  },
  ink: {
    color: colors.ink,
  },
  onInk: {
    color: colors.onInk,
  },
});
