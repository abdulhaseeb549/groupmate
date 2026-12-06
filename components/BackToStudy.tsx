import { useCallback } from 'react';
import { CircleButton, Glyph } from './agent/parts';
import { useNavigation } from '../state/NavigationProvider';
import { useHardwareBackHandler } from '../utils/hardwareBack';

/**
 * Projects and Chat are pages under Study (Study → Group work): this is their
 * top-left back button, the app's usual 44 white circle with a chevron. It
 * goes to Study, and so does Android's back while nothing is open over the
 * page (an Ask, pack or calendar screen handles its own back first).
 */
export function BackToStudy() {
  const { setActiveTab, agentRoutes, packRoute, calendarPage } = useNavigation();
  // Stable, so the back handler isn't re-registered (and moved on top of the stack) every render.
  const back = useCallback(() => setActiveTab('study'), [setActiveTab]);
  const overlayOpen = agentRoutes.length > 0 || packRoute !== null || calendarPage !== null;
  useHardwareBackHandler(back, !overlayOpen);

  return (
    <CircleButton label="Back to Study" onPress={back}>
      <Glyph name="back" size={20} strokeWidth={2.2} />
    </CircleButton>
  );
}
