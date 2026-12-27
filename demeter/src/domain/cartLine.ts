import { lineSubtotal, roundCop } from './money';

type Line = {
  qty: number;
  amount: number | null;
  unitPrice?: number | null;
};

type Edit = {
  qty: number;
  amount: number | null;
  qtyExplicit?: boolean;
  discount?: number;
  discountPercent?: number;
};

/** Aplica una corrección a una línea sin inventar precio si no hay base. */
export function revisedLine(current: Line, edit: Edit) {
  const qty = edit.qtyExplicit ? Number(edit.qty) : Number(current.qty);
  let amount = edit.amount ?? current.amount;
  if (edit.discount && edit.amount != null) {
    // El analizador ya descontó este valor del precio nuevo.
    amount = edit.amount;
  } else if (edit.discountPercent && current.amount != null) {
    amount = Math.max(0, Number(current.amount) - roundCop(Number(current.amount) * edit.discountPercent / 100));
  } else if (edit.discount && current.amount != null) {
    amount = Math.max(0, Number(current.amount) - Number(edit.discount));
  } else if (edit.qtyExplicit && edit.amount == null && current.unitPrice) {
    amount = lineSubtotal(qty, Number(current.unitPrice));
  } else if (edit.qtyExplicit && edit.amount == null && current.amount != null && current.qty) {
    amount = lineSubtotal(qty, Number(current.amount) / Number(current.qty));
  }
  return { qty, amount };
}
