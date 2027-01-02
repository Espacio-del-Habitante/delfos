export const onboardingCopy = {
  next: "Siguiente",
  prev: "Atrás",
  skip: "Omitir",
  done: "¡Vamos!",
  finished: "Listo",
  progress: (step: number, total: number) => `${step} de ${total}`,
  steps: {
    welcome: { title: "Hola", description: "Te mostramos cómo registrar tus compras y encontrar lo que necesitas." },
    carrito: { title: "El carrito", description: "Toca Empezar y anota con el micrófono o el teclado. El total se actualiza solo." },
    'nav-recetas': { title: "Recetas", description: "Con lo del carrito te sugerimos qué cocinar, cuando tú lo pidas." },
    'nav-historial': { title: "Historial", description: "Cada compra que cierras queda aquí, lista para revisarla cuando quieras." },
    'nav-stats': { title: "Estadísticas", description: "Mira en qué se te va la plata: carnes, harinas y lo demás." },
    gadgets: { title: "Personalizar", description: "Elige qué quieres ver: en qué gastaste, el gasto del mes o tu mercado habitual." },
    'nav-cuenta': { title: "Cuenta", description: "Entra si quieres. El presupuesto, la ayuda automática y la copia de seguridad siguen en Ajustes, dentro de Cuenta." },
    done: { title: "Listo", description: "Prueba dictar “pollo 25 mil”. Si te pasas del presupuesto, te avisamos sin juicio." },
  },
} as const;
