# Reglas contables y catálogo

## Principios del motor

* **Partida doble estricta:** todo asiento debe tener *Debe = Haber* y total mayor que cero antes de persistirse[span_20](start_span)[span_20](end_span)[span_21](start_span)[span_21](end_span).
* **Precisión monetaria:** los importes se calculan internamente en enteros (centavos) para evitar errores de redondeo[span_22](start_span)[span_22](end_span)[span_23](start_span)[span_23](end_span).
* **Auditoría sin borrado destructivo:** las correcciones se realizan mediante reversos (`reversal_of` / `reversed_by`), conservando el historial[span_24](start_span)[span_24](end_span).
* **Catálogo universal y activaciones:** cada perfil activa las cuentas que necesita y conserva la versión del catálogo con la que se registró cada línea[span_25](start_span)[span_25](end_span).

## Cuentas base de referencia

* **Activo (naturaleza deudora):** Caja (`1.1.01`), Bancos (`1.1.02`), Cuentas por cobrar (`1.1.03`), Inventario / Mercancías (`1.2.01`)[span_26](start_span)[span_26](end_span)[span_27](start_span)[span_27](end_span).
* **Pasivo (naturaleza acreedora):** Cuentas por pagar (`2.1.01`), Impuestos por pagar (`2.1.02`)[span_28](start_span)[span_28](end_span)[span_29](start_span)[span_29](end_span).
* **Patrimonio:** Capital / Patrimonio (`3.1.01`, acreedora) y controles de aportes/retiros entre perfiles[span_30](start_span)[span_30](end_span)[span_31](start_span)[span_31](end_span).
* **Ingresos y gastos:** Ingresos por ventas / servicios (`4.1.01`, acreedora), Costo de ventas (`5.1.01`, deudora), Gastos operativos / servicios (`5.2.01`, deudora) y Transporte y movilidad (`5.2.02`, deudora)[span_32](start_span)[span_32](end_span)[span_33](start_span)[span_33](end_span).

## Altas y cambios de cuentas

* Evita duplicar códigos dentro del mismo perfil[span_34](start_span)[span_34](end_span).
* Exige una explicación breve al crear una cuenta nueva para mantener el criterio contable[span_35](start_span)[span_35](end_span).
* Si una cuenta ya tiene movimientos, desactívala en lugar de eliminarla[span_36](start_span)[span_36](end_span).
