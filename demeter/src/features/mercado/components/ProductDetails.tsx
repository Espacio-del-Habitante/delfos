import { Text, View } from 'react-native';
import { describeLine } from '../../../domain/productEntry';
import { unknownWords } from '../../../domain/productIdentity';
import { getProducts, getVocabulary, learnWord, type CartItem } from '../../../services/store';
import { entryCopy as c } from '../../../shared/copy/entry';
import { showAlert } from '../../../shared/alerts';
import { Button } from '../../../shared/ui';
import { colors, space, typography } from '../../../shared/theme';

/** Detalle del modelo de producto y aprendizaje de marcas dentro del editor. */
export function ProductDetails({ item, name, qty, unit, amount }: { item: CartItem; name: string; qty: number; unit: string; amount: number | null }) {
  const sameUnit = unit === item.unit;
  const detail = describeLine({ ...item, name, qty, unit, amount, packQty: sameUnit ? item.packQty : null, packUnit: sameUnit ? item.packUnit : null });
  const source = item.priceSource && amount === item.amount ? c.sources[item.priceSource] : '';
  const known = Object.values(getProducts()).map((p) => p.name);
  const unknown = name === item.name ? unknownWords(name, getVocabulary(), known)[0] : undefined;
  const line = [detail, source].filter(Boolean).join(' · ');
  if (!line && !unknown) return null;
  return (
    <View style={{ gap: space.xs, marginBottom: space.sm }}>
      {line ? <Text style={[typography.caption, { color: colors.secondary }]}>{line}</Text> : null}
      {unknown ? (
        <Button label={c.remember(unknown)} variant="ghost" wrap onPress={() => void learnWord({ word: unknown, kind: 'marca' }).then(() => showAlert(c.remembered(unknown)))} />
      ) : null}
    </View>
  );
}
