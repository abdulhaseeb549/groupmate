import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useReduceMotion } from '../home/homeMotion';
import { font } from './look';
import { colors, look } from '../../theme';

const EASE = Easing.bezier(0.2, 0.8, 0.3, 1);
const PAD = 4;
const GAP = 2;

/**
 * .a-seg: a #F1EFF5 track with 44-high options sharing the width evenly;
 * the picked one is a raised white pill that slides across.
 */
export function LookSegmented<T extends string>({
  options,
  value,
  onChange,
  label,
  role = 'radiogroup',
  style,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  /** Spoken name of the group. */
  label: string;
  /** "tablist" when the options switch views, "radiogroup" when they pick a value. */
  role?: 'radiogroup' | 'tablist';
  style?: StyleProp<ViewStyle>;
}) {
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const x = useRef(new Animated.Value(index)).current;

  useEffect(() => {
    Animated.timing(x, {
      toValue: index,
      duration: reduce ? 0 : 260,
      easing: EASE,
      useNativeDriver: true,
    }).start();
  }, [index, reduce, x]);

  const n = options.length;
  const item = width > 0 ? (width - PAD * 2 - GAP * (n - 1)) / n : 0;

  return (
    <View
      style={[styles.track, style]}
      accessibilityRole={role}
      accessibilityLabel={label}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {item > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              width: item,
              transform: [
                {
                  translateX: x.interpolate({
                    inputRange: [0, Math.max(1, n - 1)],
                    outputRange: [0, Math.max(1, n - 1) * (item + GAP)],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole={role === 'tablist' ? 'tab' : 'radio'}
            accessibilityState={{ selected: on, checked: role === 'tablist' ? undefined : on }}
            style={styles.option}
          >
            <Text style={[styles.text, on && styles.textOn]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: look.field,
    borderRadius: 24,
    padding: PAD,
    gap: GAP,
  },
  thumb: {
    position: 'absolute',
    top: PAD,
    left: PAD,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    boxShadow: '0 4px 10px rgba(28,22,51,0.1)',
  },
  option: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  text: {
    fontFamily: font.semiBold,
    fontSize: 14,
    lineHeight: 19,
    color: colors.muted,
  },
  textOn: {
    color: colors.ink,
  },
});
