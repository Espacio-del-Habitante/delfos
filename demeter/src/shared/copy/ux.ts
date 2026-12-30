const n = (v: number) => v.toLocaleString('es-CO');
const plural = (v: number, one: string, many: string) => `${n(v)} ${v === 1 ? one : many}`;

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
  aiUsage: {
    title: 'Uso de la IA en este dispositivo',
    empty: 'Todavía no hay consultas de IA registradas.',
    features: {
      interpretacion: 'Interpretar productos',
      comparacion: 'Comparar productos',
      factura: 'Leer facturas',
      propuesta: 'Proponer mercado',
      recetas: 'Recetas',
      precios: 'Buscar precios',
      otra: 'Otras consultas',
    },
    unknownModel: 'Modelo sin identificar',
    requests: (v: number) => plural(v, 'solicitud', 'solicitudes'),
    errors: (v: number) => plural(v, 'error', 'errores'),
    retries: (v: number) => plural(v, 'reintento', 'reintentos'),
    latency: (ms: number) => `${(ms / 1000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} s en promedio`,
    tokens: (input: number, output: number) => `Tokens: ${n(input)} de entrada y ${n(output)} de salida`,
    noTokens: 'El servicio no informó los tokens usados.',
    cost: (cop: number | null, unpriced: number) => {
      if (cop == null) return 'Costo estimado: desconocido';
      const value = cop > 0 && cop < 0.1 ? 'menos de $0,1' : `$${cop.toLocaleString('es-CO', { maximumFractionDigits: 1 })}`;
      return `Costo estimado: ${value}${unpriced ? ` (sin contar ${plural(unpriced, 'consulta', 'consultas')} de costo desconocido)` : ''}`;
    },
    trip: (current: boolean, text: string) => `${current ? 'En esta compra' : 'En la última compra con consultas'}: ${text}`,
    byFeature: 'Por función',
    byModel: 'Por modelo',
    note: (limit: number) => `Guardamos solo cifras de las últimas ${limit} consultas en este dispositivo, sin tus textos, fotos ni claves. El costo usa tarifas de referencia y puede diferir del cobro real.`,
    clear: 'Borrar registro de uso',
  },
};
