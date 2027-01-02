# MercApp (Expo)

Lista de mercado nativa — hermana móvil de Delfos. Local-first, suma al toque, dictado por voz.

## Stack

- Expo SDK 58 + React Native
- AsyncStorage (`demeter_mercado_v1`)
- `expo-speech-recognition` (mic nativo; en web depende del navegador)

## Correr

```bash
cd demeter
cp .env.example .env   # completa solo la clave publicable
npm start          # Expo Go (QR)
npm run web        # preview web
npm run ios        # simulador (macOS)
npm run android
```

La cuenta usa `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. No pongas la secret key ni `service_role`. Sin esas variables el mercado sigue funcionando en el teléfono.

En el teléfono: Expo Go → escanear QR. El dictado pide permiso de micrófono.

## Flujo

1. Empezar mercado
2. Escribe `papa 8 mil` o dicta → se suma al carrito
3. Toca un ítem para editar qty / unidad / precio
4. Cerrar mercado al terminar

Esta app Expo es el camino oficial de MercApp (web preview vía `npm run web`).
