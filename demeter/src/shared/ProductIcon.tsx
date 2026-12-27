import { createContext, useContext, useState, type ReactNode } from 'react';
import { Image, Text, View, type StyleProp, type TextStyle } from 'react-native';
import type { CategoryDef } from '../domain/categories';
import { resolveProductVisual } from '../domain/productIcons';
import { radius } from './theme';

type StoredProducts = {
  products?: Record<string, { name: string; category?: string; photos?: string[] }>;
  trips?: { createdAt?: string; items: { name: string; photoDataUrl?: string | null }[] }[];
  settings?: { customCategories?: CategoryDef[] };
};

const keyOf = (name: string) =>
  String(name || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();
const familyOf = (name: string) => keyOf(name).replace(/\s+\d+(?:[.,]\d+)?\s*(kg|g|ml|lt|lb)$/i, '');

type Data = {
  photos: Map<string, string>;
  categories: Map<string, string>;
  custom: CategoryDef[];
};
const EMPTY: Data = { photos: new Map(), categories: new Map(), custom: [] };
const Context = createContext<Data>(EMPTY);

export function ProductVisualProvider({ state, children }: { state: StoredProducts; children: ReactNode }) {
  // El store modifica su estado en sitio; se reconstruye cuando el proveedor vuelve a renderizar.
  const value = (() => {
    const photos = new Map<string, string>();
    const categories = new Map<string, string>();
    const add = (name: string, photo?: string | null) => {
      if (!photo) return;
      const key = keyOf(name);
      const family = familyOf(name);
      if (!photos.has(key)) photos.set(key, photo);
      if (!photos.has(`family:${family}`)) photos.set(`family:${family}`, photo);
    };
    const trips = [...(state.trips || [])].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    for (const trip of trips) {
      for (const item of [...(trip.items || [])].reverse()) add(item.name, item.photoDataUrl);
    }
    for (const product of Object.values(state.products || {})) {
      if (product.category) categories.set(keyOf(product.name), product.category);
      add(product.name, product.photos?.[product.photos.length - 1]);
    }
    return { photos, categories, custom: state.settings?.customCategories || [] };
  })();
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function ProductIcon({
  name,
  category,
  photo,
  size = 24,
  style,
}: {
  name: string;
  category?: string | null;
  photo?: string | null;
  size?: number;
  style?: StyleProp<TextStyle>;
}) {
  const data = useContext(Context);
  const [failed, setFailed] = useState<string | null>(null);
  const registered = photo || data.photos.get(keyOf(name)) || data.photos.get(`family:${familyOf(name)}`) || null;
  const visual = resolveProductVisual(
    name,
    category || data.categories.get(keyOf(name)),
    registered !== failed ? registered : null,
    data.custom,
  );

  if (visual.kind === 'photo') {
    return (
      <Image
        source={{ uri: visual.photo }}
        onError={() => setFailed(visual.photo)}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
        accessible={false}
        aria-hidden
        testID="product-photo"
        style={{ width: size, height: size, borderRadius: radius.sm, flexShrink: 0 }}
      />
    );
  }
  const emoji = (
    <Text
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no"
      testID={`product-icon-${visual.kind}`}
      style={[{ fontSize: size * 0.85, lineHeight: size * 1.1, textAlign: 'center' }, style]}
    >
      {visual.icon}
    </Text>
  );
  return (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
    >
      {emoji}
    </View>
  );
}
