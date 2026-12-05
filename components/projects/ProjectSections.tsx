import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../Icon';
import { Member } from '../../data/member';
import { Requirement } from '../../data/requirements';
import { RequirementStatus } from '../../state/projectState';
import { colors, look } from '../../theme';
import { card, Face, font, Label } from './look';

const REQUIREMENT_STATUS: Record<RequirementStatus, { label: string; bg: string; fg: string }> = {
  not_started: { label: 'Not started', bg: 'rgba(21,21,26,0.05)', fg: colors.muted },
  in_progress: { label: 'In progress', bg: look.butter, fg: look.butterInk },
  met: { label: 'Met', bg: look.mintPale, fg: look.mintInk },
};

/** The brief's requirements, each with how far along it is. Tap one to rename it. */
export function RequirementsList({
  states,
  onEdit,
}: {
  states: { requirement: Requirement; status: RequirementStatus }[];
  onEdit: (requirement: Requirement) => void;
}) {
  if (states.length === 0) {
    return (
      <View style={[card, styles.empty]}>
        <Text style={styles.emptyText}>No requirements yet</Text>
      </View>
    );
  }
  return (
    <View style={[card, styles.list]}>
      {states.map((state, i) => {
        const s = REQUIREMENT_STATUS[state.status];
        return (
          <Pressable
            key={state.requirement.id}
            onPress={() => onEdit(state.requirement)}
            accessibilityRole="button"
            accessibilityLabel={`${state.requirement.label}, ${s.label}, edit`}
            style={({ pressed }) => [styles.reqRow, pressed && styles.rowPressed]}
          >
            {i > 0 ? <View style={[styles.divider, styles.dividerReq]} /> : null}
            <Text style={styles.reqLabel} numberOfLines={2}>
              {state.requirement.label}
            </Text>
            <View style={[styles.chip, { backgroundColor: s.bg }]}>
              {state.status === 'met' ? <Icon name="tick" size={11} color={s.fg} strokeWidth={3.2} /> : null}
              <Text style={[styles.chipText, { color: s.fg }]}>{s.label}</Text>
            </View>
            <Icon name="edit" size={14} color={colors.faint} strokeWidth={1.8} />
          </Pressable>
        );
      })}
    </View>
  );
}

export type WorkloadEntry = { member: Member; done: number; total: number };

/** Each teammate's share: tasks done of tasks held, a bar, and a nudge for anyone but you. */
export function WorkloadList({
  workload,
  currentUserId,
  nudgedIds,
  onNudge,
  onEditHours,
}: {
  workload: WorkloadEntry[];
  currentUserId?: string;
  nudgedIds: Set<string>;
  onNudge: (memberId: string) => void;
  onEditHours: () => void;
}) {
  return (
    <>
      <Label
        right={
          <Pressable
            onPress={onEditHours}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Edit hours per day"
            style={({ pressed }) => pressed && styles.linkPressed}
          >
            <Text style={styles.link}>Edit hours</Text>
          </Pressable>
        }
      >
        Team
      </Label>
      <View style={[card, styles.list]}>
        {workload.map((w, i) => {
          const pct = w.total > 0 ? w.done / w.total : 0;
          const nudged = nudgedIds.has(w.member.id);
          return (
            <View key={w.member.id} style={styles.wRow}>
              {i > 0 ? <View style={[styles.divider, styles.dividerW]} /> : null}
              <View style={styles.wHead}>
                <Face initials={w.member.initials} bg={w.member.bg} fg={w.member.fg} size={28} />
                <Text style={styles.wName} numberOfLines={1}>
                  {w.member.name}
                </Text>
                <Text style={styles.wCount}>
                  {w.done}/{w.total}
                </Text>
                {w.member.id !== currentUserId ? (
                  <Pressable
                    onPress={() => onNudge(w.member.id)}
                    disabled={nudged}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={nudged ? `Nudged ${w.member.name}` : `Nudge ${w.member.name}`}
                    style={({ pressed }) => [styles.nudge, nudged && styles.nudgeSent, pressed && !nudged && styles.nudgePressed]}
                  >
                    <Icon
                      name={nudged ? 'tick' : 'bell'}
                      size={12}
                      color={nudged ? colors.mintText : colors.purple}
                      strokeWidth={2.2}
                    />
                    <Text style={[styles.nudgeText, nudged && styles.nudgeTextSent]}>{nudged ? 'Nudged' : 'Nudge'}</Text>
                  </Pressable>
                ) : null}
              </View>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${Math.round(pct * 100)}%` }]} />
              </View>
            </View>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  list: {
    overflow: 'hidden',
  },
  rowPressed: {
    backgroundColor: '#F7F5FB',
  },
  divider: {
    position: 'absolute',
    right: 14,
    top: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: look.hairline,
  },
  dividerReq: {
    left: 16,
  },
  dividerW: {
    left: 54,
  },
  reqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 60,
    paddingVertical: 10,
    paddingLeft: 16,
    paddingRight: 14,
  },
  reqLabel: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  // .a-chip
  chip: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  chipText: {
    fontFamily: font.semiBold,
    fontSize: 12,
    lineHeight: 16,
  },
  link: {
    fontFamily: font.semiBold,
    fontSize: 13.5,
    lineHeight: 18,
    color: colors.purple,
  },
  linkPressed: {
    opacity: 0.6,
  },
  wRow: {
    paddingVertical: 12,
    paddingLeft: 14,
    paddingRight: 14,
    gap: 8,
  },
  wHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 30,
  },
  wName: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  wCount: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  nudge: {
    height: 30,
    paddingHorizontal: 11,
    borderRadius: 15,
    backgroundColor: '#F0ECFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  nudgeSent: {
    backgroundColor: look.mintPale,
  },
  nudgePressed: {
    transform: [{ scale: 0.97 }],
  },
  nudgeText: {
    fontFamily: font.semiBold,
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.purple,
  },
  nudgeTextSent: {
    color: colors.mintText,
  },
  // .a-ubar: lines up with the name, not the face.
  bar: {
    marginLeft: 40,
    height: 8,
    borderRadius: 4,
    backgroundColor: look.field,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: look.periwinkle,
  },
  empty: {
    paddingVertical: 18,
    paddingHorizontal: 20,
  },
  emptyText: {
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.muted,
  },
});
