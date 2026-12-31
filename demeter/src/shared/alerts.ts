export type AlertTone = 'info' | 'warn' | 'error';

export type AppAlert = {
  id: number;
  message: string;
  tone: AlertTone;
  icon?: import('./feedbackSize').FeedbackName;
};

type Listener = (alert: AppAlert | null) => void;

let seq = 0;
let current: AppAlert | null = null;
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) listener(current);
}

/** Muestra un aviso encima de toda la app. Uno nuevo reemplaza al anterior. */
export function showAlert(message: string, tone: AlertTone = 'info', icon?: import('./feedbackSize').FeedbackName) {
  const text = String(message || '').trim();
  if (!text) return;
  current = { id: ++seq, message: text, tone, icon };
  emit();
}

/** Cierra el aviso visible. Si se pasa id, solo cierra ese aviso. */
export function hideAlert(id?: number) {
  if (!current) return;
  if (id != null && current.id !== id) return;
  current = null;
  emit();
}

export function subscribeAlerts(listener: Listener) {
  listeners.add(listener);
  listener(current);
  return () => {
    listeners.delete(listener);
  };
}
