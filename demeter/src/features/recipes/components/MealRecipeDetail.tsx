import { useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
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
import { colors, radius, space } from '../../../shared/theme';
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
        <Text style={p.label}>{c.servings}</Text>
        <View style={p.row}>
          <IconButton accessibilityLabel={c.decrease} onPress={() => change(Math.max(1, value - 1))}>
            <Text style={s.stepper}>−</Text>
          </IconButton>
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
          <IconButton accessibilityLabel={c.increase} onPress={() => change(Math.min(100, value + 1))}>
            <Text style={s.stepper}>+</Text>
          </IconButton>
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
}: {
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
  const { width } = useWindowDimensions();

  return (
    <View style={p.stack}>
      <SoftCard style={s.card}>
        <View style={s.hero}>
          <Text style={s.emoji}>{recipe.emoji || '🍽️'}</Text>
        </View>
        <Text style={p.question} accessibilityRole="header">{recipe.title}</Text>
        <Text style={p.body}>{c.meta(recipe.minutes, recipe.servings)}</Text>
        {recipe.description ? <Text style={p.body}>{recipe.description}</Text> : null}
        <Text style={p.muted}>
          {recipe.source === 'ai' ? c.aiSource : recipe.source === 'local' ? c.localSource : c.userSource}
        </Text>
      </SoftCard>

      <View style={[p.row, { alignItems: 'stretch' }]}>
        <SoftCard style={[s.card, s.tile, width < 340 && { flexBasis: '100%' }]}>
          <Text style={p.amount}>{energyText(energy.perServing, 'serving')}</Text>
        </SoftCard>
        <SoftCard style={[s.card, s.tile, width < 340 && { flexBasis: '100%' }]}>
          <Text style={p.amount}>{energyText(energy.total, 'total')}</Text>
        </SoftCard>
      </View>
      {energy.total.partial ? <Notice tone="warn" text={c.unknownIngredients(energy.total.unknown)} /> : null}
      <Text style={[p.muted, { color: colors.text }]}>{c.energyDisclaimer} {c.energySource(NUTRITION_SOURCE)}</Text>

      <SoftCard style={s.card}>
        <Text style={p.heading} accessibilityRole="header">{c.ingredients}</Text>
        {recipe.ingredients.map((i, index) => {
          const lack = missing.find(
            (m) => ingredientIdentity(m) === ingredientIdentity(i) &&
              (m.unit === i.unit || compatible(m.unit, i.unit)),
          );
          const kcal = energy.ingredients[index];
          return (
            <View key={`${i.name}-${index}`} style={index ? p.divider : p.stack}>
              <Text style={p.label}>{c.ingredient(i.name, i.qty, i.unit, i.state ? c.states[i.state] : undefined)}</Text>
              <View style={p.between}>
                <Text style={lack ? p.error : p.amount}>
                  {lack ? c.missingAmount(lack.qty, lack.unit) : c.have}
                </Text>
                <Text style={p.muted}>{kcal == null ? c.unknownEnergy : c.ingredientEnergy(kcal)}</Text>
              </View>
            </View>
          );
        })}
      </SoftCard>

      <SoftCard style={s.card}>
        <Text style={p.heading} accessibilityRole="header">{c.instructions}</Text>
        {recipe.steps.map((step, index) => (
          <Text key={index} style={p.body}>{c.step(index + 1, step)}</Text>
        ))}
      </SoftCard>

      <View style={p.row}>
        <Button
          label={saved ? c.savedLabel : c.save}
          variant="ghost"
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
      <Text style={p.heading} accessibilityRole="header">{recipe.title}</Text>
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
          <Choice key={x} compact label={c.slots[x]} selected={slot === x} onPress={() => setSlot(x)} />
        ))}
      </View>
      {existing ? <Notice text={c.replaceNotice(existing.recipe.title)} /> : null}
      <Button
        label={existing ? c.confirmReplace : c.addToPlan}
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
  card: { padding: space.md, gap: space.sm, minWidth: 0 },
  tile: { flexGrow: 1, flexBasis: 130 },
  hero: {
    height: 72,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 36 },
  stepper: { fontSize: 22, color: colors.primaryDark },
  input: { width: 64, minHeight: 44, textAlign: 'center' },
});
const s = mealStyles;
