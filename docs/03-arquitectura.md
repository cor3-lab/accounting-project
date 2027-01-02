# 3. Arquitectura técnica y desarrollo

El proyecto está organizado como una **PWA modular en JavaScript vanilla (módulos ES)** sin empaquetador obligatorio en tiempo de ejecución, con persistencia local en **IndexedDB**, aislamiento estricto por perfiles (`workspace`), pruebas automatizadas en Node.js y despliegue automatizado mediante **GitHub Actions** en **GitHub Pages**.

Este documento está redactado desde una perspectiva de ingeniería de software para facilitar el mantenimiento, la auditoría técnica, la implementación de nuevas capas y la evolución segura del código sin romper los contratos existentes.

---

## Mapa de archivos y responsabilidades

### Raíz y activos PWA
* **`index.html`** — Página principal (shell de la PWA) y puntos de montaje de vistas y drawers.
* **`manifest.json`** — Metadatos de instalación para móvil o escritorio.
* **`sw.js`** — Service Worker para precaché offline (`ASSETS`) y versionado de caché (`CACHE_NAME`, por ejemplo `proyecto-contabilidad-v8` al renovar activos).
* **`css/styles.css`** — Estilos base. Mantener **siempre en minúsculas** para evitar errores `404` en servidores Linux (GitHub Pages).

### Integración continua (`.github/workflows/`)
* **`deploy.yml`** — Verifica sintaxis JavaScript (`node --check`), estructura de carpetas y existencia de activos declarados en `sw.js`, luego construye y publica en GitHub Pages.
* **`lint.yml`** — Revisión estática de estilo y sintaxis en el repositorio.
* **`tests.yml`** — Ejecución de pruebas automatizadas del proyecto.
* **`dependabot.yml`** — Vigilancia y actualización automatizada de dependencias.

### Configuración y persistencia (`js/config.js`, `js/db/`)
* **`js/config.js`** — Identificador de dispositivo (`getDeviceId()`), constantes del dominio (`WORKSPACES`, `ACCOUNT_TYPES`, `ACCOUNT_NATURES`, `NOTE_SCOPES` y constantes de notas contables) y `DB_VERSION`.
* **`js/db/indexeddb.js`** — Apertura de IndexedDB (`openLedgerDB` con manejo explícito de `onblocked` para evitar cuelgues entre pestañas), migraciones idempotentes en `onupgradeneeded` (almacenes `accounting_notes`, `note_links` y `note_history` con verificación `indexNames.contains(...)` al agregar índices como `severidad_auditoria` sobre tiendas ya existentes) y helpers CRUD (`getRecord`, `getByIndex`, `putRecord`, `deleteRecord`).
* **`js/db/seed.js`** — Catálogo base deduplicado y siembra inicial de cuentas.

### Capa de dominio (`js/domain/`)
* **`accounting.js`** — Motor de partida doble, cálculos monetarios en centavos y generación de reversos.
* **`accounts.js`** — Reglas y operaciones del Plan de Cuentas (con soporte de inyección `deps` opcional en funciones que acceden a IndexedDB o `getDeviceId()` para pruebas deterministas):
  * `suggestNatureByType(tipo)` — Sugiere `DEUDORA` o `ACREEDORA`.
  * `suggestChildCode(parentAccount, existingAccounts)` — Calcula el siguiente código hijo disponible.
  * `validateAccountInput(input, existingAccounts)` — Valida formato de código, nombre, tipo, naturaleza, explicación y duplicados.
  * `accountHasEntries({ accountId, codigo, workspace })` — Detecta si una cuenta ya aparece en alguna línea de `entries`.
  * `createAccount(input)` — Crea y persiste una cuenta nueva con `sync_status: "pending"`.
  * `updateAccount(accountId, patch, { allowAccountingChange })` — Actualiza una cuenta existente, bloquea el cambio de `codigo` si hay asientos, bloquea `tipo`/`naturaleza` si hay asientos (salvo override explícito) y limpia la clave anterior en IndexedDB si cambia el `id`.
  * `setAccountActive(accountId, activa)` — Activa o desactiva una cuenta.
  * `sortAndFilterAccounts(accounts, { query, onlyActive })` — Filtra y ordena numéricamente los códigos.
* **`notes.js`** — Reglas de dominio para Notas Contables (`AUDITORIA_INTERNA` y `REVELACION_EEFF`), usando `getRecord` / `getByIndex` / `putRecord` sobre el índice `workspace` y sin borrado físico (se archivan/conservan en historial):
  * Constantes y validaciones: `NOTE_SCOPES`, `AUDIT_SEVERITIES`, `AUDIT_TRANSITIONS`, `canTransitionAuditStatus`.
  * Cierre y numeración: `canClosePeriod(notes, options)` (soporta verificación de bloqueos `ALTO`/`CRITICO` en `ABIERTA` o `PENDIENTE_AJUSTE`, y control de `supervisorOverride`) y `assignCorrelativeNoteNumbers`.
  * Mutación y arrastre: `updateNote`, `rollForwardPeriodNotes` (clona notas de revelación como borrador del nuevo periodo junto con sus `note_links` asociados).
  * Consultas y auditoría: `getNotesForWorkspacePeriod`, `getNoteLinks`, `getNoteHistory`.
* **`transfers.js`** — Transferencias cruzadas entre perfiles agrupadas por `transfer_group_id`.
* **`universalChart.js`** — Catálogo universal, versiones (`account_versions`) y activaciones por perfil (`account_activations`).
* **`workspaces.js`** — Creación de perfiles adicionales con siembra y activación inicial.

### Sincronización (`js/sync/`)
* **`googleSync.js`** — Cola `pending` / `synced` y respaldo hacia Google Drive (`drive.file`) / Sheets (`spreadsheets`), conservando aislamiento por `workspace`, `device_id` y `updated_at`:
  * `NOTE_SYNC_STORES` (`accounting_notes`, `note_links`, `note_history`).
  * `collectPendingNoteChanges(db, readStoreFn)` — Recolecta registros con `sync_status === "pending"`.
  * `markNoteChangesSynced(db, payload, putRecordFn)` — Marca como `synced` tras confirmación remota (sin borrar `note_history`).

### Interfaz de usuario (`js/ui/`)
* **`actionMenu.js`** — Menú contextual desplegable de 3 puntos (`⋮`), con soporte para acciones destructivas/sobrias y separadores.
* **`app.js`** — Orquestador principal, estado de sesión y navegación entre vistas.
* **`chartView.js`** — Plan de cuentas: búsqueda, filtro, alta (`#newAccountForm`), edición protegida (`#editAccountForm`), validación SHA-256 (`verifyEditKeyword` / `EDIT_KEYWORD_SHA256`) y activar/desactivar.
* **`entryView.js`** — Formulario de Nuevo asiento y validación previa al guardado.
* **`journalView.js`** — Libro Diario y Balance: menú `⋮` por asiento (Notas + Reversar), refresco cruzado de `renderTrialBalance()` y `renderJournal()` al guardar notas, y utilidades para columna **Nota** de reportes (`buildStatementNoteMap`, `renderStatementNoteCell` restringidas a `REVELACION_EEFF` en `APROBADA_CIERRE`, excluyendo `AUDITORIA_INTERNA`).
* **`notesDrawer.js`** — Panel lateral con doble pestaña (*Auditoría Interna* y *Nota EEFF*) para crear, editar y transicionar notas vinculadas a cuentas o asientos.
* **`notesHost.js`** — Conector del drawer de notas dentro de las vistas.
* **`universalChartView.js`** — Gestión del catálogo universal con historial, escapado HTML (`escapeHtml`), cierre limpio del drawer de historial y menú `⋮`.

### Pruebas automatizadas (`pruebas/`)
* **`pruebas/helpers/mockIndexedDb.js`** — Simulador en memoria de IndexedDB para pruebas en Node sin navegador.
* **`pruebas/domain/accounts.test.js`** — Pruebas unitarias de `accounts.js` (validación, `deps`, migración de `id`, bloqueo por asientos y ordenación).
* **`pruebas/domain/notes.test.js`** — Pruebas unitarias de `notes.js` (transiciones, bloqueo de cierre, correlativos EEFF e historial).

---

## Flujo de datos

1. **Lectura del catálogo:** la vista carga las cuentas del perfil desde IndexedDB (`getByIndex("accounts", "workspace", workspace)`) y, si el espacio está vacío, completa desde el catálogo universal.
2. **Alta y edición:** las vistas delegan en `accounts.js`, que valida reglas contables y de integridad antes de guardar en IndexedDB con `updated_at`, `device_id` y `sync_status: "pending"`.
3. **Registro contable:** `entryView.js` y `transfers.js` validan partida doble en centavos antes de escribir en `entries`.
4. **Notas y revelaciones:** `notes.js` gestiona `accounting_notes`, `note_links` y `note_history`; `notesHost.js` / `notesDrawer.js` / `actionMenu.js` conectan la UI y `journalView.js` proyecta solo notas `REVELACION_EEFF` aprobadas en la columna **Nota**.
5. **Auditoría y respaldo:** los movimientos y notas no se borran físicamente; los cambios quedan trazados con `device_id`, `updated_at`, `sync_status` y `reversal_of` / `reversed_by`, y se drenan vía `googleSync.js`.

---

## Consideraciones de mantenimiento e implementación

* **Migraciones de IndexedDB (`DB_VERSION`):** al añadir almacenes o índices, incrementa `DB_VERSION` en `js/config.js` y guarda comprobaciones `indexNames.contains(...)` en `onupgradeneeded`.
* **Palabra clave de edición (`EDIT_KEYWORD_SHA256`):** al rotar la palabra clave en `js/ui/chartView.js`, reemplaza la constante por el nuevo hash SHA-256 de 64 caracteres en minúsculas.
* **Service Worker (`sw.js`):** incluye todo nuevo módulo de `js/` o `css/` en `ASSETS` (nunca `pruebas/` ni `docs/`) e incrementa `CACHE_NAME` en cada despliegue.
* **Pruebas deterministas:** conserva el patrón `deps` opcional en el dominio y reutiliza `pruebas/helpers/mockIndexedDb.js` en lugar de depender de `mock.module` experimental.
* **Higiene de commits:** pega archivos completos en un solo bloque limpio, verifica `node --check` y `node --test`, y confirma que `lint`, `tests` y `deploy` pasen en verde.

---

## Mejoras técnicas planificadas (hoja de ruta)

Estas líneas aún no están cerradas como comportamiento definitivo en todo el runtime y conviene abordarlas por capas:

* **Sincronización y conflictos:** completar el transporte real de `googleSync.js` (drenado de `pending` → `synced`), resolución LWW por `updated_at` con bandeja de colisiones y exportación/importación portable (JSON/ZIP por `workspace` incluyendo notas e historial).
* **Cierre y controles de auditoría:** checklist previo al cierre (bloqueo por hallazgos `ALTO`/`CRITICO` abiertos/pendientes y desbalances), motivo/evidencia obligatorios en reclasificaciones forzadas o reaperturas, y reglas ligeras de anomalías en libros.
* **Reportes y seguridad UI:** exportación formal de EEFF con notas embebidas, comparativos multi-periodo en `tabla_desglose_json`, bloqueo temporal tras `N` intentos fallidos de `EDIT_KEYWORD_SHA256` y modo visible de solo lectura/rol en cabecera.
