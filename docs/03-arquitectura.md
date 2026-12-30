# Arquitectura técnica

El proyecto está organizado como una PWA modular en JavaScript vanilla (módulos ES), con persistencia local en **IndexedDB**, separación por perfiles y despliegue automatizado mediante **GitHub Actions**.

## Estructura de carpetas

* `index.html`, `manifest.json`, `sw.js` — Punto de entrada, metadatos de instalación y caché offline.
* `css/styles.css` — Estilos base (mantener en minúsculas para evitar errores 404 en entornos sensibles a mayúsculas).
* `.github/workflows/deploy.yml` — Verificación de estructura, sincronización de activos con `sw.js` y publicación en GitHub Pages.
* `js/config.js` — Identificador de dispositivo, configuración general y gestión de perfiles/workspaces.
* `js/db/indexeddb.js` — Apertura de base de datos, migraciones en `onupgradeneeded` y helpers de lectura/escritura.
* `js/db/seed.js` — Catálogo base deduplicado y siembra inicial.
* `js/domain/accounting.js` — Validación de partida doble, cálculos en centavos y reversos.
* `js/domain/accounts.js` — Reglas de cuentas por perfil.
* `js/domain/universalChart.js` — Catálogo universal, versiones (`account_versions`) y activaciones (`account_activations`).
* `js/domain/workspaces.js` — Creación de perfiles adicionales con siembra y activación inicial.
* `js/domain/transfers.js` — Transferencias cruzadas entre perfiles agrupadas por `transfer_group_id`.
* `js/sync/googleSync.js` — Recolección de cambios locales y transporte de respaldo.
* `js/ui/` — `app.js`, `entryView.js`, `journalView.js`, `chartView.js` y `universalChartView.js`.

## Flujo de datos

1. **Lectura de catálogo:** el plan de cuentas universal se combina con las activaciones del perfil activo y la versión histórica asociada a cada línea.
2. **Registro contable:** las vistas (`entryView.js` o flujos de transferencia) envían asientos validados en centavos hacia el dominio y luego a IndexedDB.
3. **Auditoría:** los movimientos quedan marcados con metadatos de trazabilidad (`device_id`, `updated_at`, `sync_status`, `reversal_of` / `reversed_by`).

## Consideraciones de mantenimiento

* Al cambiar almacenes o índices (por ejemplo, `transfer_group_id` en `entries`), incrementa `DB_VERSION` en `js/config.js`.
* Mantén alineados los nombres de exportación/importación entre módulos antes de hacer *commit*.
