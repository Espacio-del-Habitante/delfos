import { ProductIcon } from '../../../shared/ProductIcon';
import { useRef } from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { BottomSheet } from '../../../shared/InfoModal';
import { Button } from '../../../shared/ui';
import { colors, radius, space, typography } from '../../../shared/theme';
import { uiCopy } from '../../../shared/uiCopy';
import type { RecipeIdea } from '../../../domain/recipes';
import { mealStyles } from './MealRecipeDetail';

const c = uiCopy.meals;

type Props = {
  recipe: RecipeIdea | null;
  visible: boolean;
  onClose: () => void;
};

export function RecipeDetailSheet({ recipe, visible, onClose }: Props) {
  const held = useRef(recipe);
  if (recipe) held.current = recipe;
  const shown = recipe ?? held.current;
  if (!shown) return null;

  return (
    <BottomSheet
      visible={visible}
      title={shown.title}
      onClose={onClose}
      footer={
        <Button label={c.done} accessibilityLabel={c.closeRecipe} onPress={onClose} wrap />
      }
    >
      {shown.imageUrl ? (
        <Image
          source={{ uri: shown.imageUrl }}
          style={styles.heroImg}
          resizeMode="cover"
          accessibilityLabel={c.photo(shown.title)}
        />
      ) : null}
      <View style={styles.metaRow}>
        {!shown.imageUrl ? <Text style={styles.emoji} aria-hidden>{shown.emoji || '🍽️'}</Text> : null}
        <Text style={[styles.meta, { flex: 1 }]}>
          {c.minutes(shown.minutes)}{shown.vibe ? ` · ${shown.vibe}` : ''}
        </Text>
      </View>
      {!!shown.description && <Text style={typography.body}>{shown.description}</Text>}

      {!!(shown.uses.length || shown.missing.length) && (
        <View style={styles.block}>
          <Text style={typography.section} accessibilityRole="header">{c.ingredients}</Text>
          {!!shown.uses.length && (
            <View style={styles.group}>
              <Text style={styles.have}>{c.haveTitle}</Text>
              {shown.uses.map((ingredient, i) => (
                <View key={`use-${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><ProductIcon name={ingredient} size={22} /><Text style={[styles.ingredient, { flexShrink: 1 }]}>{ingredient}</Text></View>
              ))}
            </View>
          )}
          {!!shown.missing.length && (
            <View style={styles.group}>
              <Text style={[styles.have, { color: colors.errorText }]}>{c.optionalTitle}</Text>
              {shown.missing.map((ingredient, i) => (
                <View key={`missing-${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><ProductIcon name={ingredient} size={22} /><Text style={[styles.ingredient, { flexShrink: 1 }]}>{ingredient}</Text></View>
              ))}
            </View>
          )}
        </View>
      )}

      <View style={styles.block}>
        <Text style={typography.section} accessibilityRole="header">{c.howTo}</Text>
        {shown.steps.map((step, i) => (
          <View key={`${shown.title}-d-${i}`} style={mealStyles.stepRow}>
            <View style={mealStyles.stepNum}>
              <Text style={mealStyles.stepNumText}>{i + 1}</Text>
            </View>
            <Text style={[typography.body, { flex: 1, minWidth: 0 }]}>{step}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.warning}>{uiCopy.planning.allergyWarning}</Text>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  heroImg: { width: '100%', height: 160, borderRadius: radius.md },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  emoji: { fontSize: 36 },
  meta: { ...typography.label, color: colors.planDark },
  block: { gap: space.md, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.lg },
  group: { gap: 0 },
  have: { ...typography.label, color: colors.primaryDark, marginBottom: space.xs },
  ingredient: { ...typography.body, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  warning: { ...typography.caption },
});
