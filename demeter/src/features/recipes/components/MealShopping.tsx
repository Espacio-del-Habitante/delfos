import { ProductIcon } from '../../../shared/ProductIcon';
import { Text, View } from 'react-native';
import { foodKey } from '../../../domain/food';
import type { ConsolidatedIngredient } from '../../../domain/meals';
import { Choice, Notice, planningStyles as p } from '../../../shared/planningUi';
import { Button, SoftCard } from '../../../shared/ui';
import { uiCopy } from '../../../shared/uiCopy';
import { space } from '../../../shared/theme';
import { mealStyles } from './MealRecipeDetail';

const c = uiCopy.meals;

export function MealShopping({
  missing,
  selected,
  onChange,
  cart,
  disabled,
}: {
  missing: ConsolidatedIngredient[];
  selected: ConsolidatedIngredient[];
  onChange: (items: ConsolidatedIngredient[]) => void;
  cart: Array<{ name: string }>;
  disabled: boolean;
}) {
  if (!missing.length) return <Notice text={c.noMissing} />;
  return (
    <View style={p.stack}>
      <Text style={mealStyles.heading} accessibilityRole="header">{c.missingTitle}</Text>
      <Text style={p.body}>{c.shoppingHint}</Text>
      <View style={[p.row, { gap: space.sm }]}>
        <Button label={c.selectAll} variant="ghost" disabled={disabled} onPress={() => onChange(missing)} />
        <Button label={c.clearSelection} variant="ghost" disabled={disabled || !selected.length} onPress={() => onChange([])} />
      </View>
      <SoftCard style={mealStyles.card}>
        {missing.map((i) => {
          const checked = selected.some((x) => x.key === i.key);
          const inCart = cart.some((x) => foodKey(x.name) === foodKey(i.name));
          return (
            <View key={i.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <ProductIcon name={i.name} size={24} />
              <View style={{ flex: 1, minWidth: 0 }}>
              <Choice
                multiple
                variant="row"
                tone="plan"
                label={c.ingredient(i.name, i.qty, i.unit, i.state ? c.states[i.state] : undefined)}
                accessibilityLabel={c.selectIngredient(i.name, i.qty, i.unit)}
                description={inCart ? c.inCart : undefined}
                selected={checked}
                disabled={disabled}
                onPress={() =>
                  onChange(checked ? selected.filter((x) => x.key !== i.key) : [...selected, i])
                }
              />
              </View>
            </View>
          );
        })}
      </SoftCard>
    </View>
  );
}
