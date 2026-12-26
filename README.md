# RUNARCHIVE

**Your running history. Your story.**

RUNARCHIVE es una aplicación web para importar recorridos GPS, calcular estadísticas y visualizar la trayectoria deportiva.

## Primera versión

- Importación múltiple de archivos GPX.
- Cálculo local de distancia, tiempo registrado y desnivel positivo estimado.
- Visualización conjunta de recorridos.
- Diseño adaptable a móviles y escritorio.
- No requiere cuenta ni envía los archivos GPS a un servidor.

## Ejecutar localmente

No necesita compilación ni dependencias:

1. Descarga o clona este repositorio.
2. Abre `index.html` en un navegador moderno.
3. Selecciona uno o varios archivos GPX.

Para desplegarlo en Cloudflare Pages, conecta el repositorio de GitHub y selecciona:
- Framework preset: **None**
- Build command: dejar vacío
- Build output directory: `/` (raíz del repositorio)

## Limitaciones de esta versión

Esta es una primera versión funcional de importación GPX. Todavía no implementa:
- OAuth ni sincronización con Strava.
- Importación FIT, TCX o KML.
- Mapa base geográfico (la vista actual es una representación de las trazas GPS).
- Renderizado y descarga MP4.
- Registro de usuarios ni almacenamiento en la nube.

Estas funciones requieren desarrollo adicional. La conexión con Strava debe cumplir las condiciones y revisión de su API oficial. No introduzcas secretos, claves privadas ni tokens en el código público.

## Privacidad

Los archivos GPX se leen en el navegador y no se suben a un servidor en esta versión.
