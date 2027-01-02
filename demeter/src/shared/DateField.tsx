import { createElement, useState, type CSSProperties } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { expiryDateFromParts, expiryDateParts, formatExpiryDate, localDate, type ExpiryDateParts } from '../domain/expiry';
import { validDateOnly } from '../domain/planning';
import { Choice, planningStyles } from './planningUi';
import { colors, field, fonts, layout, radius, space } from './theme';
import { Icon } from './icons';
import { uiCopy } from './uiCopy';
import { uxCopy } from './copy/ux';

const c = uiCopy.expiry;
const d = uxCopy.date;

const webInput: CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  minWidth: 0,
  margin: 0,
  padding: 0,
  border: 0,
  opacity: 0,
  fontSize: 16,
  cursor: 'pointer',
  appearance: 'none',
  WebkitAppearance: 'none',
};

function daysInMonth(month: string, year: string) {
  if (!month) return 31;
  return new Date(Date.UTC(Number(year) || 2024, Number(month), 0)).getUTCDate();
}

/** Selector de fecha sin teclado. Recibe y entrega YYYY-MM-DD. */
export function DateField({
  label,
  accessibilityLabel,
  value,
  onChange,
  error,
  partLabel,
}: {
  label: string;
  accessibilityLabel?: string;
  value: string;
  onChange: (date: string) => void;
  error?: string | null;
  partLabel?: (part: string) => string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState<ExpiryDateParts | null>(null);
  const valid = validDateOnly(value) ? value : '';
  const aria = accessibilityLabel || label;
  const shown = valid ? formatExpiryDate(valid) : d.pick;
  const face = (
    <>
      <Icon name="calendar" size={20} color={colors.plan} />
      <Text style={[s.value, !valid && { color: colors.placeholder }]}>{shown}</Text>
    </>
  );

  let control;
  if (Platform.OS === 'web') {
    // El control nativo cubre todo el campo: un toque en cualquier punto abre el calendario del sistema.
    control = (
      <View style={[s.field, error ? s.invalid : null, focused && { outlineColor: colors.plan, outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2 }]}>
        <View style={s.face} aria-hidden>{face}</View>
        {createElement('input', {
          type: 'date',
          'aria-label': aria,
          'aria-invalid': !!error,
          value: valid,
          min: '1900-01-01',
          max: '2199-12-31',
          onChange: (e: { target: { value: string } }) => onChange(e.target.value),
          onClick: (e: { currentTarget: HTMLInputElement }) => {
            // En pantallas táctiles el toque ya abre el selector del sistema.
            if (window.matchMedia?.('(pointer: coarse)').matches) return;
            try {
              e.currentTarget.showPicker?.();
            } catch {
              /* El navegador abre su propio selector. */
            }
          },
          onFocus: () => setFocused(true),
          onBlur: () => setFocused(false),
          style: webInput,
        })}
      </View>
    );
  } else {
    const parts = draft ?? expiryDateParts(valid);
    const currentYear = Number(localDate().slice(0, 4));
    const years = Array.from({ length: 26 }, (_, i) => String(currentYear - 5 + i));
    if (parts[2] && !years.includes(parts[2])) {
      years.push(parts[2]);
      years.sort();
    }
    const labels = [c.day, c.month, c.year];
    const name = (i: number) => (partLabel ? partLabel(labels[i]) : d.part(labels[i], aria));
    const options = [
      Array.from({ length: daysInMonth(parts[1], parts[2]) }, (_, i) => {
        const v = String(i + 1).padStart(2, '0');
        return { value: v, label: v };
      }),
      c.months.map((m, i) => ({ value: String(i + 1).padStart(2, '0'), label: m })),
      years.map((v) => ({ value: v, label: v })),
    ];
    const select = (i: number, next: string) => {
      const updated = [...parts] as ExpiryDateParts;
      updated[i] = next;
      const last = daysInMonth(updated[1], updated[2]);
      if (Number(updated[0]) > last) updated[0] = String(last);
      const missing = updated.findIndex((p) => !p);
      setOpen(missing >= 0 ? missing : null);
      if (missing >= 0) {
        setDraft(updated);
        return;
      }
      setDraft(null);
      onChange(expiryDateFromParts(updated));
    };
    control = (
      <>
        <View style={s.parts}>
          {labels.map((text, i) => {
            const selected = options[i].find((o) => o.value === parts[i]);
            return (
              <View key={text} style={{ flex: i === 0 ? 0.85 : 1.1, minWidth: 0, gap: space.xs }}>
                <Text style={planningStyles.muted}>{text}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${name(i)}: ${selected?.label || c.selectDate}`}
                  accessibilityState={{ expanded: open === i }}
                  onPress={() => {
                    Keyboard.dismiss();
                    setOpen(open === i ? null : i);
                  }}
                  style={[s.field, s.part, open === i && { borderColor: colors.plan }]}
                >
                  <Text style={planningStyles.body} numberOfLines={1}>{selected?.label || '—'}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
        {open !== null ? (
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={s.options}>
            <View style={planningStyles.row}>
              {options[open].map((o) => (
                <Choice
                  key={o.value}
                  compact
                  tone="plan"
                  label={o.label}
                  accessibilityLabel={`${name(open)}: ${o.label}`}
                  selected={parts[open] === o.value}
                  onPress={() => select(open, o.value)}
                />
              ))}
            </View>
          </ScrollView>
        ) : null}
        {valid ? <Text style={planningStyles.label} accessibilityLiveRegion="polite">{shown}</Text> : null}
      </>
    );
  }

  return (
    <View style={{ gap: space.xs, minWidth: 0 }}>
      <Text style={planningStyles.label}>{label}</Text>
      {control}
      {error ? <Text style={planningStyles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  field: { ...field(), minHeight: 48, justifyContent: 'center', paddingHorizontal: space.md },
  invalid: { borderColor: colors.errorText, borderWidth: 2 },
  face: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  value: { ...planningStyles.body, fontSize: 16, fontFamily: fonts.medium, flexShrink: 1, fontVariant: ['tabular-nums'] },
  part: { minHeight: layout.minTouchTarget, alignItems: 'center', paddingHorizontal: space.xs },
  parts: { flexDirection: 'row', gap: space.sm },
  options: { maxHeight: 220 },
});
