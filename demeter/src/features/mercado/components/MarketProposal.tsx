import { ProductIcon } from '../../../shared/ProductIcon';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { FOOD_GROUPS, foldFood, parseMoney } from '../../../domain/food';
import {
  budgetSubstitutions,
  coveredByPantry,
  defaultProposalOptions,
  expiryPantry,
  initialMarketProfile,
  marketFoodConflict,
  mealAlternatives,
  priceBook,
  proposalGroup,
  proposalBudgetRef,
  proposalPrice,
  proposalTotals,
  validMarketProfile,
  weeklyQty,
} from '../../../domain/marketProposal';
import { DIETS, splitFoodList, type DietId, type FoodProfile, type MarketStyle, type ProposalItem } from '../../../domain/planning';
import type { ProposalOptions } from '../../../domain/proposalPlan';
import {
  addMarketProposalToCart,
  cancelMarketProposal,
  deleteMarketProfile,
  editMarketProposal,
  editMarketProposalQuantity,
  savedProposalOptions,
  type ProposalEdit,
  generateMarketProposal,
  marketProposalInCart,
  parseProposalQuantity,
  type MarketProposalError,
} from '../../../services/marketProposal';
import { getActiveTrip, getPlanning, getState, initStore, subscribe, updateActiveTripBudget } from '../../../services/store';
import { formatCop, formatUnit } from '../../../shared/format';
import {
  Choice,
  FeaturePage,
  Field,
  Loading,
  Notice,
  Stepper,
  planningStyles as p,
  useStoreTick,
} from '../../../shared/planningUi';
import { colors, fonts, radius, space, typography } from '../../../shared/theme';
import { Illustration, type IllustrationName } from '../../../shared/assets';
import { Icon } from '../../../shared/icons';
import { Button, IconButton, Input, SoftCard } from '../../../shared/ui';
import { uiCopy } from '../../../shared/uiCopy';
import { proposalCopy as c } from '../../../shared/copy/proposal';
import { Action, ItemEditor, ItemUsage, MealsPanel, PantryPicker, SlotsPicker, Substitutions, VarietyPicker, priceLabel } from './MarketProposalPlan';
type RestrictionKey = 'allergies' | 'intolerances' | 'avoids' | 'dislikes';
const RESTRICTIONS: RestrictionKey[] = ['allergies', 'intolerances', 'avoids', 'dislikes'];
const SUGGESTIONS: Record<RestrictionKey, string[]> = {
  allergies: ['Maní', 'Leche', 'Huevo', 'Gluten', 'Mariscos', 'Soya'],
  intolerances: ['Lactosa', 'Gluten', 'Soya'],
  avoids: ['Cerdo', 'Carne', 'Pescado', 'Cebolla'],
  dislikes: ['Cilantro', 'Cebolla', 'Brócoli', 'Champiñones'],
};
const STEP_IMAGES: IllustrationName[] = ['personas', 'duracion', 'preferencias', 'restricciones', 'presupuesto'];
const DISCRETE = ['und', 'paq', 'lata', 'bolsa', 'cubeta', 'botella'];

type Draft = {
  peopleMode: '1' | '2' | '3' | 'more' | 'custom' | null;
  people: string;
  daysMode: '7' | '14' | '30' | 'custom' | null;
  days: string;
  diet: DietId;
  customDiet: string;
  restrictionMode: '' | 'none' | 'declared' | 'undisclosed';
  restrictionKeys: RestrictionKey[];
  foods: Record<RestrictionKey, string>;
  style: MarketStyle;
  budget: string;
  plan: ProposalOptions;
};

function toDraft(profile: FoodProfile, fresh = false): Draft {
  return {
    plan: fresh ? defaultProposalOptions(profile) : savedProposalOptions(),
    peopleMode: fresh ? null : profile.people <= 3 ? String(profile.people) as '1' | '2' | '3' : 'more',
    people: String(profile.people),
    daysMode: fresh ? null : [7, 14, 30].includes(profile.days) ? String(profile.days) as '7' | '14' | '30' : 'custom',
    days: String(profile.days),
    diet: profile.diet,
    customDiet: profile.customDiet,
    restrictionMode: fresh ? '' : profile.restrictions,
    restrictionKeys: fresh ? [] : RESTRICTIONS.filter((k) => profile[k].length > 0),
    foods: {
      allergies: profile.allergies.join(', '),
      intolerances: profile.intolerances.join(', '),
      avoids: profile.avoids.join(', '),
      dislikes: profile.dislikes.join(', '),
    },
    style: profile.style,
    budget: profile.budget == null ? '' : String(profile.budget),
  };
}

function integer(text: string, min: number, max: number) {
  if (!/^\d+$/.test(text.trim())) return null;
  const n = Number(text.trim());
  return n >= min && n <= max ? n : null;
}

function stepError(d: Draft, step: number) {
  return step === 1 && !d.plan.slots.length ? c.slotsRequired : c.invalid[step];
}

function stepValid(d: Draft, step: number): boolean {
  if (step === 0) return d.peopleMode != null && integer(d.people, d.peopleMode === 'more' ? 4 : 1, 30) != null;
  if (step === 1) return d.daysMode != null && integer(d.days, 1, 90) != null && d.plan.slots.length > 0;
  if (step === 2) return d.diet !== 'personalizada' || d.customDiet.trim().length <= 300;
  if (step === 3) {
    if (d.restrictionMode !== 'declared') return true;
    return d.restrictionKeys.length > 0 && d.restrictionKeys.every((k) => {
      const parts = d.foods[k].split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
      return parts.length > 0 && parts.length <= 40 && parts.every((s) => s.length <= 80);
    });
  }
  if (!d.budget.trim()) return true;
  const budget = parseMoney(d.budget);
  return budget != null && budget >= 1 && budget <= 100000000;
}

function toProfile(d: Draft): FoodProfile | null {
  for (let i = 0; i < 5; i++) if (!stepValid(d, i)) return null;
  const declared = d.restrictionMode === 'declared';
  const foods = (k: RestrictionKey) => declared && d.restrictionKeys.includes(k) ? splitFoodList(d.foods[k]) : [];
  return validMarketProfile({
    people: Number(d.people),
    days: Number(d.days),
    diet: d.diet,
    customDiet: d.diet === 'personalizada' ? d.customDiet.trim() : '',
    restrictions: declared ? 'declared' : d.restrictionMode === 'none' ? 'none' : 'undisclosed',
    allergies: foods('allergies'),
    intolerances: foods('intolerances'),
    avoids: foods('avoids'),
    dislikes: foods('dislikes'),
    style: d.style,
    budget: d.budget.trim() ? parseMoney(d.budget) : null,
    updatedAt: new Date().toISOString(),
  });
}

function duration(days: number) {
  return c.daysSummary(days);
}

function dietLabel(profile: FoodProfile) {
  const label = DIETS.find((d) => d.id === profile.diet)?.label || profile.diet;
  return profile.diet === 'personalizada' && profile.customDiet ? `${label}: ${profile.customDiet}` : label;
}

function restrictionSummary(profile: FoodProfile) {
  if (profile.restrictions === 'none') return c.none;
  if (profile.restrictions === 'undisclosed') return c.skipped;
  return RESTRICTIONS.filter((k) => profile[k].length)
    .map((k) => `${c.restrictions[k]}: ${profile[k].join(', ')}`)
    .join('\n');
}

type ViewName = 'wizard' | 'loading' | 'error' | 'saved' | 'results';

export function MarketProposal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  useStoreTick(subscribe);
  const { width } = useWindowDimensions();
  const desktop = width >= 768;
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [view, setView] = useState<ViewName>('wizard');
  const [step, setStep] = useState(0);
  const [single, setSingle] = useState(false);
  const [fresh, setFresh] = useState(true);
  const [draft, setDraft] = useState<Draft>(() => toDraft(initialMarketProfile(), true));
  const [baseline, setBaseline] = useState('');
  const [error, setError] = useState('');
  const [failure, setFailure] = useState<{ error: MarketProposalError; local: ProposalItem[] } | null>(null);
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  const [confirmation, setConfirmation] = useState<'delete' | 'exit' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [weeklyOnly, setWeeklyOnly] = useState(false);
  const [editing, setEditing] = useState(false);
  const cartLock = useRef(false);
  const generateLock = useRef(false);
  const session = useRef(0);
  const heading = useRef<ComponentRef<typeof Text>>(null);
  const quantityRef = useRef(quantities);
  quantityRef.current = quantities;

  const planning = getPlanning();
  const saved = planning.profile;
  const proposal = planning.proposal;
  const trips = getState().trips;
  const book = useMemo(() => priceBook(trips), [trips, ready, proposal?.createdAt]);
  const substitutions = useMemo(
    () => (saved && proposal?.plan ? budgetSubstitutions({ items: proposal.items, plan: proposal.plan }, { ...saved, budget: proposalBudgetRef(saved, Number(getState().settings.monthlyBudget) || 0) }, book) : []),
    [saved, proposal, book],
  );

  function startFresh() {
    const d = toDraft(initialMarketProfile(), true);
    setDraft(d);
    setBaseline(JSON.stringify(d));
    setFresh(true);
    setSingle(false);
    setStep(0);
    setError('');
    setNotice('');
    setFailure(null);
    setView('wizard');
  }

  function restore() {
    const profile = getPlanning().profile;
    setQuantities({});
    setSelected([]);
    setExpanded(null);
    setWeeklyOnly(false);
    setError('');
    setNotice('');
    setFailure(null);
    setConfirmation(null);
    setSingle(false);
    if (profile) {
      const d = toDraft(profile);
      setDraft(d);
      setBaseline(JSON.stringify(d));
      setFresh(false);
      setView('saved');
    } else {
      startFresh();
    }
  }

  useEffect(() => {
    if (!visible) return;
    const current = ++session.current;
    setReady(false);
    setLoadError(false);
    initStore().then(() => {
      if (session.current !== current) return;
      restore();
      setReady(true);
    }).catch(() => {
      if (session.current === current) setLoadError(true);
    });
    return () => {
      session.current++;
      if (generateLock.current) cancelMarketProposal();
      generateLock.current = false;
    };
    // Reinicia el flujo únicamente al abrir o cerrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    if (!visible || !ready || Platform.OS !== 'web') return;
    const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"], [aria-modal="true"]'));
    const scope = dialogs[dialogs.length - 1];
    const stepHeading = view === 'wizard' && scope
      ? Array.from(scope.querySelectorAll<HTMLElement>('[role="heading"], h1, h2, h3, h4, h5, h6'))
          .find((h) => h.textContent === c.questions[step])
      : null;
    const el = (heading.current as unknown as HTMLElement | null) || stepHeading;
    if (el?.focus) {
      el.setAttribute('tabindex', '-1');
      el.focus({ preventScroll: true });
      let parent = el.parentElement;
      while (parent) {
        if (parent.scrollTop > 0) parent.scrollTop = 0;
        parent = parent.parentElement;
      }
    }
  }, [visible, ready, view, step]);

  const savedDraftChanged = !fresh && saved != null && JSON.stringify(draft) !== JSON.stringify(toDraft(saved));
  const dirty = ((view === 'wizard' || view === 'error') && baseline !== '' && JSON.stringify(draft) !== baseline) ||
    (view === 'saved' && savedDraftChanged);

  async function flushQuantities() {
    const current = getPlanning().proposal;
    if (!current) return true;
    let ok = true;
    for (const item of current.items) {
      const text = quantityRef.current[item.id];
      if (text == null) continue;
      const qty = parseProposalQuantity(text, item.unit);
      if (qty == null) {
        ok = false;
        continue;
      }
      if (qty !== item.qty) {
        try {
          await editMarketProposalQuantity(item.id, qty, current.createdAt);
        } catch {
          ok = false;
        }
      }
    }
    return ok;
  }

  function closeNow() {
    if (generateLock.current) {
      cancelMarketProposal();
      generateLock.current = false;
    }
    setConfirmation(null);
    onClose();
  }

  function requestClose() {
    if (adding || deleting) return;
    if (dirty || view === 'loading') {
      setConfirmation('exit');
      return;
    }
    if (view === 'results') {
      void flushQuantities().then((ok) => {
        if (ok) closeNow();
        else setConfirmation('exit');
      });
      return;
    }
    closeNow();
  }

  function patch(change: Partial<Draft>) {
    setDraft((d) => ({ ...d, ...change }));
    setError('');
  }

  function editProfile(at = 0, only = false) {
    if (!saved) return;
    if (view !== 'saved' || !savedDraftChanged) {
      const d = toDraft(saved);
      setDraft(d);
      setBaseline(JSON.stringify(d));
    }
    setFresh(false);
    setSingle(only);
    setStep(at);
    setError('');
    setNotice('');
    setView('wizard');
  }


  async function generate(d: Draft = draft, localOnly = false) {
    if (generateLock.current) return;
    const profile = toProfile(d);
    if (!profile) {
      const invalid = [0, 1, 2, 3, 4].find((i) => !stepValid(d, i)) ?? 0;
      setStep(invalid);
      setError(stepError(d, invalid));
      setView('wizard');
      return;
    }
    generateLock.current = true;
    const current = session.current;
    setView('loading');
    setError('');
    setNotice('');
    try {
      const result = await generateMarketProposal(profile, { localOnly, plan: d.plan });
      if (current !== session.current) return;
      if (result.ok) {
        setSelected([]);
        setQuantities({});
        setExpanded(null);
        setWeeklyOnly(false);
        setBaseline(JSON.stringify(d));
        setFresh(false);
        setSingle(false);
        setFailure(null);
        setView('results');
      } else if (result.error !== 'cancelled') {
        setFailure({ error: result.error, local: result.local });
        setView('error');
      }
    } catch {
      if (current === session.current) {
        setFailure({ error: 'failed', local: [] });
        setView('error');
      }
    } finally {
      if (current === session.current) generateLock.current = false;
    }
  }

  function advance(d: Draft) {
    setDraft(d);
    setError('');
    if (single) {
      setSingle(false);
      setView('saved');
      return;
    }
    if (step < 4) setStep(step + 1);
    else void generate(d);
  }

  function next() {
    if (!stepValid(draft, step)) {
      setError((step === 0 && !draft.peopleMode) || (step === 1 && !draft.daysMode) ? c.choose : stepError(draft, step));
      return;
    }
    advance(draft);
  }

  function skip() {
    // Al modificar, omitir conserva la respuesta guardada, incluidas las alergias.
    const source = !fresh && saved ? saved : initialMarketProfile();
    const base = toDraft(source, !(!fresh && saved));
    const d = { ...draft };
    if (step === 2) {
      d.diet = base.diet;
      d.customDiet = base.customDiet;
    } else if (step === 3) {
      d.restrictionMode = !fresh && saved ? base.restrictionMode : 'undisclosed';
      d.restrictionKeys = !fresh && saved ? base.restrictionKeys : [];
      d.foods = { ...base.foods };
      if (fresh || !saved) d.foods = { allergies: '', intolerances: '', avoids: '', dislikes: '' };
    } else if (step === 4) {
      d.style = base.style;
      d.budget = base.budget;
      d.plan = { ...d.plan, variety: base.plan.variety, pantry: base.plan.pantry };
    }
    advance(d);
  }

  function back() {
    setError('');
    if (single) {
      setSingle(false);
      setView('saved');
    } else if (step > 0) {
      setStep(step - 1);
    } else if (saved) {
      if (!fresh && savedDraftChanged) setView('saved');
      else restore();
    }
  }

  function toggleRestriction(key: RestrictionKey) {
    const active = draft.restrictionMode === 'declared' && draft.restrictionKeys.includes(key);
    const keys = active
      ? draft.restrictionKeys.filter((k) => k !== key)
      : [...(draft.restrictionMode === 'declared' ? draft.restrictionKeys : []), key];
    patch({
      restrictionMode: keys.length ? 'declared' : '',
      restrictionKeys: keys,
      foods: { ...draft.foods, [key]: active ? '' : draft.foods[key] },
    });
  }

  function toggleSuggestion(key: RestrictionKey, food: string) {
    const list = splitFoodList(draft.foods[key]);
    const exists = list.some((x) => foldFood(x) === foldFood(food));
    const nextList = exists ? list.filter((x) => foldFood(x) !== foldFood(food)) : [...list, food];
    patch({ foods: { ...draft.foods, [key]: nextList.join(', ') } });
  }

  async function removeProfile() {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteMarketProfile();
      setConfirmation(null);
      setQuantities({});
      setSelected([]);
      startFresh();
    } catch {
      setConfirmation(null);
      setError(c.errors.storage);
    } finally {
      setDeleting(false);
    }
  }

  const items = (proposal?.items || []).filter((item) => !marketFoodConflict(saved, item.name));

  function quantityText(item: ProposalItem) {
    return quantities[item.id] ?? String(item.qty);
  }

  function currentItem(item: ProposalItem): ProposalItem {
    const qty = parseProposalQuantity(quantityText(item), item.unit);
    return qty == null ? item : { ...item, qty };
  }

  const available = items.filter((item) => !marketProposalInCart(item.name));
  const chosen = available.filter((item) => selected.includes(item.id));

  async function add(list: ProposalItem[]) {
    if (cartLock.current || !proposal || !list.length) return;
    const entries = list.map((item) => {
      const qty = parseProposalQuantity(quantityText(item), item.unit);
      const week = qty != null && weeklyOnly && saved ? weeklyQty({ ...item, qty }, saved.days) : null;
      return { id: item.id, qty: week ?? qty };
    });
    if (entries.some((e) => e.qty == null)) {
      const bad = list.find((item) => parseProposalQuantity(quantityText(item), item.unit) == null)!;
      setError(c.invalidQuantity(DISCRETE.includes(bad.unit)));
      return;
    }
    cartLock.current = true;
    setAdding(true);
    setError('');
    setNotice('');
    try {
      const result = await addMarketProposalToCart(
        entries.map((e) => ({ id: e.id, qty: e.qty! })),
        proposal.createdAt,
      );
      setSelected((ids) => ids.filter((id) => !list.some((item) => item.id === id)));
      setNotice(c.added(result.added, result.skipped.length));
      if (!(await flushQuantities())) setError(c.errors.storage);
    } catch {
      setError(c.cartError);
    } finally {
      cartLock.current = false;
      setAdding(false);
    }
  }

  async function edit(change: ProposalEdit) {
    if (!proposal || editing) return;
    setEditing(true);
    setError('');
    setNotice('');
    try {
      await flushQuantities();
      await editMarketProposal(change, proposal.createdAt);
      setQuantities({});
      if (change.kind === 'ingredient' || change.kind === 'substitution') setExpanded(null);
      setNotice(c.applied);
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      setError(change.kind === 'ingredient' ? (code === 'conflict' ? c.conflict(change.to) : c.invalidSwap) : c.editError);
    } finally {
      setEditing(false);
    }
  }

  function changeQuantity(item: ProposalItem, text: string) {
    setQuantities((q) => ({ ...q, [item.id]: text }));
    setError('');
  }

  function nudge(item: ProposalItem, direction: 1 | -1) {
    const current = parseProposalQuantity(quantityText(item), item.unit) ?? item.qty;
    const delta = DISCRETE.includes(item.unit) ? 1 : item.unit === 'g' || item.unit === 'ml' ? 50 : 0.25;
    const value = Math.round((current + direction * delta) * 1000) / 1000;
    if (value <= 0 || value > 100000) return;
    changeQuantity(item, String(value));
    if (proposal) {
      void editMarketProposalQuantity(item.id, value, proposal.createdAt).catch(() => setError(c.errors.storage));
    }
  }

  function wizard() {
    return (
      <Stepper
        step={step}
        total={5}
        title={c.questions[step]}
        description={c.hints[step]}
        illustration={STEP_IMAGES[step]}
      >
        <View style={styles.stepContent}>
        {fresh && saved && step === 0 ? <Notice text={c.freshHint} /> : null}

        {step === 0 ? (
          <>
            <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel={c.questions[0]}>
              {(['1', '2', '3', 'more', 'custom'] as const).map((mode, index) => (
                  <Choice key={mode} variant="row"
                    label={c.people[index]}
                    selected={draft.peopleMode === mode}
                    onPress={() => patch({
                      peopleMode: mode,
                      people: mode === 'more'
                        ? (Number(draft.people) >= 4 && draft.peopleMode === 'more' ? draft.people : '4')
                        : mode === 'custom'
                          ? (draft.peopleMode ? draft.people : '')
                          : mode,
                    })}
                  />
              ))}
            </View>
            {draft.peopleMode === 'more' || draft.peopleMode === 'custom' ? (
              <Field label={c.peopleCount} value={draft.people} onChangeText={(people) => patch({ people })} numeric />
            ) : null}
          </>
        ) : null}

        {step === 1 ? (
          <>
            <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel={c.questions[1]}>
              {(['7', '14', '30', 'custom'] as const).map((mode, index) => (
                  <Choice key={mode} variant="row"
                    label={c.days[index]}
                    selected={draft.daysMode === mode}
                    onPress={() => patch({ daysMode: mode, days: mode === 'custom' ? (draft.daysMode === 'custom' ? draft.days : '') : mode })}
                  />
              ))}
            </View>
            {draft.daysMode === 'custom' ? (
              <Field label={c.daysCount} value={draft.days} onChangeText={(days) => patch({ days })} numeric />
            ) : null}
            <SlotsPicker value={draft.plan.slots} onChange={(slots) => patch({ plan: { ...draft.plan, slots } })} />
          </>
        ) : null}

        {step === 2 ? (
          <>
            <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel={c.questions[2]}>
              {DIETS.map((diet) => (
                  <Choice key={diet.id} variant="row" label={diet.label} icon={diet.icon} selected={draft.diet === diet.id} onPress={() => patch({ diet: diet.id })} />
              ))}
            </View>
            {draft.diet === 'personalizada' ? (
              <View style={p.stack}>
                <Field
                  label={c.customDiet}
                  value={draft.customDiet}
                  onChangeText={(customDiet) => patch({ customDiet })}
                  placeholder={c.customDietPlaceholder}
                  multiline
                />
                <Text style={styles.hint}>{c.customDietHint}</Text>
              </View>
            ) : null}
          </>
        ) : null}

        {step === 3 ? (
          <View>
            {RESTRICTIONS.map((key, index) => {
              const active = draft.restrictionMode === 'declared' && draft.restrictionKeys.includes(key);
              return (
                <View key={key}>
                  <Choice
                    variant="row"
                    multiple
                    label={c.restrictions[key]}
                    description={c.restrictionDescriptions[key]}
                    icon={['⚠️', '🩺', '🚫', '👅'][index]}
                    selected={active}
                    onPress={() => toggleRestriction(key)}
                  />
                  {active ? (
                    <View style={styles.restrictionDetails}>
                      {key === 'allergies' ? <Notice text={uiCopy.planning.allergyWarning} tone="warn" /> : null}
                      <View style={{ gap: space.xs }}>
                        <Text style={p.label}>{c.restrictions[key]}</Text>
                        <Input
                          accessibilityLabel={c.restrictionInput(c.restrictions[key])}
                          value={draft.foods[key]}
                          onChangeText={(text) => patch({ foods: { ...draft.foods, [key]: text } })}
                          placeholder={c.restrictionPlaceholder}
                        />
                      </View>
                      <Text style={p.muted}>{c.separate}</Text>
                      <View style={p.row}>
                        {SUGGESTIONS[key].map((food) => (
                          <Choice
                            key={food}
                            compact
                            tone="plan"
                            multiple
                            label={food}
                            accessibilityLabel={c.restrictionChip(food, c.restrictions[key])}
                            selected={splitFoodList(draft.foods[key]).some((x) => foldFood(x) === foldFood(food))}
                            onPress={() => toggleSuggestion(key, food)}
                          />
                        ))}
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
            <View style={styles.options}>
              <Choice variant="row" label={c.none} selected={draft.restrictionMode === 'none'}
                onPress={() => patch({ restrictionMode: 'none', restrictionKeys: [] })} />
              <Choice variant="row" label={c.undisclosed} selected={draft.restrictionMode === 'undisclosed'}
                onPress={() => patch({ restrictionMode: 'undisclosed', restrictionKeys: [] })} />
            </View>
          </View>
        ) : null}

        {step === 4 ? (
          <>
            <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel={c.questions[4]}>
              {(Object.keys(c.styles) as MarketStyle[]).map((style) => (
                  <Choice key={style} variant="row"
                    label={c.styles[style].label}
                    description={c.styles[style].description}
                    icon={c.styles[style].icon}
                    selected={draft.style === style}
                    onPress={() => patch({ style, plan: { ...draft.plan, variety: defaultProposalOptions({ style }).variety } })}
                  />
              ))}
            </View>
            <Text style={p.label}>{c.modeTitle}</Text>
            <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel={c.modeTitle}>
              {(['planificado', 'habitual'] as const).map((mode) => (
                <Choice key={mode} variant="row" label={c.modes[mode].label} description={c.modes[mode].description}
                  selected={draft.plan.mode === mode} onPress={() => patch({ plan: { ...draft.plan, mode } })} />
              ))}
            </View>
            <VarietyPicker value={draft.plan.variety} days={Number(draft.days) || undefined} onChange={(variety) => patch({ plan: { ...draft.plan, variety } })} />
            <PantryPicker value={draft.plan.pantry} onChange={(pantry) => patch({ plan: { ...draft.plan, pantry } })}
              expiring={expiryPantry(trips, toProfile(draft))} profile={toProfile(draft)} />
            <Field label={c.budget} value={draft.budget} onChangeText={(budget) => patch({ budget })}
              placeholder={c.budgetPlaceholder} hint={c.budgetHint} numeric />
          </>
        ) : null}
        {error ? <Notice text={error} tone="error" /> : null}
        {step >= 2 ? (
          <Button label={c.skipLabel} accessibilityLabel={c.skipLabel} variant="ghost" onPress={skip} wrap style={{ alignSelf: 'center' }} />
        ) : null}
        </View>
      </Stepper>
    );
  }

  function profileActions() {
    if (!saved) return null;
    return (
      <View style={styles.grid}>
        <Button label={c.modify} variant="ghost" onPress={() => void leaveResults(() => editProfile(0))} disabled={adding} wrap style={styles.action} />
        <Button label={c.regenerate} variant="ghost" onPress={() => void leaveResults(startFresh)} disabled={adding} wrap style={styles.action} />
        <Button label={c.remove} variant="danger" onPress={() => setConfirmation('delete')} disabled={adding} wrap style={styles.action} />
      </View>
    );
  }

  async function leaveResults(action: () => void) {
    if (view === 'results' && !(await flushQuantities())) {
      setError(c.cartError);
      return;
    }
    action();
  }

  function savedView() {
    if (!saved) return null;
    const pendingProfile = savedDraftChanged ? toProfile(draft) : null;
    const shown = pendingProfile || saved;
    const answers = [
      c.peopleSummary(shown.people),
      `${duration(shown.days)} · ${(savedDraftChanged ? draft.plan : savedProposalOptions()).slots.map((x) => c.slots[x]).join(', ')}`,
      dietLabel(shown),
      restrictionSummary(shown),
      `${c.styles[shown.style].label} · ${shown.budget == null ? c.noBudget : c.budgetValue(formatCop(shown.budget))}`,
    ];
    return (
      <>
        <View style={styles.intro}>
          <View style={styles.flex}>
            <Text ref={heading} style={[typography.title, styles.heading]} accessibilityRole="header">{c.savedTitle}</Text>
            <Text style={[styles.hint, { marginTop: space.xs }]}>{c.savedHint}</Text>
          </View>
          <Illustration name="personas" size={width < 360 ? 64 : 80} />
        </View>
        <View>
          {answers.map((answer, index) => (
            <Pressable
              key={index}
              accessibilityRole="button"
              accessibilityLabel={c.editAnswer(c.questions[index])}
              accessibilityHint={answer}
              onPress={() => editProfile(index, true)}
              style={({ pressed }) => [styles.answer, index > 0 && styles.answerDivider, pressed && { opacity: 0.8 }]}
            >
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={p.muted}>{c.questions[index]}</Text>
                <Text style={p.body}>{answer}</Text>
              </View>
              <Text style={[p.amount, { color: colors.plan }]}>{c.change}</Text>
            </Pressable>
          ))}
        </View>
        {shown.allergies.length ? <Notice text={uiCopy.planning.allergyWarning} tone="warn" /> : null}
        {proposal ? (
          <Button label={c.viewResults} variant="ghost" wrap onPress={() => {
            const d = toDraft(saved);
            setDraft(d);
            setBaseline(JSON.stringify(d));
            setView('results');
          }} />
        ) : null}
        {profileActions()}
        <Text style={styles.hint}>{c.regenerateHint}</Text>
        {error ? <Notice text={error} tone="error" /> : null}
      </>
    );
  }

  function resultsView() {
    if (!saved) return null;
    const priced = items.map(currentItem);
    const budgetRef = proposalBudgetRef(saved, Number(getState().settings.monthlyBudget) || 0);
    const totals = proposalTotals(priced, book, budgetRef);
    const plan = proposal?.plan;
    const split = !!plan && saved.days > 7;
    const covered = plan ? coveredByPantry(plan, saved) : [];
    const fresh = split ? items.filter((i) => i.usage?.perishable) : [];
    const rest = split ? items.filter((i) => !i.usage?.perishable) : items;
    const sections = [
      ...(fresh.length ? [{ id: 'fresh', label: c.weeklyTitle, items: fresh }] : []),
      ...FOOD_GROUPS.map((g) => ({ id: g.id as string, label: g.label as string, items: rest.filter((i) => proposalGroup(i) === g.id) })),
    ];
    const active = getActiveTrip();
    const hasHistory = trips.some((t) => t.status === 'closed' && !t.voided && !t.excludeFromStats && t.items.length > 0);
    return (
      <>
        <SoftCard tone="plan" style={[styles.summary, width < 360 && { padding: space.md, gap: space.sm }]}>
          <Text ref={heading} style={[styles.summaryTitle, styles.heading, width < 360 && { fontSize: 17, lineHeight: 23 }]} accessibilityRole="header">
            {c.summary(c.peopleSummary(saved.people), duration(saved.days), DIETS.find((d) => d.id === saved.diet)?.label || '')}
          </Text>
          <View>
            <Text style={[p.muted, { color: colors.onPlan }]}>{totals.total == null && items.length ? c.partial(totals.pending) : c.total}</Text>
            <View style={styles.intro}>
              <Text style={[styles.total, styles.flex]}>{totals.priced === 0 && items.length > 0 ? c.pending : formatCop(totals.known)}</Text>
              <Illustration name="propuesta-lista" size={width < 360 ? 56 : 72} />
            </View>
          </View>
          {budgetRef != null ? (
            <Text style={[p.body, { color: colors.onPlan, fontFamily: fonts.semibold }]}>
              {totals.budget === 'over'
                ? (totals.pending ? c.overAtLeast : c.over)(formatCop(-totals.difference))
                : totals.budget === 'within'
                  ? `${c.within(formatCop(budgetRef))} · ${c.remaining(formatCop(totals.difference))}`
                  : c.budgetValue(formatCop(budgetRef))}
            </Text>
          ) : null}
          {saved.budget == null && budgetRef != null ? (
            <Text style={[p.muted, { color: colors.onPlan }]}>{c.monthlyRef(formatCop(budgetRef))}</Text>
          ) : null}
          {totals.estimated ? <Text style={[p.muted, { color: colors.onPlan }]}>{c.estimatedCount(totals.estimated)}</Text> : null}
          <Text style={[p.muted, { color: colors.onPlan }]}>{totals.priced === 0 && items.length ? c.noPrices : c.estimateHint}</Text>
          <View style={p.between}>
            <Text style={[p.muted, { color: colors.onPlan, flexShrink: 1 }]}>{proposal?.source === 'ai' ? c.sourceAi : c.sourceLocal}</Text>
            <Button label={c.change} accessibilityLabel={c.modify} variant="secondary" disabled={adding}
              style={{ borderColor: colors.surface, paddingHorizontal: width < 360 ? space.md : space.lg }}
              onPress={() => void leaveResults(() => editProfile(0))} />
          </View>
        </SoftCard>
        {totals.budget === 'unknown' && items.length ? <Notice text={c.pendingBudget} tone="warn" icon="budget" /> : null}
        {proposal && !plan && items.length ? (
          <Notice text={c.legacy} action={c.legacyAction} onAction={() => void generate(toDraft(saved))} />
        ) : null}
        {plan && totals.budget === 'over' ? (
          <Substitutions list={substitutions} items={items} disabled={editing || adding}
            onApply={(substitution) => void edit({ kind: 'substitution', substitution })} />
        ) : null}
        {saved.budget != null && active && active.status !== 'closed' && active.budget !== saved.budget ? (
          <Button label={c.useBudget(formatCop(saved.budget))} variant="secondary" wrap onPress={() => {
            void updateActiveTripBudget(saved.budget!).then(() => setNotice(c.budgetUpdated)).catch(() => setError(c.errors.storage));
          }} />
        ) : null}

        {saved.allergies.length > 0 ? (
          <Notice text={`${c.allergies(saved.allergies.join(', '))}. ${uiCopy.planning.allergyWarning}`} tone="warn" />
        ) : saved.restrictions === 'undisclosed' ? (
          <Notice text={c.undisclosedWarning} />
        ) : null}
        {saved.style === 'habitual' && !hasHistory ? <Notice text={c.noHistory} /> : null}
        {plan?.mode === 'habitual' && plan.meals.length > 0 ? <Notice text={c.habitualFallback} /> : null}
        {error ? <Notice text={error} tone="error" /> : null}
        {notice ? <Notice text={notice} /> : null}

        {plan && plan.meals.length ? (
          <MealsPanel plan={plan} days={saved.days} disabled={editing || adding}
            alternatives={(index) => mealAlternatives({ items: proposal!.items, plan }, saved, index, { trips, book, recipes: planning.savedRecipes })}
            onVariety={(variety) => void edit({ kind: 'variety', variety })}
            onSwap={(index, mealId) => void edit({ kind: 'meal', index, mealId })} />
        ) : null}
        {covered.length ? <Notice text={c.covered(covered.join(', '))} /> : null}

        {!items.length ? (covered.length ? null : (
          <SoftCard style={styles.card}>
            <Text style={p.body}>{c.empty}</Text>
            <Button label={c.changeAnswers} variant="plan" onPress={() => editProfile(0)} wrap />
          </SoftCard>
        )) : (
          <View>
            <Text style={typography.section} accessibilityRole="header">{c.recommendations}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
              <Text style={[p.muted, styles.flex]}>{c.selectionHint}</Text>
              <Button
                label={chosen.length === available.length && available.length > 0 ? c.clearSelection : c.selectAll}
                variant="ghost"
                disabled={adding || !available.length}
                onPress={() => setSelected(chosen.length === available.length ? [] : available.map((i) => i.id))}
                wrap
                style={{ paddingHorizontal: space.xs, flexShrink: 1 }}
              />
            </View>
          </View>
        )}

        {sections.map((group, index) => {
          const groupItems = group.items;
          if (!groupItems.length) return null;
          const firstStable = fresh.length > 0 && index === sections.findIndex((g, n) => n > 0 && g.items.length > 0);
          return (
            <View key={group.id} style={p.stack}>
              {firstStable ? <Text style={typography.section} accessibilityRole="header">{c.stableTitle}</Text> : null}
              <Text style={group.id === 'fresh' ? typography.section : p.heading} accessibilityRole="header">{group.label}</Text>
              {group.id === 'fresh' ? (
                <>
                  <Text style={p.muted}>{c.weeklyHint}</Text>
                  <Choice variant="row" multiple label={c.weeklyOnly} selected={weeklyOnly} onPress={() => setWeeklyOnly(!weeklyOnly)} />
                </>
              ) : null}
              <View style={desktop ? styles.grid : undefined}>
                {groupItems.map((item) => {
                  const inCart = marketProposalInCart(item.name);
                  const checked = !inCart && selected.includes(item.id);
                  const text = quantityText(item);
                  const qty = parseProposalQuantity(text, item.unit);
                  const shown = currentItem(item);
                  const price = proposalPrice(book, shown);
                  const open = expanded === item.id;
                  const discrete = DISCRETE.includes(item.unit);
                  return (
                    <View key={item.id} style={[styles.product, width < 360 && { paddingHorizontal: space.xs }, desktop && { flexBasis: '48%' }, checked && styles.checked]}>
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityLabel={c.select(item.name)}
                        accessibilityState={{ checked, disabled: inCart || adding }}
                        aria-checked={checked}
                        disabled={inCart || adding}
                        onPress={() => setSelected((ids) => ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id])}
                        style={styles.select}
                      >
                        <View style={[styles.checkbox, checked && styles.checkboxOn]}>
                          {checked ? <Icon name="check" size={16} color={colors.onPrimary} strokeWidth={3} /> : null}
                        </View>
                        <ProductIcon name={item.name} category={item.category} size={24} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={p.heading}>{item.name}</Text>
                          <Text style={price.kind === 'none' ? p.muted : p.amount}>{priceLabel(price)}</Text>
                        </View>
                      </Pressable>
                      {item.usage || price.kind !== 'none' ? <ItemUsage item={shown} price={price} weekly={weeklyQty(shown, saved.days)} /> : null}
                      <View style={styles.quantityRow}>
                        <Text style={[p.label, { flex: 1, minWidth: width < 360 ? 88 : 100 }]}>{c.quantityLabel(formatUnit(item.unit, qty ?? item.qty))}</Text>
                        <IconButton icon="minus" disabled={inCart || adding} accessibilityLabel={c.decrease(item.name)} onPress={() => { if (!inCart && !adding) nudge(item, -1); }}>
                        </IconButton>
                        <Input
                          value={text}
                          onChangeText={(value) => changeQuantity(item, value)}
                          onBlur={() => {
                            if (parseProposalQuantity(quantityRef.current[item.id] ?? String(item.qty), item.unit) != null) {
                              void flushQuantities().then((ok) => { if (!ok) setError(c.errors.storage); });
                            }
                          }}
                          keyboardType="decimal-pad"
                          accessibilityLabel={c.quantity(item.name, formatUnit(item.unit, 2))}
                          editable={!inCart && !adding}
                          style={[styles.quantity, width < 360 && { width: 56 }, qty == null && { borderColor: colors.errorText }]}
                        />
                        <IconButton icon="plus" disabled={inCart || adding} accessibilityLabel={c.increase(item.name)} onPress={() => { if (!inCart && !adding) nudge(item, 1); }}>
                        </IconButton>
                      </View>
                      {qty == null ? <Text style={p.error}>{c.invalidQuantity(discrete)}</Text> : null}
                      <View style={[p.between, { justifyContent: item.usage ? 'space-between' : 'flex-end' }]}>
                      {item.usage ? (
                        <Action label={open ? c.hideDetails : c.details} accessibilityLabel={c.detailsLabel(item.name, open)} expanded={open}
                          onPress={() => setExpanded(open ? null : item.id)} />
                      ) : null}
                      {inCart ? (
                        <View style={p.row}>
                          <Icon name="check" size={16} color={colors.primary} />
                          <Text style={p.muted}>{c.inCart}</Text>
                        </View>
                      ) : (
                        <Button label={c.add} accessibilityLabel={c.addOne(item.name)} variant="ghost"
                          disabled={adding || qty == null} onPress={() => void add([item])} wrap style={{ alignSelf: 'flex-end', paddingHorizontal: space.sm }} />
                      )}
                      </View>
                      {open ? (
                        <ItemEditor item={shown} book={book} profile={saved} disabled={inCart || adding || editing}
                          onPack={(option) => void edit({ kind: 'presentation', id: item.id, option })}
                          onSwap={(to) => void edit({ kind: 'ingredient', id: item.id, to })} />
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}
        <Button label={c.viewSaved} variant="ghost" disabled={adding} wrap onPress={() => void leaveResults(restore)} />
        {profileActions()}
      </>
    );
  }

  let footer = null;
  if (ready && confirmation) {
    footer = confirmation === 'delete' ? (
      <View style={styles.footer}>
        <Button label={c.cancel} variant="ghost" disabled={deleting} onPress={() => setConfirmation(null)} wrap style={styles.flex} />
        <Button label={deleting ? c.saving : c.confirmRemove} variant="danger" disabled={deleting} onPress={() => void removeProfile()} wrap style={styles.flex} />
      </View>
    ) : (
      <View style={styles.footer}>
        <Button label={c.stay} variant="plan" onPress={() => setConfirmation(null)} wrap style={styles.flex} />
        <Button label={c.exit} variant="ghost" onPress={closeNow} wrap style={styles.flex} />
      </View>
    );
  } else if (ready && view === 'wizard') {
    footer = (
      <View style={styles.footer}>
        {step > 0 || saved ? <Button label={c.back} variant="ghost" onPress={back} wrap /> : null}
        <Button label={single ? c.saveAnswer : step === 4 ? c.generate : c.next} variant="plan" onPress={next} wrap style={styles.flex} />
      </View>
    );
  } else if (ready && view === 'saved' && saved) {
    footer = <Button label={c.generate} variant="plan" onPress={() => void generate(savedDraftChanged ? draft : toDraft(saved))} wrap />;
  } else if (ready && view === 'results') {
    footer = (
      <View style={styles.footer}>
        <Button label={c.finish} variant="ghost" onPress={requestClose} disabled={adding} wrap />
        <Button label={adding ? c.saving : c.addSelected(chosen.length)} variant="plan" disabled={adding || !chosen.length}
          onPress={() => void add(chosen)} wrap style={styles.flex} />
      </View>
    );
  } else if (ready && view === 'error' && failure) {
    footer = (
      <View style={styles.footer}>
        <Button label={c.back} variant="ghost" onPress={() => { setView('wizard'); setStep(4); setSingle(false); }} wrap />
        <Button label={c.retry} variant="plan" onPress={() => void generate(draft)} wrap style={styles.flex} />
      </View>
    );
  }

  return (
    <FeaturePage
      visible={visible}
      title={view === 'results' ? c.resultTitle : c.title}
      onClose={requestClose}
      scrollKey={`${view}-${step}-${confirmation || ''}`}
      footer={footer}
    >
      {loadError ? <Notice text={c.errors.storage} tone="error" /> : !ready ? <Loading text={c.loadingStore} /> : confirmation ? (
        <SoftCard style={styles.card}>
          <Text style={p.question} accessibilityRole="header">{confirmation === 'delete' ? c.removeTitle : c.exitTitle}</Text>
          <Text style={p.body}>{confirmation === 'delete' ? c.removeText : c.exitText}</Text>
        </SoftCard>
      ) : view === 'wizard' ? wizard()
        : view === 'loading' ? (
            <View style={{ alignItems: 'center', paddingTop: space.section }}>
              <Illustration name="propuesta-lista" size={128} />
              <Loading text={c.loading} />
            </View>
          )
          : view === 'error' && failure ? (
            <>
              <Notice text={c.errors[failure.error]} tone="error" />
              <SoftCard style={styles.card}>
                <Text style={p.body}>{failure.local.length ? c.localPreview(failure.local.length) : c.noLocal}</Text>
                {failure.local.length ? <Text style={p.muted}>{failure.local.map((i) => i.name).join(', ')}</Text> : null}
                {failure.local.length ? <Button label={c.useLocal} variant="plan" onPress={() => void generate(draft, true)} wrap /> : null}
              </SoftCard>
              {saved ? <Button label={c.viewSaved} variant="ghost" onPress={restore} wrap /> : null}
            </>
          ) : view === 'saved' ? savedView()
            : view === 'results' ? resultsView() : null}
    </FeaturePage>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  options: { flexDirection: 'column' },
  stepContent: { gap: space.md },
  intro: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  heading: { flexShrink: 1, minWidth: 0 },
  hint: { ...p.body, color: colors.secondary },
  card: { padding: space.lg, gap: space.md },
  restrictionDetails: { paddingHorizontal: space.xs, paddingVertical: space.md, gap: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  summary: { padding: space.lg, gap: space.md },
  summaryTitle: { ...typography.section, color: colors.onPlan },
  product: { flexGrow: 1, minWidth: 0, paddingVertical: space.md, paddingHorizontal: space.sm, gap: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  checked: { backgroundColor: colors.planSoft, borderRadius: radius.md, borderBottomColor: colors.transparent },
  total: { ...typography.heroAmount, color: colors.onPlan },
  select: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: colors.controlBorder, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  checkboxOn: { backgroundColor: colors.plan, borderColor: colors.plan },
  quantityRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, flexWrap: 'wrap' },
  quantity: { width: 68, minHeight: 44, textAlign: 'center', paddingHorizontal: space.xs },
  answer: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 60, paddingVertical: space.md, paddingHorizontal: space.xs },
  answerDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  footer: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1, minWidth: 0 },
  action: { flexGrow: 1, flexBasis: '44%', minWidth: 0 },
});
