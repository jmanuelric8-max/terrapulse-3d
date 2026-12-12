# TerraPulse 3D — Monitor Planetario en Tiempo Real

**TerraPulse 3D** es una sala de observación terrestre en 3D que muestra lo que está ocurriendo en nuestro planeta **en este preciso segundo**: iluminación solar real Día/Noche, terremotos en vivo, órbita en tiempo real de la Estación Espacial Internacional (ISS), actividad solar/auroras y clima instantáneo al hacer clic en cualquier parte del mundo.

**Demo en vivo:** [https://jmanuelric8-max.github.io/terrapulse-3d/](https://jmanuelric8-max.github.io/terrapulse-3d/)

## ¿Para qué sirve este proyecto?

La información ambiental, sísmica y espacial suele vivir en tablas aburridas y sitios técnicos separados. **TerraPulse 3D** unifica esos datos científicos sobre un globo terráqueo interactivo para que cualquier persona pueda:
- **Ver el día y la noche reales:** observar qué continentes están iluminados por el Sol ahora mismo y cómo se encienden las luces nocturnas de las ciudades (incluyendo un deslizador para simular un ciclo completo de 24 horas).
- **Monitorear sismos reales hoy:** localizar al instante dónde tembló en el planeta (`USGS`), volar hacia la zona y revisar magnitud y profundidad.
- **Seguir la Estación Espacial ISS:** ver su trayectoria orbital sobre la Tierra a ~27,600 km/h.
- **Consultar clima y clima solar al instante:** tocar cualquier país u océano para ver temperatura y viento en vivo (`Open-Meteo`) junto con el índice geomagnético `Kp` de auroras (`NOAA SWPC`).

## Aspectos Técnicos Destacados

- **Shader GLSL Día/Noche + Atmósfera (`js/earthScene.js`):** Calcula el vector solar subsolar según la hora UTC y el día del año, mezclando texturas diurnas, luces nocturnas de ciudades y dispersión atmosférica Fresnel.
- **4 APIs Científicas en Vivo (`js/liveApis.js`):** Sin API Keys; consume `USGS GeoJSON`, `WhereTheISS`, `NOAA SWPC Kp` y `Open-Meteo`.
- **Matemática Esférica & Raycasting 3D:** Conversión bidireccional exacta `(lat, lon) ↔ (x, y, z)` para posicionar eventos y detectar clics sobre el globo.

## Estructura del Proyecto

```text
terrapulse-3d/
├── index.html
├── README.md
├── css/
│   └── styles.css
└── js/
    ├── liveApis.js
    ├── earthScene.js
    └── app.js