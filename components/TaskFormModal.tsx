import { ReactNode, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { KeyboardAvoider } from './KeyboardAvoider';
import { LookButton } from './projects/LookButton';
import { LookSegmented } from './projects/LookSegmented';
import { LookSheet } from './projects/LookSheet';
import { ErrorNote, Face, font, Label, NobodyFace, SoftCircle } from './projects/look';
import { Priority, Task } from '../data/tasks';
import { useProject } from '../state/ProjectRepository';
import { colors, look } from '../theme';

type Props = {
  visible: boolean;
  /** Present to edit that task; absent to create a new one. */
  task?: Task | null;
  /** Only used when creating — who the new task should start assigned to. Null/absent means Unclaimed. */
  defaultAssignee?: string | null;
  onClose: () => void;
};

const PRIORITIES: Priority[] = ['high', 'medium', 'low'];
const PRIORITY_LABEL: Record<Priority, string> = { high: 'High', medium: 'Medium', low: 'Low' };
const STEP = 0.5;
const MIN_HOURS = 0.5;
const MAX_HOURS = 40;

function formatHours(n: number): string {
  return `${Number(n.toFixed(1))}h`;
}

/**
 * New / edit task (board NTaskForm): a sheet over the project. The
 * hand-correctable fields only — title, who (new tasks only), priority,
 * effort, due, section, and what it counts toward. AI help, status and
 * reassignment live on the task page.
 */
export function TaskFormModal({ visible, task, defaultAssignee, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { members, requirements, taskRequirements, addTask, updateTask } = useProject();
  const isEdit = Boolean(task);

  const [title, setTitle] = useState('');
  const [sectionRef, setSectionRef] = useState('');
  const [assigneeId, setAssigneeId] = useState<string | null>(defaultAssignee ?? null);
  const [priority, setPriority] = useState<Priority>('medium');
  const [effortHours, setEffortHours] = useState(2);
  const [dueLabel, setDueLabel] = useState('');
  const [requirementIds, setRequirementIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Re-seed the form whenever a different task opens (or the sheet re-opens for a new one).
  useEffect(() => {
    if (!visible) return;
    setError(null);
    setSaving(false);
    if (task) {
      setTitle(task.title);
      setSectionRef(task.sectionRef);
      setAssigneeId(task.assigneeId);
      setPriority(task.priority);
      setEffortHours(task.effortHours ?? 2);
      setDueLabel(task.dueLabel ?? '');
      setRequirementIds(taskRequirements.filter((tr) => tr.taskId === task.id).map((tr) => tr.requirementId));
    } else {
      setTitle('');
      setSectionRef('');
      setAssigneeId(defaultAssignee ?? null);
      setPriority('medium');
      setEffortHours(2);
      setDueLabel('');
      setRequirementIds([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, task?.id]);

  function toggleRequirement(id: string) {
    setRequirementIds((prev) => (prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]));
  }

  const canSave = title.trim().length > 0;

  async function save() {
    if (!canSave || saving) return;
    setSaving(true);
    setError(null);
    const fields = {
      title: title.trim(),
      sectionRef: sectionRef.trim(),
      priority,
      effortHours,
      dueLabel: dueLabel.trim() || undefined,
      requirementIds,
    };
    const result = task ? await updateTask(task.id, fields) : await addTask({ ...fields, assigneeId });
    setSaving(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onClose();
  }

  // Five fit across as on the board; past that the row scrolls.
  const spread = members.length + 1 >= 5;

  return (
    <LookSheet visible={visible} onClose={onClose} accessibilityLabel={isEdit ? 'Edit task' : 'New task'}>
      <KeyboardAvoider style={styles.shrink}>
        <ScrollView
          contentContainerStyle={[styles.body, { paddingBottom: Math.max(insets.bottom, 0) + 30 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text style={styles.h1} accessibilityRole="header">
              {isEdit ? 'Edit task' : 'New task'}
            </Text>
            <SoftCircle label="Close" onPress={onClose}>
              <Icon name="close" size={18} color={colors.ink} strokeWidth={2.2} />
            </SoftCircle>
          </View>

          <TitleField value={title} onChangeText={setTitle} autoFocus={!isEdit} />

          {!isEdit ? (
            <>
              <Label style={styles.lab}>Who</Label>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[styles.picks, spread ? styles.picksSpread : styles.picksPacked]}
                accessibilityRole="radiogroup"
                accessibilityLabel="Assigned to"
              >
                <Pick
                  label="Nobody"
                  selected={assigneeId === null}
                  onPress={() => setAssigneeId(null)}
                  face={<NobodyFace size={44} selected={assigneeId === null} />}
                />
                {members.map((member) => {
                  const on = member.id === assigneeId;
                  return (
                    <Pick
                      key={member.id}
                      label={member.name.split(' ')[0]}
                      selected={on}
                      onPress={() => setAssigneeId(member.id)}
                      face={
                        <Face
                          initials={member.initials}
                          bg={member.bg}
                          fg={member.fg}
                          size={44}
                          style={on ? styles.faceOn : undefined}
                        />
                      }
                    />
                  );
                })}
              </ScrollView>
            </>
          ) : null}

          <Label style={styles.lab}>Priority</Label>
          <LookSegmented<Priority>
            label="Priority"
            value={priority}
            onChange={setPriority}
            options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))}
          />

          <View style={styles.smallFields}>
            <View style={[styles.sf, styles.sfEffort]}>
              <Text style={styles.sfLabel}>Effort</Text>
              <View style={styles.stepRow}>
                <Text style={styles.sfValue} accessibilityLabel={`Effort ${formatHours(effortHours)}`}>
                  {formatHours(effortHours)}
                </Text>
                <View style={styles.steps}>
                  <StepButton
                    icon="minus"
                    label="Less effort"
                    disabled={effortHours <= MIN_HOURS}
                    onPress={() => setEffortHours((h) => Math.max(MIN_HOURS, h - STEP))}
                  />
                  <StepButton
                    icon="plus"
                    label="More effort"
                    disabled={effortHours >= MAX_HOURS}
                    onPress={() => setEffortHours((h) => Math.min(MAX_HOURS, h + STEP))}
                  />
                </View>
              </View>
            </View>
            <SmallField label="Due" value={dueLabel} onChangeText={setDueLabel} placeholder="e.g. Thu" />
            <SmallField label="Section" value={sectionRef} onChangeText={setSectionRef} placeholder="e.g. §3.2" />
          </View>

          {requirements.length > 0 ? (
            <>
              <Label style={styles.lab}>Counts toward</Label>
              <View style={styles.chips}>
                {requirements.map((r) => {
                  const active = requirementIds.includes(r.id);
                  return (
                    <Pressable
                      key={r.id}
                      onPress={() => toggleRequirement(r.id)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: active }}
                      accessibilityLabel={r.label}
                      style={({ pressed }) => [styles.chip, active && styles.chipOn, pressed && styles.chipPressed]}
                    >
                      {active ? <Icon name="tick" size={13} color={look.lavenderInk} strokeWidth={3} /> : null}
                      <Text style={[styles.chipText, active && styles.chipTextOn]} numberOfLines={1}>
                        {r.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}

          {error ? <ErrorNote text={error} style={styles.error} /> : null}

          <LookButton
            label={isEdit ? 'Save changes' : 'Create task'}
            onPress={save}
            disabled={!canSave}
            loading={saving}
            style={styles.save}
          />
        </ScrollView>
      </KeyboardAvoider>
    </LookSheet>
  );
}

/** .e-f: the 60-high filled title field that turns white with a purple ring on focus. */
function TitleField(props: TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.ef, focused && styles.efFocus]}>
      <TextInput
        {...props}
        placeholder="What needs to get done?"
        placeholderTextColor={look.soft}
        accessibilityLabel="Title"
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={styles.efInput}
      />
    </View>
  );
}

/** .n-sf: a small filled box with its label on top and the value under it. */
function SmallField({ label, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.sf, focused && styles.sfFocus]}>
      <Text style={styles.sfLabel}>{label}</Text>
      <TextInput
        {...props}
        placeholderTextColor={look.soft}
        accessibilityLabel={label}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.sfValue, styles.sfInput]}
      />
    </View>
  );
}

function StepButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: 'minus' | 'plus';
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 12, bottom: 10, left: 3, right: 3 }}
      style={({ pressed }) => [styles.step, (pressed || disabled) && styles.stepDim]}
    >
      <Icon name={icon} size={12} color={colors.ink} strokeWidth={2.4} />
    </Pressable>
  );
}

function Pick({ label, selected, onPress, face }: { label: string; selected: boolean; onPress: () => void; face: ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.pick, pressed && styles.pickPressed]}
    >
      {face}
      <Text style={[styles.pickLabel, selected && styles.pickLabelOn]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  body: { paddingHorizontal: 20 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  h1: {
    flex: 1,
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.7,
    color: colors.ink,
  },
  // .e-f
  ef: {
    marginTop: 14,
    height: 60,
    borderRadius: 20,
    backgroundColor: look.field,
    paddingLeft: 16,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  efFocus: {
    backgroundColor: colors.surface,
    boxShadow: `0 0 0 2px ${colors.purple}, 0 10px 22px rgba(108,76,232,0.14)`,
  },
  efInput: {
    flex: 1,
    height: '100%',
    fontFamily: font.medium,
    fontSize: 16,
    color: colors.ink,
    padding: 0,
  },
  lab: {
    marginTop: 16,
  },
  picks: {
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  picksSpread: {
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: 12,
  },
  picksPacked: {
    gap: 18,
  },
  pick: {
    alignItems: 'center',
    gap: 5,
    minWidth: 50,
  },
  pickPressed: {
    opacity: 0.6,
  },
  faceOn: {
    boxShadow: `0 0 0 2.5px ${look.navy}`,
  },
  pickLabel: {
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
  },
  pickLabelOn: {
    fontFamily: font.semiBold,
    color: colors.ink,
  },
  smallFields: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  // .n-sf
  sf: {
    flex: 1,
    height: 60,
    borderRadius: 18,
    backgroundColor: look.field,
    paddingVertical: 9,
    paddingHorizontal: 14,
    justifyContent: 'space-between',
  },
  sfEffort: {
    paddingRight: 8,
  },
  sfFocus: {
    backgroundColor: colors.surface,
    boxShadow: `0 0 0 2px ${colors.purple}`,
  },
  sfLabel: {
    fontFamily: font.semiBold,
    fontSize: 11.5,
    lineHeight: 15,
    color: look.soft,
  },
  sfValue: {
    fontFamily: font.semiBold,
    fontSize: 15.5,
    lineHeight: 20,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  sfInput: {
    padding: 0,
    height: 20,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  steps: {
    flexDirection: 'row',
    gap: 4,
  },
  step: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDim: {
    opacity: 0.45,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  // .a-pk
  chip: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: look.field,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
  },
  chipOn: {
    backgroundColor: look.lavender,
  },
  chipPressed: {
    transform: [{ scale: 0.97 }],
  },
  chipText: {
    flexShrink: 1,
    fontFamily: font.semiBold,
    fontSize: 14,
    lineHeight: 19,
    color: colors.muted,
  },
  chipTextOn: {
    color: look.lavenderInk,
  },
  error: {
    marginTop: 14,
  },
  save: {
    marginTop: 18,
  },
});
