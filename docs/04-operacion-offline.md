# Operación offline y sincronización

La aplicación prioriza el trabajo local para no perder registros ante cortes de red o latencia.

## Ciclo de vida del Service Worker

* **Precaché (`ASSETS`):** todo archivo listado en `ASSETS` dentro de `sw.js` debe existir en el repositorio con la ruta exacta.
* **Versionado:** al modificar archivos estáticos o módulos, actualiza la versión de caché (`CACHE_NAME`) para evitar que clientes antiguos sirvan scripts desfasados.
* **Verificación en CI:** el flujo de GitHub Actions comprueba estructura y activos antes de empaquetar el artefacto de despliegue.

## Estados de sincronización

* `pending` — El registro existe en IndexedDB local y aún no ha sido confirmado en el destino remoto.
* `synced` — El destino remoto confirmó la recepción; solo entonces se actualiza el estado y `last_sync_at` en `meta`.

## Destinos de respaldo en Google

* **Google Drive (`drive.file`):** ideal para snapshots JSON completos o incrementales por perfil.
* **Google Sheets (`spreadsheets`):** útil para revisión tabular o auditoría externa.

## Buenas prácticas operativas

* Al iniciar o probar cambios de esquema, usa primero un perfil de prueba y valida el contador `pending`.
* Evita ediciones simultáneas en varios dispositivos sin comprobar la última fecha de sincronización.
* Si cambias de equipo o reinstalas la PWA, confirma la restauración antes de registrar nuevos cierres.
