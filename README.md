# Proyecto de Contabilidad (Offline-First PWA)

Aplicación web progresiva (PWA) de contabilidad en partida doble diseñada para gestionar múltiples perfiles (**Personal**, **Negocio** y perfiles adicionales) sin depender de conexión a internet. Todos los datos se guardan localmente en tu dispositivo usando **IndexedDB**, con un catálogo universal versionado, trazabilidad auditable y respaldo diferido.

* **Aplicación publicada:** https://cor3-lab.github.io/accounting-project/
* **Versión / Estado:** `proyecto-contabilidad-v6` — Funcional (incluye edición protegida del Plan de Cuentas con verificación SHA-256).

## Manual y documentación por secciones

Esta documentación está pensada tanto para usuarios sin experiencia contable o técnica como para quien mantiene el repositorio:

1. **[Guía de inicio rápido](docs/01-guia-inicio.md)** — Qué es la app, cómo funcionan los perfiles y tu primer recorrido guiado de 10 minutos.
2. **[Reglas contables, catálogo y edición protegida](docs/02-reglas-contables.md)** — Partida doble estricta, manejo en centavos, reversos, edición de cuentas con palabra clave y protección de cuentas con movimientos.
3. **[Arquitectura técnica](docs/03-arquitectura.md)** — Qué hace cada archivo y carpeta, flujo de datos, IndexedDB y funciones clave de `accounts.js` y `chartView.js`.
4. **[Operación offline y sincronización](docs/04-operacion-offline.md)** — Cómo usarla sin internet, qué significa `pending` / `synced`, Service Worker y respaldo en Google Drive / Sheets.
5. **[Solución de problemas](docs/05-solucion-problemas.md)** — Qué hacer ante errores de sintaxis en GitHub Actions, pantalla en negro, caché vieja o problemas al editar cuentas.

## Estructura general del repositorio

```text
accounting-project/
├── index.html                  # Página principal (shell de la PWA)
├── manifest.json               # Metadatos para instalarla en móvil o PC
├── sw.js                       # Service Worker (caché offline)
├── css/
│   └── styles.css              # Estilos visuales (siempre en minúsculas)
├── js/
│   ├── config.js               # Configuración, DB_VERSION y perfiles
│   ├── db/
│   │   ├── indexeddb.js        # Base de datos local IndexedDB
│   │   └── seed.js             # Catálogo base y siembra inicial
│   ├── domain/
│   │   ├── accounting.js       # Motor de partida doble y reversos
│   │   ├── accounts.js         # Validación, alta, edición y protección de cuentas
│   │   ├── universalChart.js   # Catálogo universal y activaciones por perfil
│   │   ├── workspaces.js       # Creación de perfiles adicionales
│   │   └── transfers.js        # Transferencias entre perfiles
│   ├── sync/
│   │   └── googleSync.js       # Cola de cambios y respaldo en Google
│   └── ui/
│       ├── app.js              # Controlador principal y navegación
│       ├── entryView.js        # Formulario de Nuevo asiento
│       ├── journalView.js      # Libro Diario y Balance
│       ├── chartView.js        # Plan de cuentas (búsqueda, alta y edición protegida)
│       └── universalChartView.js # Gestión del catálogo universal
├── docs/                       # Este manual dividido por secciones
└── .github/workflows/
    └── deploy.yml              # Verificación de sintaxis/activos y despliegue en GitHub Pages
```

## Para quién es este manual

* **Si solo vas a usar la app:** lee la [Guía de inicio rápido](docs/01-guia-inicio.md) y las [Reglas contables y edición protegida](docs/02-reglas-contables.md).
* **Si vas a editar el código o subir archivos a GitHub:** revisa también [Arquitectura técnica](docs/03-arquitectura.md) y [Solución de problemas](docs/05-solucion-problemas.md) para evitar errores de pegado o caché.
