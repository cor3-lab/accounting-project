# 2. Reglas contables, catálogo y edición protegida

Este documento explica las reglas que protege automáticamente el sistema para que tu contabilidad sea confiable y auditable.

## Principios del motor contable

* **Partida doble estricta:** todo asiento debe cumplir **Debe = Haber** y tener un total mayor que cero antes de guardarse.
* **Precisión monetaria en centavos:** los montos se calculan internamente como números enteros (centavos) para evitar errores de redondeo con decimales.
* **Auditoría sin borrado destructivo:** las equivocaciones no se borran; se corrigen creando un **reverso** (`reversal_of` / `reversed_by`), dejando intacto el historial original.
* **Catálogo universal y activaciones por perfil:** cada perfil activa únicamente las cuentas que necesita y conserva la versión del catálogo con la que se registró cada línea histórica.

## Cuentas base de referencia

| Tipo | Naturaleza normal | Ejemplos y códigos de referencia |
| :--- | :--- | :--- |
| **ACTIVO** | `DEUDORA` | Caja (`1.1.01`), Bancos (`1.1.02`), Cuentas por cobrar (`1.1.03`), Inventario / Mercancías (`1.2.01`) |
| **PASIVO** | `ACREEDORA` | Cuentas por pagar (`2.1.01`), Impuestos por pagar (`2.1.02`) |
| **PATRIMONIO** | `ACREEDORA` | Capital / Patrimonio (`3.1.01`), controles de aportes y retiros entre perfiles |
| **INGRESO** | `ACREEDORA` | Ingresos por ventas / servicios (`4.1.01`) |
| **GASTO** | `DEUDORA` | Costo de ventas (`5.1.01`), Gastos operativos / servicios (`5.2.01`), Transporte y movilidad (`5.2.02`) |

> Al crear una cuenta nueva, el formulario sugiere automáticamente la naturaleza contable según el tipo (`DEUDORA` para `ACTIVO` y `GASTO`; `ACREEDORA` para `PASIVO`, `PATRIMONIO` e `INGRESO`).

## Reglas para crear cuentas nuevas

* **Formato del código:** numérico separado por puntos (ej. `1.1.05`). No se permiten códigos duplicados dentro del mismo perfil.
* **Nombre obligatorio:** mínimo 2 caracteres.
* **Explicación obligatoria:** al menos 5 caracteres explicando el criterio de uso de la cuenta.
* **Desactivar en lugar de borrar:** si una cuenta ya tiene movimientos o no la vas a usar temporalmente, usa **Desactivar**.

## Edición protegida del Plan de Cuentas

Para evitar cambios accidentales en el Plan de Cuentas, el botón **Editar** de cada fila abre un formulario protegido:

* **Palabra clave de autorización:** para guardar cualquier modificación debes ingresar la palabra clave correcta.
  * Palabra clave actual para modificación del plan de cuentas: `computare`
  * La app **no guarda la palabra clave en texto plano** dentro de la lógica de validación: calcula su hash **SHA-256** en el navegador con `crypto.subtle` y lo compara contra la constante `EDIT_KEYWORD_SHA256` en `js/ui/chartView.js`.
  * *Nota de seguridad:* en una PWA que funciona en el navegador del cliente, el hash SHA-256 actúa como un filtro contra ediciones accidentales, no como una contraseña bancaria. No reutilices claves personales importantes aquí.
* **Si la cuenta NO tiene asientos registrados:**
  * Puedes editar código, nombre, tipo, naturaleza, si permite movimientos directos y la explicación.
  * Si cambias el `codigo`, el sistema actualiza el identificador en IndexedDB (`${workspace}_${codigo}`) y elimina la clave anterior para no dejar registros duplicados huérfanos.
* **Si la cuenta YA tiene asientos registrados:**
  * El formulario muestra un aviso de protección.
  * **No permite cambiar el `codigo`** para no romper el vínculo histórico con los asientos ya guardados.
  * **Bloquea `tipo` y `naturaleza` por defecto.** Solo pueden desbloquearse marcando explícitamente la casilla **Forzar reclasificación contable**.
  * Sí puedes editar el nombre, la explicación y si permite movimientos directos (siempre con la palabra clave).
* **Sincronización:** toda cuenta creada, editada o activada/desactivada queda marcada con `sync_status: "pending"` para que sea incluida en el próximo respaldo.
