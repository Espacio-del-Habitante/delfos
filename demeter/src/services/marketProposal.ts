import { buildMarketProposalPrompt } from '../domain/aiPrompts';
import { parseDecimal } from '../domain/food';
import {
  annotateProposal,
  applySubstitution,
  availableMeals,
  buildMarketProposal,
  changeVariety,
  defaultProposalOptions,
  marketFoodConflict,
  mealAlternatives,
  parseMarketProposal,
  presentationsFor,
  priceBook,
  proposalCartPack,
  proposalEstimate,
  proposalKey,
  proposalPromptInput,
  replaceIngredient,
  replaceMeal,
  sameProposalFood,
  validMarketProfile,
  validProposalQuantity,
  withPresentation,
  withQuantity,
  type Presentation,
  type PriceBook,
  type ProposalContext,
  type ProposalDraft,
  type Substitution,
} from '../domain/marketProposal';
import { profileForAi, type FoodProfile, type ProposalItem } from '../domain/planning';
import { validateProposalOptions, type ProposalOptions, type Variety } from '../domain/proposalPlan';
import { aiReady, completeJson } from './aiComplete';
import {
  addPlannedItems,
  getActiveTrip,
  getAiSettings,
  getPlanning,
  getState,
  updatePlanning,
} from './store';

export type MarketProposalError =
  | 'offline'
  | 'timeout'
  | 'invalid'
  | 'failed'
  | 'unavailable'
  | 'storage'
  | 'changed'
  | 'cancelled'
  | 'busy';

export type MarketProposalResult =
  | { ok: true }
  | { ok: false; error: MarketProposalError; local: ProposalItem[] };

let generation = 0;
let generating = false;

export function cancelMarketProposal() {
  generation++;
  generating = false;
}

function snapshotProfile() {
  return JSON.stringify(getPlanning().profile);
}

async function saveProposal(profile: FoodProfile, draft: ProposalDraft, source: 'ai' | 'local') {
  await updatePlanning((current) => ({
    ...current,
    profile: { ...profile, updatedAt: new Date().toISOString() },
    proposal: { items: draft.items, source, createdAt: new Date().toISOString(), plan: draft.plan },
  }));
}

export function marketProposalContext(): ProposalContext & { book: PriceBook } {
  const trips = getState().trips;
  return { trips, recipes: getPlanning().savedRecipes, book: priceBook(trips) };
}

/** Opciones de la última propuesta o valores iniciales. */
export function savedProposalOptions(): ProposalOptions {
  const { profile, proposal } = getPlanning();
  return proposal?.plan ? validateProposalOptions(proposal.plan) : defaultProposalOptions(profile);
}

export async function generateMarketProposal(
  input: FoodProfile,
  options: { localOnly?: boolean; timeoutMs?: number; plan?: Partial<ProposalOptions> } = {},
): Promise<MarketProposalResult> {
  if (generating) return { ok: false, error: 'busy', local: [] };
  const profile = validMarketProfile(input);
  if (!profile) return { ok: false, error: 'invalid', local: [] };

  const token = ++generation;
  generating = true;
  const before = snapshotProfile();
  const ctx = marketProposalContext();
  const plan = options.plan ? validateProposalOptions({ ...defaultProposalOptions(profile), ...options.plan }) : defaultProposalOptions(profile);
  const local = () => buildMarketProposal(profile, plan, ctx);
  const fail = (error: MarketProposalError): MarketProposalResult => ({ ok: false, error, local: local().items });

  try {
    let draft: ProposalDraft;
    let source: 'ai' | 'local' = 'local';
    if (options.localOnly || plan.mode === 'habitual') {
      draft = local();
    } else {
      const available = availableMeals(profile, plan, ctx).filter((m) => m.slots.some((s) => plan.slots.includes(s)));
      if (!available.length) {
        draft = local();
      } else {
        const ai = getAiSettings();
        if (!aiReady(ai)) return fail('unavailable');
        const cloud = ai.cloud_enabled && ai.provider !== 'local';
        if (cloud && typeof navigator !== 'undefined' && navigator.onLine === false) return fail('offline');

        const prompt = buildMarketProposalPrompt({ profile: profileForAi(profile), ...proposalPromptInput(profile, plan, ctx) });

        let timer: ReturnType<typeof setTimeout> | undefined;
        let raw: string;
        try {
          raw = await Promise.race([
            completeJson(ai, prompt, undefined, { feature: 'propuesta' }),
            new Promise<string>((_, reject) => {
              timer = setTimeout(() => reject(new Error('timeout')), options.timeoutMs ?? 10000);
            }),
          ]);
        } catch (e) {
          if (token !== generation) return { ok: false, error: 'cancelled', local: [] };
          const message = e instanceof Error ? e.message : String(e);
          if (/timeout|timed out|aborted/i.test(message)) return fail('timeout');
          if (
            (cloud && typeof navigator !== 'undefined' && navigator.onLine === false) ||
            /network|failed to fetch|fetch failed|offline|sin conexión/i.test(message)
          ) return fail('offline');
          return fail('failed');
        } finally {
          if (timer) clearTimeout(timer);
        }
        if (token !== generation) return { ok: false, error: 'cancelled', local: [] };
        const parsed = parseMarketProposal(raw, profile, plan, ctx);
        if (!parsed) return fail('invalid');
        draft = parsed;
        source = 'ai';
      }
    }

    if (token !== generation) return { ok: false, error: 'cancelled', local: [] };
    if (before !== snapshotProfile()) return fail('changed');
    try {
      await saveProposal(profile, draft, source);
    } catch {
      return fail('storage');
    }
    return { ok: true };
  } finally {
    if (token === generation) generating = false;
  }
}

export async function deleteMarketProfile() {
  cancelMarketProposal();
  await updatePlanning((current) => ({ ...current, profile: null, proposal: null }));
}

export function parseProposalQuantity(text: string, unit: string): number | null {
  const qty = parseDecimal(text);
  return validProposalQuantity(qty, unit) ? qty : null;
}

export async function editMarketProposalQuantity(id: string, qty: number, createdAt: string) {
  await updatePlanning((current) => {
    const proposal = current.proposal;
    const item = proposal?.items.find((i) => i.id === id);
    if (!proposal || !item || proposal.createdAt !== createdAt || !validProposalQuantity(qty, item.unit)) {
      throw new Error('invalid');
    }
    proposal.items = proposal.items.map((i) => (i.id === id ? withQuantity(i, qty) : i));
    return current;
  });
}

export type ProposalEdit =
  | { kind: 'presentation'; id: string; option: Presentation }
  | { kind: 'ingredient'; id: string; to: string }
  | { kind: 'meal'; index: number; mealId: string }
  | { kind: 'variety'; variety: Variety }
  | { kind: 'substitution'; substitution: Substitution };

export async function editMarketProposal(edit: ProposalEdit, createdAt: string) {
  const ctx = marketProposalContext();
  await updatePlanning((current) => {
    const { proposal, profile } = current;
    if (!proposal?.plan || !profile || proposal.createdAt !== createdAt) throw new Error('changed');
    const draft: ProposalDraft = { items: proposal.items, plan: proposal.plan };
    let next: ProposalDraft | null = null;
    if (edit.kind === 'variety') next = changeVariety(draft, profile, edit.variety, ctx);
    else if (edit.kind === 'substitution') next = applySubstitution(draft, profile, edit.substitution, ctx.book);
    else if (edit.kind === 'meal') {
      const meal = mealAlternatives(draft, profile, edit.index, ctx).find((m) => m.id === edit.mealId);
      if (meal) next = replaceMeal(draft, profile, edit.index, meal, ctx.book);
    } else {
      const item = draft.items.find((i) => i.id === edit.id);
      if (item && edit.kind === 'ingredient') {
        const conflict = marketFoodConflict(profile, edit.to);
        if (conflict) throw new Error('conflict');
        next = replaceIngredient(draft, profile, item.name, edit.to, ctx.book);
      } else if (item && edit.kind === 'presentation') {
        const option = presentationsFor(item.name, ctx.book).find((o) => o.unit === edit.option.unit && o.size === edit.option.size);
        if (option) next = { ...draft, items: draft.items.map((i) => (i === item ? withPresentation(i, option) : i)) };
      }
    }
    if (!next) throw new Error('invalid');
    current.proposal = { ...proposal, items: annotateProposal(next.items, getState().trips, ctx.book), plan: next.plan };
    return current;
  });
}

export function marketProposalInCart(name: string) {
  const trip = getActiveTrip();
  if (!trip || trip.status === 'closed') return false;
  return trip.items.some((item) => sameProposalFood(item.name, name));
}

let cartQueue: Promise<unknown> = Promise.resolve();

export function addMarketProposalToCart(
  entries: Array<{ id: string; qty: number }>,
  createdAt: string,
): Promise<{ added: number; skipped: string[] }> {
  const run = cartQueue.then(async () => {
    const planning = getPlanning();
    const proposal = planning.proposal;
    if (!planning.profile || !proposal || proposal.createdAt !== createdAt) throw new Error('changed');

    const seen = new Set<string>();
    const skipped: string[] = [];
    const rows = [];
    const book = priceBook(getState().trips);
    for (const entry of entries) {
      const item = proposal.items.find((i) => i.id === entry.id);
      if (!item || !validProposalQuantity(entry.qty, item.unit)) throw new Error('invalid');
      if (marketFoodConflict(planning.profile, item.name)) throw new Error('conflict');
      const key = proposalKey(item.name);
      if (seen.has(key) || marketProposalInCart(item.name)) {
        skipped.push(item.name);
        continue;
      }
      seen.add(key);
      rows.push({
        name: item.name,
        qty: entry.qty,
        unit: item.unit,
        category: item.category,
        ...proposalCartPack(item),
        amount: null,
        estimatedAmount: proposalEstimate(book, { ...item, qty: entry.qty }),
      });
    }
    if (!rows.length) return { added: 0, skipped };
    const result = await addPlannedItems(rows, {
      budget: planning.profile.budget,
      checkDiet: true,
      skipDuplicates: true,
    });
    return { added: result.added, skipped: [...skipped, ...result.skipped] };
  });
  cartQueue = run.catch(() => {});
  return run;
}
