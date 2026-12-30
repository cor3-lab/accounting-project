# Guía de inicio rápido

Aplicación web progresiva (PWA) de contabilidad en partida doble, diseñada para operar sin conexión en PC y móvil mediante **IndexedDB**, con separación por perfiles (**Personal**, **Negocio** y perfiles adicionales) y respaldo diferido[span_2](start_span)[span_2](end_span)[span_3](start_span)[span_3](end_span).

## Primer recorrido (10 minutos)

1. **Selecciona el perfil activo:** cambia entre *Personal* o *Negocio* (o crea un perfil adicional) sin mezclar saldos ni activaciones[span_4](start_span)[span_4](end_span).
2. **Revisa el plan de cuentas:** consulta códigos, tipo, naturaleza y explicación de uso antes de registrar movimientos[span_5](start_span)[span_5](end_span)[span_6](start_span)[span_6](end_span).
3. **Valida el cuadre:** intenta guardar un asiento con *Debe ≠ Haber* para confirmar que la aplicación bloquea el registro[span_7](start_span)[span_7](end_span)[span_8](start_span)[span_8](end_span).
4. **Registra y reversa:** crea un asiento cuadrado, revísalo en el *Libro Diario* y genera un reverso de prueba[span_9](start_span)[span_9](end_span)[span_10](start_span)[span_10](end_span).
5. **Prueba sin conexión:** activa el modo avión, registra un movimiento (`pending`) y, al reconectar, verifica el respaldo[span_11](start_span)[span_11](end_span)[span_12](start_span)[span_12](end_span).

## Rutina en cada sección

* **Cabecera:** perfil activo, estado de red (`online`/`offline`), contador `pending` y disparador de sincronización[span_13](start_span)[span_13](end_span)[span_14](start_span)[span_14](end_span).
* **Plan de cuentas:** búsqueda, explicación de cada cuenta, activación por perfil y alta de cuentas nuevas[span_15](start_span)[span_15](end_span).
* **Nuevo asiento:** fecha, referencia, descripción y líneas con *Debe* o *Haber*[span_16](start_span)[span_16](end_span)[span_17](start_span)[span_17](end_span).
* **Libro Diario y Balance:** historial cronológico, reversos y sumas/saldos excluyendo asientos reversados[span_18](start_span)[span_18](end_span)[span_19](start_span)[span_19](end_span).
