export const uxCopy = {
  date: {
    pick: 'Elegir fecha',
    required: 'Elige una fecha en el calendario.',
    batch: (n: number) => `Fecha de vencimiento del lote ${n}`,
    part: (part: string, label: string) => `${part}, ${label}`,
  },
  batches: {
    countIn: 'Contar los lotes en',
    countInLabel: (unit: string) => `Contar los lotes en ${unit}`,
    egg: (n: number) => (n === 1 ? 'huevo' : 'huevos'),
    withContent: (packs: string, content: string) => `${packs} (${content})`,
    equivalent: (packs: string) => `Equivale a ${packs}`,
    legacy: (content: string) => `Parece que estas cantidades se anotaron en ${content}.`,
    legacyFix: (content: string) => `Leerlas como ${content}`,
    packField: (content: string, unit: string) => `${content[0].toUpperCase()}${content.slice(1)} por ${unit} (opcional)`,
    packHint: 'Así puedes manejar los lotes y el consumo por unidad.',
    packInvalid: 'Escribe un número entero mayor que 1 o deja el campo vacío.',
    unitChange: (from: string, to: string) =>
      `Los lotes estaban en ${from} y no se pueden convertir a ${to}. Elige qué hacer con sus cantidades.`,
    unitChangeShort: 'Revisa las cantidades de los lotes antes de guardar la nueva unidad.',
    keepNumbers: (to: string) => `Usar las mismas cantidades en ${to}`,
    clearNumbers: 'Dejar los lotes sin cantidad',
    converted: (from: string, to: string) => `Convertimos los lotes de ${from} a ${to}.`,
  },
};
