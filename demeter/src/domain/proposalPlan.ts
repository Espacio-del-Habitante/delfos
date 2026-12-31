import { positiveNumber } from './food';
import type { MealSlot } from './planning';

/** Datos persistidos de una propuesta basada en comidas. Sin dependencias de ejecución con planning.ts. */

export type Variety = 'baja' | 'media' | 'alta';
export type BaseUnit = 'g' | 'ml' | 'und';
export type ProposalMode = 'planificado' | 'habitual';
export type HabitConfidence = 'none' | 'low' | 'medium' | 'high';

export const PROPOSAL_SLOTS: MealSlot[] = ['desayuno', 'almuerzo', 'cena', 'adicional'];
export const VARIETIES: Variety[] = ['baja', 'media', 'alta'];
export const PROPOSAL_MODES: ProposalMode[] = ['planificado', 'habitual'];

export type PantryItem = {
  name: string;
  /** Cantidad en la unidad base del ingrediente; null = alcanza para todo el periodo. */
  qty: number | null;
  expires?: string;
};

export type ProposalOptions = { slots: MealSlot[]; variety: Variety; pantry: PantryItem[]; mode: ProposalMode };

export type ProposalMeal = {
  id: string;
  title: string;
  slot: MealSlot;
  times: number;
  minutes: number;
  /** Por persona y por vez, en la unidad base del ingrediente. */
  ingredients: Array<{ name: string; qty: number }>;
};

export type ProposalPlan = ProposalOptions & { start: string; meals: ProposalMeal[] };

export type ProposalUse = { meal: string; times: number; qty: number };

export type ProposalUsage = {
  /** Total que piden las comidas, en `base`. */
  need: number;
  base: BaseUnit;
  /** Cantidad base que trae una unidad de compra. */
  size: number;
  uses: ProposalUse[];
  /** Parte cubierta por la despensa. */
  stock?: number;
  perishable?: boolean;
  edited?: boolean;
  replaced?: string;
  /** Cantidad salida de porciones, sin hábito de compra que la respalde. */
  estimated?: boolean;
  confidence?: HabitConfidence;
  /** Compras del producto. No equivale a consumo. */
  purchases?: number;
  lastPrice?: number;
  intervalDays?: number;
  qtyLow?: number;
  qtyHigh?: number;
};

const MAX = 100000000;
const obj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, max = 120) => (typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : null);
const date = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const times = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 400;
const rows = <T>(v: unknown, max: number, fn: (row: Record<string, any>) => T | null): T[] =>
  Array.isArray(v) ? v.slice(0, max).map((r) => (obj(r) ? fn(r) : null)).filter((r): r is T => r != null) : [];

export function validateProposalOptions(v: unknown): ProposalOptions {
  const o = obj(v) ? v : {};
  const slots = PROPOSAL_SLOTS.filter((s) => Array.isArray(o.slots) && o.slots.includes(s));
  return {
    slots: slots.length ? slots : ['desayuno', 'almuerzo', 'cena'],
    variety: VARIETIES.includes(o.variety) ? o.variety : 'media',
    mode: PROPOSAL_MODES.includes(o.mode) ? o.mode : 'planificado',
    pantry: rows<PantryItem>(o.pantry, 60, (r) => {
      const name = str(r.name, 100);
      if (!name) return null;
      const qty = r.qty == null ? null : positiveNumber(r.qty, MAX);
      if (r.qty != null && qty == null) return null;
      return { name, qty, ...(date(r.expires) ? { expires: r.expires } : {}) };
    }),
  };
}

export function validateProposalPlan(v: unknown): ProposalPlan | null {
  if (!obj(v) || !date(v.start) || !Array.isArray(v.meals)) return null;
  return {
    ...validateProposalOptions(v),
    start: v.start,
    meals: rows<ProposalMeal>(v.meals, 60, (r) => {
      const id = str(r.id);
      const title = str(r.title);
      const ingredients = rows(r.ingredients, 40, (i) => {
        const name = str(i.name, 100);
        const qty = positiveNumber(i.qty, 100000);
        return name && qty != null ? { name, qty } : null;
      });
      if (!id || !title || !PROPOSAL_SLOTS.includes(r.slot) || !times(r.times) || !ingredients.length) return null;
      return { id, title, slot: r.slot, times: r.times, minutes: positiveNumber(r.minutes, 1440) ?? 30, ingredients };
    }),
  };
}

export function validateProposalUsage(v: unknown): ProposalUsage | null {
  if (!obj(v)) return null;
  const need = positiveNumber(v.need, MAX);
  const size = positiveNumber(v.size, MAX);
  if (need == null || size == null || !['g', 'ml', 'und'].includes(v.base)) return null;
  const stock = positiveNumber(v.stock, MAX);
  const replaced = str(v.replaced, 100);
  return {
    need,
    base: v.base,
    size,
    uses: rows<ProposalUse>(v.uses, 60, (r) => {
      const meal = str(r.meal);
      const qty = positiveNumber(r.qty, MAX);
      return meal && qty != null && times(r.times) ? { meal, times: r.times, qty } : null;
    }),
    ...(stock != null ? { stock } : {}),
    ...(v.perishable === true ? { perishable: true } : {}),
    ...(v.edited === true ? { edited: true } : {}),
    ...(replaced ? { replaced } : {}),
    ...(v.estimated === true ? { estimated: true } : {}),
    ...(['none', 'low', 'medium', 'high'].includes(v.confidence) ? { confidence: v.confidence } : {}),
    ...(Number.isInteger(v.purchases) && v.purchases >= 0 && v.purchases <= 400 ? { purchases: v.purchases } : {}),
    ...(positiveNumber(v.lastPrice, MAX) != null ? { lastPrice: positiveNumber(v.lastPrice, MAX)! } : {}),
    ...(positiveNumber(v.intervalDays, 400) != null ? { intervalDays: positiveNumber(v.intervalDays, 400)! } : {}),
    ...(positiveNumber(v.qtyLow, MAX) != null ? { qtyLow: positiveNumber(v.qtyLow, MAX)! } : {}),
    ...(positiveNumber(v.qtyHigh, MAX) != null ? { qtyHigh: positiveNumber(v.qtyHigh, MAX)! } : {}),
  };
}
