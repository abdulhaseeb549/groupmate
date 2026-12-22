import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { emitMessagePush, pushConversationKey } from '../state/chatSignals';
import { useNavigation } from '../state/NavigationProvider';
import { configureNotificationHandler, registerForPushNotificationsAsync, savePushToken } from '../state/pushNotifications';
import { useOptionalProject, useProjectLoader } from '../state/ProjectRepository';
import { useIncomingSetLinks } from '../utils/setLink';
import { useIncomingGroupLinks } from '../state/groups';
import { useFirstDay } from '../state/firstStart';
import { OpenedPdfHost } from './OpenedPdfHost';

type NotificationData = {
  kind?: 'message' | 'task_assigned' | 'nudge' | 'class_set' | 'group_message';
  projectId?: string;
  conversationOtherUserId?: string | null;
  /** class_set: the set a classmate shared (migration 0042). */
  quizId?: string;
  /** group_message: the study group it was said in (migration 0043). */
  groupId?: string;
};

/**
 * Renders only the "Open with" PDF reader (OpenedPdfHost). Registers this device for push once signed in, and
 * routes a tapped notification to the right place — a message opens its
 * conversation through the same goToChat() "Share to chat" already uses;
 * a task push just switches to Projects, since there's no existing global
 * "open this exact task" primitive to hook into (see the push-
 * notifications plan for why that's an accepted v1 gap, not an oversight).
 */
export function PushNotificationRegistrar({ userId }: { userId: string }) {
  const { goToChat, setActiveTab, openPack } = useNavigation();
  // Mounted with or without a group project (a study-only student still
  // gets the morning summary push), so the project is optional here.
  const currentProjectId = useOptionalProject()?.project.id ?? null;
  const { switchProject } = useProjectLoader();
  // The phone's "Allow notifications?" waits until a new student's first day is over:
  // it would be the first thing they see on Today.
  const firstDay = useFirstDay(userId) !== null;

  useEffect(() => {
    configureNotificationHandler();
    if (firstDay) return;
    let cancelled = false;
    registerForPushNotificationsAsync().then((token) => {
      if (!cancelled && token) void savePushToken(token);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, firstDay]);

  // A message push received while the app is open is also a cue that the
  // thread has something new: the push can beat the Realtime insert, or the
  // socket can be down after a resume. The chat hub (state/chatRealtime.ts)
  // turns this into a refetch of that conversation.
  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      const data = notification.request.content.data as NotificationData | undefined;
      if (data?.kind !== 'message' || !data.projectId) return;
      emitMessagePush({ projectId: data.projectId, conversationKey: pushConversationKey(data.conversationOtherUserId) });
    });
    return () => subscription.remove();
  }, []);

  // groupmate://set/CODE: a set a friend sent on WhatsApp opens on its own page.
  useIncomingSetLinks((quizId) => {
    setActiveTab('study');
    openPack({ name: 'sharedSet', quizId });
  });

  // groupmate://group/CODE: a friend's invite opens Groups with the group to join.
  useIncomingGroupLinks((code) => {
    setActiveTab('study');
    openPack({ name: 'groups', join: code });
  });

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as NotificationData;
      // A message in one of your study groups: its chat.
      if (data.kind === 'group_message' && typeof data.groupId === 'string') {
        setActiveTab('study');
        openPack({ name: 'group', groupId: data.groupId });
        return;
      }
      // A classmate shared a set with your class: straight to it.
      if (data.kind === 'class_set' && typeof data.quizId === 'string') {
        setActiveTab('study');
        openPack({ name: 'sharedSet', quizId: data.quizId });
        return;
      }
      if (!data.projectId) return;
      // Only switch if it's actually a different project — switchProject
      // refetches everything, which would flash a loading screen for the
      // common case of a push arriving for the project already open.
      if (data.projectId !== currentProjectId) switchProject(data.projectId);

      if (data.kind === 'message') {
        goToChat(data.conversationOtherUserId ? { type: 'dm', otherUserId: data.conversationOtherUserId } : { type: 'group' });
      } else if (data.kind === 'task_assigned' || data.kind === 'nudge') {
        setActiveTab('projects');
      }
    });
    return () => subscription.remove();
  }, [currentProjectId, switchProject, goToChat, setActiveTab, openPack]);

  // A PDF opened with CapBuddy from another app ("Open with"): its own reader, over everything.
  return <OpenedPdfHost />;
}
