import { useState } from 'react';
import { Image, Platform, useWindowDimensions, type ImageSourcePropType, type ImageStyle, type StyleProp } from 'react-native';

type Asset = {
  webp: ImageSourcePropType;
  webp256?: ImageSourcePropType;
  png: ImageSourcePropType;
  alt: string;
  usage?: string;
};

/** Catálogo local de ilustraciones aprobadas. Metro requiere rutas estáticas. */
export const illustrations = {
  'proponer-mercado': {
    webp: require('../../assets/3d/features/proponer-mercado.webp'),
    webp256: require('../../assets/3d/features/proponer-mercado-256.webp'),
    png: require('../../assets/3d/features/proponer-mercado.png'),
    alt: "Canasta con alimentos",
    usage: "Hero de carrito o acceso a propuesta",
  },
  'comparar-productos': {
    webp: require('../../assets/3d/features/comparar-productos.webp'),
    webp256: require('../../assets/3d/features/comparar-productos-256.webp'),
    png: require('../../assets/3d/features/comparar-productos.png'),
    alt: "Cámara y productos",
    usage: "Acceso a comparación por foto",
  },
  'inflacion-personal': {
    webp: require('../../assets/3d/features/inflacion-personal.webp'),
    webp256: require('../../assets/3d/features/inflacion-personal-256.webp'),
    png: require('../../assets/3d/features/inflacion-personal.png'),
    alt: "Barras de colores y moneda",
    usage: "Entrada a evolución de precios",
  },
  'recetas': {
    webp: require('../../assets/3d/features/recetas.webp'),
    webp256: require('../../assets/3d/features/recetas-256.webp'),
    png: require('../../assets/3d/features/recetas.png'),
    alt: "Bol de verduras y utensilios",
    usage: "Entrada o estado vacío de recetas",
  },
  'vencimientos': {
    webp: require('../../assets/3d/features/vencimientos.webp'),
    webp256: require('../../assets/3d/features/vencimientos-256.webp'),
    png: require('../../assets/3d/features/vencimientos.png'),
    alt: "Calendario coral, reloj y leche",
    usage: "Vencimientos y recordatorios",
  },
  'historial': {
    webp: require('../../assets/3d/features/historial.webp'),
    webp256: require('../../assets/3d/features/historial-256.webp'),
    png: require('../../assets/3d/features/historial.png'),
    alt: "Recibo con lista azul y check verde",
    usage: "Historial y confirmación",
  },
  'personas': {
    webp: require('../../assets/3d/onboarding/personas.webp'),
    webp256: require('../../assets/3d/onboarding/personas-256.webp'),
    png: require('../../assets/3d/onboarding/personas.png'),
    alt: "Familia con ropa de colores",
    usage: "Pregunta de tamaño del hogar",
  },
  'duracion': {
    webp: require('../../assets/3d/onboarding/duracion.webp'),
    webp256: require('../../assets/3d/onboarding/duracion-256.webp'),
    png: require('../../assets/3d/onboarding/duracion.png'),
    alt: "Calendario morado y reloj azul",
    usage: "Pregunta de duración",
  },
  'preferencias': {
    webp: require('../../assets/3d/onboarding/preferencias.webp'),
    webp256: require('../../assets/3d/onboarding/preferencias-256.webp'),
    png: require('../../assets/3d/onboarding/preferencias.png'),
    alt: "Aguacate, tomate y huevo",
    usage: "Preferencias alimentarias",
  },
  'restricciones': {
    webp: require('../../assets/3d/onboarding/restricciones.webp'),
    webp256: require('../../assets/3d/onboarding/restricciones-256.webp'),
    png: require('../../assets/3d/onboarding/restricciones.png'),
    alt: "Escudo coral, trigo y maní",
    usage: "Restricciones y alergias; no certifica seguridad",
  },
  'presupuesto': {
    webp: require('../../assets/3d/onboarding/presupuesto.webp'),
    webp256: require('../../assets/3d/onboarding/presupuesto-256.webp'),
    png: require('../../assets/3d/onboarding/presupuesto.png'),
    alt: "Billetera verde y monedas",
    usage: "Presupuesto opcional",
  },
  'propuesta-lista': {
    webp: require('../../assets/3d/onboarding/propuesta-lista.webp'),
    webp256: require('../../assets/3d/onboarding/propuesta-lista-256.webp'),
    png: require('../../assets/3d/onboarding/propuesta-lista.png'),
    alt: "Lista violeta, tomate y zanahoria",
    usage: "Resultado de la propuesta",
  },
} satisfies Record<string, Asset>;

export type IllustrationName = keyof typeof illustrations;

/** Iconos 3D de cuenta y hogar. PNG local con alfa; no reemplazan el catálogo anterior. */
export const accountIcons = {
  profile: { png: require('../../assets/3d/account/profile.png'), alt: 'Perfil' },
  household: { png: require('../../assets/3d/account/household.png'), alt: 'Hogar' },
  'household-members': { png: require('../../assets/3d/account/household-members.png'), alt: 'Integrantes del hogar' },
  invitation: { png: require('../../assets/3d/account/invitation.png'), alt: 'Invitación' },
  'personal-info': { png: require('../../assets/3d/account/personal-info.png'), alt: 'Información personal' },
  preferences: { png: require('../../assets/3d/account/preferences.png'), alt: 'Preferencias' },
  security: { png: require('../../assets/3d/account/security.png'), alt: 'Seguridad' },
  'device-sync': { png: require('../../assets/3d/account/device-sync.png'), alt: 'Datos del dispositivo' },
  notifications: { png: require('../../assets/3d/account/notifications.png'), alt: 'Notificaciones' },
  support: { png: require('../../assets/3d/account/support.png'), alt: 'Ayuda' },
  logout: { png: require('../../assets/3d/account/logout.png'), alt: 'Cerrar sesión' },
  'household-created': { png: require('../../assets/3d/account/household-created.png'), alt: 'Hogar creado' },
} as const;

export type AccountIconName = keyof typeof accountIcons;

export function AccountArt({
  name,
  size,
  decorative = true,
}: {
  name: AccountIconName;
  size: number;
  decorative?: boolean;
}) {
  const asset = accountIcons[name];
  return (
    <Image
      source={asset.png}
      resizeMode="contain"
      fadeDuration={0}
      accessibilityIgnoresInvertColors
      accessible={!decorative}
      accessibilityRole={decorative ? undefined : 'image'}
      accessibilityLabel={decorative ? undefined : asset.alt}
      accessibilityElementsHidden={decorative}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'yes'}
      aria-hidden={decorative}
      style={{ width: size, height: size, flexShrink: 0 }}
    />
  );
}

export const brandAssets = {
  logo: {
    webp: require('../../assets/brand/mercapp-logo.webp'),
    png: require('../../assets/brand/mercapp-logo.png'),
    alt: 'MercApp',
  },
  icon: {
    webp: require('../../assets/brand/mercapp-icon.webp'),
    png: require('../../assets/brand/mercapp-icon-512.png'),
    smallPng: require('../../assets/brand/mercapp-icon-192.png'),
    alt: 'Mascota MercApp: ticket sonriente',
  },
} satisfies Record<string, Asset & { smallPng?: ImageSourcePropType }>;

const smallBrandIcon: Asset = { ...brandAssets.icon, png: brandAssets.icon.smallPng };

let webpSupport: boolean | undefined;

function supportsWebp() {
  if (webpSupport !== undefined) return webpSupport;
  if (Platform.OS === 'web') {
    try {
      webpSupport = typeof document !== 'undefined' &&
        document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp');
    } catch {
      webpSupport = false;
    }
  } else if (Platform.OS === 'ios') {
    webpSupport = parseInt(String(Platform.Version), 10) >= 14;
  } else if (Platform.OS === 'android') {
    webpSupport = Number(Platform.Version) >= 18;
  } else {
    webpSupport = false;
  }
  return webpSupport;
}

function CatalogImage({
  asset,
  width,
  height,
  decorative,
  alt,
  style,
  small = false,
}: {
  asset: Asset;
  width: number;
  height: number;
  decorative: boolean;
  alt?: string;
  style?: StyleProp<ImageStyle>;
  small?: boolean;
}) {
  const [failed, setFailed] = useState<Asset | null>(null);
  const useWebp = supportsWebp() && failed !== asset;
  const source = useWebp ? (small && asset.webp256 ? asset.webp256 : asset.webp) : asset.png;
  return (
    <Image
      source={source}
      onError={() => {
        if (useWebp) setFailed(asset);
      }}
      resizeMode="contain"
      fadeDuration={0}
      accessibilityIgnoresInvertColors
      accessible={!decorative}
      accessibilityRole={decorative ? undefined : 'image'}
      accessibilityLabel={decorative ? undefined : alt || asset.alt}
      accessibilityElementsHidden={decorative}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'yes'}
      aria-hidden={decorative}
      style={[{ width, height, flexShrink: 0 }, style]}
    />
  );
}

/** Decorativa por defecto. Pasar decorative={false} cuando la imagen transmite información por sí sola. */
export function Illustration({
  name,
  size = 96,
  decorative = true,
  alt,
  style,
}: {
  name: IllustrationName;
  size?: number;
  decorative?: boolean;
  alt?: string;
  style?: StyleProp<ImageStyle>;
}) {
  return (
    <CatalogImage
      asset={illustrations[name]}
      width={size}
      height={size}
      decorative={decorative}
      alt={alt}
      style={style}
      small={size <= 128}
    />
  );
}

/** Logo horizontal aprobado. width es el ancho máximo; conserva la proporción original. */
export function BrandLogo({
  width = 156,
  decorative = false,
  style,
}: {
  width?: number;
  decorative?: boolean;
  style?: StyleProp<ImageStyle>;
}) {
  const window = useWindowDimensions();
  const w = Math.min(width, Math.max(0, window.width - 32));
  return (
    <CatalogImage
      asset={brandAssets.logo}
      width={w}
      height={w * 680 / 1910}
      decorative={decorative}
      style={style}
    />
  );
}

export function BrandIcon({
  size = 48,
  decorative = true,
  style,
}: {
  size?: number;
  decorative?: boolean;
  style?: StyleProp<ImageStyle>;
}) {
  const asset: Asset = size <= 96 ? smallBrandIcon : brandAssets.icon;
  return <CatalogImage asset={asset} width={size} height={size} decorative={decorative} style={style} />;
}
