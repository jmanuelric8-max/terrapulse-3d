/**
 * TerraPulse 3D — Clientes de APIs científicas en tiempo real (sin API Keys)
 */

export async function fetchIssPosition() {
  const res = await fetch('https://api.wheretheiss.at/v1/satellites/25544', {
    signal: AbortSignal.timeout(5000)
  });
  if (!res.ok) throw new Error(`ISS HTTP ${res.status}`);
  const d = await res.json();
  return {
    lat: d.latitude,
    lon: d.longitude,
    altitudeKm: d.altitude,
    velocityKmh: d.velocity,
    visibility: d.visibility
  };
}

export async function fetchRecentEarthquakes() {
  const url =
    'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&limit=60&minmagnitude=2.5&orderby=time';
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`USGS HTTP ${res.status}`);
  const geo = await res.json();

  return (geo.features || []).map((f) => {
    const [lon, lat, depthKm] = f.geometry.coordinates;
    return {
      id: f.id,
      mag: f.properties.mag ?? 0,
      place: f.properties.place || 'Zona sísmica',
      time: f.properties.time,
      lat,
      lon,
      depthKm: depthKm ?? 0
    };
  });
}

export async function fetchSpaceWeatherKp() {
  const url = 'https://services.swpc.noaa.gov/json/planetary_k_index_1m.json';
  const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`NOAA HTTP ${res.status}`);
  const list = await res.json();
  const last = Array.isArray(list) && list.length ? list[list.length - 1] : null;
  const kp = Number(last?.estimated_kp ?? last?.kp_index ?? 1.5);
  const status =
    kp >= 5 ? 'Tormenta Solar' : kp >= 3.5 ? 'Actividad Alta' : 'Calma Solar';
  return { kp: Number.isFinite(kp) ? kp : 1.5, status };
}

const WEATHER_CODES = {
  0: 'Cielo despejado',
  1: 'Mayormente despejado',
  2: 'Parcialmente nublado',
  3: 'Nublado',
  45: 'Niebla',
  51: 'Llovizna ligera',
  61: 'Lluvia ligera',
  63: 'Lluvia moderada',
  65: 'Lluvia fuerte',
  80: 'Chubascos',
  95: 'Tormenta eléctrica'
};

export async function fetchWeatherAt(lat, lon) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}` +
    '&current=temperature_2m,wind_speed_10m,weather_code,is_day';
  const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`Clima HTTP ${res.status}`);
  const json = await res.json();
  const c = json.current || {};
  return {
    tempC: c.temperature_2m,
    windKmh: c.wind_speed_10m,
    isDay: Boolean(c.is_day),
    condition: WEATHER_CODES[c.weather_code] || 'Condición variable'
  };
}