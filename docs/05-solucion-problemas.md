# Solución de problemas

Guía rápida para diagnosticar fallos frecuentes en el despliegue, la caché de la PWA o el arranque de la aplicación.

## 1. Fallos en `Verify structure and SW assets` (GitHub Actions)

* **Archivo faltante en `ASSETS`:** el paso comprueba que cada ruta listada en `sw.js` exista en el repositorio. Si falta un módulo (por ejemplo, `js/domain/workspaces.js` o `js/domain/transfers.js`), créalo en su ruta o retira la referencia de `ASSETS`.
* **Mayúsculas y minúsculas:** en Linux (runners de GitHub Actions y GitHub Pages) las rutas son sensibles a mayúsculas. Mantén `css/styles.css` en minúsculas y alinea `index.html`, `sw.js` y `deploy.yml`.
* **Carpeta duplicada:** verifica que no exista `js/js/` anidada por error al subir archivos.

## 2. Pantalla en negro o no carga al abrir la PWA

* **Error en cadena de `import`:** un fallo de sintaxis, ruta incorrecta o nombre de exportación distinto en `js/ui/app.js` o en los módulos de `domain/`/`db/` detiene el `<script type="module">` antes de pintar `#app`. Revisa el primer error en **Consola** y cualquier `404` en **Red**.
* **Caché antigua del Service Worker:** si el navegador conserva una versión previa, abre DevTools → **Aplicación / Almacenamiento** → desregistra el Service Worker, limpia **Cache Storage** y haz una recarga forzada.
* **Despliegue incompleto:** confirma en **Acciones** que la última ejecución posterior a tu *commit* haya completado todos los pasos, no solo una corrida anterior.

## 3. Problemas con IndexedDB o transferencias

* **Índices o almacenes ausentes:** si agregas un índice nuevo (como `transfer_group_id` en `entries`), incrementa `DB_VERSION` en `js/config.js` para que `onupgradeneeded` actualice la base.
* **Cuentas que no aparecen en Nuevo asiento:** confirma que estén activas en `account_activations` para el perfil seleccionado y que no haya duplicados de código en el catálogo base.

## 4. Sincronización estancada en `pending`

* Revisa que exista conectividad y que el transporte remoto haya devuelto confirmación antes de marcar `synced` o actualizar `last_sync_at` en `meta`.
* Si pruebas el flujo sin credenciales reales, valida primero `collectPendingChanges()` con un adaptador de prueba.
