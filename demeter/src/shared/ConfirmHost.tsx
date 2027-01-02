import { useEffect, useState } from 'react';
import { settleConfirm, subscribeConfirm, type ConfirmRequest } from './confirm';
import { InfoModal } from './InfoModal';

/** Confirmación propia de MercApp, con icono de feedback. */
export function ConfirmHost() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  useEffect(() => subscribeConfirm(setRequest), []);
  if (!request) return null;
  return (
    <InfoModal
      visible
      title={request.title}
      body={request.message}
      confirmLabel={request.confirmLabel}
      cancelLabel={request.cancelLabel}
      destructive={request.destructive}
      icon={request.icon || (request.destructive ? 'delete' : 'warning')}
      onClose={() => settleConfirm(false)}
      onConfirm={() => settleConfirm(true)}
    />
  );
}
