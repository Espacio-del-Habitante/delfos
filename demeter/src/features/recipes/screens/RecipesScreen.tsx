import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, radius, space, type, card } from '../../../shared/theme';
import { navPillTop } from '../../../shared/BottomNav';
import {
  getActiveTrip,
  getPlanning,
  getAiSettings,
  getShopProfile,
  subscribe,
  tripTotal,
} from '../../../services/store';
import { proposeRecipes, type RecipeIdea } from '../../../services/recipes';
import { shopProfileMeta } from '../../../domain/shopProfiles';
import { foodConflict } from '../../../domain/planning';
import { formatCop } from '../../../shared/format';
import { aiReady } from '../../../services/aiComplete';
import { friendlyError } from '../../../shared/appError';
import { showAlert } from '../../../shared/alerts';
import { InfoModal } from '../../../shared/InfoModal';
import { RecipeDetailSheet } from '../components/RecipeDetailSheet';
import { MealPlanning } from '../components/MealPlanning';
import { Button } from '../../../shared/ui';
import { uiCopy } from '../../../shared/uiCopy';

export function RecipesScreen({ initialFocusFood }: { initialFocusFood?: string | null }) {
  const [mealView, setMealView] = useState<'recipes' | 'plan' | null>(initialFocusFood ? 'recipes' : null);
  const [focusFood, setFocusFood] = useState<string | null>(initialFocusFood || null);
  const insets = useSafeAreaInsets();
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [recipes, setRecipes] = useState<RecipeIdea[]>([]);
  const [source, setSource] = useState<'ai' | 'local' | null>(null);
  const [info, setInfo] = useState<{ title: string; body: string } | null>(null);
  const [selected, setSelected] = useState<RecipeIdea | null>(null);

  useEffect(() => subscribe(() => setTick((n) => n + 1)), []);

  const trip = getActiveTrip();
  const items = trip?.items || [];
  const profile = getShopProfile();
  const meta = shopProfileMeta(profile);
  const compatible = (r: RecipeIdea) =>
    !foodConflict(getPlanning().profile, [r.title, ...r.uses, ...r.missing, ...r.steps, r.description]);
  const visibleRecipes = recipes.filter(compatible);

  const showToast = useCallback((msg: string, tone: 'info' | 'warn' | 'error' = 'info') => {
    showAlert(msg, tone);
  }, []);

  const run = useCallback(async () => {
    setBusy(true);
    try {
      const res = await proposeRecipes({ profile });
      setRecipes(res.recipes);
      setSource(res.source);
      if (res.notice) showToast(res.notice, res.noticeTone || 'warn');
      else if (res.recipes.length) showToast('Listo. Toca una receta para ver cómo se hace.', 'info');
    } catch (e) {
      const msg = friendlyError(e, 'No salieron recetas esta vez');
      showToast(msg, 'error');
      setInfo({
        title: 'Las recetas se tomaron el día',
        body: `${msg}\n\nRevisa la conexión o la configuración de ayuda automática en Ajustes. Mientras tanto puedes seguir agregando productos al carrito.`,
      });
    } finally {
      setBusy(false);
    }
  }, [profile, tick, showToast]);

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: navPillTop(insets.bottom) }]}>
      <StatusBar style="dark" />
      <Text style={styles.title}>Recetas</Text>
      <Text style={styles.lead}>
        Ideas para cocinar con lo que llevas en el carrito. Toca una receta y te
        contamos el paso a paso.
      </Text>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space.lg,
          paddingBottom: 16,
          gap: 12,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button
            label={uiCopy.meals.planTitle}
            wrap
            style={{ flex: 1, minWidth: 0, paddingHorizontal: space.sm }}
            onPress={() => { setFocusFood(null); setMealView('plan'); }}
          />
          <Button
            label={uiCopy.planning.structuredRecipes}
            variant="ghost"
            wrap
            style={{ flex: 1, minWidth: 0, paddingHorizontal: space.sm }}
            onPress={() => { setFocusFood(null); setMealView('recipes'); }}
          />
        </View>
        <View style={styles.card}>
          <Text style={styles.cardLabel}>Perfil · {meta.chip}</Text>
          <Text style={styles.muted}>
            {items.length
              ? `${items.length} producto${items.length === 1 ? '' : 's'} en el carrito · ${formatCop(tripTotal(trip))}`
              : 'Carrito vacío · suma en Mercado y vuelve a cocinar ideas.'}
          </Text>
          {!aiReady(getAiSettings()) ? (
            <Text style={styles.hint}>
              Sin ayuda automática: usamos ideas caseras. En Ajustes puedes activar Gemini u Ollama.
            </Text>
          ) : (
            <Text style={styles.hint}>La ayuda automática está lista. Pide ideas cuando quieras.</Text>
          )}
          <Pressable
            disabled={busy || !items.length}
            onPress={() => void run()}
            style={({ pressed }) => [
              styles.btn,
              (!items.length || busy) && { opacity: 0.5 },
              pressed && items.length ? { opacity: 0.9 } : null,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Proponer recetas"
          >
            {busy ? (
              <ActivityIndicator color={colors.surface} />
            ) : (
              <Text style={styles.btnTxt}>¿Qué cocino?</Text>
            )}
          </Pressable>
        </View>

        {source ? (
          <Text style={styles.source}>
            {source === 'ai' ? 'Con ayuda automática' : 'Ideas caseras del carrito'}
            {recipes.some((r) => r.imageUrl) ? ' · con foto' : ''}
          </Text>
        ) : null}

        {visibleRecipes.map((r) => (
          <Pressable
            key={r.title}
            onPress={() => setSelected(r)}
            style={({ pressed }) => [styles.recipe, pressed && { opacity: 0.92 }]}
            accessibilityRole="button"
            accessibilityLabel={`Ver receta ${r.title}`}
          >
            <View style={styles.recipeTop}>
              {r.imageUrl ? (
                <Image source={{ uri: r.imageUrl }} style={styles.thumb} />
              ) : (
                <View style={styles.thumbEmoji}>
                  <Text style={{ fontSize: 28 }}>{r.emoji || '🍽️'}</Text>
                </View>
              )}
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={styles.recipeTitle} numberOfLines={2}>
                  {r.title}
                </Text>
                <Text style={styles.recipeMeta}>
                  {r.minutes} min · {r.vibe}
                </Text>
                {!!r.description && (
                  <Text style={styles.muted} numberOfLines={2}>
                    {r.description}
                  </Text>
                )}
              </View>
            </View>
            {!!r.missing.length && (
              <Text style={styles.missing} numberOfLines={1}>
                Te falta: {r.missing.join(', ')}
              </Text>
            )}
            <Text style={styles.tapHint}>Toca para ver cómo se hace →</Text>
          </Pressable>
        ))}
      </ScrollView>

      {mealView ? (
        <MealPlanning
          visible
          initialView={mealView}
          focusFood={focusFood}
          onClose={() => { setMealView(null); setFocusFood(null); }}
        />
      ) : null}
      <RecipeDetailSheet
        recipe={selected && compatible(selected) ? selected : null}
        visible={Boolean(selected && compatible(selected))}
        onClose={() => setSelected(null)}
      />
      <InfoModal
        visible={Boolean(info)}
        title={info?.title || ''}
        body={info?.body || ''}
        onClose={() => setInfo(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  title: {
    ...type.title,
    fontSize: 26,
    paddingHorizontal: space.lg,
    marginBottom: 4,
  },
  lead: {
    ...type.label,
    paddingHorizontal: space.lg,
    marginBottom: space.md,
    lineHeight: 18,
  },
  card: { ...card(), padding: space.lg, gap: 8 },
  cardLabel: { fontFamily: 'Inter_700Bold', fontSize: 15, color: colors.text },
  muted: { ...type.label, color: colors.muted },
  hint: { ...type.label, fontSize: 12, color: colors.muted },
  btn: {
    marginTop: 6,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnTxt: { color: colors.surface, fontFamily: 'Inter_700Bold', fontSize: 15 },
  source: { ...type.label, fontSize: 12 },
  recipe: { ...card(), padding: space.md, gap: 8 },
  recipeTop: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 72, height: 72, borderRadius: 16, backgroundColor: colors.bg },
  thumbEmoji: {
    width: 72,
    height: 72,
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recipeTitle: { fontFamily: 'Inter_700Bold', fontSize: 16, color: colors.text },
  recipeMeta: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: colors.primary },
  missing: { color: colors.errorText, fontFamily: 'Inter_600SemiBold', fontSize: 12 },
  tapHint: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    color: colors.muted,
  },
});
