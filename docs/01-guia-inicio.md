# Guía de inicio rápido

Aplicación web progresiva (PWA) de contabilidad en partida doble, diseñada para operar sin conexión en PC y móvil mediante **IndexedDB**, con separación por perfiles (**Personal**, **Negocio** y perfiles adicionales) y respaldo diferido.

## Primer recorrido (10 minutos)

1. **Selecciona el perfil activo:** cambia entre *Personal* o *Negocio* (o crea un perfil adicional) sin mezclar saldos ni activaciones.
2. **Revisa el plan de cuentas:** consulta códigos, tipo, naturaleza y explicación de uso antes de registrar movimientos.
3. **Valida el cuadre:** intenta guardar un asiento con *Debe ≠ Haber* para confirmar que la aplicación bloquea el registro.
4. **Registra y reversa:** crea un asiento cuadrado, revísalo en el *Libro Diario* y genera un reverso de prueba.
5. **Prueba sin conexión:** activa el modo avión, registra un movimiento (`pending`) y, al reconectar, verifica el respaldo.

## Rutina en cada sección

* **Cabecera:** perfil activo, estado de red (`online`/`offline`), contador `pending` y disparador de sincronización.
* **Plan de cuentas:** búsqueda, explicación de cada cuenta, activación por perfil y alta de cuentas nuevas.
* **Nuevo asiento:** fecha, referencia, descripción y líneas con *Debe* o *Haber*.
* **Libro Diario y Balance:** historial cronológico, reversos y sumas/saldos excluyendo asientos reversados.
