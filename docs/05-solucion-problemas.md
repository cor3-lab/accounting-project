# 5. Solución de problemas

Guía práctica para diagnosticar y resolver los fallos más comunes al usar la PWA o al subir cambios al repositorio.

## 1. Fallos en GitHub Actions (`deploy.yml`, `lint.yml`, `tests.yml`)

El paso **`Verify JS syntax and SW assets`** de `deploy.yml` ejecuta `node --check` sobre todos los archivos `.js` y comprueba que la lista `ASSETS` de `sw.js` exista:

* **`SyntaxError: Unexpected token` / `Unexpected identifier`:** suele ocurrir al editar desde el móvil cuando se pega un bloque encima de otro, queda texto Markdown (`###` o ```` ``` ````) dentro de un `.js`, o el archivo queda cortado.
  * *Solución:* abre el archivo afectado en GitHub, usa **Seleccionar todo → Borrar**, pega el archivo completo y limpio, y haz *commit*.
* **Archivo faltante en `ASSETS`:** cada ruta de `sw.js` debe existir exactamente en el repo (ej. `./js/ui/actionMenu.js`, `./js/domain/workspaces.js`, `./js/domain/transfers.js`). Si creaste o borraste un módulo, actualiza `ASSETS`.
* **Mayúsculas y minúsculas:** Linux (GitHub Actions y GitHub Pages) distingue entre `styles.css` y `Styles.css`. Mantén `css/styles.css` en minúsculas.
* **Carpeta duplicada:** verifica que no exista `js/js/` creada por error.
* **Fallo en `tests.yml`:** revisa el job en Actions para identificar la aserción fallida en `pruebas/domain/accounts.test.js` o `pruebas/domain/notes.test.js`.
* **Fallo en `lint.yml`:** corrige estilo/sintaxis señalado antes de reintentar el despliegue.

## 2. Problemas al editar cuentas con palabra clave

* **Mensaje: *"Configura EDIT_KEYWORD_SHA256 antes de guardar cambios"*:** la constante `EDIT_KEYWORD_SHA256` en `js/ui/chartView.js` todavía tiene un texto de marcador o no es un hash hexadecimal válido de 64 caracteres en minúsculas (`[0-9a-f]{64}`).
* **Mensaje: *"Palabra clave incorrecta. No se aplicaron cambios"*:** la palabra no coincide con el hash (revisa mayúsculas, minúsculas y espacios).
* **No deja cambiar `codigo`, `tipo` o `naturaleza`:** comportamiento esperado si la cuenta **ya tiene asientos** en `entries`. El `codigo` se bloquea para proteger el historial; `tipo` y `naturaleza` solo se desbloquean marcando **Forzar reclasificación contable** (uso excepcional con criterio de auditoría).

## 3. Pantalla en negro o cambios que no se ven en la PWA

* **Error en cadena de `import`:** un error de sintaxis o un nombre de exportación distinto detiene la app antes de renderizar. Revisa **Consola** y **Red** (404) en DevTools.
* **Caché antigua del Service Worker:**
  1. Abre DevTools → **Aplicación / Almacenamiento**.
  2. Desregistra el Service Worker y borra **Cache Storage**.
  3. Haz recarga forzada (o cierra todas las pestañas de la PWA y ábrela de nuevo).
  * *Causa raíz habitual:* olvidar incrementar `CACHE_NAME` en `sw.js` al cambiar `.js/.css/.html`.
* **App colgada al abrir IndexedDB (`onblocked`):** suele haber otra pestaña o instancia de la PWA con una versión anterior de la BD. Cierra todas las pestañas/instancias y reabre.
* **Despliegue no finalizado:** confirma en GitHub → **Actions** que la verificación y `pages build and deployment` estén en verde **después** de tu último *commit*.

## 4. Problemas con IndexedDB o sincronización estancada

* **Almacenes o índices ausentes tras actualizar:** si modificaste el esquema (p. ej. `transfer_group_id` en `entries` o `severidad_auditoria` en `accounting_notes`), incrementa `DB_VERSION` en `js/config.js` para ejecutar `onupgradeneeded`. Si además cambiaste archivos de UI/JS, incrementa también `CACHE_NAME` en `sw.js`.
* **Una cuenta no aparece en Nuevo asiento:** confirma que esté **Activa** en el perfil seleccionado y **sin códigos duplicados**.
* **Registros estancados en `pending`:** verifica conexión, permisos de Google (`drive.file` / `spreadsheets`) y que `googleSync.js` haya recibido confirmación remota antes de esperar `synced` y la actualización de `last_sync_at` en `meta`.

## 5. Bloqueos contables y de auditoría esperados

* **No se puede eliminar un asiento:** los movimientos no se borran físicamente; usa **Reversar** desde el menú `⋮` del Libro Diario (queda trazado con `reversal_of` / `reversed_by`).
* **Una nota no aparece en la columna “Nota” de reportes/EEFF:** solo se muestran notas `REVELACION_EEFF` en estado `APROBADA_CIERRE`; las de `AUDITORIA_INTERNA` se excluyen deliberadamente.
* **No permite cerrar el periodo (`canClosePeriod`):** revisa notas `ABIERTA` o `PENDIENTE_AJUSTE` con severidad `ALTO`/`CRITICO` y confirma si se requiere `supervisorOverride`.
* **Un registro `pending` no debe darse por respaldado:** hasta que pase a `synced` solo existe en IndexedDB local; respalda/exporta antes de cambiar de dispositivo o limpiar el navegador.
