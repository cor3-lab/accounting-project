# 2. Reglas contables, catálogo y notas (Para contadores y auditores)

Esta sección detalla los controles contables, de integridad de datos, auditoría interna y revelación en estados financieros que la aplicación aplica automáticamente.

## Principios del motor contable (`accounting.js`)

* **Partida doble estricta:** todo asiento debe cumplir **Debe = Haber** con total mayor a cero antes de persistir en IndexedDB.
* **Precisión monetaria en centavos:** los cálculos internos se realizan con números enteros (centavos) para eliminar errores de redondeo de punto flotante.
* **Auditoría sin borrado destructivo:** los asientos no se eliminan físicamente; se corrigen mediante **reversos** (`reversal_of` / `reversed_by`), preservando la pista de auditoría completa. Los reportes de balance excluyen los asientos reversados según corresponda.
* **Aislamiento por `workspace` y catálogo versionado:** cada perfil opera sobre su propio espacio contable y conserva el vínculo con la versión del catálogo universal usada al momento de registrar cada línea.

## Cuentas base y naturaleza normal

| Tipo | Naturaleza normal | Ejemplos de referencia |
| :--- | :--- | :--- |
| **ACTIVO** | `DEUDORA` | Caja (`1.1.01`), Bancos (`1.1.02`), Cuentas por cobrar (`1.1.03`), Inventario / Mercancías (`1.2.01`) |
| **PASIVO** | `ACREEDORA` | Cuentas por pagar (`2.1.01`), Impuestos por pagar (`2.1.02`) |
| **PATRIMONIO** | `ACREEDORA` | Capital / Patrimonio (`3.1.01`), controles de aportes y retiros entre perfiles |
| **INGRESO** | `ACREEDORA` | Ingresos por ventas / servicios (`4.1.01`) |
| **GASTO** | `DEUDORA` | Costo de ventas (`5.1.01`), Gastos operativos / servicios (`5.2.01`), Transporte y movilidad (`5.2.02`) |

* Al crear una cuenta nueva, el sistema sugiere automáticamente la naturaleza (`DEUDORA` para `ACTIVO` y `GASTO`; `ACREEDORA` para `PASIVO`, `PATRIMONIO` e `INGRESO`).
* Validaciones obligatorias: código numérico separado por puntos (ej. `1.1.05`) sin duplicados en el perfil, nombre de al menos 2 caracteres y explicación de criterio de uso de al menos 5 caracteres.

## Edición protegida del Plan de Cuentas

Para prevenir alteraciones accidentales en la estructura contable, el botón **Editar** exige autorización por palabra clave:

* **Palabra clave actual:** `computare`
* **Verificación:** la app no almacena la clave en texto plano en la lógica; calcula su hash **SHA-256** en el navegador con `crypto.subtle` y lo compara contra `EDIT_KEYWORD_SHA256` en `js/ui/chartView.js`. *(Nota: en una PWA del lado del cliente actúa como barrera contra ediciones accidentales, no como autenticación bancaria).*
* **Si la cuenta NO tiene asientos registrados:**
  * Permite editar `codigo`, `nombre`, `tipo`, `naturaleza`, `permite_movimientos` y `explicacion`.
  * Si cambia el `codigo`, migra el identificador en IndexedDB (`${workspace}_${codigo}`) y elimina la clave anterior para evitar duplicados huérfanos.
* **Si la cuenta YA tiene asientos registrados:**
  * Muestra un aviso de protección.
  * **Bloquea estrictamente el cambio de `codigo`** para no romper la integridad referencial con los asientos históricos.
  * **Bloquea `tipo` y `naturaleza` por defecto.** Solo se habilitan marcando explícitamente la casilla **Forzar reclasificación contable** (`allowAccountingChange: true`).
  * Permite editar `nombre`, `explicacion` y `permite_movimientos` con la palabra clave válida.

## Módulo de Notas Contables (`notes.js`)

El panel lateral de notas (`notesDrawer.js` / `notesHost.js`) se integra con cuentas y asientos para separar claramente el trabajo de control interno de las revelaciones formales en estados financieros mediante dos alcances (`NOTE_SCOPES`):

### A. Auditoría Interna (`AUDITORIA_INTERNA`)
* **Severidades (`AUDIT_SEVERITIES`):** `BAJO`, `MEDIO`, `ALTO`, `CRITICO`.
* **Flujo de estados permitido (`AUDIT_TRANSITIONS`):**
  * `ABIERTA` → `EN_DESCARGO`, `PENDIENTE_AJUSTE`, `ARCHIVADA`
  * `EN_DESCARGO` → `PENDIENTE_AJUSTE`, `VALIDADA`, `ABIERTA`
  * `PENDIENTE_AJUSTE` → `VALIDADA`, `EN_DESCARGO`
  * `VALIDADA` → `CERRADA`, `PENDIENTE_AJUSTE`
  * `CERRADA` → `ARCHIVADA`
  * `ARCHIVADA` → *(estado final)*
* **Regla de bloqueo de cierre (`canClosePeriod`):** un periodo **no puede cerrarse** si existen notas de `AUDITORIA_INTERNA` con severidad `ALTO` o `CRITICO` en estado `ABIERTA` o `PENDIENTE_AJUSTE`.

### B. Revelación en Estados Financieros (`REVELACION_EEFF`)
* **Numeración correlativa automática (`assignCorrelativeNoteNumbers`):** toma únicamente las notas de tipo `REVELACION_EEFF` con estado `APROBADA_CIERRE` y les asigna un número correlativo (`numero_nota_eeff`: 1, 2, 3...) ordenado según la posición en que aparecen sus cuentas/entidades vinculadas en el reporte.
* **Arrastre entre periodos (`rollForwardPeriodNotes`):** al preparar un nuevo periodo, permite clonar las notas de revelación junto con sus vínculos (`note_links`) asociados.
* **Trazabilidad:** las notas, sus enlaces y su historial (`note_history`) se sincronizan con `sync_status: "pending"` igual que el resto de los registros contables.
