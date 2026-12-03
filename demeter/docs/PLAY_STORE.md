# MercApp v1.0.0 — Qué debes hacer para subir a tienda

Feature flag `delfosSync = false` en esta versión: no hay UI ni llamadas de sync a Delfos.

## Ya hecho en el código

- [x] Versión `1.0.0` / `versionCode` 1 / iOS `buildNumber` 1
- [x] Package `app.delfos.demeter` + icono adaptativo
- [x] Sync Delfos apagado (flag + UI oculta + guard en servicio)
- [x] API keys en SecureStore (no en backup JSON)
- [x] `eas.json` con perfiles development / preview / production (AAB)

## Tu listado (orden sugerido)

### 1. Cuenta y legal
1. Crear / usar cuenta de [Google Play Console](https://play.google.com/console) (pago único ~USD 25).
2. Publicar una **privacy policy** en una URL HTTPS pública (GitHub Pages, Notion público, etc.).
3. En la policy declara: datos locales, micrófono, fotos opcionales, API key BYOK al proveedor que elija el usuario, **sin sync a Delfos en v1**.

### 2. Proyecto Expo / EAS
4. Instalar EAS CLI: `npm i -g eas-cli` y `eas login`.
5. En `demeter/`: `eas init` (vincular proyecto Expo) si aún no existe.
6. Configurar credenciales Android: `eas credentials` (keystore de upload; EAS puede crearlo).
7. Build de prueba interna:  
   `cd demeter && eas build -p android --profile preview`  
   Instalar el APK en un teléfono real y validar: carrito, mic, cierre, backup, IA BYOK.
8. Build de tienda:  
   `eas build -p android --profile production`  
   → genera **AAB**.

### 3. Ficha en Play Console
9. Crear app “MercApp”, tipo app, gratis.
10. Completar **Data safety**:
    - Micrófono: sí (dictado en dispositivo).
    - Fotos: sí si usas cámara/galería (uso en dispositivo / visión al proveedor del usuario).
    - No compartes con “tus” servidores en v1.
    - No hay publicidad / analytics de terceros hoy.
11. Pegar URL de privacy policy.
12. Clasificación de contenido (IARC).
13. Target audience / news apps / etc. (cuestionarios Console).
14. Subir **feature graphic** + screenshots de teléfono (mínimo los que pida Console).
15. Texto corto / largo de la ficha (español).

### 4. Subir y probar
16. Crear track **Internal testing** → subir el AAB → agregar testers.
17. Humo en dispositivo real (no solo Expo Go): mic, permisos, cerrar compra, backup.
18. Si OK → Closed testing (opcional) → **Production**.
19. Revisar que `targetSdk` del AAB cumpla el mínimo vigente (35+; hacia 36 en 2026).

### 5. Después de v1 (cuando prueben sync)
20. Poner `FEATURES.delfosSync = true` en `src/shared/featureFlags.ts`.
21. Probar sync real contra Delfos + CORS.
22. Bump `1.0.1` / `versionCode` 2 y actualizar Data safety (“sync opcional a Delfos del usuario”).

## Comandos rápidos

```bash
cd demeter
npm run check
eas build -p android --profile preview      # APK interno
eas build -p android --profile production  # AAB tienda
```

## Nota iOS / App Store

Si también vas a App Store: cuenta Apple Developer (USD 99/año), `eas build -p ios --profile production`, privacy nutrition labels, TestFlight. El `bundleIdentifier` ya es `app.delfos.demeter`.
