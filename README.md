# Proyecto de Contabilidad (Offline-First PWA)

Aplicación web progresiva de contabilidad en partida doble diseñada para gestionar múltiples perfiles (Personal, Negocio y perfiles adicionales) con almacenamiento local en **IndexedDB**, catálogo universal versionado y trazabilidad auditable.

## Manual y documentación por secciones

1. **[Guía de inicio rápido](docs/01-guia-inicio.md)** — Qué hace la app, cómo funcionan los perfiles y tu primer recorrido de 10 minutos.
2. **[Reglas contables y catálogo](docs/02-reglas-contables.md)** — Partida doble estricta, manejo en centavos, reversos en lugar de borrados y activaciones por perfil.
3. **[Arquitectura técnica](docs/03-arquitectura.md)** — Árbol de carpetas, módulos ES, esquema de IndexedDB y Service Worker.
4. **[Operación offline y sincronización](docs/04-operacion-offline.md)** — Uso sin conexión, cola `pending` → `synced` y respaldo en Google Drive / Sheets.
5. **[Solución de problemas](docs/05-solucion-problemas.md)** — Qué revisar ante pantalla en negro, caché antigua o fallos en GitHub Actions.

## Estado actual de la estructura

* `index.html`, `manifest.json`, `sw.js` — Shell de la PWA y caché offline.
* `css/styles.css` — Estilos base (mantener en minúsculas para GitHub Pages).
* `js/` — Lógica modular (`config.js`, `db/`, `domain/`, `sync/`, `ui/`).
* `.github/workflows/deploy.yml` — Verificación de activos y despliegue a GitHub Pages.


web (https://cor3-lab.github.io/accounting-project/)

proyecto-contabilidad-v6 ——
Estado: Funcional 
