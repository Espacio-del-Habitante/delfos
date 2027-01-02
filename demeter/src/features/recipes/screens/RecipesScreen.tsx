import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  Image,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, radius, space, card, layout, typography, fonts, motion } from '../../../shared/theme';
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
import { DIETS, foodConflict } from '../../../domain/planning';
import { formatCop } from '../../../shared/format';
import { aiReady } from '../../../services/aiComplete';
import { friendlyError } from '../../../shared/appError';
import { showAlert } from '../../../shared/alerts';
import { InfoModal } from '../../../shared/InfoModal';
import { RecipeDetailSheet } from '../components/RecipeDetailSheet';
import { MealPlanning } from '../components/MealPlanning';
import { Button, SoftCard } from '../../../shared/ui';
import { Illustration } from '../../../shared/assets';
import { Icon } from '../../../shared/icons';
import { useReducedMotion } from '../../../shared/modalMotion';
import { uiCopy } from '../../../shared/uiCopy';

const c = uiCopy.meals;

export function RecipesScreen({ initialFocusFood }: { initialFocusFood?: string | null }) {
  const [mealView, setMealView] = useState<'recipes' | 'plan' | null>(initialFocusFood ? 'recipes' : null);
  const [focusFood, setFocusFood] = useState<string | null>(initialFocusFood || null);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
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

  const showToast = useCallback((msg: string, tone: 'info' | 'warn' | 'error' = 'info', icon?: import('../../../shared/feedbackSize').FeedbackName) => {
    showAlert(msg, tone, icon);
  }, []);

  const run = useCallback(async () => {
    setBusy(true);
    try {
      const res = await proposeRecipes({ profile });
      setRecipes(res.recipes);
      setSource(res.source);
      if (res.notice) showToast(res.notice, res.noticeTone || 'warn');
      else if (res.recipes.length) showToast(c.ready, 'info', 'ai-assistant');
    } catch (e) {
      const msg = friendlyError(e, c.proposeError);
      showToast(msg, 'error');
      setInfo({
        title: c.errorTitle,
        body: c.errorBody(msg),
      });
    } finally {
      setBusy(false);
    }
  }, [profile, tick, showToast]);

  const foodProfile = getPlanning().profile;
  const restrictions = foodProfile
    ? [...new Set([...foodProfile.allergies, ...foodProfile.intolerances, ...foodProfile.avoids])]
    : [];
  const inset = width < layout.smallScreen ? layout.smallPageInset : layout.pageInset;

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: navPillTop(insets.bottom) }]}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingHorizontal: inset }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View>
          <Text style={styles.title} accessibilityRole="header">{c.screenTitle}</Text>
          <Text style={styles.lead}>{c.lead}</Text>
        </View>

        <SoftCard tone="plan" style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={{ flex: 1, minWidth: 0, gap: space.sm }}>
              <Text style={[styles.heroTitle, width < layout.smallScreen && { fontSize: 22, lineHeight: 27 }]} accessibilityRole="header">{c.heroTitle}</Text>
              <Text style={styles.heroText}>{c.heroText}</Text>
            </View>
            <Illustration name="recetas" size={width < layout.smallScreen ? 68 : 104} />
          </View>
          <Text style={styles.heroText}>
            {items.length
              ? c.cart(items.length, formatCop(tripTotal(trip)))
              : c.emptyCart}
          </Text>
          <Button
            label={busy ? c.cooking : c.cook}
            accessibilityLabel={c.propose}
            variant="secondary"
            wrap
            loading={busy}
            disabled={busy || !items.length}
            onPress={() => void run()}
          />
        </SoftCard>

        <View style={styles.entries}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={c.planTitle}
            onPress={() => { setFocusFood(null); setMealView('plan'); }}
            style={({ pressed }) => [styles.entry, pressed && styles.pressed]}
          >
            <Icon name="calendar" size={22} color={colors.plan} />
            <Text style={styles.entryText}>{c.planTitle}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={uiCopy.planning.structuredRecipes}
            onPress={() => { setFocusFood(null); setMealView('recipes'); }}
            style={({ pressed }) => [styles.entry, pressed && styles.pressed]}
          >
            <Icon name="utensils" size={22} color={colors.plan} />
            <Text style={styles.entryText}>{uiCopy.planning.structuredRecipes}</Text>
          </Pressable>
        </View>

        <View style={styles.context}>
          <Text style={styles.contextTitle}>
            {foodProfile
              ? c.profile(foodProfile.people, DIETS.find((d) => d.id === foodProfile.diet)?.label || '')
              : c.shopProfile(meta.chip)}
          </Text>
          {foodProfile ? <Text style={styles.muted}>{c.shopProfile(meta.chip)}</Text> : null}
          {foodProfile?.customDiet ? <Text style={styles.muted}>{c.customPreferences(foodProfile.customDiet)}</Text> : null}
          {restrictions.length ? <Text style={styles.missing}>{c.restrictions(restrictions.join(', '))}</Text> : null}
          {foodProfile?.dislikes.length ? <Text style={styles.muted}>{c.dislikes(foodProfile.dislikes.join(', '))}</Text> : null}
          {foodProfile ? <Text style={styles.muted}>{uiCopy.planning.allergyWarning}</Text> : null}
          <Text style={styles.muted}>
            {!aiReady(getAiSettings()) ? c.noAi : c.aiReady}
          </Text>
        </View>

        {source ? (
          <Text style={styles.section} accessibilityRole="header">
            {source === 'ai' ? c.aiIdeas : c.localIdeas}
            {recipes.some((r) => r.imageUrl) ? c.withPhoto : ''}
          </Text>
        ) : null}

        {visibleRecipes.map((r) => (
          <Pressable
            key={r.title}
            onPress={() => setSelected(r)}
            style={({ pressed }) => [
              styles.recipe,
              pressed && { opacity: 0.9, transform: reduced ? [] : [{ scale: motion.pressScale }] },
            ]}
            accessibilityRole="button"
            accessibilityLabel={c.viewRecipe(r.title)}
          >
            <View style={styles.recipeTop}>
              {r.imageUrl ? (
                <Image source={{ uri: r.imageUrl }} style={styles.thumb} />
              ) : (
                <View style={styles.thumbEmoji}>
                  <Text style={{ fontSize: 32 }} aria-hidden>{r.emoji || '🍽️'}</Text>
                </View>
              )}
              <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
                <Text style={styles.recipeTitle}>{r.title}</Text>
                <Text style={styles.recipeMeta}>
                  {c.minutes(r.minutes)}{r.vibe ? ` · ${r.vibe}` : ''}
                </Text>
              </View>
              <Icon name="chevron-right" size={20} color={colors.secondary} />
            </View>
            {!!r.description && <Text style={styles.description}>{r.description}</Text>}
            {!!r.uses.length && <Text style={styles.muted}>{c.usesList(r.uses.join(', '))}</Text>}
            {!!r.missing.length && (
              <Text style={styles.missing}>{c.missingList(r.missing.join(', '))}</Text>
            )}
          </Pressable>
        ))}
        {source && !visibleRecipes.length && !busy ? (
          <SoftCard style={styles.recipe}>
            <Text style={styles.description}>{c.noCompatible}</Text>
          </SoftCard>
        ) : null}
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
  content: {
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    alignSelf: 'center',
    paddingBottom: space.xxl,
    gap: space.lg,
  },
  title: { ...typography.title, marginBottom: space.xs },
  lead: { ...typography.body, color: colors.secondary },
  hero: { padding: space.lg, gap: space.md },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  heroTitle: { ...typography.title, fontSize: 24, lineHeight: 30, color: colors.onPlan },
  heroText: { ...typography.body, color: colors.onPlan },
  entries: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  entry: {
    ...card(),
    flexGrow: 1,
    flexBasis: 120,
    minWidth: 0,
    minHeight: 64,
    padding: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  entryText: { ...typography.label, fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.text, flex: 1 },
  pressed: { opacity: 0.75 },
  context: { gap: space.xs, paddingHorizontal: space.xs },
  contextTitle: { ...typography.label, color: colors.text },
  muted: { ...typography.caption, fontSize: 13, lineHeight: 19 },
  section: { ...typography.section, marginTop: space.xs },
  recipe: { ...card(), padding: space.lg, gap: space.sm },
  recipeTop: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  thumb: { width: 56, height: 56, borderRadius: radius.md, backgroundColor: colors.bg },
  thumbEmoji: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recipeTitle: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.text },
  recipeMeta: { ...typography.label, color: colors.planDark },
  description: { ...typography.body },
  missing: { ...typography.label, color: colors.errorText },
});
