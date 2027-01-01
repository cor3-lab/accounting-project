# Proyecto de Contabilidad (Offline-First PWA)

Aplicación web progresiva (PWA) de contabilidad en partida doble diseñada para gestionar múltiples perfiles (**Personal**, **Negocio** y perfiles adicionales) sin depender de conexión a internet[span_6](start_span)[span_6](end_span). Todos los datos se guardan localmente en tu dispositivo usando **IndexedDB**, con un catálogo universal versionado, trazabilidad auditable, notas contables y respaldo diferido[span_7](start_span)[span_7](end_span)[span_8](start_span)[span_8](end_span).

* **Aplicación publicada:** https://cor3-lab.github.io/accounting-project/
* **Estado actual:** Funcional — Incluye Plan de Cuentas con edición protegida (SHA-256), Módulo de Notas Contables (Auditoría Interna y Revelación EEFF), menú de acciones (`⋮`) en tablas y pruebas automatizadas en CI[span_9](start_span)[span_9](end_span)[span_10](start_span)[span_10](end_span)[span_11](start_span)[span_11](end_span).

## Para quién es este manual

La documentación está organizada por niveles para que encuentres exactamente lo que necesitas sin tecnicismos innecesarios:

1. **[Guía de inicio rápido (Sin experiencia)](docs/01-guia-inicio.md)** — Qué es la app, conceptos explicados en lenguaje simple, recorrido guiado de 10 minutos y cómo usar cada pantalla (incluyendo el menú `⋮` y las notas).
2. **[Reglas contables, catálogo y notas (Para contadores y auditores)](docs/02-reglas-contables.md)** — Partida doble estricta en centavos, reversos, edición protegida de cuentas, matriz de transiciones de Auditoría Interna, bloqueo de cierre y numeración correlativa de Revelaciones EEFF.
3. **[Arquitectura técnica y desarrollo (Para programadores)](docs/03-arquitectura.md)** — Mapa completo de carpetas y archivos (`js/`, `pruebas/`, `.github/workflows/`), flujo de datos, inyección de dependencias (`deps`) para tests, Service Worker y guía para modificar el código sin romper la app.
4. **[Operación offline y sincronización](docs/04-operacion-offline.md)** — Cómo trabajar sin internet, qué significan `pending` y `synced`, caché del Service Worker y respaldo en Google Drive / Sheets.
5. **[Solución de problemas](docs/05-solucion-problemas.md)** — Qué hacer ante errores en GitHub Actions (`lint`, `tests`, `deploy`), pantalla en negro, caché vieja o bloqueos al editar cuentas.

## Estructura completa del repositorio

```text
accounting-project/
├── index.html                        # Página principal (shell de la PWA)
├── manifest.json                     # Metadatos para instalarla en móvil o PC
├── sw.js                             # Service Worker (caché offline)
├── css/
│   └── styles.css                    # Estilos visuales (mantener en minúsculas)
├── .github/
│   └── workflows/
│       ├── deploy.yml                # Verificación de sintaxis/activos y despliegue en GitHub Pages
│       ├── lint.yml                  # Revisión de código
│       ├── tests.yml                 # Ejecución de pruebas automatizadas
│       └── dependabot.yml            # Actualización automática de dependencias
├── js/
│   ├── config.js                     # Configuración, DB_VERSION, WORKSPACES y constantes
│   ├── db/
│   │   ├── indexeddb.js              # Base de datos local IndexedDB y migraciones
│   │   └── seed.js                   # Catálogo base y siembra inicial
│   ├── domain/
│   │   ├── accounting.js             # Motor de partida doble, centavos y reversos
│   │   ├── accounts.js               # Validación, alta, edición protegida y protección de cuentas
│   │   ├── notes.js                  # Reglas de Notas Contables (Auditoría y EEFF)
│   │   ├── transfers.js              # Transferencias cruzadas entre perfiles
│   │   ├── universalChart.js         # Catálogo universal y activaciones por perfil
│   │   └── workspaces.js             # Creación de perfiles adicionales
│   ├── sync/
│   │   └── googleSync.js             # Cola de cambios pending/synced y respaldo en Google
│   └── ui/
│       ├── actionMenu.js             # Menú desplegable de 3 puntos (⋮)
│       ├── app.js                    # Controlador principal y navegación
│       ├── chartView.js              # Plan de cuentas (búsqueda, alta y edición protegida)
│       ├── entryView.js              # Formulario de Nuevo asiento
│       ├── journalView.js            # Libro Diario y Balance con menú ⋮ y notas
│       ├── notesDrawer.js            # Panel lateral de Notas (Auditoría Interna / Revelación EEFF)
│       ├── notesHost.js              # Conector del panel de notas en las vistas
│       └── universalChartView.js     # Gestión del catálogo universal con historial y menú ⋮
├── pruebas/
│   ├── domain/
│   │   ├── accounts.test.js          # Pruebas unitarias del dominio de cuentas
│   │   └── notes.test.js             # Pruebas unitarias del dominio de notas
│   └── helpers/
│       └── mockIndexedDb.js          # Simulador de IndexedDB para pruebas en Node
├── docs/                             # Este manual dividido por secciones
└── README.md                         # Índice principal
