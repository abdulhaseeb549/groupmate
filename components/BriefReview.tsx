import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { Rise, Sparkle } from './intro/motion';
import {
  ActionButton,
  BlockLabel,
  BottomFade,
  CircleButton,
  ErrorNote,
  font,
  SoftButton,
  startCard,
  startType,
} from './start/parts';
import { ExtractedProjectData } from '../state/briefParsing';
import { colors, look } from '../theme';
import { contentIcon } from '../utils/contentIcon';
import { formatDueDate } from '../utils/dates';

type Props = {
  extracted: ExtractedProjectData;
  today: Date;
  error: string | null;
  committing: boolean;
  onStartOver: () => void;
  onBuildPlan: () => void;
  /** Label for the confirm action — the wording differs between creating a first project and adding another. */
  buildLabel?: string;
  /**
   * The parent docks <BriefReviewActions> over the bottom of the screen itself
   * (board NBrief: the two buttons pinned 26 off the bottom). Off by default,
   * so a parent that only renders <BriefReview> still gets its buttons inline.
   */
  hideActions?: boolean;
  /** The top-left back button. Left out when the parent draws its own. */
  onBack?: () => void;
  backLabel?: string;
};

/**
 * Board NBrief: what the AI found in a brief, shown for review before
 * anything is written. Lives here rather than inside either screen that uses
 * it: both NewProjectScreen and OnboardingScreen render it, and
 * OnboardingScreen importing it from NewProjectScreen would close an import
 * cycle back through ProjectRepository — harmless in the dev bundler, the
 * kind of thing that silently breaks a release build.
 */
export function BriefReview({
  extracted,
  today,
  error,
  committing,
  onStartOver,
  onBuildPlan,
  buildLabel,
  hideActions = false,
  onBack,
  backLabel = 'Back',
}: Props) {
  const reqCount = extracted.requirements.length;
  const taskCount = extracted.tasks.length;
  const hours = Math.round(extracted.tasks.reduce((sum, t) => sum + (Number(t.effortHours) || 0), 0));

  return (
    <View>
      {/* .a-topb: back, the "Found in your brief" note in the middle, an equal gap on the right. */}
      <View style={styles.topBar}>
        {onBack ? (
          <CircleButton icon="back" label={backLabel} onPress={onBack} disabled={committing} />
        ) : (
          <View style={styles.topSlot} />
        )}
        <View style={styles.found}>
          <Sparkle size={16} fill={look.sun} />
          <Text style={styles.foundText}>Found in your brief</Text>
        </View>
        <View style={styles.topSlot} />
      </View>

      <Rise>
        <Text style={[startType.h1, styles.title]} numberOfLines={3} accessibilityRole="header">
          {extracted.projectName}
        </Text>
        <Text style={[startType.sub, styles.sub]}>
          {extracted.course} · due {formatDueDate(extracted.dueDate, today)}
          {extracted.dueDateMissing ? ' (not in the brief, change it any time)' : ''}
        </Text>
      </Rise>

      {/* .a-stats: three tinted tiles, the big number in Cabinet Grotesk. */}
      <Rise delay={80} style={styles.stats}>
        <Stat
          value={String(reqCount)}
          label={reqCount === 1 ? 'requirement' : 'requirements'}
          bg={look.lavender}
          ink={look.lavenderInk}
        />
        <Stat value={String(taskCount)} label={taskCount === 1 ? 'task' : 'tasks'} bg={look.butter} ink={look.butterInk} />
        <Stat value={`${hours}h`} label="of work" bg={look.mintPale} ink={look.mintInk} />
      </Rise>

      <Rise delay={140}>
        <BlockLabel>Requirements</BlockLabel>
        <View style={styles.chips}>
          {extracted.requirements.map((r, i) => (
            <View key={r.label + i} style={styles.chip}>
              <Text style={styles.chipText}>{r.label}</Text>
            </View>
          ))}
        </View>

        {/* The board's "Who does what" needs people; a fresh brief has none yet, so its tasks are listed instead. */}
        <BlockLabel note="Nobody yet">Tasks</BlockLabel>
        <View style={[startCard, styles.list]}>
          {extracted.tasks.map((t, i) => (
            <TaskRow key={i} first={i === 0} title={t.title} hours={t.effortHours} />
          ))}
        </View>

        {error ? <ErrorNote style={styles.error}>{error}</ErrorNote> : null}
      </Rise>

      {hideActions ? null : (
        <View style={styles.inlineActions}>
          <BriefReviewActions
            committing={committing}
            onStartOver={onStartOver}
            onBuildPlan={onBuildPlan}
            buildLabel={buildLabel}
          />
        </View>
      )}
    </View>
  );
}

/** .a-stat: 84 high, 22 round, the number 30/800 at the top and its word under it. */
function Stat({ value, label, bg, ink }: { value: string; label: string; bg: string; ink: string }) {
  return (
    <View style={[styles.stat, { backgroundColor: bg }]} accessible accessibilityLabel={`${value} ${label}`}>
      <Text style={[styles.statValue, { color: ink }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

/** .f-row: a 40 round tile, the task, and its hours at the right; hairlines start under the text. */
function TaskRow({ first, title, hours }: { first: boolean; title: string; hours: number }) {
  const h = Number(hours) || 0;
  return (
    <View style={styles.row}>
      {first ? null : <View style={styles.sep} />}
      <View style={styles.rowTile}>
        <Icon name={contentIcon(title)} size={17} color={colors.muted} strokeWidth={1.8} />
      </View>
      <Text style={styles.rowTitle} numberOfLines={2}>
        {title}
      </Text>
      {h > 0 ? <Text style={styles.rowMeta}>{`${Math.round(h * 10) / 10}h`}</Text> : null}
    </View>
  );
}

/** "Start over" + "Build my plan" (.a-btn2 + .a-btn). Inline by default; `docked` pins them 26 off the bottom. */
export function BriefReviewActions({
  committing,
  onStartOver,
  onBuildPlan,
  buildLabel = 'Build my plan',
  docked = false,
  bottom = 26,
}: {
  committing: boolean;
  onStartOver: () => void;
  onBuildPlan: () => void;
  buildLabel?: string;
  docked?: boolean;
  /** Docked only: distance from the screen bottom (26 + the home-indicator inset). */
  bottom?: number;
}) {
  // Older callers pass labels ending in an arrow; the boards have none.
  const label = buildLabel.replace(/\s*→\s*$/, '');
  const buttons = (
    <>
      <SoftButton
        label="Start over"
        onPress={() => {
          if (!committing) onStartOver();
        }}
        disabled={committing}
      />
      <ActionButton
        label={committing ? 'Building your plan…' : label}
        onPress={onBuildPlan}
        loading={committing}
        style={styles.flex}
      />
    </>
  );
  if (!docked) return <View style={styles.actions}>{buttons}</View>;
  return (
    <>
      <BottomFade height={bottom + 100} />
      <Rise delay={200} style={[styles.actions, styles.dock, { bottom }]}>
        {buttons}
      </Rise>
    </>
  );
}

/**
 * The whole NBrief page: the review scrolling under its two docked buttons.
 * NewProjectScreen and the first-project flow both show it.
 */
export function BriefReviewPage({ onBack, ...props }: Omit<Props, 'hideActions' | 'onBack'> & { onBack: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.page}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[
          styles.pageContent,
          { paddingTop: Math.max(insets.top, 20) + 20, paddingBottom: 26 + 56 + 40 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <BriefReview {...props} onBack={onBack} hideActions />
      </ScrollView>
      <BriefReviewActions
        docked
        bottom={26 + insets.bottom}
        committing={props.committing}
        onStartOver={props.onStartOver}
        onBuildPlan={props.onBuildPlan}
        buildLabel={props.buildLabel}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  pageContent: {
    paddingHorizontal: 20,
  },
  topBar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topSlot: {
    width: 44,
  },
  found: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  foundText: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 17,
    color: colors.muted,
  },
  title: {
    marginTop: 12,
  },
  sub: {
    marginTop: 4,
  },
  stats: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  stat: {
    flex: 1,
    height: 84,
    borderRadius: 22,
    paddingVertical: 12,
    paddingHorizontal: 13,
    justifyContent: 'space-between',
  },
  statValue: {
    fontFamily: font.semiBold,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  statLabel: {
    fontFamily: font.medium,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.ink,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  // .a-chip at 32 high; long labels wrap onto a second line instead of running off.
  chip: {
    minHeight: 32,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 7,
    justifyContent: 'center',
    backgroundColor: look.lavender,
    maxWidth: '100%',
  },
  chipText: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    color: look.lavenderInk,
  },
  list: {
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 14,
  },
  // .f-row + .f-row::before: from 66 in to 14 short of the right edge.
  sep: {
    position: 'absolute',
    left: 66,
    right: 14,
    top: 0,
    height: 0.5,
    backgroundColor: look.hairline,
  },
  rowTile: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: look.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  rowMeta: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors.ink,
  },
  error: {
    marginTop: 14,
  },
  inlineActions: {
    marginTop: 22,
  },
  flex: {
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  dock: {
    position: 'absolute',
    left: 20,
    right: 20,
  },
});
