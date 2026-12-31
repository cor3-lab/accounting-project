# 4. Operación offline y sincronización

La aplicación está diseñada con enfoque **offline-first**: el dispositivo guarda siempre primero en local (**IndexedDB**) para que nunca pierdas un registro por mala señal o falta de internet.

## Cómo funciona la caché offline (Service Worker)

* **Precaché (`ASSETS`):** todo archivo listado dentro de `ASSETS` en `sw.js` debe existir exactamente con esa misma ruta y mayúsculas/minúsculas en el repositorio.
* **Versionado de caché (`CACHE_NAME`):** cuando modifiques archivos JavaScript, HTML o CSS, actualiza la versión de `CACHE_NAME` en `sw.js` para que los navegadores descarguen los cambios nuevos.
* **Verificación automática en CI:** cada *push* a la rama principal ejecuta `.github/workflows/deploy.yml`, que revisa la sintaxis de todos los `.js` (`node --check`) y verifica que los activos declarados existan antes de publicar en GitHub Pages.

## Estados de sincronización (`sync_status`)

* **`pending`:** el registro (asiento o cuenta creada/editada) está guardado en el dispositivo local, pero aún no ha sido confirmado por el destino remoto.
* **`synced`:** el destino remoto confirmó la recepción; solo en ese momento se actualiza el estado del registro y la marca `last_sync_at` en `meta`.

## Destinos de respaldo en Google

* **Google Drive (`drive.file`):** recomendado para respaldos JSON completos o incrementales por perfil.
* **Google Sheets (`spreadsheets`):** útil para revisión tabular, reportes externos o auditoría.

## Buenas prácticas operativas

* **Antes de probar cambios grandes:** usa un perfil de prueba y revisa cómo sube y baja el contador `pending`.
* **Evita ediciones simultáneas sin sincronizar:** si usas la app en teléfono y PC, confirma la fecha de última sincronización antes de hacer cambios masivos en el mismo perfil.
* **Al cambiar de dispositivo o reinstalar la PWA:** verifica que el respaldo se haya restaurado correctamente antes de registrar nuevos cierres.
