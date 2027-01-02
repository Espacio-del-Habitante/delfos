import { baseUnit, convertFoodQty, foldFood, normalizeUnit, normalizedPurchase } from './food';
import { roundCop } from './money';

/** De dónde salió el precio guardado en una línea. */
export type PriceSource = 'dictado' | 'manual' | 'historial' | 'factura' | 'foto' | 'ia';
/** confirmado: lo dijo o aceptó el usuario. estimado: solo hay referencia. pendiente: falta precio. */
export type PriceStatus = 'confirmado' | 'estimado' | 'pendiente';

export type ProductLine = {
  name: string;
  qty: number;
  unit?: string | null;
  amount?: number | null;
  packQty?: number | null;
  packUnit?: string | null;
  estimatedAmount?: number | null;
  brand?: string | null;
  variant?: string | null;
  priceSource?: PriceSource | null;
};

export type ProductModel = {
  normalizedName: string;
  brand: string | null;
  variant: string | null;
  /** Empaques comprados. Una compra a granel cuenta como un empaque. */
  packages: number;
  purchaseUnit: string;
  /** Venta por peso o volumen, sin empaque definido. */
  bulk: boolean;
  netContent: number | null;
  contentUnit: string | null;
  totalContent: number | null;
  totalContentUnit: string | null;
  pricePerPackage: number | null;
  totalPrice: number | null;
  comparablePrice: number | null;
  comparableUnit: 'kg' | 'lt' | 'und' | null;
  priceSource: PriceSource | null;
  priceStatus: PriceStatus;
};

export function isMeasuredUnit(unit: unknown) {
  const u = normalizeUnit(unit);
  return u === 'kg' || u === 'g' || u === 'lb' || u === 'lt' || u === 'ml';
}

const tidy = (n: number) => Math.round(n * 1000) / 1000;

/** Vista explícita sobre los campos persistidos de CartItem. No infiere pesos. */
export function describeProduct(line: ProductLine): ProductModel {
  const qty = Number(line.qty) || 0;
  const unit = normalizeUnit(line.unit || 'und') || 'und';
  const bulk = isMeasuredUnit(unit);
  const packUnit = normalizeUnit(line.packUnit);
  const packQty = Number(line.packQty) > 0 && packUnit ? Number(line.packQty) : null;
  const netContent = bulk ? qty : packQty;
  const contentUnit = bulk ? unit : packQty ? packUnit : null;
  const total = normalizedPurchase({ qty, unit, packQty, packUnit });
  const hasContent = netContent != null && total != null;
  const price = line.amount != null && Number(line.amount) > 0 ? Number(line.amount) : null;
  const packages = bulk ? 1 : qty;
  const comparableUnit = !total ? null : total.unit === 'kg' || total.unit === 'lt' ? total.unit : 'und';
  return {
    normalizedName: foldFood(line.name),
    brand: line.brand || null,
    variant: line.variant || null,
    packages,
    purchaseUnit: unit,
    bulk,
    netContent,
    contentUnit,
    totalContent: hasContent ? tidy(total!.qty) : null,
    totalContentUnit: hasContent ? total!.unit : null,
    pricePerPackage: price != null && packages > 0 ? roundCop(price / packages) : null,
    totalPrice: price,
    comparablePrice: price != null && total && total.qty > 0 ? roundCop(price / total.qty) : null,
    comparableUnit: price != null ? comparableUnit : null,
    priceSource: price != null ? line.priceSource || null : line.estimatedAmount ? 'historial' : null,
    priceStatus: price != null ? 'confirmado' : line.estimatedAmount ? 'estimado' : 'pendiente',
  };
}

/** Misma presentación cuando ambas se conocen; sin dato no se afirma diferencia. */
export function samePresentation(a: Partial<ProductLine>, b: Partial<ProductLine>) {
  if (!a.packQty || !b.packQty || !a.packUnit || !b.packUnit) return true;
  const base = baseUnit(a.packUnit);
  if (!base || base !== baseUnit(b.packUnit)) return false;
  const x = convertFoodQty(Number(a.packQty), a.packUnit, base)!;
  const y = convertFoodQty(Number(b.packQty), b.packUnit, base)!;
  return Math.abs(x - y) <= Math.max(x, y) * 0.005;
}
