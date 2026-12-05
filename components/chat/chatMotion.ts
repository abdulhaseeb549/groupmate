import { AccessibilityInfo } from 'react-native';

/**
 * The phone's "reduce motion" setting, known synchronously. A message row
 * decides at mount whether to slide in, before an async hook could answer,
 * so the last known value is kept here for the whole app session.
 */
let reduceMotion = false;

AccessibilityInfo.isReduceMotionEnabled()
  .then((on) => {
    reduceMotion = on;
  })
  .catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => {
  reduceMotion = on;
});

export function isReduceMotion(): boolean {
  return reduceMotion;
}
