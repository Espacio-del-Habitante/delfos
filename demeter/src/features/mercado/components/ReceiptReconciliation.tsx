import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { parseDecimal } from '../../../domain/food';
import { isMeasuredUnit } from '../../../domain/productModel';
import {
  acceptReliable,
  cartSignature,
  conceptsTotal,
  doubtfulLines,
  linesTotal,
  mergeReceipts,
  needsDecision,
  normalizeReceiptLine,
  readReconciliation,
  reconcile,
  reconciliationTotals,
  validValues,
  valuesOf,
  type ConceptKind,
  type Correction,
  type Decision,
  type Decisions,
  type LineValues,
  type ReceiptConcept,
  type ReceiptData,
  type ReceiptLine,
  type ReconRow,
  type ReconStatus,
} from '../../../domain/receiptReconciliation';
import { UNITS } from '../../../domain/units';
import { pickComparisonPhoto } from '../../../services/pickPhoto';
import { closeWithReconciliation, readReceiptPhoto, receiptAiStatus, ReceiptError, type ReceiptErrorCode } from '../../../services/receiptReconciliation';
import type { CartItem, Trip } from '../../../services/store';
import { friendlyError } from '../../../shared/appError';
import { reconciliationCopy as c } from '../../../shared/copy/reconciliation';
import { formatCop, formatCopInput, formatQty, formatUnit, uid } from '../../../shared/format';
import { Icon, type IconName } from '../../../shared/icons';
import { useReducedMotion } from '../../../shared/modalMotion';
import { Choice, confirmPlanning, FeaturePage, Field, Loading, planningStyles as p, StepProgress } from '../../../shared/planningUi';
import { colors, fonts, layout, motion, radius, space, typography } from '../../../shared/theme';
import { Button, ExpandableSection } from '../../../shared/ui';
import { FeedbackIcon } from '../../../shared/feedback';

const STATUS: Record<ReconStatus, { icon: IconName; fg: string; bg: string }> = {
  exact: { icon: 'check', fg: colors.primaryDark, bg: colors.primarySoft },
  price: { icon: 'arrow-up-right', fg: colors.planDark, bg: colors.planSoft },
  quantity: { icon: 'sliders-horizontal', fg: colors.info, bg: colors.infoSoft },
  presentation: { icon: 'settings-2', fg: colors.info, bg: colors.infoSoft },
  missing: { icon: 'plus', fg: colors.primaryDark, bg: colors.primarySoft },
  extra: { icon: 'minus', fg: colors.danger, bg: colors.expirySoft },
  possible: { icon: 'search', fg: colors.onCompare, bg: colors.compareSoft },
  unreadable: { icon: 'alert', fg: colors.danger, bg: colors.expirySoft },
};

const moneyText = (n: number | null | undefined) => (n ? formatCop(Math.abs(n)) : '');
const moneyValue = (t: string) => Number(t.replace(/\D/g, '')) || null;
const qtyText = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','));
const gapText = (n: number) => (n === 0 ? c.balanced : c.gap(formatCop(Math.abs(n)), n));
const signed = (n: number) => (n > 0 ? `+${formatCop(n)}` : formatCop(n));
const conceptName = (k: { kind: ConceptKind; name: string }) => k.name || c.conceptKind[k.kind] || c.newConcept;

function describe(v: { qty: number | null; unit: string; packQty?: number | null; packUnit?: string | null }) {
  if (v.qty == null) return c.noQty;
  const pack = v.packQty && v.packUnit ? ` ${c.pack(formatQty(v.packQty, v.packUnit))}` : '';
  return `${formatQty(v.qty, v.unit)}${pack}`;
}
const price = (n: number | null | undefined) => (n == null ? c.noPrice : formatCop(n));

function Pill({ label, a11y, onPress, on = false, icon, role = 'button' }: {
  label: string; a11y?: string; onPress: () => void; on?: boolean; icon?: IconName; role?: 'button' | 'radio';
}) {
  const reduced = useReducedMotion();
  const fg = on ? colors.onPlan : colors.text;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={a11y || label}
      accessibilityState={role === 'radio' ? { checked: on, selected: on } : undefined}
      aria-checked={role === 'radio' ? on : undefined}
      style={({ pressed }) => [s.pill, on && s.pillOn, pressed && (reduced ? { opacity: 0.8 } : { transform: [{ scale: motion.pressScale }] })]}
    >
      {icon ? <Icon name={icon} size={16} color={fg} /> : null}
      <Text style={[s.pillText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

function Badge({ status }: { status: ReconStatus }) {
  const m = STATUS[status];
  return (
    <View style={[s.badge, { backgroundColor: m.bg }]}>
      <Icon name={m.icon} size={15} color={m.fg} strokeWidth={2.5} />
      <Text style={[s.badgeText, { color: m.fg }]}>{c.status[status]}</Text>
    </View>
  );
}

function Note({ text, tone = 'info', icon, children }: { text: string; tone?: 'info' | 'warn' | 'error' | 'ok'; icon?: 'offline' | 'receipt-diff'; children?: ReactNode }) {
  return (
    <View style={s.note} accessibilityLiveRegion="polite" accessibilityRole={tone === 'error' ? 'alert' : undefined}>
      <View style={s.line}>
        <FeedbackIcon name={icon || (tone === 'ok' ? 'success' : tone === 'info' ? 'info' : 'receipt-diff')} size="alert" />
        <Text style={[p.body, s.flex]}>{text}</Text>
      </View>
      {children}
    </View>
  );
}

function Total({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={s.total} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[p.muted, { flexGrow: 1, flexShrink: 1, flexBasis: 120 }, strong && { color: colors.text, fontFamily: fonts.semibold }]}>{label}</Text>
      <Text style={[p.amount, strong && { fontSize: 17 }]}>{value}</Text>
    </View>
  );
}

function MoneyField({ label, value, onChange, error }: { label: string; value: string; onChange: (t: string) => void; error?: string | null }) {
  return <Field label={label} value={value} onChangeText={(t) => onChange(formatCopInput(t.replace(/[^\d.]/g, '').slice(0, 12), value))} keyboardType="number-pad" error={error} />;
}

function UnitPicker({ label, value, onChange }: { label: string; value: string; onChange: (u: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      <Text style={p.label}>{label}</Text>
      <View style={p.row}>
        <Pill label={formatUnit(value)} a11y={`${label}: ${formatUnit(value)}`} icon={open ? 'chevron-up' : 'chevron-down'} onPress={() => setOpen(!open)} />
      </View>
      {open ? (
        <View style={p.row} accessibilityRole="radiogroup">
          {UNITS.map((u) => (
            <Pill key={u.id} role="radio" label={formatUnit(u.id)} on={u.id === value} onPress={() => { onChange(u.id); setOpen(false); }} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

type Draft = { name: string; qty: number | null; unit: string; amount: number | null; packQty: number | null; packUnit: string | null };

function LineForm({ initial, onSave, onCancel, onRemove }: { initial: Draft; onSave: (v: LineValues) => void; onCancel: () => void; onRemove?: () => void }) {
  const [name, setName] = useState(initial.name);
  const [qty, setQty] = useState(qtyText(initial.qty));
  const [unit, setUnit] = useState(initial.unit || 'und');
  const [amount, setAmount] = useState(moneyText(initial.amount));
  const [pack, setPack] = useState(qtyText(initial.packQty));
  const [packUnit, setPackUnit] = useState(initial.packUnit || 'g');
  const [error, setError] = useState(false);
  const bulk = isMeasuredUnit(unit);

  function save() {
    const packQty = bulk || !pack.trim() ? null : parseDecimal(pack);
    const v: LineValues = { name: name.trim(), qty: Math.round((parseDecimal(qty) || 0) * 1000) / 1000, unit, amount: moneyValue(amount), packQty, packUnit: packQty ? packUnit : null };
    if (!validValues(v) || (!bulk && pack.trim() && !packQty)) return setError(true);
    onSave(v);
  }
  return (
    <View style={p.stack}>
      <Field label={c.name} value={name} onChangeText={(t) => setName(t.slice(0, 120))} />
      <Field label={c.qty} value={qty} onChangeText={setQty} numeric />
      <UnitPicker label={c.unit} value={unit} onChange={setUnit} />
      {!bulk ? <Field label={c.packQty} value={pack} onChangeText={setPack} numeric /> : null}
      {!bulk && pack.trim() ? <UnitPicker label={c.packUnit} value={packUnit} onChange={setPackUnit} /> : null}
      <MoneyField label={c.lineTotal} value={amount} onChange={setAmount} />
      {error ? <Note tone="error" text={c.formError} /> : null}
      <View style={p.row}>
        <Pill label={c.save} on icon="check" onPress={save} />
        <Pill label={c.cancel} onPress={onCancel} />
        {onRemove ? <Pill label={c.removeLine} icon="trash" onPress={onRemove} /> : null}
      </View>
    </View>
  );
}

function ConceptEditor({ k, onChange, onRemove }: { k: ReceiptConcept; onChange: (k: ReceiptConcept) => void; onRemove: () => void }) {
  const name = conceptName(k);
  const negative = k.amount < 0 || (k.amount === 0 && k.kind === 'discount');
  const sign = (n: number, neg: boolean) => (neg ? -Math.abs(n) : Math.abs(n));
  return (
    <View style={[p.divider, p.stack]}>
      <Text style={p.label}>{name}{k.name ? ` · ${c.conceptKind[k.kind]}` : ''}</Text>
      <MoneyField label={`${c.conceptValue}: ${name}`} value={moneyText(k.amount)} onChange={(t) => onChange({ ...k, amount: sign(moneyValue(t) || 0, negative) })} />
      {k.kind !== 'tax' ? (
        <Choice compact multiple tone="plan" label={c.subtracts} selected={negative}
          onPress={() => onChange({ ...k, kind: negative ? 'charge' : 'discount', amount: sign(k.amount, !negative) })} />
      ) : null}
      <Choice compact multiple tone="plan" label={c.included} accessibilityLabel={c.includedFor(name)} selected={k.included} onPress={() => onChange({ ...k, included: !k.included })} />
      <View style={p.row}><Pill label={c.remove} a11y={c.removeConcept(name)} icon="trash" onPress={onRemove} /></View>
    </View>
  );
}

function DiffSide({ side, label, v, empty, other }: { side: 'before' | 'after'; label: string; v: LineValues | null; empty: string; other?: LineValues | null }) {
  const before = side === 'before';
  const fg = before ? colors.danger : colors.primaryDark;
  const qtyChanged = Boolean(v && other && describe(v) !== describe(other));
  const amountChanged = Boolean(v && other && v.amount !== other.amount);
  const unitPrice = v && v.amount != null && v.qty > 0 && v.qty !== 1 ? c.perUnit(formatCop(v.amount / v.qty), formatUnit(v.unit)) : '';
  const body = v ? `${v.name}, ${describe(v)}, ${price(v.amount)}${unitPrice ? `, ${unitPrice}` : ''}` : empty;
  return (
    <View style={[s.side, { backgroundColor: before ? colors.expirySoft : colors.primarySoft }]} accessible accessibilityLabel={`${label}: ${body}`}>
      <Text style={[s.sign, { color: fg }]}>{before ? '−' : '+'}</Text>
      <View style={s.flex}>
        <Text style={[typography.caption, { color: fg, fontFamily: fonts.semibold }]}>{label}</Text>
        {v ? (
          <>
            <Text style={p.body}>{v.name}</Text>
            <Text style={[p.muted, qtyChanged && s.changed]}>{describe(v)}{unitPrice ? ` · ${unitPrice}` : ''}</Text>
          </>
        ) : <Text style={p.muted}>{empty}</Text>}
      </View>
      {v ? <Text style={[p.amount, amountChanged && s.changed, { maxWidth: '40%', textAlign: 'right' }]}>{price(v.amount)}</Text> : null}
    </View>
  );
}

function DiffRow({ row, decision, onDecide, onSplit }: {
  row: ReconRow<CartItem>; decision?: Decision; onDecide: (d: Decision | null) => void; onSplit: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const before = row.cart ? valuesOf(row.cart) : null;
  const after = decision?.action === 'edit' ? decision.values : row.after;
  const name = row.cart?.name || row.group?.name || row.unreadable?.name || c.unnamed;
  const statuses: ReconStatus[] = row.status === 'possible' ? ['possible', ...row.diffs] : row.diffs.length ? row.diffs : [row.status];
  const acceptLabel = row.status === 'missing' ? c.add : row.status === 'extra' ? c.remove : row.status === 'possible' ? c.confirmMatch : c.accept;
  const rejectLabel = row.status === 'extra' ? c.keep : row.status === 'unreadable' ? c.ignore : c.reject;
  const l = row.unreadable;
  const draft: Draft = after || before || { name: l?.name || '', qty: l?.qty ?? 1, unit: l?.unit || 'und', amount: l?.total ?? null, packQty: l?.packQty ?? null, packUnit: l?.packUnit ?? null };
  const act = (label: string, onPress: () => void, on = false, icon?: IconName) => (
    <Pill label={label} a11y={c.actionFor(label, name)} onPress={onPress} on={on} icon={icon} />
  );
  const changesQty = before && after && (before.qty !== after.qty || before.unit !== after.unit);

  return (
    <View style={p.card} testID="recon-row">
      <View style={s.badges}>{statuses.map((st) => <Badge key={st} status={st} />)}</View>
      {row.status === 'exact' && !decision ? (
        <View style={{ gap: 2 }}>
          <Total label={`${name} · ${describe(before!)}`} value={price(before!.amount)} />
          {row.group!.name !== name ? <Text style={typography.caption}>{c.onReceipt(row.group!.name)}</Text> : null}
        </View>
      ) : (
        <View style={s.diff}>
          {row.status !== 'unreadable' ? <DiffSide side="before" label={c.before} v={before} empty={c.notInCart} other={after} /> : null}
          <DiffSide side="after" label={decision?.action === 'edit' ? c.afterEdited : c.after} v={after}
            empty={l ? `${l.name || c.unnamed} · ${c.problem[l.problem || 'unreadable']}${l.total ? ` · ${formatCop(l.total)}` : ''}. ${c.needsEdit}.` : c.removed} other={before} />
        </View>
      )}
      {row.group && row.group.lines.length > 1 ? (
        <ExpandableSection title={c.grouped(row.group.lines.length)}>
          {row.group.lines.map((g) => <Text key={g.id} style={p.muted}>{g.name} · {describe(g)} · {price(g.total)}</Text>)}
        </ExpandableSection>
      ) : null}
      {row.group?.discount ? <Text style={typography.caption}>{c.discount(formatCop(row.group.discount))}</Text> : null}
      {row.group?.inconsistent ? <Note tone="warn" text={c.inconsistent} /> : null}
      {row.cart?.expiryBatches?.length && (changesQty || row.status === 'extra') ? (
        <Text style={typography.caption}>{row.status === 'extra' && !after ? c.batchesRemoved : c.batches}</Text>
      ) : null}

      {editing ? (
        <LineForm initial={draft} onCancel={() => setEditing(false)} onSave={(values) => { onDecide({ action: 'edit', values }); setEditing(false); }} />
      ) : decision ? (
        <View style={p.row} accessibilityLiveRegion="polite">
          <View style={[s.line, s.grow]}>
            <Icon name={decision.action === 'reject' ? 'circle-x' : 'check'} size={18} color={decision.action === 'reject' ? colors.secondary : colors.primary} />
            <Text style={[p.label, s.flex]}>{c.decided[decision.action]}</Text>
          </View>
          {act(c.undo, () => onDecide(null))}
        </View>
      ) : (
        <View style={p.row}>
          {row.status !== 'exact' && row.status !== 'unreadable' ? act(acceptLabel, () => onDecide({ action: 'accept' }), true) : null}
          {row.status !== 'exact' ? act(rejectLabel, () => onDecide({ action: 'reject' })) : null}
          {act(c.edit, () => setEditing(true))}
          {row.status === 'possible' ? act(c.split, onSplit) : null}
        </View>
      )}
    </View>
  );
}

function Corrections({ list }: { list: Correction[] }) {
  return (
    <View style={p.stack}>
      {list.map((k, i) => (
        <View key={k.id || i} style={i ? p.divider : { gap: 2 }}>
          <Text style={p.label}>{(k.after || k.before)!.name}</Text>
          <Text style={typography.caption}>{c.kind[k.kind] || c.kind.update}{k.edited ? ` · ${c.editedTag}` : ''}</Text>
          {k.before ? <Text style={[p.muted, { color: colors.danger }]}>− {describe(k.before)} · {price(k.before.amount)}</Text> : null}
          {k.after ? <Text style={[p.muted, { color: colors.primaryDark }]}>+ {describe(k.after)} · {price(k.after.amount)}</Text> : null}
        </View>
      ))}
    </View>
  );
}

function Concepts({ list }: { list: Array<Omit<ReceiptConcept, 'id'>> }) {
  return <>{list.map((k, i) => <Total key={i} label={`${conceptName(k)}${k.included ? ` (${c.includedShort})` : ''}`} value={k.included ? formatCop(Math.abs(k.amount)) : signed(k.amount)} />)}</>;
}

type Props = { trip: Trip; storeName: string; ticket: number | null; attachedPhoto: string | null; onClose: () => void; onDone: () => void };
type Filter = 'changes' | 'exact' | 'all';

export function ReceiptReconciliation({ trip, storeName, ticket, attachedPhoto, onClose, onDone }: Props) {
  // La compra se congela al abrir: al guardar, el padre ya muestra la siguiente.
  const [frozen] = useState(() => ({ id: trip.id, items: trip.items.map((i) => ({ ...i })), reconId: uid('rec') }));
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState<'check' | 'read' | 'save' | null>('check');
  const [error, setError] = useState<ReceiptErrorCode | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [original, setOriginal] = useState<ReceiptData | null>(null);
  const [data, setData] = useState<ReceiptData | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [split, setSplit] = useState<string[]>([]);
  const [decisions, setDecisions] = useState<Decisions>({});
  const [filter, setFilter] = useState<Filter>('changes');
  const [reviewingAll, setReviewingAll] = useState(false);
  const [keep, setKeep] = useState(Boolean(attachedPhoto));
  const alive = useRef(true);
  const saving = useRef(false);
  const seq = useRef(0);

  async function check() {
    setBusy('check');
    setError(null);
    const status = await receiptAiStatus();
    if (!alive.current) return;
    setBusy(null);
    if (status !== 'ready') setError(status);
  }
  useEffect(() => {
    alive.current = true;
    void check();
    return () => { alive.current = false; };
  }, []);

  async function read(source: 'camera' | 'gallery' | { photo: string }) {
    setMessage(null);
    let photo: string | null;
    try {
      photo = typeof source === 'string' ? await pickComparisonPhoto(source) : source.photo;
    } catch (e) {
      setMessage(friendlyError(e, c.photoError));
      return;
    }
    if (!photo || !alive.current) return;
    setBusy('read');
    setError(null);
    try {
      const next = await readReceiptPhoto(photo);
      if (!alive.current) return;
      setPhotos((list) => [...list, photo!]);
      setOriginal((o) => (o ? mergeReceipts(o, next) : next));
      setData((d) => {
        const merged = d ? mergeReceipts(d, next) : next;
        return { ...merged, store: storeName.trim() || merged.store, total: (d ? next.total ?? d.total : next.total) ?? ticket };
      });
      reset();
      setEditing(null);
      setStep(1);
    } catch (e) {
      if (alive.current) setError(e instanceof ReceiptError ? e.code : 'unavailable');
    } finally {
      if (alive.current) setBusy(null);
    }
  }

  function reset() {
    setDecisions({});
    setSplit([]);
    setReviewingAll(false);
  }
  const update = (patch: Partial<ReceiptData>) => {
    setData((d) => (d ? { ...d, ...patch } : d));
    if (patch.lines) reset();
  };

  const comparing = step >= 2;
  const rows = useMemo(() => (data && comparing ? reconcile(frozen.items, data, { split }) : []), [frozen, data, comparing, split]);
  const totals = useMemo(() => (data && comparing ? reconciliationTotals(frozen.items, data, rows, decisions, frozen.reconId) : null), [frozen, comparing, rows, decisions, data]);

  async function leave() {
    if (saving.current) return;
    if (data && !(await confirmPlanning(c.leave))) return;
    onClose();
  }

  async function confirm() {
    if (saving.current || !data || !original) return;
    saving.current = true;
    setBusy('save');
    setMessage(null);
    try {
      await closeWithReconciliation({
        tripId: frozen.id, reconId: frozen.reconId, signature: cartSignature(frozen.items),
        data: { ...data, concepts: data.concepts.filter((k) => k.amount) },
        split, decisions, storeName: data.store || '',
        keep: keep ? { photoDataUrl: photos[0] || null, original } : null,
      });
      onDone();
    } catch (e) {
      saving.current = false;
      setBusy(null);
      setMessage(friendlyError(e, c.saveError));
    }
  }

  const decide = (id: string, d: Decision | null) => setDecisions((all) => {
    const next = { ...all };
    if (d) next[id] = d; else delete next[id];
    return next;
  });

  const blocked = error === 'offline' || error === 'unavailable';
  const photoButtons = (
    <View style={p.stack}>
      <Button variant="plan" label={error ? c.retake : c.camera} onPress={() => void read('camera')} wrap />
      <Pill label={c.gallery} onPress={() => void read('gallery')} />
    </View>
  );

  let body: ReactNode = null;
  let footer: ReactNode = null;

  if (step === 0) {
    body = (
      <>
        {busy ? <Loading text={busy === 'check' ? c.checking : c.reading} /> : null}
        {error ? <Note tone="error" icon={error === 'offline' ? 'offline' : 'receipt-diff'} text={c.errors[error]} /> : null}
        {message ? <Note tone="error" text={message} /> : null}
        {!busy && blocked ? (
          <>
            <Button variant="plan" label={c.manual} onPress={onClose} wrap />
            <Pill label={c.retry} onPress={() => void check()} />
          </>
        ) : null}
        {!blocked ? (
          <View style={p.card}>
            <Text style={p.heading} accessibilityRole="header">{c.tutorialTitle}</Text>
            {c.tips.map((tip) => (
              <View key={tip} style={s.line}>
                <Icon name="check" size={18} color={colors.plan} />
                <Text style={[p.body, s.flex]}>{tip}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {!busy && !blocked ? (
          <>
            {attachedPhoto && !error ? <Button variant="plan" label={c.useAttached} onPress={() => void read({ photo: attachedPhoto })} wrap /> : null}
            {photoButtons}
            <Text style={typography.caption}>{c.privacy}</Text>
            <Pill label={c.manual} onPress={onClose} />
          </>
        ) : null}
      </>
    );
  }

  if (step === 1 && data) {
    const sum = linesTotal(data.lines);
    const extra = conceptsTotal(data.concepts);
    const gap = data.total == null ? null : data.total - sum - extra;
    const saveLine = (id: string, v: LineValues, old?: ReceiptLine) => {
      const line = normalizeReceiptLine({ ...v, total: v.amount, discount: old?.discount && old.total === v.amount ? old.discount : 0 }, id);
      update({ lines: old ? data.lines.map((l) => (l.id === id ? line : l)) : [...data.lines, line] });
      setEditing(null);
    };
    body = (
      <>
        <Text style={p.body}>{c.reviewIntro}</Text>
        <View style={p.card}>
          <Field label={c.store} value={data.store || ''} onChangeText={(t) => update({ store: t.slice(0, 80) })} />
          <MoneyField label={c.paid} value={moneyText(data.total)} onChange={(t) => update({ total: moneyValue(t) })} error={data.total ? null : c.paidRequired} />
          <Total label={c.linesSum} value={formatCop(sum)} />
          {extra ? <Total label={c.conceptsSum} value={signed(extra)} /> : null}
          {gap != null ? <Note tone={gap ? 'warn' : 'ok'} text={gap ? c.readGap(formatCop(Math.abs(gap))) : c.readOk} /> : null}
        </View>

        <Text style={p.heading} accessibilityRole="header">{c.linesTitle(data.lines.length)}</Text>
        <View style={p.card}>
          {data.lines.map((l, i) => (
            <View key={l.id} style={i ? p.divider : undefined}>
              {editing === l.id ? (
                <LineForm initial={{ ...l, amount: l.total }} onCancel={() => setEditing(null)} onSave={(v) => saveLine(l.id, v, l)}
                  onRemove={() => { update({ lines: data.lines.filter((x) => x.id !== l.id) }); setEditing(null); }} />
              ) : (
                <Pressable onPress={() => setEditing(l.id)} accessibilityRole="button"
                  accessibilityLabel={`${c.editLine(l.name || c.unnamed)}, ${describe(l)}, ${price(l.total)}`} style={s.editRow}>
                  <View style={s.flex}>
                    <Text style={p.body}>{l.name || c.unnamed}</Text>
                    <Text style={typography.caption}>{describe(l)}</Text>
                    {l.problem ? <Text style={p.error}>{c.problem[l.problem]}</Text> : l.inconsistent ? <Text style={p.error}>{c.inconsistent}</Text> : null}
                  </View>
                  <Text style={p.amount}>{price(l.total)}</Text>
                  <Icon name="chevron-right" size={18} />
                </Pressable>
              )}
            </View>
          ))}
          {editing === 'new' ? (
            <LineForm initial={{ name: '', qty: 1, unit: 'und', amount: null, packQty: null, packUnit: null }}
              onCancel={() => setEditing(null)} onSave={(v) => saveLine(`n${++seq.current}`, v)} />
          ) : <Pill label={c.addLine} icon="plus" onPress={() => setEditing('new')} />}
        </View>

        <View style={p.card}>
          <Text style={p.heading} accessibilityRole="header">{c.conceptsTitle}</Text>
          {data.concepts.map((k) => (
            <ConceptEditor key={k.id} k={k}
              onChange={(next) => update({ concepts: data.concepts.map((x) => (x.id === k.id ? next : x)) })}
              onRemove={() => update({ concepts: data.concepts.filter((x) => x.id !== k.id) })} />
          ))}
          <Pill label={c.addConcept} icon="plus" onPress={() => update({ concepts: [...data.concepts, { id: `k${++seq.current}`, kind: 'discount', name: '', amount: 0, included: false }] })} />
        </View>

        <View style={p.card}>
          <Text style={p.heading} accessibilityRole="header">{c.addPhoto}</Text>
          <Text style={p.muted}>{c.addPhotoHint}</Text>
          {busy === 'read' ? <Loading text={c.reading} /> : (
            <>
              {error ? <Note tone="error" icon={error === 'offline' ? 'offline' : 'receipt-diff'} text={c.errors[error]} /> : null}
              {message ? <Note tone="error" text={message} /> : null}
              <View style={p.row}>
                <Pill label={c.camera} onPress={() => void read('camera')} />
                <Pill label={c.gallery} onPress={() => void read('gallery')} />
              </View>
            </>
          )}
        </View>
      </>
    );
    footer = <Button variant="plan" label={c.toCompare} disabled={!data.total || Boolean(busy) || Boolean(editing)} onPress={() => { setError(null); setMessage(null); setStep(2); }} wrap />;
  }

  if (step === 2 && data && totals) {
    const changes = rows.filter(needsDecision);
    const exact = rows.filter((r) => !needsDecision(r));
    const shown = filter === 'changes' ? changes : filter === 'exact' ? exact : rows;
    const counts = { changes: changes.length, exact: exact.length, all: rows.length };
    const reliable = rows.filter((r) => r.reliable && !decisions[r.id]);
    body = (
      <>
        <Text style={p.body}>{c.diffIntro}</Text>
        {!changes.length ? <Note tone="ok" text={c.allMatch} /> : totals.unreconciled === 0 && totals.pending ? <Note tone="warn" text={c.hiddenDiffs(totals.pending)} /> : null}
        {reliable.length ? (
          <View style={p.card}>
            {reviewingAll ? (
              <>
                <Text style={p.heading}>{c.acceptAllConfirm(reliable.length)}</Text>
                {reliable.map((r) => <Text key={r.id} style={p.muted}>{r.cart!.name}: {describe(r.after!)} · {price(r.after!.amount)}</Text>)}
                <View style={p.row}>
                  <Pill on icon="check" label={c.accept} a11y={c.actionFor(c.accept, c.acceptAll(reliable.length))} onPress={() => { setDecisions(acceptReliable(rows, decisions)); setReviewingAll(false); }} />
                  <Pill label={c.cancel} onPress={() => setReviewingAll(false)} />
                </View>
              </>
            ) : (
              <>
                <Pill on icon="check" label={c.acceptAll(reliable.length)} onPress={() => setReviewingAll(true)} />
                <Text style={typography.caption}>{c.acceptAllHint}</Text>
              </>
            )}
          </View>
        ) : null}
        <View style={p.row} accessibilityRole="radiogroup">
          {(['changes', 'exact', 'all'] as Filter[]).map((f) => (
            <Pill key={f} role="radio" on={filter === f} label={c.filter(c.filters[f], counts[f])} onPress={() => setFilter(f)} />
          ))}
        </View>
        {!shown.length && changes.length + exact.length && filter !== 'changes' ? (
          <View style={{ alignItems: 'center', gap: space.sm }}>
            <FeedbackIcon name="empty-search" size="empty" />
            <Text style={p.muted}>{c.emptyFilter}</Text>
          </View>
        ) : null}
        {shown.map((row) => (
          <DiffRow key={row.id} row={row} decision={decisions[row.id]} onDecide={(d) => decide(row.id, d)} onSplit={() => setSplit([...split, row.group!.id])} />
        ))}
      </>
    );
    footer = (
      <>
        <View accessibilityLiveRegion="polite">
          <Total label={c.productsTotal} value={formatCop(totals.productsTotal)} />
          <Total label={c.unreconciled} value={gapText(totals.unreconciled || 0)} strong />
        </View>
        <View style={s.actions}>
          <Pill label={c.back} onPress={() => setStep(1)} />
          <Button style={s.flex} variant="plan" label={c.toConfirm} onPress={() => setStep(3)} />
        </View>
      </>
    );
  }

  if (step === 3 && data && totals) {
    const concepts = data.concepts.filter((k) => k.amount);
    body = (
      <>
        <View style={p.card}>
          <Total label={c.paid} value={formatCop(totals.paid)} strong />
          <Total label={c.cartBefore} value={formatCop(totals.cartTotal)} />
          <Total label={c.productsTotal} value={formatCop(totals.productsTotal)} />
          <Concepts list={concepts} />
          <Total label={c.unreconciled} value={gapText(totals.unreconciled || 0)} strong />
          {totals.unreconciled ? <Text style={typography.caption}>{c.gapNote}</Text> : null}
        </View>
        {totals.pending ? <Note tone="warn" text={c.pending(totals.pending)} /> : null}
        {!totals.items.length ? <Note tone="error" text={c.emptyResult} /> : null}
        <Choice multiple tone="plan" label={c.keepReceipt} description={c.keepReceiptHint} selected={keep} onPress={() => setKeep(!keep)} />
        <View style={p.card}>
          <Text style={p.heading} accessibilityRole="header">{c.corrections(totals.corrections.length)}</Text>
          {totals.corrections.length ? <Corrections list={totals.corrections} /> : <Text style={p.muted}>{c.noCorrections}</Text>}
        </View>
      </>
    );
    footer = (
      <>
        {message ? <Note tone="error" text={message} /> : null}
        <Button variant="plan" label={c.confirm} loading={busy === 'save'} disabled={!totals.items.length} onPress={() => void confirm()} wrap />
        {busy !== 'save' ? <Pill label={c.back} onPress={() => { setMessage(null); setStep(2); }} /> : null}
      </>
    );
  }

  return (
    <FeaturePage visible title={c.title} onClose={() => void leave()} onBack={step > 1 && !busy ? () => setStep(step - 1) : undefined} scrollKey={String(step)} footer={footer}>
      <StepProgress step={step} total={4} />
      <Text style={typography.section} accessibilityRole="header">{c.steps[step]}</Text>
      {body}
    </FeaturePage>
  );
}

/** Entrada desde el cierre: líneas dudosas y acceso opcional a la comparación. */
export function ReconciliationEntry({ items, onOpen }: { items: CartItem[]; onOpen: () => void }) {
  const doubts = doubtfulLines(items);
  if (!items.length) return null;
  return (
    <View style={p.stack}>
      {doubts.length ? (
        <Note tone="warn" text={c.doubtsTitle(doubts.length)}>
          {doubts.slice(0, 5).map(({ item, reason }) => (
            <Text key={item.id} style={p.muted}>{item.name} ({formatQty(item.qty, item.unit)}): {c.doubt[reason]}</Text>
          ))}
          {doubts.length > 5 ? <Text style={p.muted}>{c.doubtsMore(doubts.length - 5)}</Text> : null}
          <Text style={typography.caption}>{c.doubtsHint}</Text>
        </Note>
      ) : null}
      <Button variant="plan" label={c.entry} onPress={onOpen} wrap />
      <Text style={typography.caption}>{c.entryHint}</Text>
    </View>
  );
}

export function ReconciliationSummary({ trip }: { trip: Trip }) {
  const r = readReconciliation(trip.receipt?.reconciliation);
  if (!r) return null;
  return (
    <View style={[p.card, { padding: space.lg }]}>
      <Text style={p.heading} accessibilityRole="header">{c.historyTitle}</Text>
      <Total label={c.paid} value={formatCop(trip.receipt?.ticketTotal)} strong />
      {Number.isFinite(r.cartTotal) ? <Total label={c.cartBefore} value={formatCop(r.cartTotal)} /> : null}
      <Total label={c.productsTotal} value={formatCop(r.productsTotal)} />
      <Concepts list={r.concepts} />
      <Total label={c.unreconciled} value={gapText(r.unreconciled)} strong />
      {r.pending > 0 ? <Text style={typography.caption}>{c.historyPending(r.pending)}</Text> : null}
      {r.corrections.length ? (
        <ExpandableSection title={c.corrections(r.corrections.length)} defaultOpen={r.corrections.length <= 5}>
          <Corrections list={r.corrections} />
        </ExpandableSection>
      ) : <Text style={p.muted}>{c.historyNone}</Text>}
      {r.original ? (
        <ExpandableSection title={c.original}>
          <View style={p.stack}>
            {trip.receipt?.photoDataUrl ? (
              <Image source={{ uri: trip.receipt.photoDataUrl }} style={s.photo} resizeMode="contain" accessible accessibilityRole="image" accessibilityLabel={c.originalPhoto} />
            ) : null}
            {r.original.lines.map((l, i) => (
              <Text key={i} style={p.muted}>{l.name || c.unnamed} · {describe(l)} · {price(l.total)}</Text>
            ))}
          </View>
        </ExpandableSection>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: 140, alignItems: 'center' },
  line: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  actions: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  pill: {
    minHeight: layout.minTouchTarget, minWidth: layout.minTouchTarget, maxWidth: '100%',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: space.sm, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface,
  },
  pillOn: { backgroundColor: colors.plan, borderColor: colors.plan },
  pillText: { fontFamily: fonts.semibold, fontSize: 14, flexShrink: 1, textAlign: 'center' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.sm, maxWidth: '100%' },
  badgeText: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, flexShrink: 1 },
  note: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, padding: space.md, gap: 6, backgroundColor: colors.surface },
  total: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.sm },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: layout.minTouchTarget },
  diff: { borderRadius: radius.sm, overflow: 'hidden', gap: 2 },
  side: { flexDirection: 'row', gap: space.sm, padding: 10, alignItems: 'flex-start' },
  sign: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 17, width: 12, textAlign: 'center' },
  changed: { fontFamily: fonts.bold, textDecorationLine: 'underline' },
  photo: { width: '100%', height: 320, borderRadius: radius.sm, backgroundColor: colors.bg },
});
