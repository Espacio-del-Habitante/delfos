import type { FeedbackName } from './feedbackSize';

export type ConfirmRequest = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  icon?: FeedbackName;
};

type Pending = ConfirmRequest & { resolve: (ok: boolean) => void };
type Listener = (request: ConfirmRequest | null) => void;

let pending: Pending | null = null;
const listeners = new Set<Listener>();

function emit() {
  const view = pending
    ? {
        title: pending.title,
        message: pending.message,
        confirmLabel: pending.confirmLabel,
        cancelLabel: pending.cancelLabel,
        destructive: pending.destructive,
        icon: pending.icon,
      }
    : null;
  for (const listener of listeners) listener(view);
}

/** Diálogo de confirmación dentro de la app. Uno nuevo cancela el anterior. */
export function askConfirm(request: ConfirmRequest): Promise<boolean> {
  if (pending) {
    pending.resolve(false);
    pending = null;
  }
  return new Promise((resolve) => {
    pending = { ...request, resolve };
    emit();
  });
}

export function settleConfirm(ok: boolean) {
  if (!pending) return;
  const current = pending;
  pending = null;
  emit();
  current.resolve(ok);
}

export function subscribeConfirm(listener: Listener) {
  listeners.add(listener);
  listener(
    pending
      ? {
          title: pending.title,
          message: pending.message,
          confirmLabel: pending.confirmLabel,
          cancelLabel: pending.cancelLabel,
          destructive: pending.destructive,
          icon: pending.icon,
        }
      : null,
  );
  return () => {
    listeners.delete(listener);
  };
}
