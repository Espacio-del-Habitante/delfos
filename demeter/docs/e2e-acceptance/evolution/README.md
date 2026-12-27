# Aceptación E2E de MercApp: E01–E29

La verificación final sobre la integración `911630c` terminó con **29 PASS, 0 FAIL y 0 BLOCKED**. Los detalles están en `results.json`. E30 corresponde a la suite histórica y no forma parte de esta ejecución.

## Ejecución

Desde `demeter/`:

```bash
CI=1 npx expo export --platform web --output-dir /tmp/mercapp-web
python3 -m http.server 8473 --bind 127.0.0.1 --directory /tmp/mercapp-web
```

En otra terminal, desde `demeter/`:

```bash
E2E_BASE_URL=http://127.0.0.1:8473/ node scripts/e2e-evolution.mjs
E2E_BASE_URL=http://127.0.0.1:8473/ E2E_ONLY=E01,E02 node scripts/e2e-evolution.mjs
```

- `E2E_BASE_URL`: servidor de la aplicación. Valor predeterminado: `http://127.0.0.1:8081/`.
- `E2E_ONLY`: escenarios separados por comas. El archivo `results.json` contiene únicamente los escenarios de esa ejecución.
- `E2E_OUT`: directorio de resultados. Valor predeterminado: `demeter/docs/e2e-acceptance/evolution/`.
- `E2E_CHROME`: ejecutable de Chrome. Valor predeterminado: `/usr/bin/google-chrome-stable`.
- `E2E_REAL_PHOTOS`: directorio opcional con `colcafe.jpg` y `juan-valdez.jpg` para ampliar E08.

## Evidencia y límites

Las acciones se ejecutaron en la interfaz web real con Chrome, en la zona horaria `America/Bogota`. Las respuestas del LLM, el reloj y las notificaciones del navegador se simularon. En E08 también se cargaron dos fotografías reales de empaques, con extracción simulada.

No se comprobó la precisión de un LLM real, la programación de notificaciones nativas en Android o iOS, ni la apertura inicial de la web sin conexión. El cierre inesperado de E25 se simuló cerrando la página sin ejecutar `beforeunload`.
