# Auditoría técnica de Delfos

**Alcance:** transformación de la aplicación de escritorio a una aplicación móvil multiplataforma (Android e iOS), y preparación comercial.

**Fecha de la auditoría:** 31 de diciembre de 2026 (America/Bogota).

**Base del código:** `main` en `e4c77d5`. El commit más reciente respecto de `a16c072` solo modifica `demeter/` (MercApp). El núcleo de Delfos (`backend/`, `frontend/`, `desktop/`, `docs/`) es el mismo.

**Método:** lectura del repositorio. No se modificó código de la aplicación, no se instalaron dependencias y no se ejecutó una migración. Cada hallazgo cita el archivo que lo sostiene. Donde la documentación y el código no coinciden, prevalece el código.

**Estado:** informe para revisión. No autoriza implementación hasta aprobación explícita.

---

## 1. Resumen ejecutivo

Delfos es un copiloto personal de finanzas **local-first y de un solo usuario**. El backend es Flask 3 con persistencia en un archivo JSON (`backend/data/delfos_data.json`). El frontend es Astro 6 + Svelte 5. La IA es opcional e intercambiable (Ollama, Gemini, OpenAI-compatible). La distribución actual es un `.exe` de Windows, un shell Electron (PoC) y Docker para desarrollo.

El núcleo de negocio está implementado y tiene cobertura de pruebas en el backend: CRUD de finanzas, ajuste de saldos, ledger de inversiones, portafolio, asignación de salario, perfil, metas, KPIs y chat con confirmación previa. Ese núcleo **sí es reutilizable**. Lo que no es reutilizable para una app de tiendas es el empaquetado de escritorio, la UI Svelte/Astro, el store JSON sin `user_id`, la ausencia de autenticación y las dependencias exclusivas de la máquina del usuario (Ollama, Whisper local, `yfinance` en proceso, Electron).

La UI actual ya es responsive (viewport, `safe-area`, navegación inferior bajo 860 px). Eso facilita un uso en el navegador del teléfono. No equivale a una app nativa: no hay service worker, no hay modo offline, no hay cámara nativa (`Dropzone` usa `<input type="file">` sin `capture`), el dictado del navegador depende de Web Speech, y el ledger de 10 columnas es una tabla HTML.

**Conclusión de viabilidad.** Una app móvil comercial para Android e iOS es viable si se reconstruye el cliente (React Native + Expo es una opción razonable y ya hay experiencia en el mismo repositorio con MercApp) y se rediseña la persistencia y la identidad. Conservar Flask+JSON tal como está solo sirve para un prototipo de un usuario en la red local. Migrar todo el dominio a Supabase Edge Functions reescribe ~9.000 líneas de Python ya probadas. Una reconstrucción total descarta tests y reglas de negocio que funcionan.

**Arquitectura objetivo recomendada (alternativa C, híbrida):** cliente Expo; Supabase para autenticación, Postgres con RLS, almacenamiento y secretos por usuario; un servicio Python especializado que conserve las reglas de `services/` (saldos, ledger, portafolio, allocation, KPIs, prompts, preview→confirm) y los adapters de IA y cotizaciones. El detalle y las condiciones están en las secciones 9 y 10. La decisión de producto que debe aprobarse antes de implementar es si Delfos móvil sigue siendo local-first (datos en el dispositivo) o pasa a ser un servicio multi-dispositivo con cuenta. La visión actual (`docs/00_vision.md`) y el plan del asistente (`PLAN_IMPLEMENTACION_DELFOS_ASISTENTE_FINANCIERO.md`) fijan lo primero y excluyen usuarios y base de datos. Un producto comercial en tiendas con sincronización y suscripciones exige lo segundo, o un híbrido explícito.

**Bloqueadores antes de cualquier exposición en red o en tiendas**

1. No hay autenticación ni aislamiento por usuario. Quien alcance la API lee y escribe todas las finanzas (`backend/app.py` no tiene `before_request` ni sesión).
2. Los secretos se guardan en JSON en claro (`backend/integrations/settings.py`, `backend/services/quote_settings.py`).
3. El proceso de escritorio no puede empaquetarse dentro de iOS ni de Android (`desktop/main.js` lanza un binario Flask; `build_exe.ps1` usa PyInstaller).
4. Faltan política de privacidad, eliminación de cuenta, límites de consumo de IA, observabilidad y pipeline de tiendas para Delfos (MercApp sí tiene un checklist en `demeter/docs/PLAY_STORE.md`).

No se debe iniciar la migración hasta que este informe sea revisado y aprobado, incluida la decisión local-first versus cuenta en la nube.

---

## 2. Arquitectura actual

### 2.1 Stack tecnológico

| Capa | Tecnología | Evidencia |
|------|------------|-----------|
| API | Flask 3.1.3, flask-cors 6.0.5, Python ≥ 3.10, `uv` | `backend/pyproject.toml`, `backend/uv.lock` |
| Servidor empaquetado | waitress 3.0.2, bind `127.0.0.1` | `backend/app.py` (`_serve_packaged`) |
| Servidor Docker | gunicorn 26.0.0, `--workers 2`, timeout 180 s | `Dockerfile.backend` |
| Frontend | Astro 6.4.8, Svelte 5.56.3, TypeScript 6.0.3, Node ≥ 22.12 | `frontend/package.json`, `frontend/package-lock.json` |
| Escritorio Windows | PyInstaller one-file + waitress; datos en `%LOCALAPPDATA%\Delfos\data` | `build_exe.ps1`, `backend/config.py` |
| Escritorio Linux/Mac | Electron 43, ventana 1340×860, mínimo 1024×680, `frame: false` | `desktop/package.json`, `desktop/main.js` |
| Contenedores | nginx + API, puerto 8080 | `docker-compose.yml`, `nginx.conf` |
| Persistencia | JSON local. Sin base de datos | `docs/01_arquitectura.md`, `finance_store.py` |
| IA | Ollama, Gemini, OpenAI-compatible vía `urllib` | `backend/integrations/` |
| Cotizaciones | Twelve Data, Alpha Vantage, `yfinance` 1.4.1 | `backend/services/quote_service.py` |
| STT escritorio | `faster-whisper` 1.2.1 (grupo `stt`) | `backend/pyproject.toml`, `backend/services/local_whisper.py` |
| Export | `openpyxl` 3.1.5 | `backend/pyproject.toml` |
| App hermana | MercApp en `demeter/`: Expo SDK 58, React Native 0.88.1 | `demeter/package.json`, `demeter/app.json` |

Versiones de producto desalineadas: README anuncia `v1.1.0`; `frontend/package.json` y `desktop/package.json` dicen `1.3.1`; `backend/pyproject.toml` dice `1.1.0`; `CHANGELOG.md` documenta hasta `1.3.1`.

No hay `.github/workflows`. No hay CI en el repositorio.

### 2.2 Diagrama de arquitectura actual

```mermaid
flowchart TB
  subgraph clientes["Clientes"]
    UI["Astro + Svelte islands<br/>frontend/src"]
    EL["Electron shell<br/>desktop/main.js"]
    EXE["Delfos.exe<br/>PyInstaller + waitress"]
    MA["MercApp Expo<br/>demeter/ — sync apagado"]
  end

  subgraph api["API"]
    APP["backend/app.py<br/>REST /api/* + sirve frontend/dist"]
  end

  subgraph svc["Services — lógica y JSON"]
    FS["finance_store.py<br/>delfos_data.json"]
    AS["assistant_service.py"]
    AL["allocation_service.py"]
    AI["ai_service.py / vision_service.py / speech_service.py"]
    LD["investment_ledger.py / portfolio_service.py"]
    QT["quote_service.py"]
    BK["backup_service.py"]
  end

  subgraph integ["Integrations"]
    RG["registry.py + settings.py"]
    OL["Ollama local"]
    GM["Gemini"]
    OC["OpenAI-compatible"]
  end

  subgraph ext["Externos"]
    YF["yfinance / Twelve Data / Alpha Vantage"]
    WH["faster-whisper local"]
  end

  UI -->|"fetch JSON common/lib/api.ts"| APP
  EL -->|"arranca Flask hijo"| APP
  EXE --> APP
  MA -.->|"POST /api/expenses si delfosSync"| APP
  APP --> FS
  APP --> AS
  APP --> AL
  APP --> AI
  APP --> LD
  APP --> QT
  APP --> BK
  AI --> RG
  AS --> RG
  RG --> OL
  RG --> GM
  RG --> OC
  QT --> YF
  APP --> WH
  FS --> JSON[("delfos_data.json<br/>ai_settings.json<br/>quote_settings.json")]
```

Flujo de escritura documentado y real: la UI llama `common/lib/api.ts` → `app.py` valida → el service muta el JSON → la respuesta incluye el `FinancePayload` completo → el store Svelte hace `applyFinancePayload` (`frontend/src/common/stores/finance.ts`, `docs/01_arquitectura.md` §7.2).

### 2.3 Backend

Capas reales, alineadas con `docs/01_arquitectura.md`:

- `backend/app.py` (846 líneas): rutas, validación mínima, `finance_response`, catch-all del frontend compilado.
- `backend/services/`: negocio y persistencia. `finance_store.py` tiene 2.311 líneas y concentra carga, migraciones suaves, CRUD, saldos, resumen, charts, confirmación de análisis, perfil, metas, chat y memoria.
- `backend/integrations/`: contrato `AIIntegration` (`complete_json`, `vision_json`, `transcribe_audio`, `health`) y registry con caché por hash de config.

`finance_store` usa un `threading.RLock` de proceso y escritura atómica (`tempfile` + `os.replace` + `fsync`). El comentario del propio archivo dice que el techo es serializar todas las lecturas y escrituras, y que el upgrade sería file lock y particionar el store (`finance_store.py` líneas 12–14 y 412–422). Ese lock **no cruza procesos**. Docker arranca gunicorn con 2 workers (`Dockerfile.backend`), cada uno con su propio lock, sobre el mismo archivo.

`get_finance_payload()` devuelve summary, cuentas, preview de 12 movimientos, categorías, **todas** las listas crudas (`expenses`, `incomes`, `investments`, `notes`, `transfers`), charts, perfil, metas y KPIs (`finance_store.py` líneas 1698–1716). Cada mutación reenvía ese payload.

Rutas presentes en `app.py` y ausentes de la tabla de `docs/01_arquitectura.md` §3.1: `GET /api/movements`, `POST /api/assistant/apply-profile`, `POST /api/assistant/apply-account`, `GET /api/investments/template.csv`. La tabla sí lista el resto de rutas de finanzas, IA, OCR, STT, allocation y chat.

### 2.4 Frontend

- Páginas Astro: `index`, `inversiones`, `perfil`, `asistente`, `configuracion`.
- Features: `dashboard`, `inversiones`, `asistente`, `settings`.
- Cliente HTTP único: `frontend/src/common/lib/api.ts` (67 funciones exportadas).
- Contratos: `frontend/src/common/lib/types.ts` (729 líneas).
- Estado: un store Svelte, `finance.ts`.
- Estilos: `frontend/src/common/styles/global.css` (5.254 líneas), web.
- La UI ya contempla móvil: viewport en `AppLayout.astro`, padding con `env(safe-area-inset-bottom)`, `BottomNav` visible solo bajo 860 px (`global.css`). Electron tiene titlebar propia (`ElectronTitlebar.svelte`), montada en todas las páginas.

No hay `serviceWorker` ni `manifest` en `frontend/`. El único `localStorage` del frontend de Delfos es el id del hilo de chat (`ChatScreen.svelte`).

### 2.5 Servicios, datos y dependencias

Esquema de `DEFAULT_DATA` en `finance_store.py`:

`settings`, `categories`, `accounts`, `expenses`, `incomes`, `investments`, `investment_assets`, `notes`, `transfers`, `financial_profile`, `goals`, `chat_threads`, `chat_messages`, `memory_facts`, `memory_summaries`.

Archivos de secretos, gitignored (`.gitignore`):

- `backend/data/ai_settings.json` — incluye `api_key`
- `backend/data/quote_settings.json` — incluye keys de Twelve Data y Alpha Vantage

El ejemplo versionado es `backend/data/delfos_data.example.json`. No trae `transfers`; la migración suave lo añade al leer (`_migrate_assistant`, `_migrate_account_links`).

Dependencias de runtime del backend (`pyproject.toml`): Flask, flask-cors, gunicorn, openpyxl, python-dotenv, waitress, yfinance. `faster-whisper` es opcional. No hay SDK de proveedores de IA: las llamadas son `urllib.request` (`gemini.py`, `ollama.py`, `openai_compatible.py`).

El frontend de Delfos no declara librería de gráficos. Los gráficos de inversiones son SVG propio (`InvestmentCharts.svelte`). Los gráficos de gasto por categoría y evolución existen en el backend (`get_chart_data`) y en la UI legacy (`legacy/static/js/charts.js`, `legacy/templates/index.html`), pero el frontend Astro actual no llama `GET /api/charts` ni lee `payload.charts` (solo aparece como `charts?: unknown` en `types.ts`). `DashboardScreen.svelte` monta resumen, perfil, cuentas, captura, movimientos y nav; no monta gráficos de gasto.

### 2.6 Acoplamiento

| Relación | Grado | Evidencia |
|----------|-------|-----------|
| UI → API | Bajo y sano | Toda llamada pasa por `api.ts` |
| `app.py` → services | Bajo | Rutas delegan; hay validación en la ruta |
| Dominio → proveedor de IA | Bajo | `ai_service` y `vision_service` usan `registry` |
| `finance_store` como núcleo | Alto | 2.311 líneas; lo importan asistente, allocation, backup, ledger, API |
| Payload completo en cada mutación | Alto hacia la red | `finance_response` + `get_finance_payload` |
| UI Svelte ↔ DOM/CSS web | Alto | Componentes `.svelte`, `global.css`, `File`, `Blob`, `localStorage` |
| Electron ↔ Flask local | Alto y exclusivo de escritorio | `desktop/main.js` hace `spawn` del backend |
| Cotizaciones ↔ proceso Python | Medio | `yfinance` corre dentro del API |
| MercApp ↔ Delfos | Bajo hoy | `demeter/src/shared/featureFlags.ts`: `delfosSync: false` |

El acoplamiento que más condiciona el móvil es el del cliente web y el del store de un solo archivo. Las reglas de saldo, allocation y portafolio están en Python y se pueden conservar detrás de otra API.

### 2.7 Deuda técnica

1. **Documentación de producto desfasada respecto de la UI.** `docs/00_vision.md` §6.1 y `docs/02_funcionalidades.md` §1 declaran gráficos de gasto por categoría y evolución. El frontend actual no los renderiza. El backend y el legacy sí los tienen.
2. **Documentación de arquitectura incompleta** frente a rutas reales (movimientos paginados, apply-profile, apply-account).
3. **Versiones de release distintas** entre README, pyproject, frontend y changelog.
4. **`finance_store` monolítico.** Sigue la arquitectura pedida (lógica en services), pero concentra demasiadas responsabilidades para un cambio de persistencia.
5. **Gunicorn con 2 workers sobre un JSON** sin lock de archivo. Aceptable en un proceso local; incorrecto si se hospeda así.
6. **`FLASK_DEBUG` por defecto `true`** (`config.py`). Con debug, CORS queda abierto a cualquier origen (`app.py` líneas 35–38).
7. **CORS de producción** solo permite `http://localhost:4321` más `DELFOS_CORS_ORIGINS`. Una app nativa no usa ese origen; un backend expuesto necesita otra política y autenticación.
8. **Sin CI**, sin límite global de tamaño de request (`MAX_CONTENT_LENGTH` no aparece en el repo). Imagen OCR: 5 MB. Audio: 10 MB. CSV e import de backup leen el cuerpo completo (`app.py` `_parse_csv_import_request`, restore).
9. **Chat debug.** Si `DELFOS_ASSISTANT_DEBUG=true`, la respuesta de `/api/assistant/chat` incluye `debug` (`assistant_service.chat`).
10. **Legacy** (`legacy/`) y el ejecutable que abre el navegador (`_serve_packaged`) conviven con Electron.
11. **Tipografía** cargada desde Google Fonts en `AppLayout.astro` (dependencia de red y dato de terceros en cada apertura).
12. **Zona horaria fija UTC−5** en KPIs (`assistant_service.py`, comentario `ponytail`).

### 2.8 Dependencias exclusivas de escritorio

| Pieza | Por qué no viaja al teléfono | Evidencia |
|-------|------------------------------|-----------|
| PyInstaller + waitress en `127.0.0.1` | iOS y Android no ejecutan ese binario como proceso hijo de la app de tienda | `build_exe.ps1`, `app.py` |
| Electron, `spawn`, `userData`, NSIS | Shell de escritorio | `desktop/main.js`, `desktop/package.json` |
| Ollama en `127.0.0.1:11434` | El proveedor local por defecto no existe en el teléfono | `config.py`, `settings.effective_provider` |
| `faster-whisper` y descarga de modelo | CPU, disco y grupo `stt`; el instalador NSIS lo prepara | `local_whisper.py`, `desktop/README.md` |
| `yfinance` dentro del API | Librería Python con scraping; no es un SDK móvil | `quote_providers/yfinance.py` |
| Ventana mínima 1024×680 y titlebar | Layout de escritorio | `desktop/main.js`, `ElectronTitlebar.svelte` |
| Archivos en `%LOCALAPPDATA%` o `userData` | El sandbox móvil no comparte esa ruta | `config.py`, `desktop/main.js` |
| Web Speech del navegador | En Electron ya se evita; en iOS/Android nativos hay que usar STT del sistema o del servidor | `VoiceEntry.svelte` |

Ollama, Whisper y el archivo local pueden seguir existiendo en la edición de escritorio. La app de tiendas necesita otro camino para IA, voz, cotizaciones y datos.

---

## 3. Inventario funcional

Clasificación usada:

- **Completa:** el flujo está en API y en la UI actual, y el código cubre el camino principal.
- **Parcial:** existe una parte (API, UI o un solo entorno) y falta el resto, o el comportamiento depende del shell.
- **Simulada:** la documentación la presenta como hecha y el código actual no la entrega en la UI.
- **No funcional / ausente:** declarada como futura o inexistente en código.

Valor en móvil: **Alto** si el teléfono es el lugar natural de uso; **Medio** si sirve con rediseño; **Bajo** si es tarea de escritorio o de configuración ocasional.

| Funcionalidad | Estado | Valor móvil | Evidencia |
|---------------|--------|-------------|-----------|
| Dashboard: resumen, saldos, gastos e inversiones del mes | Completa | Alto | `SummaryCards.svelte`, `GET /api/finance` |
| CRUD cuentas, gastos, ingresos, notas, categorías | Completa | Alto | `app.py`, `finance_store.py` |
| Ajuste de saldo si la moneda coincide | Completa | Alto | visión §7; services |
| Transferencias internas | Completa | Medio | `transfers[]`, allocation confirm |
| Movimientos recientes + lista paginada y filtros | Completa | Alto | `MovementsList.svelte`, `GET /api/movements` |
| Gráficos de gasto por categoría, evolución y saldos | Simulada en la UI actual | Alto | Backend `get_chart_data` y `GET /api/charts`; UI Astro no los consume. Legacy sí (`legacy/static/js/app.js`) |
| Gráficos de inversiones (asignación, P&L, depósitos) | Completa | Medio | `InvestmentCharts.svelte` |
| Registro manual por formularios y modales | Completa | Alto | `ManualExpenseForm`, `ManualIncomeForm`, `ControlCenterPanel` |
| Análisis de texto con IA + vista previa + confirmación | Completa | Alto | `POST /api/analyze`, `POST /api/confirm-analysis`, `AiPreview.svelte` |
| Fallback a nota si la IA falla | Completa | Alto | `ai_service.analyze_text` |
| Dictado por voz | Parcial | Alto | Navegador: Web Speech. Electron: `MediaRecorder` + `/api/transcribe`. Sin Web Speech, cae al backend si hay `getUserMedia` (`VoiceEntry.svelte`) |
| Import CSV de gastos, ingresos, notas y cuentas | Completa | Bajo | preview→confirm; `FinanceBulkImportModal.svelte` |
| Ledger de inversiones, 10 columnas | Completa | Medio | tabla HTML en `InvestmentLedger.svelte` |
| Export CSV/XLSX e import CSV de inversiones | Completa | Bajo | `investment_ledger.py`, modales de export/import |
| OCR de captura de broker + revisión | Parcial | Alto | API y revisión existen; la captura es dropzone de archivo, sin `capture` de cámara (`InvestmentOcrUpload.svelte`, `Dropzone.svelte`) |
| Portafolio, P&L y cotizaciones en capas | Completa, con dependencia externa | Medio | `portfolio_service.py`, `quote_service.py`, cache 15 min |
| Configuración de IA, health y test | Completa | Medio | `SettingsScreen.svelte`, `/api/settings/ai` |
| Configuración de cotizaciones | Completa | Bajo | keys enmascaradas al cliente |
| Whisper local y warmup | Completa en escritorio | Bajo en tienda | `/api/settings/stt/warmup`, grupo `stt` |
| Perfil financiero y onboarding | Completa | Alto | `/perfil`, `OnboardingWizard.svelte` |
| Metas y enlace cuenta–meta | Completa | Alto | `/api/assistant/goals`, `goal_id`, `role` |
| KPIs y context pack sin LLM | Completa | Alto | `GET /api/assistant/context`, `ProfilePeek`, `HeaderIsland` |
| Día de pago y banner de ingreso | Completa | Alto | `DashboardScreen.svelte` (payday), perfil |
| Asignación de salario propose→confirm | Completa | Alto | `allocation_service.py`, `AllocationModal.svelte` |
| Chat con memoria facts/summaries | Completa | Alto | `/asistente`, `/api/assistant/chat` |
| Confirmación en chat de movimientos, cuenta y perfil | Completa | Alto | `ChatScreen.svelte` (`confirmAnalysis`, `apply-account`, `apply-profile`) |
| Comandos `/buscar` y `/resumir` | Completa | Medio | `assistant_service.chat` |
| Backup JSON sin API keys y restore con `RESTAURAR` | Completa | Medio | `backup_service.py`; tests en `test_api.py` |
| Reset con `RESTABLECER` | Completa | Medio | `POST /api/settings/reset` |
| Alertas por reglas | No funcional | Alto | `alerts_open: []` fijo en `build_context_pack`; `docs/02_funcionalidades.md` las marca futuras |
| Reportes anuales de apoyo | No funcional | Medio | visión y funcionalidades: futuro |
| Multi-usuario, login, sync | Ausente | Alto para producto comercial | sin `user_id` en backend |
| Notificaciones push | Ausente | Alto | el recordatorio de payday es un banner in-app |
| Biometría | Ausente | Alto en fintech | no hay código |
| Modo offline | Ausente | Alto | la UI depende de `fetch` a la API |
| Sync MercApp → Delfos | Parcial / apagada | Medio | `syncDelfos.ts` existe; flag `delfosSync: false` |

### 3.1 Valor en dispositivos móviles

Aportan valor alto y deben ir en el primer cliente móvil: captura rápida (manual, texto, voz, cámara), confirmación de IA, dashboard, cuentas, movimientos, payday, allocation, perfil, metas y chat.

Aportan valor medio y pueden ir después o en una vista simplificada: ledger completo, portafolio con cotizaciones, gráficos de inversión, backup.

Aportan valor bajo en el teléfono y pueden quedar en escritorio o en una pantalla secundaria: import/export masivo CSV/XLSX, preparación de Whisper, Ollama, elección fina de modelos.

### 3.2 Redundancia

- `GET /api/charts` y el campo `charts` de `/api/finance` duplican el mismo cálculo. La UI actual no usa ninguno de los dos. No es una función de más en el dominio; es una función de UI que se perdió al pasar del legacy a Astro, según el código actual.
- Dictado triple (Web Speech, Whisper local, STT en la nube) tiene sentido en escritorio. En móvil basta el STT del sistema más un fallback de servidor.
- Dos empaquetados de escritorio (`.exe` que abre el navegador y Electron) son redundantes entre sí para el objetivo móvil. No hace falta mantener ambos para la app de tiendas.
- MercApp y Delfos duplican ajustes de IA (Ollama / Gemini / compatible). Son productos distintos; el sync está apagado. No conviene fusionarlos en esta migración.
- El chat y el dashboard pueden registrar movimientos. El código ya exige confirmación en ambos. No es redundancia dañina si el móvil deja la captura rápida en inicio y el chat como consulta.

---

## 4. Inteligencia artificial

### 4.1 Proveedores y modelos

| Proveedor | id | Texto | Visión | STT | Evidencia |
|-----------|----|-------|--------|-----|-----------|
| Ollama | `local` | sí | sí, si hay modelo de visión | no (el default de `AIIntegration` lanza error) | `ollama.py`, `base.py` |
| Google Gemini | `gemini` | sí | sí, `inline_data` | sí, audio en el mismo `generateContent` | `gemini.py` |
| OpenAI-compatible | `compatible` | sí | sí | sí, `POST {base_url}/audio/transcriptions` | `openai_compatible.py` |

Defaults sugeridos en `registry.available_providers()` y `_MODEL_FALLBACKS`:

- Gemini: `gemini-3.5-flash-lite` (también `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash`)
- Compatible: `meta-llama/llama-3.3-70b-instruct:free`, visión `google/gemma-4-31b-it:free`, más `gpt-4o-mini`, `gpt-4o`, `claude-3.5-sonnet`
- Local: `llama3.2`, visión `llava`

`effective_provider()` fuerza `local` si `cloud_enabled` es falso (`settings.py`). La app puede registrar a mano sin IA.

Timeouts: Ollama `OLLAMA_TIMEOUT` default 120 s; Gemini y compatible 120 s. No hay reintento automático en los adapters de Delfos (MercApp sí reintenta una vez: `demeter/docs/AI_ARCHITECTURE.md`).

### 4.2 Prompts y procesamiento

| Flujo | Dónde se arma el prompt | Qué se envía | Qué vuelve | Persistencia |
|-------|-------------------------|--------------|------------|--------------|
| Análisis de texto | `ai_service.build_finance_prompt` | texto, cuentas (id, nombre, tipo, moneda), nombres de categorías | JSON de gastos, ingresos, inversiones, notas | solo tras `confirm-analysis` |
| OCR | `vision_service.VISION_PROMPT` | imagen base64 + reglas de broker en español | `{rows: [...]}` | solo tras `ocr/confirm` |
| Chat | `assistant_service.build_chat_prompt` | perfil, KPIs, cuentas, metas, memoria, mensaje | reply, drafts, lookup, finance_query, memory_updates | el turno de chat sí se guarda; movimientos, cuenta y perfil esperan confirmación en UI |
| Resumen de hilo | `maybe_auto_summarize` / `/resumir` | cola vieja recortada a 400 caracteres por mensaje | summary + facts | escribe `memory_summaries` y facts |

Reglas de prompt verificables: no inventar montos; `"mil"` × 1000; no persistir; rechazar temas fuera de finanzas (`off_topic`); no dar asesoría fiscal definitiva. El parseo extrae JSON aunque el modelo envuelva texto (`ai_service`, `assistant_service._extract_json`).

Herramientas del chat, en sentido estricto, **no** son function-calling del proveedor. El modelo devuelve JSON; el servidor ejecuta `lookup` o `finance_query` y sustituye la respuesta factual (`assistant_service.chat`, aprox. líneas 1277–1340). Eso es un patrón sano para móvil: el teléfono no debe calcular el portafolio ni confiar en cifras inventadas.

Anti-alucinación de OCR: `investment_ledger.refine_ocr_row` (P/G nulo en compras, totales). Límite de imagen 5 MB; MIME png/jpeg/webp.

### 4.3 Memoria y contexto financiero

- Context pack: perfil, KPIs, metas activas o pausadas, `alerts_open` siempre vacío, hasta 10 facts, cola de 10 mensajes del hilo (`_THREAD_TAIL = 10`).
- Memoria global compartida entre hilos (`GET /api/assistant/memory`). El usuario puede desactivar o borrar un fact.
- Auto-compactación cuando el hilo llega a 22 mensajes (`_AUTO_SUMMARIZE_AT`), con una llamada extra al LLM.
- El chat no es la fuente de verdad de los números: el prompt ordena usar el context pack y, si no alcanza, `finance_query` o `lookup`.

Riesgo de privacidad: si el proveedor efectivo es de nube, el pack incluye ingresos, saldos de cuentas, metas y hechos de memoria. Eso sale del dispositivo hacia Gemini, OpenRouter o Groq con la API key del usuario (`docs/02_funcionalidades.md` §7).

### 4.4 Seguridad de credenciales

Lo que está bien para un uso local de un usuario:

- La key no se serializa al cliente. La UI recibe `has_api_key` y `masked_key` (`****` + últimos 4) (`settings.get_public_config`).
- El backup elimina `api_key`, `twelve_data_api_key` y `alpha_vantage_api_key` (`backup_service.py`). Hay test que falla si el export contiene `SECRET_AI_KEY` (`test_api.py`).
- Restore no pisa una key ya guardada si el archivo no la trae.

Lo que no alcanza para un backend expuesto o una app comercial:

- Las keys viven en claro en `ai_settings.json` y `quote_settings.json`.
- Gemini pone la key en la query string: `...?key={api_key}` (`gemini.py` líneas 33 y 92). Queda en logs de proxy y en historiales de URL. MercApp ya envía Gemini con `x-goog-api-key` (`demeter/docs/AI_ARCHITECTURE.md`).
- La UI de ajustes acepta la key en un `input type="password"` y la manda al backend (`SettingsScreen.svelte`). En un teléfono, ese campo debe ir a un almacén seguro o, mejor, la key de plataforma no debe estar en el dispositivo.
- No hay rotación, ni cifrado en reposo, ni separación por usuario.
- `POST /api/settings/ai` sin autenticación permite a cualquiera que alcance el API guardar o usar la key del archivo local.

### 4.5 Costos, escalabilidad y límites

No hay en Delfos:

- contador de tokens
- tope diario o mensual
- cola
- presupuesto por usuario
- registro de latencia por llamada (salvo logs opcionales de debug del asistente)

Cada chat puede disparar 1 llamada, y 2 si toca auto-resumen. Analyze, OCR y STT son llamadas adicionales. El context pack crece con el número de cuentas y metas; el historial enviado al modelo está acotado a 10 mensajes más el summary.

El costo variable lo paga hoy el usuario (BYOK) o es cero si usa Ollama. Un producto con key de plataforma necesita medición y corte. El repositorio ya tiene un precedente en MercApp: `demeter/src/domain/aiUsage.ts` registra función, tokens, costo estimado y guarda las últimas 300 llamadas, sin prompts ni keys (`demeter/docs/AI_ARCHITECTURE.md` §Observabilidad de uso). Ese diseño es referencia, no código reutilizable tal cual: Delfos llama al modelo desde Python, no desde el cliente.

Escalabilidad del camino actual: un JSON y un lock de proceso. El chat y el OCR son síncronos y pueden durar hasta 120 s. Gunicorn en Docker usa timeout 180 s. Eso no escala a muchos usuarios concurrentes sin cola y sin base de datos.

### 4.6 Servidor frente a dispositivo

| Proceso | Dónde debe correr | Motivo |
|---------|-------------------|--------|
| Saldos, allocation, KPIs, P&L, confirmación | Servidor (o dominio local firmado, si se elige local-first estricto) | Fuente de verdad; el cliente no debe recalcular a ciegas |
| Prompts, parseo JSON, anti-alucinación, lookup | Servidor | Evita filtrar reglas y keys; el cliente solo muestra preview |
| Llamada al proveedor de IA | Servidor | La key no debe vivir en el binario móvil |
| Cotizaciones | Servidor, con cache | `yfinance` y keys de mercado no van en la app |
| STT | Dispositivo primero (API nativa); servidor como fallback | Menor latencia y menos audio en tránsito |
| Captura de cámara y compresión | Dispositivo | Permisos y tamaño; el OCR sigue en servidor |
| Formato de montos, “mil”, máscaras de UI | Puede ser local | `formatters.ts`, `moneyInput` |
| Caché de lectura y cola de capturas offline | Dispositivo | La app actual no tiene esto |
| Ollama / Whisper `large` | Escritorio, no tienda | Recursos y distribución |

---

## 5. Datos y seguridad

### 5.1 Autenticación, persistencia y aislamiento

No hay autenticación. La búsqueda de login, password, JWT, sesión y `user_id` en `backend/*.py` no encuentra mecanismo de identidad. El “perfil” es `financial_profile`, un objeto de finanzas, no una cuenta de usuario.

Persistencia: un JSON por instalación. `load_data` crea el archivo con `DEFAULT_DATA` si no existe. Las migraciones son suaves y reescriben el archivo.

Aislamiento: no existe. Un solo `DATA_DIR` (`config.py`). Docker monta `./backend/data`. Electron usa `userData/data`. Quien ejecuta el proceso ve todos los datos de esa carpeta.

El plan del asistente lo deja explícito: “Single-user, local-first” y “No: Usuarios, user_id, autenticación” (`PLAN_IMPLEMENTACION_DELFOS_ASISTENTE_FINANCIERO.md` §2).

### 5.2 Riesgos sobre información financiera

| Riesgo | Severidad si el API es alcanzable | Evidencia |
|--------|-----------------------------------|-----------|
| Lectura de todo el libro (`GET /api/finance`) | Crítica | sin auth |
| Alta de gastos, reset, restore | Crítica | confirmaciones `RESTABLECER` / `RESTAURAR` son strings fijos, no un secreto |
| Backup descarga el JSON financiero completo | Alta | `GET /api/settings/backup` |
| Envío de contexto financiero al LLM de nube | Alta, aceptada hoy por el usuario local | context pack |
| API sin TLS en Docker (HTTP :8080) | Alta fuera de localhost | `docker-compose.yml`, `nginx.conf` |
| Debug del chat puede devolver detalle interno | Media | `DELFOS_ASSISTANT_DEBUG` |
| Key de Gemini en query string | Media | `gemini.py` |
| CSV/backup sin tope de tamaño | Media | lectura completa del body |
| Datos en reposo sin cifrar | Alta en dispositivo compartido o backup filtrado | archivos JSON |

El modelo de amenaza actual asume que el proceso escucha en localhost y que el dueño del equipo es el dueño de los datos (`docs/00_vision.md` §11). Esa premisa deja de valer en cuanto el teléfono habla con un servidor.

### 5.3 Cifrado, secretos, sincronización y offline

- **Cifrado en tránsito:** las llamadas a Gemini, OpenRouter, Twelve Data y Alpha Vantage usan HTTPS. El API propio, en los modos documentados, es HTTP.
- **Cifrado en reposo:** no hay. Ni SQLCipher, ni cifrado de `delfos_data.json`.
- **Secretos:** archivos locales y variables de entorno. Sin vault.
- **Sincronización:** no hay entre dispositivos. El único sync escrito es MercApp → `POST /api/expenses`, desactivado (`featureFlags.ts`). Ese POST tampoco autentica.
- **Offline:** no hay cola, ni réplica local en el frontend, ni service worker. Si la API no responde, la UI no puede registrar. El indicador `is-offline` de `HeaderIsland` se refiere a la salud de la IA, no a la red de datos.

### 5.4 Viabilidad de Supabase

Supabase **sí es viable** como plataforma de identidad y datos para un Delfos comercial multi-dispositivo. **No es viable** como reemplazo directo del backend actual sin rediseño.

A favor:

- Auth (email, OAuth, magic link) cubre el hueco principal.
- Postgres permite pasar de un JSON único a tablas por entidad, con `user_id` y RLS.
- Storage sirve para capturas de OCR con URL firmada y caducidad.
- El cliente Expo ya es el camino de MercApp; `@supabase/supabase-js` encaja en ese cliente. Hoy **no hay** dependencia Supabase en el repositorio (búsqueda sin coincidencias fuera de lockfiles ajenos).

En contra, o con condiciones:

- Las reglas de saldo, allocation, portafolio y KPIs están en Python y tienen tests (`backend/tests/`, 3.796 líneas). Reescribirlas como políticas SQL o Edge Functions es un proyecto distinto y fácil de divergir.
- `yfinance` y el post-proceso de OCR no son un buen encaje en Edge Functions.
- RLS mal configurado en datos financieros es un incidente de aislamiento. Hace falta una política por tabla y pruebas de que el usuario A no lee al usuario B.
- El plan gratuito y los límites de Supabase hay que contrastarlos con el volumen real; esta auditoría no midió tráfico porque no hay telemetría.
- La visión local-first choca con guardar el libro en un Postgres remoto. Se puede ofrecer Supabase como sync opcional, pero eso hay que decidirlo, no asumirlo.
- Las API keys de IA no deben guardarse en una tabla legible por el cliente. Si se conserva BYOK, el secreto va en Vault o en una tabla solo accesible con service role, y el servicio Python es quien llama al proveedor.

Conclusión: usar Supabase para auth, datos, RLS y storage, y conservar un servicio de dominio. No usar Supabase como único backend que reimplemente `finance_store`.

---

## 6. Viabilidad móvil

### 6.1 Qué se puede reutilizar

**Reutilizable con adaptación menor**

- Reglas de negocio en `backend/services/` (saldos, monedas, allocation, KPIs, ledger, portafolio, import, backup sin secretos).
- Contrato `AIIntegration` y los tres adapters, moviendo la key de Gemini fuera de la URL.
- Forma de los endpoints y de los payloads, como contrato inicial del cliente nuevo. Conviene dejar de devolver el libro entero en cada mutación.
- Tipos TypeScript de `types.ts` y formateo de `formatters.ts` / `moneyInput`, si el cliente es TypeScript.
- Flujos de producto: preview→confirm, payday, allocation, onboarding.
- Catálogo de permisos y de tienda ya escrito para MercApp (`demeter/app.json`, `demeter/docs/PLAY_STORE.md`), como lista de trabajo, no como código de Delfos.

**Reutilizable solo como especificación visual**

- Pantallas, copy, tokens de color y la navegación de 5 destinos (`BottomNav`).
- SVG de gráficos de inversión: la geometría se puede rehacer; el componente Svelte no.

**No reutilizable en React Native**

- Componentes `.svelte` y páginas `.astro`.
- `global.css` (5.254 líneas).
- `fetch` del navegador, `File`, `Blob`, `localStorage`, Web Speech, dropzone.
- Electron, PyInstaller, waitress local, Ollama y Whisper embebidos.

### 6.2 React Native con Expo

Expo es una opción viable para Android e iOS. El repositorio ya contiene una app Expo 58 (`demeter/`) con micrófono, cámara, notificaciones, SecureStore y perfiles EAS (`demeter/eas.json`, `demeter/docs/PLAY_STORE.md`). Eso reduce incertidumbre de toolchain. No implica que Delfos deba vivir dentro de MercApp: son productos distintos (`demeter/README.md`: “hermana móvil de Delfos”).

Condiciones para Delfos:

- Cliente nuevo, no un envoltorio del Astro actual. Un WebView del frontend responsive sería más corto y peor en cámara, biometría, offline y revisión de tiendas.
- Navegación nativa (tabs equivalentes a los 5 destinos actuales).
- El cliente habla HTTPS con el backend. `PUBLIC_API_BASE_URL` hoy puede ser relativo porque Flask sirve el front; en móvil la base es absoluta.
- Gráficos: MercApp usa `react-native-gifted-charts`. Delfos puede elegir esa librería u otra; no está decidido en este informe.
- iOS exige textos de permiso de micrófono, cámara y fotos, como ya hace `demeter/app.json`.

Límites: Expo no ejecuta el backend Flask dentro de la app. El modo offline hay que diseñarlo (SQLite o almacenamiento local + cola). EAS resuelve builds; las cuentas de Apple y Google y la revisión siguen siendo trabajo humano.

### 6.3 Servicios, tipos, reglas y componentes visuales

| Activo | Reutilización | Nota |
|--------|---------------|------|
| `services/*.py` | Alta si se conserva Python | Hay que añadir `user_id` y cambiar el store |
| `integrations/*` | Alta | Quitar key de la URL; secretos por usuario |
| `types.ts` | Alta como contrato | Revisar campos de vista (`balance_display`) |
| `api.ts` | Media | La forma de las funciones sirve; el `fetch` relativo y `File` no |
| `formatters.ts` | Alta | es-CO y USD ya están |
| Componentes Svelte | Baja | Reescritura de UI |
| Tests backend | Alta | Deben seguir corriendo contra el dominio |
| Tests frontend de Delfos | Baja | Hay checks sueltos (`.check.mjs`); no hay suite de UI de Delfos comparable a `demeter` `npm run check` |
| MercApp UI | Baja | Otro dominio |

### 6.4 Experiencia que hay que rediseñar

- **Ledger de 10 columnas:** tabla con scroll horizontal. En teléfono conviene lista de operaciones y detalle, con export en segundo plano.
- **OCR:** flujo cámara → recorte → preview → revisión. Hoy es “arrastra o haz clic”.
- **Dictado:** pulsar para hablar, permiso del sistema, estado de transcripción. No depender de Web Speech.
- **Dashboard de dos columnas** (`dashboard-grid`): en móvil ya se apila; en nativo hay que priorizar captura y saldo, y recuperar los gráficos de gasto que la UI Astro no muestra.
- **Ajustes de proveedor, modelo y keys:** en un producto comercial esto se simplifica. Pedir base_url y modelo al usuario final es fricción de herramienta local.
- **Chat:** teclado, hilos y tarjetas de confirmación. El flujo de confirmación actual es el correcto y debe conservarse.
- **Allocation e ingreso en pasos:** el stepper existe; en móvil los pasos deben ser pantalla completa, no un modal ancho de escritorio.
- **Import CSV:** selector de documentos, no dropzone.

### 6.5 Notificaciones, biometría y cámara

| Capacidad | Hoy en Delfos | Qué hace falta |
|-----------|---------------|----------------|
| Notificaciones | Banner in-app de payday y de onboarding | Push o notificación local para payday, meta desviada y, más adelante, alertas por reglas. MercApp ya declara `expo-notifications` y `POST_NOTIFICATIONS` |
| Biometría | No existe | Bloqueo de la app (Face ID / huella) antes de mostrar saldos. No sustituye el login del servidor |
| Cámara | Icono y dropzone; input file sin `capture` | `expo-image-picker` o equivalente, permiso iOS/Android, compresión bajo 5 MB, mismo preview→confirm |
| Micrófono | Web Speech o MediaRecorder | Permiso nativo y STT del sistema |
| Fotos | No aplica hoy | Galería para capturas de broker ya guardadas |

Las alertas por reglas están previstas y no implementadas (`alerts_open: []`). Las notificaciones de esas alertas no deben adelantarse al motor determinista: el plan dice que el LLM explica y no inventa el disparador.

---

## 7. Comparativa de arquitecturas alternativas

Escala: Baja / Media / Alta / Muy alta. “Tiempo” es esfuerzo relativo de implementación, no un calendario.

### A. Conservar el backend actual y reconstruir el frontend móvil

El cliente Expo llama al Flask actual.

| Criterio | Evaluación |
|----------|------------|
| Complejidad | Media para un prototipo de un usuario. Alta si se expone a internet sin reescribir auth y store |
| Costo operativo | Bajo en local. Un VPS basta para un usuario. No hay costo de Supabase |
| Seguridad | Insuficiente para tiendas: sin auth, JSON único, secretos en claro, HTTP |
| Escalabilidad | Baja. Lock de proceso, payload completo, gunicorn multi-worker inseguro sobre el mismo archivo |
| Reutilización | Alta del backend y de los tipos. Nula de la UI Svelte |
| Tiempo | El más corto hasta una demo. Largo si después hay que añadir multi-usuario sin haberlo previsto |
| Mantenibilidad | Buena mientras siga siendo un usuario y un proceso. Mala en cuanto haya cuentas |

Sirve como prueba de API desde un teléfono en la red local. No sirve como arquitectura de producto comercial.

### B. Migrar el backend a Supabase y construir la app con Expo

Auth, Postgres, RLS y lógica en el cliente o en Edge Functions.

| Criterio | Evaluación |
|----------|------------|
| Complejidad | Muy alta. Hay que reexpresar saldos, allocation, portafolio, KPIs, prompts y OCR |
| Costo operativo | Medio y predecible en planes de Supabase; el costo de IA sigue aparte |
| Seguridad | Alta **si** RLS, vault y borrado de cuenta quedan bien hechos. El riesgo está en la reescritura |
| Escalabilidad | Alta para datos y auth |
| Reutilización | Baja del Python. Media de reglas si se traducen con tests nuevos |
| Tiempo | El más largo de las opciones que no son reconstrucción total, por la reescritura del dominio |
| Mantenibilidad | Un desarrollador puede operar Supabase + Expo. Mantener reglas financieras en TypeScript de Edge Functions duplica el conocimiento actual en Python |

Encaja si se acepta abandonar el backend Python. El repositorio no muestra una razón para abandonarlo: los tests de API, allocation, KPIs, portafolio, quotes y speech están en `backend/tests/`.

### C. Híbrida: Supabase + servicios backend especializados

Supabase: identidad, Postgres, RLS, storage, secretos. Servicio Python: dominio actual, IA, cotizaciones, OCR, STT de respaldo. Cliente Expo.

| Criterio | Evaluación |
|----------|------------|
| Complejidad | Alta. Hay dos sistemas, con un contrato claro |
| Costo operativo | Medio: Supabase + un servicio Python. Evita reescribir cotizaciones e IA |
| Seguridad | Alta si el servicio valida el JWT de Supabase, RLS aísla filas y las keys de IA no llegan al cliente |
| Escalabilidad | Alta en datos. El servicio Python escala aparte; cotizaciones e IA necesitan cache y límites |
| Reutilización | Alta del dominio Python y de los contratos. La UI se reescribe igual que en A y B |
| Tiempo | Mayor que A en prototipo; menor que B y D hasta un producto con cuentas |
| Mantenibilidad | Adecuada para un desarrollador si el servicio conserva las capas actuales y Supabase no duplica la lógica de saldos |

Es la opción que mejor usa lo que el repositorio ya tiene, y la que cubre lo que las tiendas y un producto con cuenta exigen.

### D. Reconstruir completamente la aplicación

| Criterio | Evaluación |
|----------|------------|
| Complejidad | Muy alta |
| Costo operativo | Depende del diseño nuevo; el costo de construirlo es el dominante |
| Seguridad | Puede quedar bien, y también puede repetir los huecos actuales |
| Escalabilidad | Puede quedar bien |
| Reutilización | Muy baja. Se tiran tests, adapters y reglas ya verificadas |
| Tiempo | El más largo |
| Mantenibilidad | Solo mejora si el sistema actual fuera inmantenible. No es el caso: las capas Flask → services → integrations están respetadas y documentadas |

No hay evidencia en el repositorio de que el dominio esté bloqueado. El bloqueo es de plataforma (escritorio, un usuario, JSON), no de reglas de negocio.

### 7.1 Lectura conjunta

- A maximiza velocidad de demo y minimiza seguridad comercial.
- B maximiza simplicidad operativa futura y maximiza riesgo de reescritura.
- C equilibra reutilización, seguridad y operación para un desarrollador independiente.
- D no está justificada por el estado del código.

La recomendación de la sección 9 es C, condicionada a la decisión de producto de la sección 12.

---

## 8. Preparación comercial

| Capacidad | Estado en Delfos | Qué falta |
|-----------|------------------|-----------|
| Registro y autenticación | Ausente | Cuentas, sesión, recuperación, cierre de sesión. Hoy no hay usuarios |
| Perfiles de usuario | Parcial | Existe perfil **financiero** (`financial_profile`), no identidad, ni preferencias de cuenta, ni consentimiento |
| Suscripciones | Ausente | No hay planes, ni cobro, ni entitlement. Las tiendas exigen declarar compras in-app si se cobra dentro de la app |
| Límites de consumo de IA | Ausente | Sin tope, sin contador, sin corte. MercApp ya registra uso local; Delfos no |
| Eliminación de datos | Parcial | Reset local con `RESTABLECER` borra el JSON de finanzas. No borra keys (`reset_finance_data` solo reescribe el store). No hay borrado de cuenta en un servidor, ni plazo, ni confirmación de identidad |
| Exportación | Parcial | Backup JSON sin keys, CSV/XLSX de inversiones. Falta exportación completa pensada para portabilidad de un usuario autenticado, y hay que excluir secretos también en el flujo móvil |
| Observabilidad | Mínima | Logs puntuales en quotes, whisper y asistente. Sin métricas, sin trazas, sin crash reporting, sin CI |
| App Store y Google Play | Ausente para Delfos | No hay proyecto Expo de Delfos, bundle id, iconos de tienda, privacy policy, ni ficha. MercApp sí tiene package `app.delfos.demeter`, `eas.json` y `PLAY_STORE.md` |
| Legal | Parcial | README y visión dicen que no es asesoría financiera ni fiscal. Falta política de privacidad publicada, términos, y declaración de datos de tienda (finanzas, micrófono, fotos, IA) |
| Soporte multi-dispositivo | Ausente | Un JSON por instalación |
| Endurecimiento de API | Ausente | Auth, TLS, rate limit, tamaño máximo de body, CORS cerrado |

Otras faltas visibles para un lanzamiento:

- Los gráficos de gasto documentados no están en la UI actual; un listado de tienda que los prometa no coincidiría con el Astro de hoy.
- `yfinance` es una dependencia frágil y de términos de uso dudosos para un producto comercial. El motor ya puede anteponer Twelve Data y Alpha Vantage si hay key (`quote_service._build_chain`). Un lanzamiento debería tratar yfinance como fallback de desarrollo, no como fuente principal.
- Contenido generado: el chat debe seguir el descargo de no-asesoría ya presente en la visión.
- Cuentas de desarrollador: Google Play (pago único) y Apple Developer (cuota anual), más revisión. Son requisitos de tienda, no de código.

---

## 9. Arquitectura objetivo recomendada

**Alternativa C**, con esta forma:

```mermaid
flowchart LR
  subgraph movil["Cliente Expo — Android e iOS"]
    APP["UI nativa"]
    LOC["Caché local y cola offline"]
    BIO["Biometría de desbloqueo"]
    CAM["Cámara / micrófono"]
  end

  subgraph supa["Supabase"]
    AUTH["Auth"]
    PG["Postgres + RLS"]
    ST["Storage de capturas"]
    SEC["Secretos por usuario"]
  end

  subgraph py["Servicio Python especializado"]
    DOM["Dominio actual<br/>saldos, ledger, allocation, KPIs"]
    IAL["IA: adapters + preview/confirm"]
    COT["Cotizaciones en capas"]
  end

  APP --> AUTH
  APP --> py
  LOC --> APP
  py --> PG
  py --> SEC
  py --> ST
  IAL --> PROV["Gemini / compatible<br/>key de servidor o BYOK en vault"]
  COT --> MKT["Twelve Data / Alpha Vantage"]
```

Reglas de esta arquitectura:

1. El cliente no llama al proveedor de IA ni guarda la key de plataforma.
2. Toda fila financiera lleva `user_id`. RLS impide leer filas ajenas. El servicio Python usa el JWT del usuario o un rol de servicio acotado, nunca un store global.
3. Se conservan preview→confirm, el enmascarado de keys y el backup sin secretos.
4. Las mutaciones dejan de devolver el libro completo. El cliente pide el resumen y pagina movimientos, como ya hace `GET /api/movements`.
5. El escritorio actual puede seguir existiendo como cliente del mismo API durante la transición. No es el camino de tiendas.
6. Ollama y Whisper local quedan como opción de la edición de escritorio, no como requisito de la app móvil.
7. La edición local-first, si se aprueba conservarla, es un modo distinto: datos en el dispositivo y sync opcional. No se mezcla en el mismo store JSON sin diseño de conflictos.

Por qué no A: el backend actual no autentica ni aísla.

Por qué no B: el dominio Python y sus tests son el activo principal.

Por qué no D: no hay evidencia de que haga falta tirar ese dominio.

---

## 10. Matriz de reutilización de código

| Componente | Reutilizar | Adaptar | Reescribir | Descartar en móvil |
|------------|------------|---------|------------|--------------------|
| `backend/services/finance_store.py` | Reglas | Persistencia a Postgres, `user_id` | | Store JSON como fuente multi-usuario |
| `allocation_service.py`, `assistant_service.py` KPIs | Sí | Contexto por usuario | | |
| `ai_service.py`, `vision_service.py`, prompts | Sí | Límites, medición, key fuera de URL | | |
| `integrations/*` | Sí | Secretos por usuario | | Ollama como default móvil |
| `quote_service.py` + providers | Sí | Cache compartida, fuente comercial | | yfinance como única fuente |
| `speech_service.py` | Fallback servidor | | STT nativo en el cliente | Whisper embebido en la app de tienda |
| `investment_ledger.py`, `bulk_import.py`, `backup_service.py` | Sí | Auth y tamaño máximo | | |
| `backend/app.py` | Contrato de rutas | Auth, errores, payloads parciales | Capa HTTP si el framework cambia | Servir `frontend/dist` y abrir el navegador |
| `frontend/src/common/lib/types.ts` | Sí | | | |
| `frontend/src/common/lib/api.ts` | Ideas y nombres | Cliente móvil con base URL y token | Implementación `fetch` web | |
| `formatters`, `moneyInput`, filtros de fecha | Sí | | | |
| Pantallas Svelte / Astro / `global.css` | Copy y flujos | | UI nativa | Componentes web |
| `desktop/*`, `build_exe.ps1` | | | | En el alcance móvil |
| `legacy/*` | Referencia de gráficos de gasto | | Gráficos nuevos | UI legacy |
| `demeter/*` | Patrones: Expo, SecureStore, permisos, EAS, uso de IA | | | No fusionar productos |
| `backend/tests/*` | Sí | Fixtures multi-usuario | | |

---

## 11. Estimación de esfuerzo

Esfuerzo relativo por bloque. No es un calendario.

| Bloque | Esfuerzo | Depende de |
|--------|----------|------------|
| Decisión de producto y contrato de API (payload parcial, auth) | Bajo | Aprobación de este informe |
| Auth + esquema Postgres + RLS + migración desde JSON de un usuario | Alto | Decisión nube vs local-first |
| Servicio Python: `user_id`, secretos, dejar el JSON como importación | Alto | Esquema |
| Cliente Expo: navegación, dashboard, captura, movimientos, cuentas | Alto | Contrato de API |
| Voz, cámara OCR, confirmaciones | Medio | Permisos y storage |
| Chat, perfil, metas, allocation en UI nativa | Alto | API ya existente |
| Ledger y portafolio en layout móvil | Medio | Puede ir después del núcleo diario |
| Offline: caché y cola | Alto | Modelo de sync |
| Notificaciones de payday | Medio | Perfil ya tiene la regla |
| Biometría de desbloqueo | Bajo | Cliente nativo |
| Límites de IA, observabilidad, export y borrado | Medio | Cuentas |
| Tiendas: privacy policy, fichas, builds, revisión | Medio | Cuentas de desarrollador y textos legales |
| Endurecer el Flask actual solo para demo LAN (alternativa A) | Bajo | No sustituye los bloques anteriores |

Orden de magnitud del camino recomendado (C): el cliente nativo y el cambio de persistencia son los dos bloques grandes. El dominio de finanzas no es el bloque grande si se conserva Python.

La alternativa A reduce el esfuerzo inicial y deja casi intacto el esfuerzo comercial posterior. La B y la D suben el esfuerzo total porque rehacen reglas que ya tienen tests.

---

## 12. Roadmap incremental

Ninguna fase de implementación empieza antes de la aprobación de este informe.

**Fase 0 — Decisiones.** Cerrar las decisiones de la sección 14. Congelar el contrato: auth, errores, y dejar de exigir el payload completo. Inventariar un JSON real de un usuario solo en entorno local, sin subirlo al repo (`.gitignore` ya excluye `delfos_data.json`).

**Fase 1 — Backend apto para un cliente remoto, todavía de un usuario de prueba.** TLS, auth, secretos fuera del JSON en claro, tope de body, CORS cerrado, Gemini sin key en la URL. Importador del JSON actual. El frontend Astro puede seguir siendo el cliente de escritorio.

**Fase 2 — Cliente Expo del núcleo diario.** Login, dashboard, cuentas, captura manual, análisis de texto con confirmación, movimientos, voz nativa. Sin ledger completo si hace falta recortar el primer entregable, pero sin perder el registro de gastos.

**Fase 3 — Captura móvil completa.** Cámara para OCR, payday, allocation, perfil y metas.

**Fase 4 — Copiloto.** Chat, memoria, confirmaciones. Medición y tope de IA antes de abrir el chat a más usuarios.

**Fase 5 — Inversiones.** Ledger en formato lista, portafolio, cotizaciones con fuente comercial.

**Fase 6 — Offline y sync.** Cola de capturas, resolución de conflictos, varios dispositivos.

**Fase 7 — Comercial.** Exportación, borrado de cuenta, observabilidad, límites, suscripción si el modelo de negocio la pide, fichas de tienda, privacy policy.

**Fase 8 — Opcionales de producto ya documentados.** Alertas por reglas y reportes anuales, después de que el núcleo móvil esté estable. Las notificaciones de alertas van después del motor determinista.

La edición de escritorio no se apaga en la fase 2. Se apaga o se adapta cuando el API nuevo cubra su uso.

---

## 13. Riesgos

| Riesgo | Impacto | Mitigación |
|--------|---------|------------|
| Publicar el API actual en internet | Exposición total de finanzas y keys | No exponer sin auth y TLS |
| Reescribir reglas de saldo en el cliente | Saldos divergentes | El servidor sigue siendo la fuente de verdad |
| RLS incompleto | Fuga entre usuarios | Prueba explícita usuario A / usuario B por tabla |
| Key de IA en el binario o en AsyncStorage | Robo de cuota y de datos enviados al modelo | Key solo en servidor o SecureStore si se mantiene BYOK; nunca en el backup |
| Contexto financiero enviado a un LLM | Tratamiento de datos sensibles | Minimizar el pack, consentimiento, proveedor declarado en la privacy policy |
| yfinance en producción comercial | Cortes y términos de uso | Twelve Data / Alpha Vantage como fuente principal |
| Offline mal resuelto | Movimientos duplicados o perdidos | Idempotencia por id de cliente y confirmación visible |
| Prometer gráficos de gasto que la UI Astro no tiene | Brecha de producto | Recuperar la vista o corregir la documentación antes del listado de tienda |
| Mezclar Delfos y MercApp en una sola app | Alcance inmanejable | Mantener el sync apagado hasta que Delfos móvil tenga auth |
| Chat que persiste sin confirmación | Viola la regla de producto | Conservar preview→confirm; los tests actuales deben cubrir el cliente nuevo |
| Un solo desarrollador operando Supabase + Python + dos tiendas | Carga operativa | No introducir un tercer runtime; no reescribir el dominio |
| Pérdida del modo local-first sin haberlo decidido | Incumple la visión vigente | Decisión explícita en fase 0 |

---

## 14. Decisiones pendientes

Estas decisiones cambian el diseño. No deben resolverse por omisión durante la implementación.

1. **Local-first o cuenta en la nube.** La visión y el plan del asistente fijan JSON local, sin usuarios. El producto comercial en tiendas, con sync y suscripción, necesita identidad y un store aislado. ¿La app móvil reemplaza el modelo local, o conviven una edición local y una edición con cuenta?
2. **BYOK o key de plataforma.** Hoy el usuario pega su key. Un producto de consumo suele usar key de servidor y cobrar el uso. BYOK reduce costo propio y empeora la experiencia y el control de abuso.
3. **Supabase como sistema de registro, o solo como auth.** La recomendación usa Supabase para auth y datos, y Python para el dominio. Hay que confirmar que se acepta un dato financiero en Postgres remoto.
4. **Alcance del primer cliente móvil.** ¿Núcleo diario primero, o paridad con inversiones desde el inicio?
5. **Fuente de cotizaciones en producción.** ¿Se contrata Twelve Data o Alpha Vantage y se deja yfinance fuera del camino comercial?
6. **Suscripción.** ¿Delfos móvil es de pago, freemium con tope de IA, o gratuito? El código no contiene un modelo de cobro.
7. **Destino del escritorio.** ¿Se mantiene Electron/`.exe` contra el API nuevo, o el escritorio queda congelado?
8. **Relación con MercApp.** El sync está escrito y apagado. ¿Se retoma después de que Delfos tenga auth, o MercApp sigue independiente?
9. **Corrección documental.** ¿Se restauran en la UI los gráficos de gasto que la documentación da por implementados, o se actualiza la documentación? Hoy el código y `docs/02_funcionalidades.md` no coinciden.
10. **Biometría.** ¿Solo desbloqueo local, o también step-up antes de exportar o borrar datos?

---

## 15. Hallazgos por criticidad

### Críticos

1. **Sin autenticación ni aislamiento.** Cualquier cliente que alcance el API opera el único JSON. No hay `user_id`. Evidencia: `backend/app.py`, ausencia de auth en `backend/`, plan del asistente §2.
2. **El runtime de escritorio no es empaquetable en iOS/Android.** Flask hijo, PyInstaller, Electron, Ollama y Whisper local. Evidencia: `desktop/main.js`, `build_exe.ps1`, `config.py`.
3. **Secretos en claro y API keys de IA sin vault.** Evidencia: `integrations/settings.py`, `quote_settings.py`.
4. **El store JSON con lock de proceso no soporta el despliegue Docker multi-worker ni multi-usuario.** Evidencia: `finance_store.py` líneas 12–14, `Dockerfile.backend` (`--workers 2`).

### Altos

5. **CORS abierto cuando `FLASK_DEBUG` es verdadero, y el default es verdadero.** Evidencia: `config.py`, `app.py`.
6. **Sin TLS en el despliegue documentado.** Evidencia: `docker-compose.yml`, `nginx.conf`, waitress en HTTP.
7. **Backup y `GET /api/finance` entregan el libro financiero completo sin control de acceso.** Evidencia: `backup_service.build_backup`, `get_finance_payload`.
8. **El chat de nube envía perfil, KPIs, saldos y memoria al proveedor.** Evidencia: `build_chat_prompt`.
9. **Gemini transporta la API key en la query string.** Evidencia: `gemini.py`.
10. **No hay modo offline.** Evidencia: ausencia de service worker y de cola; la UI depende de `fetch`.
11. **No hay límites de consumo de IA ni medición.** Evidencia: ausencia en `backend/`; contraste con `demeter/src/domain/aiUsage.ts`.
12. **Preparación comercial incompleta:** sin cuentas, sin borrado de identidad, sin observabilidad de producto, sin artefactos de tienda para Delfos.

### Medios

13. **Cada mutación devuelve todas las listas financieras.** Evidencia: `get_finance_payload`. Costoso en red móvil.
14. **CSV y backup sin tope de tamaño.** Evidencia: `app.py`; no existe `MAX_CONTENT_LENGTH`.
15. **OCR y dictado dependen de APIs de navegador o de escritorio.** Evidencia: `VoiceEntry.svelte`, `Dropzone.svelte`.
16. **Ledger en tabla de 10 columnas.** Evidencia: `InvestmentLedger.svelte`.
17. **Gráficos de gasto documentados y calculados, no renderizados en el frontend actual.** Evidencia: `get_chart_data`, `legacy/static/js/app.js`, ausencia de consumo en `frontend/src` salvo `types.ts`.
18. **`yfinance` como red de seguridad permanente de cotizaciones.** Evidencia: `quote_service._build_chain`.
19. **Reset no borra las API keys.** Evidencia: `reset_finance_data` solo llama `save_data(RESET_DATA)`.
20. **Documentación y versiones de release desalineadas.** Evidencia: README `v1.1.0`, paquetes `1.3.1` / `1.1.0`, rutas ausentes en `docs/01_arquitectura.md`.
21. **Sin CI.** Evidencia: no existe `.github/workflows`.
22. **`alerts_open` siempre vacío.** Evidencia: `assistant_service.build_context_pack`.

### Bajos

23. Fuentes desde Google Fonts en cada carga. `AppLayout.astro`.
24. Zona horaria Bogotá fija en KPIs. `assistant_service.py`.
25. Ejemplo JSON sin `transfers`; la migración lo corrige al leer.
26. Dos shells de escritorio para el mismo backend.
27. `HeaderIsland` usa “offline” para la salud de la IA, nombre que en móvil se confundirá con falta de red.

---

## 16. Qué no se hizo en esta fase

- No se modificó código de `backend/`, `frontend/`, `desktop/` ni `demeter/`.
- No se instalaron dependencias.
- No se ejecutó la aplicación, ni tests, ni una migración de datos.
- No se eligió proveedor de nube más allá de la evaluación pedida de Supabase.
- El único archivo nuevo es este informe, para revisión.

La implementación queda detenida hasta que el informe sea revisado y aprobado, incluidas las decisiones de la sección 14.
