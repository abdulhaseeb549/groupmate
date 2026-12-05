import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { DialogButtons, DialogFrame, DialogTitle } from './settings/DialogFrame';
import { font } from './settings/parts';
import { useProject } from '../state/ProjectRepository';
import { colors, look } from '../theme';

type Props = {
  visible: boolean;
  onClose: () => void;
};

function parseIsoDate(iso: string): { year: string; month: string; day: string } {
  const [y, m, d] = iso.split('-');
  return { year: y, month: m, day: d };
}

/** True only for a real calendar date — catches e.g. day 31 in April rather than letting JS silently roll it into May. */
function isValidDate(year: string, month: string, day: string): boolean {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!y || !m || !d || year.length !== 4) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

function toIso(year: string, month: string, day: string): string {
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/**
 * Plain numeric fields rather than a calendar picker — no date-picker
 * dependency exists in this app yet, and the underlying storage format
 * (YYYY-MM-DD) is exactly what this collects, so there's no translation
 * layer to get wrong either. Day, month, year in the order people in India
 * write a date.
 */
export function DueDateModal({ visible, onClose }: Props) {
  const { project, updateDueDate } = useProject();
  const [year, setYear] = useState('');
  const [month, setMonth] = useState('');
  const [day, setDay] = useState('');

  useEffect(() => {
    if (!visible) return;
    const parsed = parseIsoDate(project.dueDate);
    setYear(parsed.year);
    setMonth(parsed.month);
    setDay(parsed.day);
  }, [visible, project.dueDate]);

  const valid = isValidDate(year, month, day);

  function save() {
    if (!valid) return;
    updateDueDate(toIso(year, month, day));
    onClose();
  }

  return (
    <DialogFrame visible={visible} onClose={onClose}>
      <DialogTitle>Change due date</DialogTitle>

      <View style={styles.dateRow}>
        <Field label="Day">
          <TextInput
            value={day}
            onChangeText={(v) => setDay(v.replace(/\D/g, '').slice(0, 2))}
            keyboardType="number-pad"
            maxLength={2}
            selectionColor={colors.purple}
            accessibilityLabel="Day"
            style={styles.input}
          />
        </Field>
        <Field label="Month">
          <TextInput
            value={month}
            onChangeText={(v) => setMonth(v.replace(/\D/g, '').slice(0, 2))}
            keyboardType="number-pad"
            maxLength={2}
            selectionColor={colors.purple}
            accessibilityLabel="Month"
            style={styles.input}
          />
        </Field>
        <Field label="Year" wide>
          <TextInput
            value={year}
            onChangeText={(v) => setYear(v.replace(/\D/g, '').slice(0, 4))}
            keyboardType="number-pad"
            maxLength={4}
            selectionColor={colors.purple}
            accessibilityLabel="Year"
            style={styles.input}
          />
        </Field>
      </View>

      {!valid && (year || month || day) ? <Text style={styles.errorText}>That's not a real date.</Text> : null}

      <DialogButtons cancelLabel="Cancel" confirmLabel="Save" onCancel={onClose} onConfirm={save} confirmDisabled={!valid} />
    </DialogFrame>
  );
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <View style={[styles.field, wide && styles.fieldWide]}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  dateRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  field: {
    flex: 1,
    gap: 6,
  },
  fieldWide: {
    flex: 1.4,
  },
  label: {
    fontFamily: font.semiBold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.muted,
    paddingLeft: 4,
  },
  // The soft field (#F1EFF5, radius 16) the new look uses for every input.
  input: {
    height: 52,
    borderRadius: 16,
    paddingHorizontal: 12,
    backgroundColor: look.field,
    color: colors.ink,
    fontFamily: font.medium,
    fontSize: 17,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  errorText: {
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.redText,
    marginTop: 2,
  },
});
