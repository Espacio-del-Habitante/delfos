# MercApp para Android: APK de pruebas internas

Este documento describe cómo generar e instalar directamente un APK de pruebas internas. No incluye publicación en Google Play ni en App Store.

## Estado de la compilación

MercApp usa Expo SDK 58 y React Native 0.88. La carpeta nativa `demeter/android/` se genera con Continuous Native Generation y está excluida de Git. La configuración permanente está en `demeter/app.json` y `demeter/eas.json`.

Se generó localmente un APK `release` para `arm64-v8a` de 28 MB con `./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`.

- El primer intento falló porque Android nombra los recursos sin extensión: 13 ilustraciones y el logo incluían un PNG y un WebP con el mismo nombre. `demeter/metro.config.js` ahora empaqueta en Android solo el WebP de esos pares. La web conserva los PNG como alternativa.
- Al recompilar después de ese cambio quedaron PNG anteriores en la carpeta generada. Se eliminó `android/app/build/generated/res/react/release/` y la siguiente compilación terminó correctamente. Si ocurre lo mismo en otra compilación incremental, elimina esa carpeta generada o ejecuta `./gradlew clean` antes de recompilar.
- La inspección del APK confirmó el paquete `app.delfos.demeter`, el nombre MercApp, la versión 1.0.0, Android mínimo 7.0 (API 24), target SDK 36, los permisos de cámara, micrófono y notificaciones, y el código JavaScript incluido.
- `apksigner verify` confirmó una firma válida con la clave de depuración de Android.
- El APK no se instaló ni se ejecutó: este entorno no tiene emulador ni dispositivo Android. No se compiló el APK universal ni se ejecutó EAS.

## Generar el APK localmente

Requisitos: Node.js, dependencias de `demeter/`, JDK compatible con Expo SDK 58 (se usó Java 21) y Android SDK con `platform-tools`, plataforma Android 37 (`platforms;android-37.0`), build-tools 37.0.0, NDK 27.1.12297006 y CMake 3.22.1. La configuración generada usa minSdk 24, targetSdk 36 y compileSdk 37.

```bash
cd demeter
npm ci
export ANDROID_HOME="$HOME/Android/Sdk"   # ajusta a tu instalación
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/build-tools/37.0.0:$PATH"

npx expo prebuild --platform android --no-install
git diff -- package.json   # Expo puede cambiar los scripts; conserva package.json

cd android
./gradlew assembleRelease
```

El APK queda en `demeter/android/app/build/outputs/apk/release/app-release.apk`. Es una compilación autónoma: incluye el código JavaScript y no necesita Metro.

Para compilar más rápido solo para teléfonos recientes de 64 bits:

```bash
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
```

Sin esa opción se incluyen `armeabi-v7a`, `arm64-v8a`, `x86` y `x86_64`.

Si `expo prebuild` modifica `demeter/package.json` y no tenías otros cambios en ese archivo, restáuralo con `git checkout -- package.json`. Haz los cambios de configuración en `app.json`, porque regenerar `android/` reemplaza los cambios manuales de esa carpeta.

### Firma

La plantilla generada firma la variante `release` con la clave de depuración de Android. Sirve para instalar el APK en teléfonos de prueba. Para distribuir actualizaciones a un grupo interno, usa una clave propia y consérvala fuera del repositorio:

1. Crea la clave fuera del repositorio, por ejemplo en `~/.mercapp/`, con `keytool -genkey -v -keystore ~/.mercapp/mercapp-internal.jks -alias mercapp -keyalg RSA -keysize 2048 -validity 10000`.
2. Configura la firma en el proyecto generado o mediante un config plugin, leyendo las contraseñas desde `~/.gradle/gradle.properties` o variables de entorno. Consulta la [guía de Expo para compilar localmente](https://docs.expo.dev/guides/local-app-production/).
3. Usa siempre la misma clave para actualizar la aplicación sin borrar sus datos.

`demeter/.gitignore` excluye `*.jks`, `*.keystore`, `credentials.json`, APK y AAB. No subas claves, contraseñas ni archivos de credenciales.

### Alternativa con EAS

El perfil `preview` de `eas.json` genera un APK de distribución interna:

```bash
cd demeter
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
```

`app.json` todavía no contiene un `projectId` de EAS; puede ser necesario vincular el proyecto con `eas init`. El perfil `development` requiere un cliente de desarrollo y Metro. No ejecutes `eas submit`.

## Instalar

Copia el APK al teléfono y ábrelo, permitiendo la instalación desde esa fuente cuando Android lo solicite. También puedes usar:

```bash
adb install -r demeter/android/app/build/outputs/apk/release/app-release.apk
adb shell am start -n app.delfos.demeter/.MainActivity
```

Antes de instalar o actualizar, exporta una copia de seguridad. Desinstalar la aplicación borra sus datos locales. Si Android rechaza una actualización por una firma diferente, exporta primero los datos; solo después desinstala la versión anterior.

## Revisión de la configuración

| Área | Estado |
| --- | --- |
| Identidad e icono | Nombre **MercApp**, paquete `app.delfos.demeter`, versión `1.0.0`, `versionCode` 1, orientación vertical y esquema `demeter`. El icono y el icono adaptativo muestran el ticket con ojos y esquina doblada sobre verde `#087646`. Existe también el icono monocromático. Incrementa `android.versionCode` para cada nueva versión distribuida. |
| Cámara | `CAMERA` está declarado. Se solicita al tomar una foto. Elegir de la galería usa el selector del sistema. |
| Micrófono | `RECORD_AUDIO` estaba declarado en `app.json`, pero `expo-image-picker` tenía `microphonePermission: false`, lo que lo eliminaba del manifiesto generado. Ahora el plugin incluye la descripción del micrófono y el manifiesto conserva `RECORD_AUDIO`. |
| Notificaciones | Se declaró `POST_NOTIFICATIONS`. Los recordatorios son locales, usan el canal **Vencimientos de alimentos** y solicitan permiso al activarlos. No requieren un servidor push. |
| Otros permisos | El manifiesto principal también declara `INTERNET`, `VIBRATE`, `SYSTEM_ALERT_WINDOW` y almacenamiento externo hasta Android 12 (`maxSdkVersion` 32). El APK combinado agrega permisos de las bibliotecas, entre ellos estado de red, inicio del dispositivo, notificaciones y distintivos del lanzador, biometría e instalación referida. Revisa esa lista antes de ampliar la distribución; `SYSTEM_ALERT_WINDOW` proviene de la plantilla de React Native. |
| Persistencia | Compras, productos, fotos, ajustes y planificación se guardan en AsyncStorage bajo `demeter_mercado_v1`. Si falla la lectura inicial, la aplicación evita sobrescribir los datos guardados. Las fotos se almacenan como data URL dentro de ese JSON; muchas fotos grandes pueden alcanzar los límites de almacenamiento. |
| Teclado | `softwareKeyboardLayoutMode` es `resize` (`adjustResize`). Como Android usa pantalla de borde a borde, los modales compartidos y las pantallas principales reservan el espacio del teclado mediante los eventos de `Keyboard`. |
| Respaldo | Web y Android usan el mismo JSON de MercApp, versión 1. Los respaldos anteriores sin `planning` siguen cargándose. La clave de IA se excluye de la exportación. Android tiene `allowBackup` activo; las reglas de `expo-secure-store` excluyen SecureStore y solo incluyen preferencias compartidas. Usa el respaldo JSON manual para trasladar las compras. |
| Sin conexión | El APK `release` incluye el código, las fuentes, el icono y las ilustraciones locales. El registro escrito, la edición, el cierre de compras, el historial, las estadísticas, las recetas locales y los recordatorios locales funcionan sin internet. |
| Proveedores de IA | La IA en la nube está desactivada por defecto. Cada persona configura su proveedor en **Ajustes → Ayuda automática**. En Android, la clave se guarda con `expo-secure-store`, protegido por Android Keystore. Las solicitudes envían la clave en encabezados. Delfos permanece desactivado. |

### Seguridad de los proveedores

- Usa Gemini o un servicio compatible con su dirección HTTPS predeterminada. La aplicación permite editar **Dirección del servicio** y no impone HTTPS en el código; Android bloquea por defecto el tráfico HTTP sin cifrar en aplicaciones recientes, y solo los manifiestos de depuración generados habilitan explícitamente `usesCleartextTraffic`.
- Ollama usa por defecto `http://127.0.0.1:11434`, que en el teléfono corresponde al propio teléfono. Para usar Ollama desde Android se necesita un servidor accesible mediante HTTPS.
- No incluyas claves en `app.json`, en variables `EXPO_PUBLIC_*` ni en el APK: cualquier valor incluido en la compilación puede extraerse.
- En web, la clave queda en el almacenamiento del navegador, que ofrece menos protección que Android Keystore.
- Las fotos y los textos enviados para análisis llegan al proveedor que elija la persona.

## Diferencias entre web y Android

| Funcionalidad | Web | Android actual | Integración nativa propuesta o existente |
| --- | --- | --- | --- |
| Exportar respaldo | Descarga un archivo `.json`. | Comparte el JSON como texto con `Share`. Un respaldo grande con fotos puede superar el límite de Android para compartir texto entre aplicaciones. | Escribir el archivo con `expo-file-system` y compartirlo con `expo-sharing`. |
| Restaurar respaldo | Permite elegir un archivo `.json` o pegar su contenido. | Solo permite pegar el contenido. | Usar `expo-document-picker` y `expo-file-system`, y pasar el texto a `restoreBackupFromText`. |
| Fotos de productos y facturas | Abre un selector de imágenes. | Ahora ofrece cámara o galería mediante `expo-image-picker`; antes la acción nativa no hacía nada. | Integración existente. Si Android cierra la aplicación mientras la cámara está abierta, se puede recuperar el resultado con `ImagePicker.getPendingResultAsync()`. |
| Reducción de fotos | Reduce las fotos de comparación a un máximo de 1600 px y elimina metadatos al recodificar. | Usa calidad 0,6 y no solicita EXIF, pero no limita las dimensiones. | Añadir `expo-image-manipulator` para reducir las fotos nativas. |
| Notificaciones | Solo mientras la página está abierta y si el navegador las admite. | Programadas localmente con `expo-notifications`, hasta 60 avisos próximos. | Integración nativa existente; pendiente de certificación en dispositivo. |
| Dictado | Depende del reconocimiento de voz del navegador. | Usa `expo-speech-recognition` y el servicio de reconocimiento del teléfono, que puede requerir internet. | Integración existente. Para exigir dictado sin conexión, evaluar `requiresOnDeviceRecognition` según el dispositivo. |
| Compartir compras | Depende de Web Share API. | Abre el menú de compartir de Android. | Integración existente. |
| Apertura sin conexión | La web no registra un service worker para almacenar la aplicación; recargar sin red puede fallar. | El APK `release` abre sin red. | Integración existente en el APK. |
| IA, búsqueda de precios e imágenes de recetas | Requieren conexión con el servicio correspondiente. | Tienen la misma dependencia. Si falla una imagen de receta, se muestra un emoji. | Mantener el registro manual y las recomendaciones locales como alternativa. |

## Comprobación del APK

```bash
$ANDROID_HOME/build-tools/37.0.0/aapt dump badging demeter/android/app/build/outputs/apk/release/app-release.apk
$ANDROID_HOME/build-tools/37.0.0/apksigner verify --verbose demeter/android/app/build/outputs/apk/release/app-release.apk
```

La instalación, los permisos y el teclado en un teléfono real siguen pendientes de certificación manual. Los casos están en [PRUEBAS_PENDIENTES.md](PRUEBAS_PENDIENTES.md).
