import { ProductIcon } from '../../../shared/ProductIcon';
import { useEffect, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Linking,
  ScrollView,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MotionModal } from '../../../shared/modalMotion';
import { IconButton } from '../../../shared/ui';
import { Notice } from '../../../shared/planningUi';
import { FeedbackIcon } from '../../../shared/feedback';
import { mercadoBrowserCopy as f } from '../../../shared/copy/mercadoForms';
import { colors, fonts, layout, radius, space, typography, card } from '../../../shared/theme';
import { formatCop } from '../../../shared/format';
import { friendlyError } from '../../../shared/appError';
import { fetchWebSearchResults, type SearchHit } from '../../../services/webSearch';

type Props = {
  visible: boolean;
  query: string;
  photoDataUrl?: string | null;
  title?: string;
  onClose: () => void;
  onUsePrice?: (amount: number) => void;
};

/** Visor in-app: cards organizadas (scrape + IA opcional) + atajo a Google. */
export function InAppBrowser({
  visible,
  query,
  photoDataUrl,
  title = f.search,
  onClose,
  onUsePrice,
}: Props) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(false);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [googleUrl, setGoogleUrl] = useState('');
  const [organizedBy, setOrganizedBy] = useState<'ai' | 'scrape'>('scrape');

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setHits([]);
    void fetchWebSearchResults(query)
      .then((res) => {
        if (cancelled) return;
        setHits(res.hits);
        setGoogleUrl(res.googleUrl);
        setOrganizedBy(res.organizedBy);
        if (!res.hits.length) setError(f.empty);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(friendlyError(e, f.error));
        setGoogleUrl(
          `https://www.google.com/search?hl=es-419&gl=co&q=${encodeURIComponent(`${query} precio Colombia`)}`,
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, query]);

  return (
    <MotionModal visible={visible} kind="page" transparent={false} onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.chrome}>
          <IconButton icon="chevron-left" onPress={onClose} accessibilityLabel={f.close} />
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <IconButton
            icon="arrow-up-right"
            onPress={() => googleUrl && void Linking.openURL(googleUrl)}
            disabled={!googleUrl}
            accessibilityLabel={f.google}
          />
        </View>

        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: 48 + insets.bottom }]} keyboardShouldPersistTaps="handled">
          {photoDataUrl ? (
            <View style={styles.photoBlock}>
              <Image source={{ uri: photoDataUrl }} style={styles.photo} />
              <Text style={styles.photoHint}>{f.photo}</Text>
            </View>
          ) : null}

          {loading ? (
            <View style={styles.loading}>
              <FeedbackIcon name="processing" size="alert" />
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.muted}>{f.loading}</Text>
            </View>
          ) : null}

          {!loading && hits.length > 0 ? (
            <Text style={styles.sourceHint}>
              {organizedBy === 'ai' ? f.ai : f.web}
            </Text>
          ) : null}

          {error ? <Notice text={error} tone="warn" /> : null}

          {hits.map((h) => (
            <Pressable
              key={h.url + h.title}
              style={({ pressed }) => [styles.hit, pressed && { opacity: 0.92 }]}
              onPress={() => void Linking.openURL(h.url)}
              accessibilityRole="link"
            >
              <View style={styles.hitMedia}>
                {h.image ? (
                  <Image source={{ uri: h.image }} style={styles.hitImg} />
                ) : (
                  <View style={[styles.hitImg, styles.hitImgFallback]}>
                    <ProductIcon name={h.title} photo={photoDataUrl} size={32} />
                  </View>
                )}
              </View>
              <View style={styles.hitBody}>
                <Text style={styles.storeBadge}>{h.store}</Text>
                <Text style={styles.hitTitle}>
                  {h.title}
                </Text>
                <Text style={styles.hitSnippet} numberOfLines={2}>
                  {h.snippet}
                </Text>
                <View style={styles.hitActions}>
                  {h.approx != null ? (
                    <Text style={styles.hitApprox}>{formatCop(h.approx)}</Text>
                  ) : (
                    <Text style={styles.muted}>{f.noPrice}</Text>
                  )}
                  {h.approx != null && onUsePrice ? (
                    <Pressable
                      style={styles.useBtn}
                      onPress={(e) => {
                        e.stopPropagation();
                        onUsePrice(h.approx!);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={f.usePrice(formatCop(h.approx))}
                    >
                      <Text style={styles.useBtnTxt}>{f.use}</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </Pressable>
          ))}

          <Pressable
            style={styles.googleBtn}
            onPress={() => googleUrl && void Linking.openURL(googleUrl)}
            accessibilityRole="button"
          >
            <Text style={styles.googleBtnTxt}>{f.google}</Text>
          </Pressable>
        </ScrollView>
      </View>
    </MotionModal>
  );
}

export function googleEmbedUrl(query: string) {
  const q = String(query || '').trim() || 'precio Colombia';
  return `https://www.google.com/search?hl=es-419&gl=co&q=${encodeURIComponent(`${q} precio Colombia`)}`;
}

export function googleExternalUrl(query: string) {
  return googleEmbedUrl(query);
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  chrome: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: { ...typography.section, flex: 1, minWidth: 0 },
  body: { padding: space.lg, gap: space.md, width: '100%', maxWidth: layout.contentMaxWidth, alignSelf: 'center' },
  photoBlock: { alignItems: 'center', gap: space.sm, marginBottom: space.xs },
  photo: { width: 112, height: 112, borderRadius: radius.md, backgroundColor: colors.surface },
  photoHint: { ...typography.caption },
  sourceHint: { ...typography.label, marginBottom: 2 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: space.md },
  muted: { ...typography.caption },
  hit: { ...card(), flexDirection: 'row', flexWrap: 'wrap', gap: space.md, padding: space.md, alignItems: 'flex-start' },
  hitMedia: { justifyContent: 'center' },
  hitImg: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.bg },
  hitImgFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  hitImgLetter: { color: colors.text, fontSize: 22, fontFamily: fonts.extrabold },
  hitBody: { flex: 1, minWidth: 160, gap: space.xs },
  storeBadge: { alignSelf: 'flex-start', ...typography.caption, fontFamily: fonts.semibold },
  hitTitle: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: colors.text },
  hitSnippet: { color: colors.secondary, fontSize: 13, lineHeight: 18, fontFamily: fonts.regular },
  hitActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginTop: space.xs },
  hitApprox: { color: colors.text, fontSize: 18, fontFamily: fonts.extrabold, fontVariant: ['tabular-nums'] },
  useBtn: { backgroundColor: colors.plan, paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.pill, minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  useBtnTxt: { color: colors.onPlan, fontSize: 13, fontFamily: fonts.bold },
  googleBtn: { marginTop: space.sm, backgroundColor: colors.plan, minHeight: layout.primaryButtonHeight, paddingVertical: space.md, paddingHorizontal: space.lg, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  googleBtnTxt: { color: colors.onPlan, fontFamily: fonts.bold, fontSize: 15 },
});
