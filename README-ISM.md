# ISM Portal de Ventas

Este checkout sigue la rama `codex/ism-digitacion-mvp` de Scope. El portal nuevo (Firebase + Vercel) vive en `public/digitacion/portal.html` y `public/digitacion/portal.mjs`. La aplicación Scope anterior se conserva sin cambios.

## Trabajar desde la Mac

- `npm run ism:dev` abre la versión de desarrollo en http://localhost:4177 (servidor local, solo archivos del portal nuevo).
- `npm run ism:test` comprueba sintaxis e integración del clasificador de digitación.
- `npm run ism:build` prepara `.ism-dist`, que contiene los archivos públicos permitidos y la vinculación con el proyecto Vercel existente.
- `npm run ism:deploy` publica **en producción**, únicamente cuando se ejecuta expresamente. Usa Vercel CLI autenticada en la cuenta de Juan y el proyecto ism-portal-ventas. No despliega todo Scope ni los datos privados.

Producción: https://ism-portal-ventas.vercel.app/

El acceso a datos reales exige inicio de sesión de Google con la cuenta ISM autorizada y las reglas de Firebase. Si Google rechaza localhost como dominio no autorizado, usar la versión publicada o un entorno de prueba autorizado; no desactivar reglas. No guardar credenciales ni archivos de clientes en Git. Los cambios de reglas y del importador requieren sus pruebas y despliegue separados. No se incluyen manifiestos privados en el build.
