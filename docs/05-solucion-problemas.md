# 5. Solución de problemas

Guía práctica para diagnosticar y resolver los fallos más comunes al usar la PWA o al subir cambios al repositorio.

## 1. Fallos en GitHub Actions (`Verify JS syntax and SW assets`)

El paso de verificación ejecuta `node --check` sobre todos los archivos `.js` y comprueba la lista `ASSETS` de `sw.js`:

* **`SyntaxError: Unexpected token` / `Unexpected identifier`:** suele ocurrir al editar archivos desde el móvil cuando se pega un bloque encima de otro, queda texto Markdown (`###` o ```` ``` ````) dentro de un `.js`, o el archivo queda cortado al final.
  * *Solución:* abre el archivo afectado en GitHub, usa **Seleccionar todo → Borrar**, pega el archivo completo y limpio, y haz *commit*.
* **Archivo faltante en `ASSETS`:** cada ruta listada en `sw.js` debe existir exactamente en el repositorio. Si creaste o borraste un módulo (ej. `workspaces.js`, `transfers.js`), actualiza `ASSETS`.
* **Mayúsculas y minúsculas:** Linux (GitHub Actions y GitHub Pages) distingue entre `styles.css` y `Styles.css`. Mantén `css/styles.css` en minúsculas.
* **Carpeta duplicada:** verifica que no exista una carpeta anidada `js/js/` creada por error al subir archivos.

## 2. Problemas al editar cuentas con palabra clave

* **Mensaje: *"Configura EDIT_KEYWORD_SHA256 antes de guardar cambios"*:** la constante `EDIT_KEYWORD_SHA256` en `js/ui/chartView.js` todavía tiene un texto de marcador o no es un hash hexadecimal válido de 64 caracteres.
* **Mensaje: *"Palabra clave incorrecta. No se aplicaron cambios"*:** la palabra ingresada no coincide con el hash configurado (revisa mayúsculas, minúsculas y espacios).
* **No deja cambiar el `codigo` ni `tipo`/`naturaleza`:** es un comportamiento esperado cuando la cuenta **ya tiene asientos registrados**. El `codigo` se bloquea para proteger el historial; `tipo` y `naturaleza` solo se desbloquean marcando **Forzar reclasificación contable**.

## 3. Pantalla en negro o cambios que no se ven en la PWA

* **Error en cadena de `import`:** si un archivo tiene error de sintaxis o un nombre de exportación distinto, el navegador detiene la app antes de dibujarla. Revisa la pestaña **Consola** y cualquier error `404` en **Red** en DevTools.
* **Caché antigua del Service Worker:** si ya subiste los cambios pero sigues viendo la versión anterior:
  1. Abre DevTools → **Aplicación / Almacenamiento**.
  2. Desregistra el Service Worker y borra **Cache Storage**.
  3. Haz una recarga forzada del navegador (o cierra todas las pestañas de la PWA y ábrela de nuevo).
* **Despliegue no finalizado:** confirma en GitHub → **Actions** que tanto el workflow de verificación como `pages build and deployment` hayan terminado en verde **después** de tu último *commit*.

## 4. Problemas con IndexedDB o sincronización estancada

* **Índices o almacenes ausentes:** si modificaste el esquema (como `transfer_group_id` en `entries`), incrementa `DB_VERSION` en `js/config.js` para ejecutar `onupgradeneeded`.
* **Cuentas que no aparecen en Nuevo asiento:** confirma que estén **Activas** para el perfil seleccionado y sin códigos duplicados.
* **Registros estancados en `pending`:** verifica tu conexión a internet y que el adaptador remoto haya devuelto confirmación antes de esperar el cambio a `synced`.
