# 3. Arquitectura técnica

El proyecto está organizado como una PWA modular en JavaScript vanilla (módulos ES), con almacenamiento local en **IndexedDB**, separación estricta por perfiles (`workspace`) y despliegue automatizado mediante **GitHub Actions** a GitHub Pages.

## Mapa de archivos y responsabilidades

* **`index.html`, `manifest.json`, `sw.js`** — Punto de entrada HTML, metadatos de instalación de la PWA y Service Worker para caché offline.
* **`css/styles.css`** — Estilos base. Mantener **siempre en minúsculas** para evitar errores `404` en servidores Linux (GitHub Pages).
* **`.github/workflows/deploy.yml`** — Verifica sintaxis JavaScript (`node --check`), estructura de carpetas y existencia de activos listados en `sw.js`, luego construye y publica el sitio.
* **`js/config.js`** — Identificador de dispositivo (`getDeviceId()`), constantes (`WORKSPACES`, `ACCOUNT_TYPES`, `ACCOUNT_NATURES`) y versión de base de datos (`DB_VERSION`).
* **`js/db/indexeddb.js`** — Apertura de IndexedDB, migraciones en `onupgradeneeded` y utilidades de lectura/escritura (`openLedgerDB`, `getByIndex`, `putRecord`).
* **`js/db/seed.js`** — Catálogo base deduplicado y siembra inicial de cuentas.
* **`js/domain/accounting.js`** — Validación de partida doble, cálculos en centavos y creación de reversos.
* **`js/domain/accounts.js`** — Reglas de dominio del Plan de Cuentas:
  * `suggestNatureByType(tipo)` — Sugiere `DEUDORA` o `ACREEDORA`.
  * `suggestChildCode(parentAccount, existingAccounts)` — Calcula el siguiente código hijo disponible.
  * `validateAccountInput(input, existingAccounts)` — Valida formato de código, nombre, tipo, naturaleza, explicación y duplicados.
  * `accountHasEntries({ accountId, codigo, workspace })` — Detecta si una cuenta ya aparece en alguna línea de `entries`.
  * `createAccount(input)` — Crea y guarda una cuenta nueva con `sync_status: "pending"`.
  * `updateAccount(accountId, patch, { allowAccountingChange })` — Actualiza una cuenta existente, bloquea el cambio de `codigo` si hay asientos, bloquea `tipo`/`naturaleza` si hay asientos (salvo override explícito) y limpia la clave anterior en IndexedDB si cambia el `id`.
  * `setAccountActive(accountId, activa)` — Activa o desactiva una cuenta.
  * `sortAndFilterAccounts(accounts, { query, onlyActive })` — Filtra y ordena numéricamente los códigos.
* **`js/domain/universalChart.js`** — Catálogo universal, versiones (`account_versions`) y activaciones por perfil (`account_activations`).
* **`js/domain/workspaces.js`** — Creación de perfiles adicionales con siembra y activación inicial.
* **`js/domain/transfers.js`** — Transferencias cruzadas entre perfiles agrupadas por `transfer_group_id`.
* **`js/sync/googleSync.js`** — Recolección de cambios `pending` y transporte de respaldo.
* **`js/ui/`** — Vistas de la interfaz:
  * `app.js` — Orquestador principal y navegación.
  * `entryView.js` — Pantalla de nuevo asiento.
  * `journalView.js` — Libro Diario y Balance.
  * `chartView.js` — Plan de cuentas: búsqueda, filtro, alta (`#newAccountForm`), edición protegida (`#editAccountForm`), validación SHA-256 (`verifyEditKeyword`) y activar/desactivar.
  * `universalChartView.js` — Administración del catálogo universal.

## Flujo de datos

1. **Lectura del catálogo:** la vista carga las cuentas del perfil desde IndexedDB (`getByIndex("accounts", "workspace", workspace)`) y, si el espacio está vacío, sincroniza cuentas faltantes desde el catálogo universal.
2. **Alta y edición:** las vistas envían los datos a `accounts.js`, donde se validan reglas contables y de integridad antes de persistir en IndexedDB con metadatos (`updated_at`, `device_id`, `sync_status: "pending"`).
3. **Registro contable:** `entryView.js` y las transferencias validan partida doble en centavos antes de escribir en `entries`.
4. **Auditoría:** los movimientos nunca se borran; los cambios quedan trazados con `device_id`, `updated_at`, `sync_status` y `reversal_of` / `reversed_by`.

## Consideraciones de mantenimiento

* Si agregas nuevos almacenes o índices en IndexedDB (por ejemplo, `transfer_group_id` en `entries`), incrementa `DB_VERSION` en `js/config.js` para que `onupgradeneeded` se ejecute en los dispositivos existentes.
* Al cambiar la palabra clave de edición en `js/ui/chartView.js`, reemplaza `EDIT_KEYWORD_SHA256` por el nuevo hash SHA-256 de 64 caracteres en minúsculas.
* Antes de hacer *commit* en `js/`, asegúrate de no dejar código truncado ni bloques pegados de otro archivo.
