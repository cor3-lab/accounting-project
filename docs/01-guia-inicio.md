# 1. Guía de inicio rápido

Esta es una **aplicación web progresiva (PWA)** de contabilidad en partida doble. Funciona directamente en el navegador de tu PC o teléfono, puede instalarse como una app y guarda todo localmente en **IndexedDB**, por lo que puedes registrar movimientos incluso sin internet.

## Conceptos básicos (sin tecnicismos)

* **Perfil (Workspace):** es un libro contable independiente. Por ejemplo, **Personal** y **Negocio** (o cualquier perfil adicional que crees). Lo que registras en un perfil nunca se mezcla con el otro.
* **Plan de cuentas:** es la lista ordenada de categorías donde clasificas tu dinero (Caja, Bancos, Ventas, Gastos, etc.). Cada cuenta tiene un **código**, **nombre**, **tipo**, **naturaleza** y una **explicación** de cuándo usarla.
* **Asiento contable:** es el registro de una operación (una venta, un pago, un traspaso). Siempre tiene al menos dos líneas: una en el **Debe** y otra en el **Haber** que deben sumar exactamente lo mismo.
* **Offline-first (`pending`):** cada movimiento o cambio se guarda primero en tu dispositivo y queda marcado como `pending` (pendiente de respaldo) hasta que se sincronice.

## Tu primer recorrido (10 minutos)

1. **Selecciona el perfil activo:** en la cabecera, cambia entre **Personal** o **Negocio** (o crea un perfil adicional).
2. **Explora el Plan de cuentas:** entra en la sección *Plan de cuentas*, usa el buscador por código, nombre o explicación, y filtra con **Solo activas** si quieres ver únicamente las cuentas en uso.
3. **Crea una cuenta nueva (opcional):** pulsa **+ Nueva cuenta**. Si eliges una *Cuenta padre*, la app te sugerirá automáticamente el siguiente código disponible y el tipo/naturaleza correspondiente.
4. **Prueba el cuadre contable:** ve a *Nuevo asiento* e intenta guardar un movimiento donde *Debe ≠ Haber*. La app bloqueará el guardado para proteger tu contabilidad.
5. **Registra un asiento y revérsalo:** crea un asiento cuadrado (*Debe = Haber*), míralo en el *Libro Diario* y prueba generar un **reverso** (en lugar de borrarlo).
6. **Prueba la edición protegida:** en *Plan de cuentas*, pulsa **Editar** en una cuenta, prueba primero una palabra incorrecta (verás que la rechaza) y luego usa la palabra clave autorizada para guardar un cambio en nombre o explicación.
7. **Prueba sin conexión:** activa el modo avión, registra un movimiento (quedará como `pending`) y, al reconectar, verifica el estado de sincronización.

## Qué encontrarás en cada pantalla

* **Cabecera:** muestra el perfil activo, estado de conexión (`online` / `offline`), contador `pending` y botón de sincronización.
* **Plan de cuentas:** buscador, explicación de uso de cada cuenta, estado (`Activa` / `Inactiva`), estado de sincronización (`pending` / `synced`), botón **+ Nueva cuenta**, botón **Editar** (protegido por palabra clave) y botón **Activar / Desactivar**.
* **Nuevo asiento:** campos para fecha, referencia, descripción y líneas de *Debe* y *Haber*.
* **Libro Diario y Balance:** historial cronológico, opción de reverso y resumen de sumas y saldos excluyendo los asientos reversados.
