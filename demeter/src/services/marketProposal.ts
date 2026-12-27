import { buildMarketProposalPrompt } from '../domain/aiPrompts';
import { parseDecimal } from '../domain/food';
import {
  adjustProposalToBudget,
  availableMarketFoods,
  localMarketProposal,
  marketFoodConflict,
  parseMarketProposal,
  proposalEstimate,
  proposalKey,
  validMarketProfile,
  validProposalQuantity,
} from '../domain/marketProposal';
import { profileForAi, type FoodProfile, type ProposalItem } from '../domain/planning';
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

async function saveProposal(profile: FoodProfile, items: ProposalItem[], source: 'ai' | 'local') {
  await updatePlanning((current) => ({
    ...current,
    profile: { ...profile, updatedAt: new Date().toISOString() },
    proposal: { items, source, createdAt: new Date().toISOString() },
  }));
}

export async function generateMarketProposal(
  input: FoodProfile,
  options: { localOnly?: boolean; timeoutMs?: number } = {},
): Promise<MarketProposalResult> {
  if (generating) return { ok: false, error: 'busy', local: [] };
  const profile = validMarketProfile(input);
  if (!profile) return { ok: false, error: 'invalid', local: [] };

  const token = ++generation;
  generating = true;
  const before = snapshotProfile();
  const trips = getState().trips;
  const local = () => localMarketProposal(profile, getState().trips);
  const fail = (error: MarketProposalError): MarketProposalResult => ({ ok: false, error, local: local() });

  try {
    let items: ProposalItem[];
    if (options.localOnly) {
      items = local();
    } else {
      const available = availableMarketFoods(profile, trips);
      if (!available.length) {
        items = [];
      } else {
        const ai = getAiSettings();
        if (!aiReady(ai)) return fail('unavailable');
        const cloud = ai.cloud_enabled && ai.provider !== 'local';
        if (cloud && typeof navigator !== 'undefined' && navigator.onLine === false) return fail('offline');

        const history = available.filter((f) => f.frequency > 0)
          .sort((a, b) => b.frequency - a.frequency)
          .map((f) => f.name);
        const prompt = `${buildMarketProposalPrompt({
          profile: profileForAi(profile),
          history,
          available: available.map((f) => f.name),
        })}
Elige únicamente productos de esta lista y conserva su nombre, unidad y categoría:
${JSON.stringify(available.map(({ name, qty, unit, category }) => ({ name, qty, unit, category })))}
Las cantidades anteriores son orientativas; puedes ajustarlas sin superar cuatro veces esa cantidad.
Para und, paq, lata, bolsa, cubeta y botella usa cantidades enteras.
Si el estilo es habitual, prioriza los productos del historial.`;

        let timer: ReturnType<typeof setTimeout> | undefined;
        let raw: string;
        try {
          raw = await Promise.race([
            completeJson(ai, prompt),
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
        const parsed = parseMarketProposal(raw, profile, getState().trips);
        if (!parsed) return fail('invalid');
        items = adjustProposalToBudget(parsed, profile.budget, getState().trips);
      }
    }

    if (token !== generation) return { ok: false, error: 'cancelled', local: [] };
    if (before !== snapshotProfile()) return fail('changed');
    try {
      await saveProposal(profile, items, options.localOnly || !items.length ? 'local' : 'ai');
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
    item.qty = qty;
    return current;
  });
}

export function marketProposalInCart(name: string) {
  const trip = getActiveTrip();
  if (!trip || trip.status === 'closed') return false;
  const key = proposalKey(name);
  return trip.items.some((item) => proposalKey(item.name) === key);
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
        amount: null,
        estimatedAmount: proposalEstimate(getState().trips, { ...item, qty: entry.qty }),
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
