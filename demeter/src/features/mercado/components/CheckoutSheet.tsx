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
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MotionModal, useReducedMotion } from '../../../shared/modalMotion';
import { IconButton, Money, Surface } from '../../../shared/ui';
import { Illustration } from '../../../shared/assets';
import { mercadoFormsCopy as f } from '../../../shared/copy/mercadoForms';
import { useKeyboardInset } from '../../../shared/keyboardInset';
import { colors, fonts, layout, motion, radius, shadow, space, field, typography } from '../../../shared/theme';
import { formatCop, formatPlural } from '../../../shared/format';
import {
  closeTrip,
  getState,
  setCheckout,
  startTrip,
  tripTotal,
  type Trip,
} from '../../../services/store';
import { pickProductPhoto } from '../../../services/pickPhoto';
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
  const keyboardInset = useKeyboardInset();
  const reduced = useReducedMotion();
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
      setErr(f.checkoutEmpty);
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
          ? f.checkoutSavedSync
          : f.checkoutSaved,
      );
      onClose();
    } catch (e: unknown) {
      setErr(friendlyError(e, f.checkoutError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <MotionModal visible={visible} onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.overlay, { paddingBottom: keyboardInset }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={f.close} />
        <View style={[styles.sheet, { paddingBottom: space.lg + insets.bottom }]} accessibilityViewIsModal>
          <View style={styles.grabber} />
          <View style={styles.header}>
            <Text style={[typography.section, { flex: 1 }]} accessibilityRole="header">{f.checkoutTitle}</Text>
            <IconButton icon="close" accessibilityLabel={f.close} onPress={onClose} />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: space.md, paddingBottom: space.xs }}
          >
            <Surface tone="brand" style={styles.summary}>
              <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
                <Text style={[typography.label, { color: colors.onPrimary }]}>{f.cartTotal}</Text>
                <Money value={cart} size="hero" tone="brand" style={formatCop(cart).length > 9 ? { fontSize: 28, lineHeight: 34 } : undefined} />
                <Text style={[typography.body, { color: colors.onPrimary }]}>{formatPlural(trip.items.length, 'producto', 'productos')}</Text>
              </View>
              <Illustration name="historial" size={72} />
            </Surface>
            {!trip.items.length ? <Text style={styles.err}>{f.checkoutEmptyBefore}</Text> : null}

            <View style={{ gap: space.sm }}>
              <Text style={styles.label}>{f.receiptTotal}</Text>
              <TextInput
                style={styles.input}
                value={ticket}
                onChangeText={(t) => setTicket(t.replace(/[^\d]/g, ''))}
                keyboardType="number-pad"
                placeholder={f.receiptPlaceholder}
                placeholderTextColor={colors.muted}
                accessibilityLabel={f.receiptTotal}
                returnKeyType="done"
              />
            </View>
            {diff != null && (
              <Text style={[styles.muted, (risky || diff !== 0) && styles.diffWarn]}>
                {f.difference(formatCop(cart), formatCop(ticketN || 0), formatCop(diff))}
              </Text>
            )}

            <View style={{ gap: space.sm }}>
              <Text style={styles.label}>{f.receiptPhoto}</Text>
              <View style={styles.photoRow}>
                <Pressable
                  onPress={() => void onPickPhoto()}
                  style={({ pressed }) => [styles.photoBtn, pressed && { opacity: 0.9 }]}
                  accessibilityRole="button"
                  accessibilityLabel={f.takePhotoLabel}
                >
                  <Text style={styles.photoBtnTxt}>
                    {photoDataUrl ? f.changePhoto : f.takePhoto}
                  </Text>
                </Pressable>
                {photoDataUrl ? (
                  <Image source={{ uri: photoDataUrl }} style={styles.photoThumb} />
                ) : null}
              </View>
            </View>

            {risky && (
              <View style={styles.gapBox} accessibilityLiveRegion="polite">
                <Text style={styles.gapTitle}>
                  ⚠️ {gapAck ? f.confirmDifference : f.reviewDifference}
                </Text>
                <Text style={styles.gapBody}>
                  {f.receiptComparison(formatCop(ticketN || 0), formatCop(cart))}
                  {diff != null && diff < 0 ? f.receiptLower : f.receiptHigher}
                </Text>
                {!gapAck ? <Text style={styles.gapHint}>{f.confirmAgain}</Text> : null}
              </View>
            )}

            {err && <Text style={styles.err} accessibilityLiveRegion="polite">{err}</Text>}

            <Pressable
              disabled={busy || !trip.items.length}
              onPress={() => void finish()}
              style={({ pressed }) => [
                styles.btnPrimary,
                risky && gapAck && styles.btnWarn,
                !trip.items.length || busy ? { backgroundColor: colors.disabledSurface } : null,
                pressed && trip.items.length && !reduced ? { transform: [{ scale: motion.pressScale }] } : null,
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                risky && gapAck
                  ? f.closeAnywayLabel
                  : risky
                    ? f.closeDifferenceLabel
                    : f.closeSaveLabel
              }
              accessibilityState={{ disabled: busy || !trip.items.length }}
            >
              {busy ? (
                <ActivityIndicator color={colors.disabledText} />
              ) : (
                <Text style={[styles.btnPrimaryTxt, !trip.items.length && { color: colors.disabledText }]}>
                  {risky && gapAck ? f.closeAnyway : f.closeSave}
                </Text>
              )}
            </Pressable>

            {risky ? (
              <Pressable onPress={onClose} style={styles.cancel} accessibilityRole="button">
                <Text style={styles.cancelTxt}>{f.continueReviewing}</Text>
              </Pressable>
            ) : null}

            <Text style={styles.hint}>
              {featureEnabled('delfosSync') ? f.syncHint : f.localHint}
            </Text>

            <Pressable onPress={onClose} style={styles.cancel} accessibilityRole="button">
              <Text style={styles.cancelTxt}>{f.continueShopping}</Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </MotionModal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.overlay },
  sheet: {
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    maxHeight: '92%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.hero,
    borderTopRightRadius: radius.hero,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    ...shadow.floatingNav,
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: radius.pill, backgroundColor: colors.handle, marginBottom: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingBottom: space.md },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg },
  muted: { ...typography.body, fontSize: 13, lineHeight: 19, color: colors.secondary },
  diffWarn: { color: colors.danger, fontFamily: fonts.semibold },
  label: { ...typography.label, color: colors.text },
  input: { ...field(), minHeight: 48, paddingHorizontal: space.lg, paddingVertical: space.md, fontSize: 18, fontFamily: fonts.semibold, color: colors.text, fontVariant: ['tabular-nums'] },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  photoBtn: { ...field(), flex: 1, minHeight: 48, paddingVertical: space.md, paddingHorizontal: space.lg, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  photoBtnTxt: { fontFamily: fonts.semibold, color: colors.text, fontSize: 14, textAlign: 'center' },
  photoThumb: { width: 52, height: 52, borderRadius: radius.sm, backgroundColor: colors.bg },
  gapBox: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.expiryAccent, borderRadius: radius.md, padding: space.md, gap: space.xs },
  gapTitle: { fontFamily: fonts.bold, fontSize: 14, color: colors.danger },
  gapBody: { ...typography.body, fontSize: 13, lineHeight: 19 },
  gapHint: { ...typography.caption, marginTop: 2 },
  err: { color: colors.danger, fontFamily: fonts.semibold, fontSize: 13 },
  btnPrimary: { backgroundColor: colors.primary, borderRadius: radius.pill, minHeight: layout.primaryButtonHeight, paddingVertical: space.md, paddingHorizontal: space.lg, alignItems: 'center', justifyContent: 'center', marginTop: space.xs },
  btnWarn: { backgroundColor: colors.danger },
  btnPrimaryTxt: { color: colors.onPrimary, fontFamily: fonts.bold, fontSize: 15, textAlign: 'center' },
  hint: { ...typography.caption, textAlign: 'center' },
  cancel: { alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingVertical: space.sm, borderRadius: radius.pill },
  cancelTxt: { color: colors.secondary, fontFamily: fonts.semibold, fontSize: 14, textAlign: 'center' },
});
