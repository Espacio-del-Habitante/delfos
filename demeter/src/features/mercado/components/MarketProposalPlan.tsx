import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { parseDecimal } from '../../../domain/food';
import {
  ingredientAlternatives,
  marketFoodConflict,
  pantryFood,
  presentationsFor,
  type MealOption,
  type Presentation,
  type PriceBook,
  type ProposalPrice,
  type Substitution,
} from '../../../domain/marketProposal';
import type { FoodProfile, MealSlot, ProposalItem } from '../../../domain/planning';
import { PROPOSAL_SLOTS, VARIETIES, type BaseUnit, type PantryItem, type ProposalPlan, type Variety } from '../../../domain/proposalPlan';
import { proposalCopy as c } from '../../../shared/copy/proposal';
import { formatCompareNumber, formatCop, formatDate, formatQty, formatUnit } from '../../../shared/format';
import { Icon } from '../../../shared/icons';
import { Choice, Field, planningStyles as p } from '../../../shared/planningUi';
import { colors, fonts, radius, space, typography } from '../../../shared/theme';
import { Button, IconButton, SoftCard } from '../../../shared/ui';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function formatBase(qty: number, base: BaseUnit) {
  if (base === 'und') return `${formatCompareNumber(qty, 1)} ${formatUnit('und', qty)}`;
  if (qty >= 1000) return `${formatCompareNumber(qty / 1000, 2)} ${base === 'g' ? 'kg' : 'L'}`;
  return `${formatCompareNumber(qty, qty < 10 ? 1 : 0)} ${base}`;
}

export function formatPresentation(o: { unit: string; size: number }, base: BaseUnit) {
  if (o.unit === 'kg' || o.unit === 'lt') return c.bulk(formatUnit(o.unit));
  if (o.unit === 'und') return base === 'und' ? cap(formatUnit('und')) : c.piece(formatBase(o.size, base));
  return c.pack(cap(formatUnit(o.unit)), base === 'und' ? formatCompareNumber(o.size) : formatBase(o.size, base));
}

function formatPurchase(item: ProposalItem) {
  const qty = formatQty(item.qty, item.unit);
  const u = item.usage;
  if (!u || ['kg', 'lt', 'und', 'g', 'ml', 'lb'].includes(item.unit)) return qty;
  return c.pack(qty, u.base === 'und' ? formatCompareNumber(u.size) : formatBase(u.size, u.base));
}

/** Filtro violeta con texto blanco al estar activo. */
export function Chip({ label, selected, onPress, multiple = false, accessibilityLabel, disabled = false }: {
  label: string; selected: boolean; onPress: () => void; multiple?: boolean; accessibilityLabel?: string; disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      onKeyDown={(e: any) => {
        if (Platform.OS === 'web' && (e.key === ' ' || e.nativeEvent?.key === ' ')) {
          e.preventDefault();
          if (!disabled && !e.repeat && !e.nativeEvent?.repeat) onPress();
        }
      }}
      disabled={disabled}
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ checked: selected, disabled }}
      aria-checked={selected}
      style={({ pressed }) => [s.chip, selected && s.chipOn, disabled && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
    >
      {selected ? <Icon name="check" size={16} color={colors.onPlan} strokeWidth={3} /> : null}
      <Text style={[s.chipText, selected && { color: colors.onPlan }]}>{label}</Text>
    </Pressable>
  );
}

export function Action({ label, onPress, accessibilityLabel, disabled = false, expanded }: {
  label: string; onPress: () => void; accessibilityLabel?: string; disabled?: boolean; expanded?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled, ...(expanded == null ? {} : { expanded }) }}
      aria-expanded={expanded}
      style={({ pressed }) => [s.chip, s.action, disabled && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}
    >
      <Text style={[s.chipText, { color: colors.onPlan }]}>{label}</Text>
      {expanded == null ? null : <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.onPlan} />}
    </Pressable>
  );
}

export function SlotsPicker({ value, onChange }: { value: MealSlot[]; onChange: (v: MealSlot[]) => void }) {
  return (
    <View style={p.stack}>
      <Text style={p.heading} accessibilityRole="header">{c.slotsTitle}</Text>
      <View style={s.chips}>
        {PROPOSAL_SLOTS.map((slot) => (
          <Chip key={slot} multiple label={c.slots[slot]} selected={value.includes(slot)}
            onPress={() => onChange(PROPOSAL_SLOTS.filter((x) => (x === slot ? !value.includes(x) : value.includes(x))))} />
        ))}
      </View>
      <Text style={p.muted}>{c.slotsHint}</Text>
    </View>
  );
}

export function VarietyPicker({ value, onChange, disabled, days }: { value: Variety; onChange: (v: Variety) => void; disabled?: boolean; days?: number }) {
  return (
    <View style={p.stack}>
      <Text style={p.heading} accessibilityRole="header">{c.varietyTitle}</Text>
      <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel={c.varietyTitle}>
        {VARIETIES.map((v) => (
          <Chip key={v} label={c.variety[v]} accessibilityLabel={c.varietyLabel(c.variety[v])} selected={value === v} disabled={disabled}
            onPress={() => { if (v !== value) onChange(v); }} />
        ))}
      </View>
      <Text style={p.muted}>{c.varietyHint[value]}{days != null && days > 7 ? ` ${c.varietyLong}` : ''}</Text>
    </View>
  );
}

const QUICK_PANTRY = ['Sal', 'Aceite vegetal', 'Arroz', 'Azúcar', 'Café'];
const sameEntry = (a: PantryItem, b: PantryItem) => a.name === b.name && a.expires === b.expires && a.qty === b.qty;

export function PantryPicker({ value, onChange, expiring, profile }: {
  value: PantryItem[]; onChange: (v: PantryItem[]) => void; expiring: PantryItem[]; profile: FoodProfile | null;
}) {
  const [name, setName] = useState('');
  const [qty, setQty] = useState('');
  const [error, setError] = useState('');
  const food = name.trim() ? pantryFood(name) : null;
  const inputUnit = food?.base === 'und' ? 'und' : food?.base === 'ml' ? 'lt' : 'kg';
  const describe = (e: PantryItem) => {
    const base = pantryFood(e.name)?.base;
    return e.qty == null || !base ? c.pantryEnough : formatBase(e.qty, base);
  };
  const manual = value.filter((e) => !e.expires || !expiring.some((x) => sameEntry(x, e)));

  function add() {
    if (!food) return setError(c.pantryUnknown);
    let amount: number | null = null;
    if (qty.trim()) {
      const n = parseDecimal(qty);
      if (n == null || n <= 0 || n > 10000) return setError(c.pantryBadQty);
      amount = food.base === 'und' ? n : n * 1000;
    }
    onChange([...value.filter((e) => e.name !== food.name || e.expires), { name: food.name, qty: amount }]);
    setName('');
    setQty('');
    setError('');
  }

  return (
    <View style={p.stack}>
      <Text style={p.heading} accessibilityRole="header">{c.pantryTitle}</Text>
      <Text style={p.muted}>{c.pantryHint}</Text>
      <View style={s.chips}>
        {QUICK_PANTRY.filter((n) => !marketFoodConflict(profile, n)).map((n) => {
          const on = value.some((e) => e.name === n && !e.expires);
          return <Chip key={n} multiple label={n} accessibilityLabel={c.pantryQuick(n)} selected={on}
            onPress={() => onChange(on ? value.filter((e) => e.name !== n || e.expires) : [...value, { name: n, qty: null }])} />;
        })}
      </View>
      <Field label={c.pantryName} value={name} placeholder={c.pantryPlaceholder} onChangeText={(t) => { setName(t); setError(''); }} />
      {food ? <Field label={c.pantryQty} value={qty} numeric suffix={formatUnit(inputUnit, 2)} onChangeText={(t) => { setQty(t); setError(''); }} /> : null}
      {error ? <Text style={p.error} accessibilityRole="alert">{error}</Text> : null}
      {name.trim() ? <Button label={c.pantryAdd} variant="plan" onPress={add} wrap /> : null}
      {manual.map((e, i) => (
        <View key={`${e.name}-${i}`} style={s.line}>
          <View style={s.flex}>
            <Text style={p.body}>{e.name}</Text>
            <Text style={p.muted}>{describe(e)}{e.expires ? ` · ${c.expires(formatDate(e.expires))}` : ''}</Text>
          </View>
          <IconButton icon="trash" accessibilityLabel={c.pantryRemove(e.name)} onPress={() => onChange(value.filter((x) => x !== e))} />
        </View>
      ))}
      {expiring.length ? (
        <View>
          <Text style={p.label}>{c.expiryTitle}</Text>
          {expiring.map((e, i) => {
            const on = value.some((x) => sameEntry(x, e));
            return <Choice key={`${e.name}-${i}`} variant="row" multiple label={e.name}
              description={`${describe(e)} · ${c.expires(formatDate(e.expires))}`}
              accessibilityLabel={`${e.name}, ${describe(e)}, ${c.expires(formatDate(e.expires))}`}
              selected={on} onPress={() => onChange(on ? value.filter((x) => !sameEntry(x, e)) : [...value, e])} />;
          })}
        </View>
      ) : null}
    </View>
  );
}

export function Substitutions({ list, items, onApply, disabled }: {
  list: Substitution[]; items: ProposalItem[]; onApply: (s: Substitution) => void; disabled: boolean;
}) {
  return (
    <SoftCard style={s.card}>
      <Text style={p.heading} accessibilityRole="header">{c.subsTitle}</Text>
      {!list.length ? <Text style={p.muted}>{c.subsNone}</Text> : null}
      {list.map((sub) => {
        const base = items.find((i) => i.name === sub.from)?.usage?.base || 'g';
        const text = sub.option ? c.subPack(sub.from, formatPresentation(sub.option, base)) : c.subIngredient(sub.from, sub.to);
        return (
          <View key={sub.from} style={[s.line, s.divider]}>
            <View style={s.flex}>
              <Text style={p.body}>{text}</Text>
              <Text style={p.muted}>{c.saves(formatCop(sub.saving))}</Text>
            </View>
            <Action label={c.apply} accessibilityLabel={c.applyLabel(text)} disabled={disabled} onPress={() => onApply(sub)} />
          </View>
        );
      })}
    </SoftCard>
  );
}

export function MealsPanel({ plan, days, disabled, alternatives, onVariety, onSwap }: {
  plan: ProposalPlan; days: number; disabled: boolean;
  alternatives: (index: number) => MealOption[];
  onVariety: (v: Variety) => void;
  onSwap: (index: number, mealId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [swapping, setSwapping] = useState<number | null>(null);
  const missing = plan.slots.filter((slot) => !plan.meals.some((m) => m.slot === slot));
  return (
    <SoftCard style={s.card}>
      <View>
        <Text style={typography.section} accessibilityRole="header">{c.mealsTitle}</Text>
        <Text style={p.muted}>{c.mealsHint(new Set(plan.meals.map((m) => m.title)).size)}</Text>
      </View>
      {missing.length ? <Text style={p.error}>{c.uncovered(missing.map((m) => c.slots[m]).join(', '))}</Text> : null}
      <VarietyPicker value={plan.variety} days={days} disabled={disabled} onChange={(v) => { setSwapping(null); onVariety(v); }} />
      <Action label={open ? c.hideMeals : c.showMeals} expanded={open} onPress={() => setOpen(!open)} />
      {open ? plan.slots.map((slot) => {
        const meals = plan.meals.map((m, index) => ({ m, index })).filter((x) => x.m.slot === slot);
        if (!meals.length) return null;
        return (
          <View key={slot} style={p.stack}>
            <Text style={[p.heading, { color: colors.planDark }]} accessibilityRole="header">{c.slots[slot]}</Text>
            {meals.map(({ m, index }) => {
              const options = swapping === index ? alternatives(index).slice(0, 6) : [];
              return (
                <View key={`${m.id}-${index}`} style={[s.divider, { gap: space.xs }]}>
                  <Text style={p.body}>{m.title}</Text>
                  <Text style={p.muted}>{c.mealMeta(c.times(m.times), m.minutes)}</Text>
                  <Text style={p.muted}>{m.ingredients.map((i) => i.name).join(', ')}</Text>
                  <Action label={swapping === index ? c.cancel : c.change} accessibilityLabel={c.swapMeal(m.title)}
                    expanded={swapping === index} disabled={disabled} onPress={() => setSwapping(swapping === index ? null : index)} />
                  {swapping === index && !options.length ? <Text style={p.muted}>{c.noAlternatives}</Text> : null}
                  {options.map((o) => (
                    <Action key={o.id} label={o.title} accessibilityLabel={c.useMeal(o.title)} disabled={disabled}
                      onPress={() => { setSwapping(null); onSwap(index, o.id); }} />
                  ))}
                </View>
              );
            })}
          </View>
        );
      }) : null}
    </SoftCard>
  );
}

export function priceLabel(price: ProposalPrice) {
  if (price.kind === 'none') return c.pending;
  return price.kind === 'historical' ? c.historical(formatCop(price.amount)) : c.estimated(formatCop(price.amount));
}

function priceSource(price: ProposalPrice) {
  if (price.kind === 'none') return c.noPrice;
  const b = price.bought;
  const bought = `${formatQty(b.qty, b.unit)}${b.packQty && b.packUnit ? ` de ${formatQty(b.packQty, b.packUnit)}` : ''} por ${formatCop(b.amount)}`;
  const origin = c.priceFrom(formatDate(price.date), price.reasons.includes('variedad') ? `${price.product}, ${bought}` : bought);
  const parts = [price.reasons.map((r) => c.reasons[r]).join('. '), origin];
  if (price.range) parts.push(c.range(formatCop(price.range[0]), formatCop(price.range[1])));
  return parts.filter(Boolean).map((x) => x.replace(/\.$/, '')).join('. ');
}

export function ItemUsage({ item, price, weekly }: { item: ProposalItem; price: ProposalPrice; weekly: number | null }) {
  const u = item.usage;
  const source = <Text style={p.muted}>{priceSource(price)}</Text>;
  if (!u) return source;
  const missing = u.need - (u.stock || 0);
  const diff = item.qty * u.size - missing;
  const facts = [c.need(formatBase(u.need, u.base))];
  if (u.stock) facts.push(c.stock(formatBase(u.stock, u.base)));
  // Sin ajuste manual, un faltante pequeño es la tolerancia de redondeo del dominio.
  if ((diff > 0 || u.edited) && Math.abs(diff) >= Math.max(u.base === 'und' ? 0.5 : 5, missing * 0.02)) {
    facts.push(diff > 0 ? c.leftover(formatBase(diff, u.base)) : c.short(formatBase(-diff, u.base)));
  }
  if (u.edited) facts.push(c.edited);
  if (u.estimated) facts.push(c.estimatedQty);
  if (u.purchases) facts.push(c.habit(u.purchases, c.confidence[u.confidence || 'none']));
  if (u.lastPrice != null) facts.push(c.lastKnown(formatCop(u.lastPrice)));
  if (u.intervalDays) facts.push(c.interval(u.intervalDays));
  if (u.qtyLow != null && u.qtyHigh != null && u.qtyHigh > u.qtyLow) facts.push(c.qtyRange(formatCompareNumber(u.qtyLow, 2), formatCompareNumber(u.qtyHigh, 2)));
  if (u.replaced) facts.push(c.replaced(u.replaced));
  const uses = u.uses.slice(0, 3).map((x) => c.use(x.meal, c.times(x.times)));
  if (u.uses.length > 3) uses.push(c.moreUses(u.uses.length - 3));
  return (
    <View style={{ gap: space.xs }}>
      <Text style={p.body}>{c.buy(formatPurchase(item))}</Text>
      <Text style={p.muted}>{facts.join(' · ')}</Text>
      <Text style={p.muted}>{uses.join(', ')}</Text>
      {u.perishable ? (
        <View style={s.tag}>
          <Icon name="clock-3" size={14} color={colors.expiry} />
          <Text style={[p.muted, { color: colors.expiry, flexShrink: 1 }]}>
            {weekly != null ? `${c.perishable} · ${c.weekly(formatQty(weekly, item.unit))}` : c.perishable}
          </Text>
        </View>
      ) : null}
      {source}
    </View>
  );
}

export function ItemEditor({ item, book, profile, disabled, onPack, onSwap }: {
  item: ProposalItem; book: PriceBook; profile: FoodProfile | null; disabled: boolean;
  onPack: (o: Presentation) => void; onSwap: (to: string) => void;
}) {
  const [custom, setCustom] = useState('');
  const [error, setError] = useState('');
  const u = item.usage;
  if (!u) return null;
  const packs = presentationsFor(item.name, book);
  const alternatives = ingredientAlternatives(profile, item.name).slice(0, 8);
  return (
    <View style={[s.divider, p.stack]}>
      <Text style={p.label}>{c.usesTitle}</Text>
      {u.uses.map((x) => <Text key={x.meal} style={p.muted}>{c.useDetail(x.meal, c.times(x.times), formatBase(x.qty, u.base))}</Text>)}
      {packs.length > 1 ? (
        <>
          <Text style={p.label}>{c.packTitle}</Text>
          <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel={c.packTitle}>
            {packs.map((o) => {
              const label = formatPresentation(o, u.base);
              const on = o.unit === item.unit && o.size === u.size;
              return <Chip key={`${o.unit}-${o.size}`} label={label} accessibilityLabel={c.packLabel(label, item.name)} selected={on} disabled={disabled}
                onPress={() => { if (!on) onPack(o); }} />;
            })}
          </View>
        </>
      ) : null}
      <Text style={p.label}>{c.swapTitle}</Text>
      {alternatives.length ? (
        <View style={s.chips}>
          {alternatives.map((to) => <Action key={to} label={to} accessibilityLabel={c.swapLabel(item.name, to)} disabled={disabled} onPress={() => onSwap(to)} />)}
        </View>
      ) : null}
      <Field label={c.customSwap} accessibilityLabel={c.customSwapLabel(item.name)} value={custom} onChangeText={(t) => { setCustom(t); setError(''); }} />
      {error ? <Text style={p.error} accessibilityRole="alert">{error}</Text> : null}
      {custom.trim() ? (
        <Button label={c.customSwapAction} variant="plan" disabled={disabled} wrap onPress={() => {
          if (marketFoodConflict(profile, custom)) setError(c.conflict(custom.trim()));
          else onSwap(custom.trim());
        }} />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minHeight: 44, minWidth: 44, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs,
    paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.plan, borderColor: colors.plan },
  action: { alignSelf: 'flex-start', backgroundColor: colors.plan, borderColor: colors.plan, borderRadius: radius.lg },
  chipText: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19, color: colors.text, flexShrink: 1 },
  card: { padding: space.lg, gap: space.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.sm },
  flex: { flex: 1, minWidth: 0 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
