import { ProductIcon } from '../../../shared/ProductIcon';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  ingredientIdentity,
  mealToday,
  recipeEnergy,
  recipeMissing,
  scaleRecipe,
  validServings,
  type AvailableFood,
  type Energy,
} from '../../../domain/meals';
import { NUTRITION_SOURCE } from '../../../domain/nutritionData';
import { MEAL_SLOTS } from '../../../domain/meals';
import { convertFoodQty, parseDecimal } from '../../../domain/food';
import {
  validDateOnly,
  type MealSlot,
  type PlannedMeal,
  type StructuredRecipe,
} from '../../../domain/planning';
import { Choice, Field, Notice, planningStyles as p } from '../../../shared/planningUi';
import { Button, IconButton, Input, SoftCard } from '../../../shared/ui';
import { colors, fonts, radius, space, typography } from '../../../shared/theme';
import { Icon } from '../../../shared/icons';
import { uiCopy } from '../../../shared/uiCopy';

const c = uiCopy.meals;

export function energyText(e: Energy, kind: 'serving' | 'total' | 'day') {
  if (!e.known) return c.unknownEnergy;
  if (kind === 'serving') return e.partial ? c.partialServing(e.kcal) : c.perServing(e.kcal);
  if (kind === 'total') return e.partial ? c.partialRecipe(e.kcal) : c.recipeTotal(e.kcal);
  return e.partial ? c.partialDay(e.kcal) : c.dayTotal(e.kcal);
}

export function ServingsControl({
  value,
  text,
  onChange,
  onText,
}: {
  value: number;
  text?: string;
  onChange: (n: number) => void;
  onText?: (s: string) => void;
}) {
  const [local, setLocal] = useState<string | null>(null);
  const shown = text ?? local ?? String(value);
  const n = parseDecimal(shown);
  const invalid = n == null || !validServings(n);
  const change = (next: number) => {
    setLocal(null);
    onChange(next);
  };
  return (
    <View style={{ gap: space.xs }}>
      <View style={p.between}>
        <Text style={s.itemTitle}>{c.servings}</Text>
        <View style={[p.row, { gap: space.sm, flexWrap: 'nowrap' }]}>
          <IconButton accessibilityLabel={c.decrease} icon="minus" onPress={() => change(Math.max(1, value - 1))} />
          <Input
            value={shown}
            onChangeText={(v) => {
              if (onText) onText(v);
              else {
                const parsed = parseDecimal(v);
                if (parsed != null && validServings(parsed)) {
                  setLocal(null);
                  onChange(parsed);
                } else setLocal(v);
              }
            }}
            onBlur={() => {
              if (!onText) setLocal(null);
            }}
            keyboardType="number-pad"
            accessibilityLabel={c.servings}
            style={s.input}
          />
          <IconButton accessibilityLabel={c.increase} icon="plus" onPress={() => change(Math.min(100, value + 1))} />
        </View>
      </View>
      {invalid ? <Text style={p.error}>{c.invalidServings}</Text> : null}
    </View>
  );
}

export function MealRecipeDetail({
  recipe,
  available,
  date,
  saved,
  busy,
  onSave,
  onDelete,
  servingsControl,
}: {
  servingsControl?: ReactNode;
  recipe: StructuredRecipe;
  available: AvailableFood[];
  date?: string;
  saved: boolean;
  busy: boolean;
  onSave: () => void;
  onDelete: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const energy = recipeEnergy(recipe);
  const missing = recipeMissing(recipe, available, date);

  return (
    <View style={{ gap: space.lg }}>
      <SoftCard tone="plan" style={s.card}>
        <View style={s.hero}>
          <Text style={s.emoji} aria-hidden accessibilityElementsHidden importantForAccessibility="no">{recipe.emoji || '🍽️'}</Text>
          <Text style={s.heroTitle} accessibilityRole="header">{recipe.title}</Text>
        </View>
        <Text style={s.heroMeta}>{c.meta(recipe.minutes, recipe.servings)}</Text>
        {recipe.description ? <Text style={s.heroBody}>{recipe.description}</Text> : null}
        <Text style={s.heroMeta}>
          {recipe.source === 'ai' ? c.aiSource : recipe.source === 'local' ? c.localSource : c.userSource}
        </Text>
      </SoftCard>

      {servingsControl ? <SoftCard style={s.card}>{servingsControl}</SoftCard> : null}

      <SoftCard style={s.card}>
        <Text style={s.heading} accessibilityRole="header">{c.ingredients}</Text>
        <Text style={p.muted}>{c.quantitiesFor(recipe.servings)}</Text>
        {recipe.ingredients.map((i, index) => {
          const lack = missing.find(
            (m) => ingredientIdentity(m) === ingredientIdentity(i) &&
              (m.unit === i.unit || compatible(m.unit, i.unit)),
          );
          const kcal = energy.ingredients[index];
          return (
            <View key={`${i.name}-${index}`} style={s.ingredient}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <ProductIcon name={i.name} size={22} />
                <Text style={[s.itemTitle, { flexShrink: 1 }]}>
                  {i.name}: <Text style={s.quantity}>{c.quantity(i.qty, i.unit)}</Text>
                  {i.state ? ` (${c.states[i.state]})` : ''}
                </Text>
              </View>
              <View style={p.between}>
                <View style={s.inline}>
                  <Icon name={lack ? 'shopping-cart' : 'check'} size={16} color={lack ? colors.errorText : colors.primaryDark} />
                  <Text style={[lack ? p.error : s.have, { flexShrink: 1 }]}>
                    {lack ? c.missingAmount(lack.qty, lack.unit) : c.have}
                  </Text>
                </View>
                <Text style={p.muted}>{kcal == null ? c.unknownEnergy : c.ingredientEstimatedEnergy(kcal)}</Text>
              </View>
            </View>
          );
        })}
      </SoftCard>

      <SoftCard style={s.card}>
        <Text style={s.heading} accessibilityRole="header">{c.instructions}</Text>
        {recipe.steps.map((step, index) => (
          <View key={index} style={s.stepRow}>
            <View style={s.stepNum}>
              <Text style={s.stepNumText}>{index + 1}</Text>
            </View>
            <Text style={[typography.body, { flex: 1, minWidth: 0 }]}>{step}</Text>
          </View>
        ))}
      </SoftCard>

      <SoftCard style={s.card}>
        <View style={s.inline}>
          <Icon name="info" size={20} color={colors.plan} />
          <Text style={[s.heading, { flex: 1 }]} accessibilityRole="header">{c.estimatedNutrition}</Text>
        </View>
        <Text style={p.amount}>{energyText(energy.perServing, 'serving')}</Text>
        <Text style={p.body}>{energyText(energy.total, 'total')}</Text>
        {energy.total.partial ? <Notice tone="warn" text={c.unknownIngredients(energy.total.unknown)} /> : null}
        <Text style={p.muted}>{c.energyDisclaimer}</Text>
        <Text style={p.muted}>{c.energySource(NUTRITION_SOURCE)}</Text>
      </SoftCard>
      <Text style={p.muted}>{uiCopy.planning.allergyWarning}</Text>

      <View style={p.row}>
        <Button
          label={saved ? c.savedLabel : c.save}
          variant="secondary"
          wrap
          disabled={busy || saved}
          onPress={onSave}
        />
        {saved ? (
          <Button label={c.deleteSaved} variant="danger" wrap disabled={busy} onPress={() => setConfirm(true)} />
        ) : null}
      </View>
      {confirm ? (
        <SoftCard style={s.card}>
          <Text style={p.body}>{c.confirmDelete}</Text>
          <View style={p.row}>
            <Button label={c.cancel} variant="ghost" onPress={() => setConfirm(false)} />
            <Button
              label={c.confirmDeleteAction}
              variant="danger"
              disabled={busy}
              onPress={() => {
                setConfirm(false);
                onDelete();
              }}
            />
          </View>
        </SoftCard>
      ) : null}
    </View>
  );
}

function compatible(a: string, b: string) {
  return convertFoodQty(1, a, b) != null;
}

export function MealAssignment({
  recipe,
  meals,
  initialDate,
  busy,
  onAssign,
}: {
  recipe: StructuredRecipe;
  meals: PlannedMeal[];
  initialDate: string;
  busy: boolean;
  onAssign: (date: string, slot: MealSlot) => void;
}) {
  const [date, setDate] = useState(initialDate || mealToday());
  const [slot, setSlot] = useState<MealSlot>(recipe.slots[0] || 'almuerzo');
  const valid = validDateOnly(date);
  const existing = slot !== 'adicional' ? meals.find((m) => m.date === date && m.slot === slot) : undefined;
  return (
    <SoftCard style={s.card}>
      <Text style={typography.title} accessibilityRole="header">{recipe.title}</Text>
      <Text style={p.body}>{c.servingsCount(recipe.servings)}</Text>
      <Field
        label={c.date}
        value={date}
        onChangeText={setDate}
        placeholder={c.datePlaceholder}
        accessibilityLabel={c.date}
        error={valid ? null : c.invalidDate}
      />
      <Text style={p.label}>{c.meal}</Text>
      <View style={p.row}>
        {MEAL_SLOTS.map((x) => (
          <Choice key={x} compact tone="plan" label={c.slots[x]} selected={slot === x} onPress={() => setSlot(x)} />
        ))}
      </View>
      {existing ? <Notice text={c.replaceNotice(existing.recipe.title)} /> : null}
      <Button
        label={existing ? c.confirmReplace : c.addToPlan}
        variant="plan"
        wrap
        disabled={busy || !valid}
        onPress={() => onAssign(date, slot)}
      />
    </SoftCard>
  );
}

export function safeScale(recipe: StructuredRecipe, servings: number): StructuredRecipe | null {
  try {
    return scaleRecipe(recipe, servings);
  } catch {
    return null;
  }
}

export const mealStyles = StyleSheet.create({
  card: { padding: space.lg, gap: space.md, minWidth: 0 },
  heading: { ...typography.section },
  itemTitle: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 23, color: colors.text },
  quantity: { fontFamily: fonts.extrabold, color: colors.planDark, fontVariant: ['tabular-nums'] },
  ingredient: { gap: space.xs, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 },
  have: { ...typography.label, color: colors.primaryDark },
  hero: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  heroTitle: { ...typography.title, fontSize: 24, lineHeight: 30, color: colors.onPlan, flex: 1, minWidth: 0 },
  heroMeta: { ...typography.label, color: colors.onPlan },
  heroBody: { ...typography.body, color: colors.onPlan },
  emoji: { fontSize: 36 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  stepNum: {
    width: 28,
    minHeight: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.plan,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { ...typography.label, fontFamily: fonts.bold, color: colors.onPlan },
  input: { width: 64, minHeight: 48, textAlign: 'center', paddingHorizontal: space.xs, fontFamily: fonts.bold, fontSize: 18, fontVariant: ['tabular-nums'] },
});
const s = mealStyles;
