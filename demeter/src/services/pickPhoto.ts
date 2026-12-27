import { Alert, Platform } from 'react-native';
import { compareCopy } from '../shared/copy/compare';

/** Foto del producto → data URL. Web: file input; nativo: cámara o galería. */
export function pickProductPhoto(): Promise<string | null> {
  if (Platform.OS !== 'web') {
    return new Promise((resolve) => {
      const pick = (source: 'camera' | 'gallery') => {
        void pickComparisonPhoto(source).then(resolve, (e: unknown) => {
          Alert.alert('📷 No pudimos agregar la foto', e instanceof Error ? e.message : 'Inténtalo de nuevo.');
          resolve(null);
        });
      };
      Alert.alert(
        'Agregar foto',
        undefined,
        [
          { text: compareCopy.camera, onPress: () => pick('camera') },
          { text: compareCopy.gallery, onPress: () => pick('gallery') },
          { text: 'Cancelar', style: 'cancel', onPress: () => resolve(null) },
        ],
        { cancelable: true, onDismiss: () => resolve(null) },
      );
    });
  }
  if (typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.setAttribute('capture', 'environment');
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    };
    input.click();
  });
}

/** Cámara o galería para comparar productos. Devuelve JPEG reducido cuando es posible. */
export async function pickComparisonPhoto(source: 'camera' | 'gallery'): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof document === 'undefined') return null;
    const file = await new Promise<File | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.setAttribute('data-testid', source === 'camera' ? 'compare-camera' : 'compare-gallery');
      if (source === 'camera') input.setAttribute('capture', 'environment');
      input.onchange = () => resolve(input.files?.[0] || null);
      input.oncancel = () => resolve(null);
      input.click();
    });
    if (!file) return null;
    if (!file.type.startsWith('image/')) throw new Error('Selecciona una imagen');
    const original = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('No pudimos leer la imagen'));
      reader.readAsDataURL(file);
    });
    // Reducir y recodificar elimina metadatos como la ubicación.
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new window.Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('No pudimos leer la imagen'));
        img.src = original;
      });
      const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('No pudimos leer la imagen');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.85);
    } catch {
      throw new Error('No pudimos leer la imagen. Prueba con otra foto o escribe los datos.');
    }
  }

  const ImagePicker = await import('expo-image-picker');
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new Error('No hay permiso para usar la cámara. Elige una imagen de la galería o escribe los datos.');
    }
  }
  const options = {
    mediaTypes: ['images'] as 'images'[],
    quality: 0.6,
    base64: true,
    exif: false,
  };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  if (!asset.base64) throw new Error('No pudimos leer la imagen. Prueba con otra foto o escribe los datos.');
  const mime = asset.mimeType === 'image/png' || asset.mimeType === 'image/webp' ? asset.mimeType : 'image/jpeg';
  return `data:${mime};base64,${asset.base64}`;
}
