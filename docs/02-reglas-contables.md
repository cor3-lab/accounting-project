# Reglas contables y catálogo

## Principios del motor

* **Partida doble estricta:** todo asiento debe tener *Debe = Haber* y total mayor que cero antes de persistirse.
* **Precisión monetaria:** los importes se calculan internamente en enteros (centavos) para evitar errores de redondeo.
* **Auditoría sin borrado destructivo:** las correcciones se realizan mediante reversos (`reversal_of` / `reversed_by`), conservando el historial.
* **Catálogo universal y activaciones:** cada perfil activa las cuentas que necesita y conserva la versión del catálogo con la que se registró cada línea.

## Cuentas base de referencia

* **Activo (naturaleza deudora):** Caja (`1.1.01`), Bancos (`1.1.02`), Cuentas por cobrar (`1.1.03`), Inventario / Mercancías (`1.2.01`).
* **Pasivo (naturaleza acreedora):** Cuentas por pagar (`2.1.01`), Impuestos por pagar (`2.1.02`).
* **Patrimonio:** Capital / Patrimonio (`3.1.01`, acreedora) y controles de aportes/retiros entre perfiles.
* **Ingresos y gastos:** Ingresos por ventas / servicios (`4.1.01`, acreedora), Costo de ventas (`5.1.01`, deudora), Gastos operativos / servicios (`5.2.01`, deudora) y Transporte y movilidad (`5.2.02`, deudora).

## Altas y cambios de cuentas

* Evita duplicar códigos dentro del mismo perfil.
* Exige una explicación breve al crear una cuenta nueva para mantener el criterio contable.
* Si una cuenta ya tiene movimientos, desactívala en lugar de eliminarla.
* Palabra clave para modificación de plan de cuenta: `computare`
