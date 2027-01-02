# 4. Operación offline y sincronización

La aplicación sigue el enfoque **offline-first**: cada operación se guarda primero en el almacenamiento local (**IndexedDB**) para que nunca pierdas un registro por mala señal o falta de internet.

## Cómo funciona la caché offline (Service Worker)

* **Precaché (`ASSETS`):** todo archivo listado en `ASSETS` dentro de `sw.js` debe existir exactamente con esa ruta y combinación de mayúsculas/minúsculas en el repositorio (Linux/GitHub Pages distingue mayúsculas de minúsculas).
* **Actualización de versión (`CACHE_NAME`):** al modificar archivos `.js`, `.css` o `.html`, incrementa la versión de `CACHE_NAME` en `sw.js` para forzar la renovación de caché en los navegadores.
* **Verificación automática en CI:** cada *push* a la rama principal ejecuta `.github/workflows/deploy.yml`, que revisa la sintaxis de todos los `.js` (`node --check`) y verifica que todos los activos declarados en `sw.js` existan antes de publicar en GitHub Pages.

## Estados de sincronización (`sync_status`)

* **`pending`:** el registro (asiento, cuenta creada/editada o nota contable) está guardado localmente en tu dispositivo, pero aún no ha sido confirmado por el destino remoto.
* **`synced`:** el destino remoto confirmó la recepción; solo en ese momento se actualiza el estado del registro y la marca `last_sync_at` en `meta`.

## Destinos de respaldo en Google

* **Google Drive (`drive.file`):** recomendado para respaldos JSON completos o incrementales por perfil.
* **Google Sheets (`spreadsheets`):** ideal para revisión tabular, reportes externos o auditoría.

## Buenas prácticas operativas

* **Usa un perfil de prueba antes de cambios masivos:** prueba en un perfil de prueba y revisa cómo sube y baja el contador `pending` antes de tocar tu contabilidad real.
* **Evita ediciones simultáneas sin sincronizar:** si usas la app en teléfono y PC, confirma la última fecha de sincronización antes de registrar muchos cambios en el mismo perfil.
* **Respalda antes de cambiar de dispositivo, reinstalar la PWA o limpiar el navegador:** verifica que el respaldo se haya restaurado correctamente antes de registrar nuevos cierres, ya que IndexedDB vive en el almacenamiento local de tu dispositivo.
