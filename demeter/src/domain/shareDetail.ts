/** Texto para compartir. Recibe importes y cantidades ya formateados. */
export function habitualShareMessage(total: string, hint: string, lines: string[]) {
  return ['Tu mercado habitual', `Estimado ${total}`, hint, '', ...lines].join('\n');
}

export function tripShareMessage(input: {
  store: string;
  date: string;
  paidLabel: string;
  paid: string;
  meta: string;
  ticketLine?: string;
  lines: string[];
}) {
  const head = [input.store, input.date, `${input.paidLabel} ${input.paid}`, input.meta];
  if (input.ticketLine) head.push(input.ticketLine);
  return [...head, '', ...input.lines].join('\n');
}
