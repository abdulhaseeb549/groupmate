import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { MiniRing } from './intro/parts';
import { LookButton, LookButton2, Sparkle } from './projects/LookButton';
import { LookSheet } from './projects/LookSheet';
import { card, font, ink } from './projects/look';
import { useNavigation } from '../state/NavigationProvider';
import { useProject } from '../state/ProjectRepository';
import { colors, look } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
};

/**
 * Board NSwitcher: picks which project the app is showing, and offers a way
 * to add another (a new brief, or a teammate's invite code).
 *
 * Exists because creating a project used to *replace* the one you had —
 * project_members could always hold many rows per user, but the client
 * read one and the brief commit deleted the rest. Now that creating is
 * additive, something has to choose between them.
 *
 * Only the open project's progress is loaded, so only its row carries the
 * ring; the others show a quiet folder in the same spot.
 */
export function ProjectSwitcher({ visible, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { project, projects, projectState, switchProject } = useProject();
  const { openNewProject, openJoinProject } = useNavigation();
  const percent = Math.round(projectState.taskProgress.pct * 100);

  function pick(projectId: string) {
    onClose();
    switchProject(projectId);
  }

  return (
    <LookSheet visible={visible} onClose={onClose} accessibilityLabel="Your projects">
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: Math.max(insets.bottom, 0) + 30 }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title} accessibilityRole="header">
          Your projects
        </Text>

        <View style={[card, styles.list]} accessibilityLabel="Projects">
          {projects.map((item, i) => {
            const active = item.id === project.id;
            const members = `${item.memberCount} ${item.memberCount === 1 ? 'member' : 'members'}`;
            const meta = [item.course, members].filter(Boolean).join(' · ') + (item.role === 'owner' ? '' : ' · joined');
            return (
              <Pressable
                key={item.id}
                onPress={() => pick(item.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${item.name}${active ? `, current project, ${percent} percent done` : ''}`}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                {i > 0 ? <View style={styles.divider} /> : null}
                {active ? (
                  <MiniRing size={46} width={6} pct={percent} labelSize={12} />
                ) : (
                  <View style={styles.folder}>
                    <Icon name="folder" size={20} color={look.periwinkle} strokeWidth={1.8} />
                  </View>
                )}
                <View style={styles.text}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {meta}
                  </Text>
                </View>
                {active ? (
                  <View style={styles.tick}>
                    <Icon name="tick" size={12} color="#FFFFFF" strokeWidth={3.2} />
                  </View>
                ) : (
                  <Icon name="chevronRight" size={16} color={ink.chevron} strokeWidth={2.2} />
                )}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.actions}>
          <LookButton2
            label="Join with a code"
            accessibilityLabel="Join a project with a teammate's invite code"
            onPress={() => {
              onClose();
              openJoinProject();
            }}
            style={styles.join}
          />
          <LookButton
            label="New project"
            accessibilityLabel="New project, read another brief"
            leading={<Sparkle size={18} />}
            onPress={() => {
              onClose();
              openNewProject();
            }}
            style={styles.flex}
          />
        </View>
      </ScrollView>
    </LookSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: {
    paddingHorizontal: 20,
  },
  title: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.7,
    color: colors.ink,
  },
  list: {
    marginTop: 16,
    overflow: 'hidden',
  },
  // .f-row
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingLeft: 12,
    paddingRight: 14,
    paddingVertical: 8,
  },
  divider: {
    position: 'absolute',
    left: 66,
    right: 14,
    top: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: look.hairline,
  },
  pressed: {
    backgroundColor: '#F7F5FB',
  },
  folder: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: look.lavender,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  name: {
    fontFamily: font.semiBold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  meta: {
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.muted,
  },
  tick: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: look.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  join: {
    flex: 1,
    paddingHorizontal: 0,
  },
});
