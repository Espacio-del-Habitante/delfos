import { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Image,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MotionModal } from '../../../shared/modalMotion';
import { colors, radius, space, field, type, card } from '../../../shared/theme';
import { formatCop } from '../../../shared/format';
import {
  closeTrip,
  getState,
  setCheckout,
  startTrip,
  tripTotal,
  type Trip,
} from '../../../services/store';
import { pickProductPhoto } from '../../../services/pickPhoto';
import { floatingDockBottom } from '../../../shared/BottomNav';
import { friendlyError } from '../../../shared/appError';
import { featureEnabled } from '../../../shared/featureFlags';
import { ticketCartDiff, ticketGapRisky } from '../../../domain/checkoutGuard';

type Props = {
  visible: boolean;
  trip: Trip;
  onClose: () => void;
  onDone: (msg: string) => void;
};

/** Solo cierra y guarda en el teléfono. Sync va aparte (lote de pendientes). */
export function CheckoutSheet({ visible, trip, onClose, onDone }: Props) {
  const insets = useSafeAreaInsets();
  const cart = tripTotal(trip);
  const [ticket, setTicket] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [gapAck, setGapAck] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTicket(trip.receipt?.ticketTotal != null ? String(trip.receipt.ticketTotal) : '');
    setPhotoDataUrl(trip.receipt?.photoDataUrl || null);
    setErr(null);
    setGapAck(false);
  }, [visible, trip.id]);

  const ticketN = Number(String(ticket).replace(/\D/g, '')) || null;
  const diff = ticketCartDiff(ticketN, cart);
  const risky = ticketGapRisky(ticketN, cart) || (diff != null && diff !== 0);

  useEffect(() => {
    setGapAck(false);
  }, [ticketN, cart]);

  async function onPickPhoto() {
    const data = await pickProductPhoto();
    if (data) setPhotoDataUrl(data);
  }

  async function finish() {
    if (!trip.items?.length) {
      setErr('El carrito está vacío. Agrega un producto primero.');
      return;
    }
    if (busy) return;
    if ((risky || (diff != null && diff !== 0)) && !gapAck) {
      setGapAck(true);
      setErr(null);
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await setCheckout({ ticketTotal: ticketN, photoDataUrl });
      await closeTrip();
      await startTrip({ budget: getState().settings.budgetDefault });
      onDone(
        featureEnabled('delfosSync')
          ? 'Compra guardada. Puedes enviarla a Delfos desde Historial o Ajustes.'
          : 'Compra guardada en este teléfono',
      );
      onClose();
    } catch (e: unknown) {
      setErr(friendlyError(e, 'No pudimos cerrar la compra. Inténtalo de nuevo.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <MotionModal visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Cerrar" />
        <View
          style={[
            styles.sheet,
            {
              marginBottom: floatingDockBottom(insets.bottom),
              maxHeight: '78%',
              paddingBottom: space.md,
            },
          ]}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: 10, paddingBottom: 4 }}
          >
            <Text style={styles.title}>Cerrar la compra</Text>
            <Text style={styles.muted}>
              Llevas {formatCop(cart)} · {trip.items.length} producto
              {trip.items.length === 1 ? '' : 's'}
            </Text>
            {!trip.items.length ? (
              <Text style={styles.err}>El carrito está vacío. Agrega un producto antes de cerrar.</Text>
            ) : null}

            <Text style={styles.label}>Foto de la factura</Text>
            <View style={styles.photoRow}>
              <Pressable
                onPress={() => void onPickPhoto()}
                style={({ pressed }) => [styles.photoBtn, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
                accessibilityLabel="Tomar o elegir foto de la factura"
              >
                <Text style={styles.photoBtnTxt}>
                  {photoDataUrl ? 'Cambiar foto' : 'Sacar o elegir foto'}
                </Text>
              </Pressable>
              {photoDataUrl ? (
                <Image source={{ uri: photoDataUrl }} style={styles.photoThumb} />
              ) : null}
            </View>

            <Text style={styles.label}>Total de la factura (opcional)</Text>
            <TextInput
              style={styles.input}
              value={ticket}
              onChangeText={(t) => setTicket(t.replace(/[^\d]/g, ''))}
              keyboardType="number-pad"
              placeholder="Lo que marcó la caja"
              placeholderTextColor={colors.muted}
            />
            {diff != null && (
              <Text style={[styles.muted, (risky || diff !== 0) && styles.diffWarn]}>
                Lo detallado suma {formatCop(cart)}. La factura dice {formatCop(ticketN || 0)}. La diferencia es{' '}
                {formatCop(diff)}.
              </Text>
            )}

            {risky && (
              <View style={styles.gapBox} accessibilityLiveRegion="polite">
                <Text style={styles.gapTitle}>
                  {gapAck ? '¿Cerrar con esta diferencia?' : 'Revisa antes de cerrar'}
                </Text>
                <Text style={styles.gapBody}>
                  La factura dice {formatCop(ticketN || 0)} y lo detallado suma {formatCop(cart)}.
                  {diff != null && diff < 0
                    ? ' La factura quedó por debajo de lo que registraste. Esa diferencia no se reparte entre productos.'
                    : ' Suele pasar si falta un producto, si la cantidad quedó mal (por ejemplo 1530 kilos) o si un paquete de 2 quedó con el precio de uno.'}
                </Text>
                {!gapAck ? (
                  <Text style={styles.gapHint}>
                    Si ya lo revisaste, toca otra vez “Listo, cerrar compra”.
                  </Text>
                ) : null}
              </View>
            )}

            {err && <Text style={styles.err}>{err}</Text>}

            <Pressable
              disabled={busy || !trip.items.length}
              onPress={() => void finish()}
              style={({ pressed }) => [
                styles.btnPrimary,
                risky && gapAck && styles.btnWarn,
                !trip.items.length || busy ? { opacity: 0.5 } : null,
                pressed && trip.items.length ? { transform: [{ scale: 0.97 }] } : null,
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                risky && gapAck
                  ? 'Cerrar de todas formas con la diferencia'
                  : risky
                    ? 'Hay una diferencia grande. Confirma otra vez para cerrar'
                    : 'Cerrar y guardar la compra'
              }
              accessibilityState={{ disabled: busy || !trip.items.length }}
            >
              {busy ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text style={styles.btnPrimaryTxt}>
                  {risky && gapAck ? 'Cerrar de todas formas' : 'Listo, cerrar compra'}
                </Text>
              )}
            </Pressable>

            {risky ? (
              <Pressable onPress={onClose} style={styles.cancel}>
                <Text style={styles.cancelTxt}>Seguir revisando el carrito</Text>
              </Pressable>
            ) : null}

            {featureEnabled('delfosSync') ? (
              <Text style={styles.hint}>
                Enviar a Delfos es un paso aparte. Puedes juntar varios meses y mandarlos desde Historial o Ajustes.
              </Text>
            ) : (
              <Text style={styles.hint}>
                Queda guardado en este teléfono. Listo para el próximo mercado.
              </Text>
            )}

            <Pressable onPress={onClose} style={styles.cancel}>
              <Text style={styles.cancelTxt}>Seguir comprando</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </MotionModal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.overlay,
  },
  sheet: {
    ...card(),
    marginHorizontal: space.md,
    padding: space.lg,
  },
  title: { ...type.title, fontSize: 20 },
  muted: { ...type.label },
  diffWarn: { color: colors.danger, fontFamily: 'Inter_600SemiBold' },
  label: { ...type.label, marginTop: 4 },
  input: { ...field(), paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.text },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photoBtn: {
    flex: 1,
    ...field(),
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  photoBtnTxt: { fontFamily: 'Inter_600SemiBold', color: colors.primary, fontSize: 14 },
  photoThumb: { width: 52, height: 52, borderRadius: 12, backgroundColor: colors.bg },
  gapBox: {
    backgroundColor: colors.errorBg,
    borderRadius: radius.sm,
    padding: 12,
    gap: 4,
  },
  gapTitle: { fontFamily: 'Inter_700Bold', fontSize: 14, color: colors.danger },
  gapBody: { ...type.label, color: colors.text },
  gapHint: { ...type.label, marginTop: 2 },
  err: { color: colors.danger, fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  btnPrimary: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  btnWarn: { backgroundColor: colors.danger },
  btnPrimaryTxt: { color: colors.surface, fontFamily: 'Inter_700Bold', fontSize: 15 },
  hint: { ...type.label, textAlign: 'center' },
  cancel: { alignItems: 'center', paddingVertical: 8 },
  cancelTxt: { color: colors.muted, fontFamily: 'Inter_600SemiBold' },
});
