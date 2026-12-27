import { ProductIcon } from '../../../shared/ProductIcon';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { foldFood, parseDecimal } from '../../../domain/food';
import {
  MEAL_SLOTS,
  addDays,
  dayEnergy,
  mealAllowed,
  mealToday,
  rankRecipes,
  recipeEnergy,
  recipeMissing,
  usesFood,
  validServings,
  weekDates,
  type ConsolidatedIngredient,
} from '../../../domain/meals';
import {
  DIETS,
  defaultFoodProfile,
  validDateOnly,
  validateRecipe,
  type MealSlot,
  type PlannedMeal,
  type StructuredRecipe,
} from '../../../domain/planning';
import {
  addMealIngredients,
  createMealPlan,
  currentMissing,
  deleteSavedMealRecipe,
  generateMealRecipes,
  getMealContext,
  initMeals,
  removePlannedMeal,
  saveMealRecipe,
  setPlannedMeal,
  subscribeMeals,
  type ShoppingSource,
} from '../../../services/meals';
import {
  Choice,
  FeaturePage,
  Field,
  Loading,
  Notice,
  planningStyles as p,
  useStoreTick,
} from '../../../shared/planningUi';
import { colors, space } from '../../../shared/theme';
import { Icon } from '../../../shared/icons';
import { formatDate } from '../../../shared/format';
import { friendlyError } from '../../../shared/appError';
import { Button, IconButton, SoftCard } from '../../../shared/ui';
import { uiCopy } from '../../../shared/uiCopy';
import {
  MealAssignment,
  MealRecipeDetail,
  ServingsControl,
  energyText,
  mealStyles as s,
  safeScale,
} from './MealRecipeDetail';
import { MealShopping } from './MealShopping';

const c = uiCopy.meals;

type Detail = { base: StructuredRecipe; mealId?: string; date?: string };
type Screen =
  | { name: 'main' }
  | { name: 'detail'; detail: Detail }
  | { name: 'assign'; recipe: StructuredRecipe }
  | { name: 'pick'; date: string; slot: MealSlot; mealId?: string }
  | { name: 'shopping'; source: ShoppingSource };

type Filter = 'all' | 'saved' | 'vegetarian' | 'vegan' | MealSlot;

export function MealPlanning({
  visible,
  onClose,
  initialView = 'recipes',
  focusFood,
}: {
  visible: boolean;
  onClose: () => void;
  initialView?: 'recipes' | 'plan';
  focusFood?: string | null;
}) {
  useStoreTick(subscribeMeals);
  const { width } = useWindowDimensions();
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [view, setView] = useState<'recipes' | 'plan'>(focusFood ? 'recipes' : initialView);
  const [focus, setFocus] = useState<string | null>(focusFood || null);
  const [stack, setStack] = useState<Screen[]>([{ name: 'main' }]);
  const [range, setRange] = useState<'day' | 'week'>('day');
  const [start, setStart] = useState(mealToday);
  const [day, setDay] = useState(mealToday);
  const [dateText, setDateText] = useState(mealToday);
  const [servings, setServings] = useState(2);
  const [detailText, setDetailText] = useState('2');
  const [detailServings, setDetailServings] = useState(2);
  const [slots, setSlots] = useState<MealSlot[]>(['desayuno', 'almuerzo', 'cena']);
  const [setup, setSetup] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [generated, setGenerated] = useState<StructuredRecipe[]>([]);
  const [generating, setGenerating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'warn' } | null>(null);
  const [selected, setSelected] = useState<ConsolidatedIngredient[]>([]);
  const [showAllAlternatives, setShowAllAlternatives] = useState(false);
  const [showAvailable, setShowAvailable] = useState(false);
  const lock = useRef(false);
  const generationLock = useRef(false);

  const load = () => {
    setLoadError(false);
    initMeals()
      .then(() => {
        setServings(getMealContext().profile?.people ?? 2);
        setReady(true);
      })
      .catch(() => setLoadError(true));
  };

  useEffect(() => {
    if (!visible) return;
    const today = mealToday();
    setView(focusFood ? 'recipes' : initialView);
    setFocus(focusFood || null);
    setStack([{ name: 'main' }]);
    setStart(today);
    setDay(today);
    setDateText(today);
    setFilter('all');
    setSearch('');
    setSelected([]);
    setError(null);
    setNotice(null);
    setSetup(false);
    load();
  }, [visible, initialView, focusFood]);

  const ctx = getMealContext();
  const profileKey = JSON.stringify(ctx.profile);
  const previousProfile = useRef(profileKey);
  useEffect(() => {
    if (previousProfile.current !== profileKey) {
      previousProfile.current = profileKey;
      setServings(ctx.profile?.people ?? 2);
    }
  }, [profileKey, ctx.profile?.people]);

  const screen = stack[stack.length - 1];
  const push = (next: Screen) => {
    setError(null);
    setNotice(null);
    setStack((old) => [...old, next]);
  };
  const back = () => {
    setError(null);
    setStack((old) => (old.length > 1 ? old.slice(0, -1) : old));
  };
  const home = () => setStack([{ name: 'main' }]);

  const run = async (action: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (e) {
      setError(friendlyError(e, c.saveError));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const savedIds = new Set(ctx.planning.savedRecipes.map((r) => r.id));
  const all = [
    ...generated.filter((g) => !ctx.all.some((r) => r.id === g.id)),
    ...ctx.all,
  ];
  const allowed = all.filter((r) => mealAllowed(ctx.profile, r));
  const ranked = rankRecipes(allowed, ctx.profile, ctx.available, focus);
  const hiddenCount = ctx.all.length - ctx.all.filter((r) => mealAllowed(ctx.profile, r)).length;

  const dates = range === 'week' ? weekDates(start) : [day];
  const periodMeals = ctx.planning.meals.filter((m) => dates.includes(m.date));
  const allowedPeriodMeals = periodMeals.filter((m) => mealAllowed(ctx.profile, m.recipe));
  const planSource: ShoppingSource = { kind: 'plan', dates };
  const planMissing = ready ? currentMissing(planSource) : [];

  const openDetail = (recipe: StructuredRecipe, meal?: PlannedMeal) => {
    const n = meal ? recipe.servings : servings;
    const scaled = safeScale(recipe, n);
    if (!scaled) {
      setError(c.invalidServings);
      return;
    }
    setDetailServings(n);
    setDetailText(String(n));
    push({ name: 'detail', detail: { base: recipe, mealId: meal?.id, date: meal?.date } });
  };

  const openShopping = (source: ShoppingSource) => {
    setSelected([]);
    push({ name: 'shopping', source });
  };

  const openPicker = (date: string, slot: MealSlot, mealId?: string) => {
    setShowAllAlternatives(false);
    push({ name: 'pick', date, slot, mealId });
  };

  const setPeriodStart = (date: string) => {
    setStart(date);
    setDay(date);
    setDateText(date);
  };

  const move = (direction: number) => {
    const delta = direction * (range === 'week' ? 7 : 1);
    setPeriodStart(addDays(range === 'week' ? start : day, delta));
  };

  const generate = async () => {
    if (generationLock.current) return;
    generationLock.current = true;
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const result = await generateMealRecipes({ servings, focus });
      setGenerated(result.recipes);
      if (result.notice) setNotice({ text: result.notice, tone: 'warn' });
    } catch {
      setError(c.saveError);
    } finally {
      generationLock.current = false;
      setGenerating(false);
    }
  };

  const vegetarianProfile = { ...defaultFoodProfile(), diet: 'vegetariana' as const, restrictions: 'none' as const };
  const veganProfile = { ...vegetarianProfile, diet: 'vegana' as const };

  const recipeCard = (base: StructuredRecipe) => {
    const recipe = safeScale(base, servings);
    if (!recipe) return null;
    const energy = recipeEnergy(recipe);
    const missing = recipeMissing(recipe, ctx.available);
    return (
      <SoftCard
        key={base.id}
        style={[s.card, width >= 768 ? { flexGrow: 1, flexBasis: '46%', maxWidth: '100%' } : { width: '100%' }]}
      >
        <Pressable
          onPress={() => openDetail(base)}
          accessibilityRole="button"
          accessibilityLabel={c.viewRecipe(base.title)}
          style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 }, pressed && { opacity: 0.7 }]}
        >
          <Text style={s.emoji} aria-hidden accessibilityElementsHidden importantForAccessibility="no">{base.emoji || '🍽️'}</Text>
          <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
            <Text style={s.itemTitle}>{base.title}</Text>
            <Text style={p.body}>{c.meta(recipe.minutes, recipe.servings)}</Text>
            <Text style={p.muted}>{energyText(energy.perServing, 'serving')}</Text>
            <Text style={[p.muted, { color: missing.length ? colors.errorText : colors.primaryDark }]}>{c.missingCount(missing.length)}</Text>
            {mealAllowed(vegetarianProfile, base) || savedIds.has(base.id) || base.source === 'ai' ? (
              <Text style={p.muted}>
                {[
                  mealAllowed(veganProfile, base) ? c.vegan : mealAllowed(vegetarianProfile, base) ? c.vegetarian : '',
                  savedIds.has(base.id) ? c.savedLabel : '',
                  base.source === 'ai' ? c.aiSource : '',
                ].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
          </View>
          <Icon name="chevron-right" size={20} color={colors.secondary} />
        </Pressable>
      </SoftCard>
    );
  };

  const filtered = ranked.filter((r) => {
    if (focus && !usesFood(r, focus)) return false;
    if (filter === 'saved' && !savedIds.has(r.id)) return false;
    if (filter === 'vegetarian' && !mealAllowed(vegetarianProfile, r)) return false;
    if (filter === 'vegan' && !mealAllowed(veganProfile, r)) return false;
    if (MEAL_SLOTS.includes(filter as MealSlot) && !r.slots.includes(filter as MealSlot)) return false;
    const q = foldFood(search);
    return !q || foldFood([r.title, ...r.ingredients.map((i) => i.name)].join(' ')).includes(q);
  });

  const renderDay = (date: string) => {
    const meals = ctx.planning.meals.filter((m) => m.date === date);
    const compatibleMeals = meals.filter((m) => mealAllowed(ctx.profile, m.recipe));
    const energy = dayEnergy(compatibleMeals);
    const excluded = meals.length - compatibleMeals.length;
    if (excluded) energy.perServing.partial = energy.total.partial = true;

    const mealRow = (m: PlannedMeal) => {
      const ok = mealAllowed(ctx.profile, m.recipe);
      return (
        <View key={m.id} style={p.stack}>
          {ok ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={c.viewRecipe(m.recipe.title)}
              onPress={() => openDetail(m.recipe, m)}
              style={({ pressed }) => [{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.md }, pressed && { opacity: 0.7 }]}
            >
              <Text style={{ fontSize: 28 }} aria-hidden accessibilityElementsHidden importantForAccessibility="no">{m.recipe.emoji || '🍽️'}</Text>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={s.itemTitle}>{m.recipe.title}</Text>
                <Text style={p.body}>{c.servingsCount(m.recipe.servings)}</Text>
                <Text style={p.muted}>{energyText(recipeEnergy(m.recipe).perServing, 'serving')}</Text>
              </View>
              <Icon name="chevron-right" size={20} color={colors.secondary} />
            </Pressable>
          ) : (
            <Text style={p.error}>{c.incompatibleMeal}</Text>
          )}
          <View style={p.row}>
            <Button
              label={c.change}
              accessibilityLabel={c.changeLabel(c.slots[m.slot], date)}
              variant="ghost"
              disabled={busy}
              onPress={() => openPicker(date, m.slot, m.id)}
            />
            <Button
              label={c.remove}
              accessibilityLabel={c.removeLabel(c.slots[m.slot], date)}
              variant="ghost"
              disabled={busy}
              onPress={() => void run(() => removePlannedMeal(m.id))}
            />
          </View>
        </View>
      );
    };

    return (
      <SoftCard
        key={date}
        style={[s.card, range === 'week' && width >= 768 ? { flexBasis: '46%', flexGrow: 1, maxWidth: '100%' } : { width: '100%' }]}
      >
        <Text style={s.heading} accessibilityRole="header">{c.dayLong(date)}</Text>
        {meals.length ? (
          <View style={{ gap: space.xs, paddingVertical: space.xs }}>
            <Text style={[p.label, { color: colors.planDark }]}>{c.estimatedNutrition}</Text>
            <Text style={p.amount}>{energyText(energy.perServing, 'day')}</Text>
            {energy.total.known ? (
              <Text style={p.body}>{c.allPeople(energy.total.kcal, energy.total.partial)}</Text>
            ) : null}
            {energy.total.unknown.length ? (
              <Text style={p.body}>{c.unknownIngredients(energy.total.unknown)}</Text>
            ) : null}
            {excluded ? <Text style={p.body}>{c.incompatibleDay}</Text> : null}
          </View>
        ) : null}
        {MEAL_SLOTS.map((slot) => {
          const rows = meals.filter((m) => m.slot === slot);
          return (
            <View key={slot} style={[p.divider, { paddingTop: space.md }]}>
              <View style={[p.between, { justifyContent: 'space-between' }]}>
                <Text style={[s.itemTitle, { color: colors.planDark, flexShrink: 1 }]}>{c.slots[slot]}</Text>
                {!rows.length && slot !== 'adicional' ? (
                  <Button
                    label={c.choose}
                    accessibilityLabel={c.chooseLabel(c.slots[slot], date)}
                    variant="ghost"
                    disabled={busy}
                    onPress={() => openPicker(date, slot)}
                  />
                ) : null}
                {slot === 'adicional' ? (
                  <Button
                    label={c.addAdditional}
                    accessibilityLabel={`${c.addAdditional}, ${c.dayLong(date)}`}
                    variant="ghost"
                    wrap
                    disabled={busy}
                    onPress={() => openPicker(date, slot)}
                  />
                ) : null}
              </View>
              {rows.map(mealRow)}
            </View>
          );
        })}
      </SoftCard>
    );
  };

  let content = null;
  let footer = null;

  if (ready && screen.name === 'main') {
    content = (
      <>
        <View style={p.row}>
          <Choice label={c.recipes} compact tone="plan" selected={view === 'recipes'} onPress={() => setView('recipes')} />
          <Choice label={c.planTitle} compact tone="plan" selected={view === 'plan'} onPress={() => setView('plan')} />
        </View>

        <SoftCard style={s.card}>
          <Text style={p.body}>
            {ctx.profile
              ? c.profile(ctx.profile.people, DIETS.find((d) => d.id === ctx.profile?.diet)?.label || '')
              : c.noProfile}
          </Text>
          {ctx.profile?.customDiet ? <Text style={p.muted}>{c.customPreferences(ctx.profile.customDiet)}</Text> : null}
          {ctx.profile && (ctx.profile.allergies.length || ctx.profile.intolerances.length || ctx.profile.avoids.length) ? (
            <Text style={p.error}>
              {c.restrictions([...new Set([...ctx.profile.allergies, ...ctx.profile.intolerances, ...ctx.profile.avoids])].join(', '))}
            </Text>
          ) : null}
          {ctx.profile?.dislikes.length ? <Text style={p.muted}>{c.dislikes(ctx.profile.dislikes.join(', '))}</Text> : null}
          <ServingsControl value={servings} onChange={setServings} />
          {hiddenCount ? <Text style={p.muted}>{c.hidden(hiddenCount)}</Text> : null}
          <Button
            label={c.availableFoods}
            variant="ghost"
            wrap
            onPress={() => setShowAvailable((v) => !v)}
          />
          {showAvailable ? (
            <View style={p.stack}>
              <Text style={p.muted}>{c.availabilityHint}</Text>
              {ctx.available.length ? ctx.available.map((a, index) => (
                <View key={index} style={p.divider}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <ProductIcon name={a.name} size={22} />
                    <Text style={[s.itemTitle, { flexShrink: 1 }]}>
                      {a.name}: <Text style={s.quantity}>{c.quantity(a.qty, a.unit)}</Text>
                    </Text>
                  </View>
                  <Text style={p.muted}>
                    {a.source === 'cart' ? c.cartSource : c.purchaseSource}
                    {a.expires ? <Text style={{ color: colors.expiry }}>{` · ${c.expires(formatDate(a.expires))}`}</Text> : null}
                  </Text>
                </View>
              )) : <Text style={p.body}>{c.noAvailable}</Text>}
            </View>
          ) : null}
        </SoftCard>

        {view === 'recipes' ? (
          <>
            {focus ? (
              <Notice text={c.focus(focus)} action={c.clearFocus} onAction={() => setFocus(null)} />
            ) : null}
            <Field label={c.search} value={search} onChangeText={setSearch} accessibilityLabel={c.search} />
            <View style={p.row}>
              {([
                ['all', c.all],
                ...MEAL_SLOTS.map((slot) => [slot, c.slots[slot]]),
                ['vegetarian', c.vegetarian],
                ['vegan', c.vegan],
                ['saved', c.saved],
              ] as Array<[Filter, string]>).map(([id, label]) => (
                <Choice key={id} compact tone="plan" label={label} selected={filter === id} onPress={() => setFilter(id)} />
              ))}
            </View>
            <Button
              label={generating ? c.generating : c.generate}
              variant="plan"
              wrap
              disabled={generating || busy}
              onPress={() => void generate()}
            />
            {generated.length ? <Text style={s.heading} accessibilityRole="header">{c.generated}</Text> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {filtered.map(recipeCard)}
            </View>
            {!filtered.length ? (
              <Notice text={focus ? `${c.emptyRecipes} ${c.emptyFocus}` : c.emptyRecipes} />
            ) : null}
            <Text style={[p.muted, { color: colors.text }]}>{c.energyDisclaimer}</Text>
          </>
        ) : (
          <>
            <View style={p.row}>
              <Choice
                compact
                tone="plan"
                label={c.daily}
                selected={range === 'day'}
                onPress={() => {
                  setRange('day');
                  setPeriodStart(day);
                }}
              />
              <Choice
                compact
                tone="plan"
                label={c.weekly}
                selected={range === 'week'}
                onPress={() => {
                  setRange('week');
                  setPeriodStart(day);
                }}
              />
            </View>
            <SoftCard style={s.card}>
              <View style={[p.between, { flexWrap: 'nowrap' }]}>
                <IconButton
                  accessibilityLabel={range === 'week' ? c.previousWeek : c.previousDay}
                  onPress={() => move(-1)}
                  icon="chevron-left"
                />
                <Text style={[s.itemTitle, { flex: 1, minWidth: 0, textAlign: 'center' }]}>
                  {range === 'week' ? c.weekRange(dates[0], dates[6]) : c.dayLong(day)}
                </Text>
                <IconButton
                  accessibilityLabel={range === 'week' ? c.nextWeek : c.nextDay}
                  onPress={() => move(1)}
                  icon="chevron-right"
                />
              </View>
              <Field
                label={range === 'week' ? c.startDate : c.date}
                value={dateText}
                placeholder={c.datePlaceholder}
                accessibilityLabel={range === 'week' ? c.startDate : c.date}
                onChangeText={(v) => {
                  setDateText(v);
                  if (validDateOnly(v)) {
                    setStart(v);
                    setDay(v);
                  }
                }}
                error={validDateOnly(dateText) ? null : c.invalidDate}
              />
              {range === 'week' ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs }}>
                  {dates.map((d) => (
                    <Choice
                      key={d}
                      compact
                      tone="plan"
                      label={c.dayShort(d)}
                      accessibilityLabel={c.dayLong(d)}
                      selected={day === d}
                      onPress={() => setDay(d)}
                    />
                  ))}
                </ScrollView>
              ) : null}
            </SoftCard>

            {!periodMeals.length ? <Notice text={c.emptyPlan} /> : null}
            {setup || !periodMeals.length ? (
              <SoftCard style={s.card}>
                <Text style={s.heading} accessibilityRole="header">{c.planTitle}</Text>
                <Text style={p.label}>{c.include}</Text>
                <View style={p.row}>
                  {MEAL_SLOTS.map((slot) => (
                    <Choice
                      key={slot}
                      compact
                      tone="plan"
                      multiple
                      label={c.slots[slot]}
                      selected={slots.includes(slot)}
                      onPress={() => setSlots((old) => old.includes(slot) ? old.filter((x) => x !== slot) : [...old, slot])}
                    />
                  ))}
                </View>
                <Text style={p.muted}>{c.preservePlan}</Text>
                <Button
                  label={busy ? c.saving : c.createPlan}
                  variant="plan"
                  wrap
                  disabled={busy || !slots.length || !validDateOnly(dateText)}
                  onPress={() => void run(async () => {
                    const count = await createMealPlan({ dates, slots, servings, generated });
                    setSetup(false);
                    setNotice({ text: c.createdPlan(count), tone: 'info' });
                  })}
                />
                <Button
                  label={setup ? c.cancel : c.manual}
                  variant="ghost"
                  wrap
                  onPress={() => {
                    if (setup) setSetup(false);
                    else openPicker(day, 'desayuno');
                  }}
                />
              </SoftCard>
            ) : (
              <Button label={c.planTitle} variant="plan" wrap onPress={() => setSetup(true)} />
            )}

            <Text style={[p.muted, { color: colors.text }]}>{c.energyDisclaimer}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {range === 'week' && width >= 768
                ? dates.map(renderDay)
                : [renderDay(day)]}
            </View>
          </>
        )}
      </>
    );
    if (view === 'plan' && allowedPeriodMeals.length) {
      footer = (
        <Button
          label={c.seeMissing(planMissing.length)}
          variant="plan"
          wrap
          onPress={() => openShopping(planSource)}
        />
      );
    }
  }

  if (ready && screen.name === 'detail') {
    const detail = screen.detail;
    const recipe = safeScale(detail.base, detailServings);
    const parsed = parseDecimal(detailText);
    const inputValid = parsed != null && validServings(parsed) && !!recipe && !!safeScale(detail.base, parsed);
    if (!mealAllowed(ctx.profile, detail.base)) {
      content = <Notice tone="warn" text={c.incompatible} />;
    } else if (recipe) {
      const stored = ctx.planning.savedRecipes.find((r) => r.id === recipe.id);
      const saved = !!stored && JSON.stringify(stored) === JSON.stringify(validateRecipe(recipe));
      const planned = detail.mealId ? ctx.planning.meals.find((m) => m.id === detail.mealId) : undefined;
      content = (
        <>
          <MealRecipeDetail
            servingsControl={(
            <ServingsControl
              value={detailServings}
              text={detailText}
              onText={(v) => {
                setDetailText(v);
                const n = parseDecimal(v);
                if (n != null && validServings(n) && safeScale(detail.base, n)) setDetailServings(n);
              }}
              onChange={(n) => {
                if (safeScale(detail.base, n)) {
                  setDetailServings(n);
                  setDetailText(String(n));
                } else {
                  setError(c.invalidServings);
                }
              }}
            />
            )}
            recipe={recipe}
            available={ctx.available}
            date={detail.date}
            saved={saved}
            busy={busy}
            onSave={() => void run(async () => {
              if (!inputValid) throw new Error(c.invalidServings);
              await saveMealRecipe(recipe);
              setNotice({ text: c.savedNotice, tone: 'info' });
            })}
            onDelete={() => void run(() => deleteSavedMealRecipe(recipe.id))}
          />
          {stored && !saved ? (
            <Button
              label={c.deleteSaved}
              variant="danger"
              wrap
              disabled={busy}
              onPress={() => void run(() => deleteSavedMealRecipe(recipe.id))}
            />
          ) : null}
        </>
      );
      const missing = recipeMissing(recipe, ctx.available, detail.date);
      footer = (
        <>
          <Button
            label={planned ? c.savePlanChanges : c.addToPlan}
            variant="plan"
            wrap
            disabled={busy || !inputValid}
            onPress={() => {
              if (planned) {
                void run(async () => {
                  await setPlannedMeal({ date: planned.date, slot: planned.slot, recipe, mealId: planned.id });
                  back();
                  setNotice({ text: c.planUpdated, tone: 'info' });
                });
              } else {
                push({ name: 'assign', recipe });
              }
            }}
          />
          {missing.length ? (
            <Button
              label={c.addMissing}
              variant="ghost"
              wrap
              disabled={busy || !inputValid}
              onPress={() => openShopping({ kind: 'recipe', recipe, date: detail.date })}
            />
          ) : null}
        </>
      );
    }
  }

  if (ready && screen.name === 'assign') {
    content = mealAllowed(ctx.profile, screen.recipe) ? (
      <MealAssignment
        recipe={screen.recipe}
        initialDate={day}
        meals={ctx.planning.meals.map((m) =>
          mealAllowed(ctx.profile, m.recipe)
            ? m
            : { ...m, recipe: { ...m.recipe, title: c.incompatibleMeal } },
        )}
        busy={busy}
        onAssign={(date, slot) => void run(async () => {
          await setPlannedMeal({ date, slot, recipe: screen.recipe });
          setPeriodStart(date);
          setView('plan');
          home();
          setNotice({ text: c.planUpdated, tone: 'info' });
        })}
      />
    ) : <Notice tone="warn" text={c.incompatible} />;
  }

  if (ready && screen.name === 'pick') {
    const current = screen.mealId ? ctx.planning.meals.find((m) => m.id === screen.mealId) : undefined;
    const n = current?.recipe.servings ?? servings;
    const candidates = ranked.filter(
      (r) => r.slots.includes(screen.slot) && r.id !== current?.recipe.id && !!safeScale(r, n),
    );
    const shown = current && !showAllAlternatives ? candidates.slice(0, 3) : candidates;
    content = (
      <>
        <Text style={s.heading} accessibilityRole="header">
          {c.alternatives} · {c.slots[screen.slot]}
        </Text>
        <Text style={p.body}>{c.dayLong(screen.date)} · {c.servingsCount(n)}</Text>
        {shown.map((r) => {
          const scaled = safeScale(r, n)!;
          return (
            <SoftCard key={r.id} style={s.card}>
              <View style={s.hero}>
                <Text style={s.emoji} aria-hidden accessibilityElementsHidden importantForAccessibility="no">{r.emoji || '🍽️'}</Text>
                <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
                  <Text style={s.itemTitle}>{r.title}</Text>
                  <Text style={p.body}>{c.meta(r.minutes, n)}</Text>
                </View>
              </View>
              <Text style={p.muted}>{energyText(recipeEnergy(scaled).perServing, 'serving')}</Text>
              <Button
                variant="secondary"
                label={current ? c.confirmReplace : c.choose}
                accessibilityLabel={`${current ? c.confirmReplace : c.choose}: ${r.title}`}
                wrap
                disabled={busy}
                onPress={() => void run(async () => {
                  await setPlannedMeal({
                    date: screen.date,
                    slot: screen.slot,
                    recipe: scaled,
                    mealId: screen.mealId,
                  });
                  back();
                  setNotice({ text: c.planUpdated, tone: 'info' });
                })}
              />
            </SoftCard>
          );
        })}
        {!candidates.length ? <Notice text={c.noAlternatives} /> : null}
        {shown.length < candidates.length ? (
          <Button label={c.moreAlternatives} variant="ghost" onPress={() => setShowAllAlternatives(true)} />
        ) : null}
      </>
    );
  }

  if (ready && screen.name === 'shopping') {
    const missing = currentMissing(screen.source);
    content = (
      <MealShopping
        missing={missing}
        selected={selected}
        onChange={setSelected}
        cart={ctx.cart}
        disabled={busy}
      />
    );
    footer = (
      <Button
        label={busy ? c.saving : c.addSelected(selected.length)}
        wrap
        disabled={busy || !selected.length}
        onPress={() => void run(async () => {
          try {
            const result = await addMealIngredients(screen.source, selected, true);
            setSelected([]);
            setNotice({
              text: [c.added(result.added), result.skipped.length ? c.skipped(result.skipped) : ''].filter(Boolean).join(' '),
              tone: 'info',
            });
          } catch (e) {
            setSelected([]);
            throw e;
          }
        })}
      />
    );
  }

  return (
    <FeaturePage
      visible={visible}
      title={view === 'plan' ? c.planTitle : c.title}
      onClose={onClose}
      onBack={stack.length > 1 ? back : undefined}
      scrollKey={`${view}:${stack.length}:${screen.name}`}
      footer={footer}
    >
      {stack.length > 1 ? (
        <Button label={c.back} icon="chevron-left" variant="ghost" onPress={back} style={{ alignSelf: 'flex-start' }} />
      ) : null}
      {error ? <Notice tone="error" text={error} /> : null}
      {notice ? <Notice tone={notice.tone} text={notice.text} /> : null}
      {loadError ? (
        <Notice tone="error" text={c.loadError} action={c.retry} onAction={load} />
      ) : !ready ? (
        <Loading text={c.loading} />
      ) : content}
    </FeaturePage>
  );
}
