import {
  fetchIssPosition,
  fetchRecentEarthquakes,
  fetchSpaceWeatherKp,
  fetchWeatherAt
} from './liveApis.js';
import { EarthScene } from './earthScene.js';

const canvas = document.getElementById('earth-canvas');
const statQuakes = document.getElementById('stat-quakes');
const statIssSpeed = document.getElementById('stat-iss-speed');
const statIssAlt = document.getElementById('stat-iss-alt');
const statKp = document.getElementById('stat-kp');
const statUtc = document.getElementById('stat-utc');

const issVis = document.getElementById('iss-vis');
const issCoords = document.getElementById('iss-coords');
const btnFollowIss = document.getElementById('btn-follow-iss');
const quakeListEl = document.getElementById('quake-list');

const inspectorCard = document.getElementById('inspector-card');
const inspBadge = document.getElementById('insp-badge');
const inspTitle = document.getElementById('insp-title');
const inspSub = document.getElementById('insp-sub');
const inspBody = document.getElementById('insp-body');
const btnCloseInsp = document.getElementById('btn-close-insp');

const btnLayerQuakes = document.getElementById('btn-layer-quakes');
const btnLayerIss = document.getElementById('btn-layer-iss');
const btnLayerAurora = document.getElementById('btn-layer-aurora');

const solarSlider = document.getElementById('solar-slider');
const solarLabel = document.getElementById('solar-label');
const btnSolarPlay = document.getElementById('btn-solar-play');
const btnSolarLive = document.getElementById('btn-solar-live');
const statusMsg = document.getElementById('status-msg');

let latestIss = null;
let solarPlaying = false;
let simUtcHour = null;

function createStatCell(label, value) {
  const box = document.createElement('div');
  box.className = 'insp-stat';
  const s = document.createElement('span');
  s.textContent = label;
  const st = document.createElement('strong');
  st.textContent = value;
  box.append(s, st);
  return box;
}

function showQuakeInspector(quake) {
  inspBadge.textContent = `SISMO M${quake.mag.toFixed(1)}`;
  inspTitle.textContent = quake.place;
  inspSub.textContent = `${quake.lat.toFixed(2)}°, ${quake.lon.toFixed(2)}°`;

  const timeStr = new Date(quake.time).toLocaleString();
  inspBody.replaceChildren(
    createStatCell('Magnitud', `M ${quake.mag.toFixed(1)}`),
    createStatCell('Profundidad', `${quake.depthKm.toFixed(1)} km`),
    createStatCell('Hora Local', timeStr),
    createStatCell('Fuente', 'USGS Live')
  );
  inspectorCard.classList.remove('hidden');
}

async function handleGlobeWeatherClick(lat, lon) {
  inspBadge.textContent = 'CLIMA EN VIVO';
  inspTitle.textContent = 'Consultando atmósfera...';
  inspSub.textContent = `Lat ${lat.toFixed(2)}° · Lon ${lon.toFixed(2)}°`;
  inspBody.replaceChildren();
  inspectorCard.classList.remove('hidden');

  try {
    const w = await fetchWeatherAt(lat, lon);
    inspTitle.textContent = w.condition;
    inspBody.replaceChildren(
      createStatCell('Temperatura', `${w.tempC} °C`),
      createStatCell('Viento', `${w.windKmh} km/h`),
      createStatCell('Luz Solar', w.isDay ? 'De Día' : 'De Noche'),
      createStatCell('Fuente', 'Open-Meteo')
    );
  } catch (err) {
    inspTitle.textContent = 'Error consultando clima';
    statusMsg.textContent = `⚠ ${err.message}`;
  }
}

const earth = new EarthScene(canvas, {
  onSelectQuake: (q) => {
    earth.flyToLatLon(q.lat, q.lon, 11.5);
    showQuakeInspector(q);
  },
  onClickGlobe: handleGlobeWeatherClick
});

async function refreshIss() {
  try {
    const iss = await fetchIssPosition();
    latestIss = iss;
    earth.updateIss(iss.lat, iss.lon);
    statIssSpeed.textContent = `${Math.round(iss.velocityKmh).toLocaleString()} km/h`;
    statIssAlt.textContent = `${iss.altitudeKm.toFixed(1)} km`;
    issCoords.textContent = `Lat ${iss.lat.toFixed(2)}° · Lon ${iss.lon.toFixed(2)}°`;
    issVis.textContent = iss.visibility === 'daylight' ? 'SOL' : 'SOMBRA';
  } catch {
    issCoords.textContent = 'Reconectando telemetría ISS...';
  }
}

async function refreshEarthquakes() {
  try {
    const quakes = await fetchRecentEarthquakes();
    statQuakes.textContent = String(quakes.length);
    earth.setEarthquakes(quakes);

    const items = quakes.slice(0, 15).map((q) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quake-item';

      const top = document.createElement('div');
      top.className = 'q-top';
      const title = document.createElement('span');
      title.textContent = q.place;
      const mag = document.createElement('span');
      mag.className = 'q-mag';
      mag.textContent = `M${q.mag.toFixed(1)}`;
      top.append(title, mag);

      const meta = document.createElement('span');
      meta.className = 'mono-sub';
      meta.textContent = `${new Date(q.time).toLocaleTimeString()} · ${q.depthKm.toFixed(0)} km prof.`;

      btn.append(top, meta);
      btn.addEventListener('click', () => {
        earth.flyToLatLon(q.lat, q.lon, 11.0);
        showQuakeInspector(q);
      });
      return btn;
    });

    quakeListEl.replaceChildren(...items);
  } catch (err) {
    statusMsg.textContent = `⚠ No se pudieron cargar sismos USGS: ${err.message}`;
  }
}

async function refreshSpaceWeather() {
  try {
    const sw = await fetchSpaceWeatherKp();
    statKp.textContent = `Kp ${sw.kp.toFixed(1)} · ${sw.status}`;
    earth.setKpIndex(sw.kp);
  } catch {
    statKp.textContent = 'Kp —';
  }
}

function formatHourLabel(hourFloat) {
  const h = Math.floor(hourFloat) % 24;
  const m = Math.floor((hourFloat % 1) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} UTC`;
}

// Capas
function bindLayerToggle(btn, layerName) {
  let active = true;
  btn.addEventListener('click', () => {
    active = !active;
    btn.classList.toggle('active', active);
    earth.setLayerVisible(layerName, active);
  });
}

bindLayerToggle(btnLayerQuakes, 'quakes');
bindLayerToggle(btnLayerIss, 'iss');
bindLayerToggle(btnLayerAurora, 'aurora');

// Control Solar 24h
solarSlider.addEventListener('input', (e) => {
  solarPlaying = false;
  btnSolarPlay.classList.remove('active');
  simUtcHour = Number(e.target.value);
  earth.setSolarHour(simUtcHour);
  solarLabel.textContent = formatHourLabel(simUtcHour);
});

btnSolarPlay.addEventListener('click', () => {
  solarPlaying = !solarPlaying;
  btnSolarPlay.classList.toggle('active', solarPlaying);
  if (solarPlaying && simUtcHour === null) {
    const now = new Date();
    simUtcHour = now.getUTCHours() + now.getUTCMinutes() / 60;
  }
});

btnSolarLive.addEventListener('click', () => {
  solarPlaying = false;
  simUtcHour = null;
  btnSolarPlay.classList.remove('active');
  earth.setSolarHour(null);
  solarLabel.textContent = 'En vivo';
});

btnFollowIss.addEventListener('click', () => {
  if (latestIss) earth.flyToLatLon(latestIss.lat, latestIss.lon, 10.5);
});

btnCloseInsp.addEventListener('click', () => inspectorCard.classList.add('hidden'));
window.addEventListener('resize', () => earth.resize());

function updateUtcClock() {
  const now = new Date();
  statUtc.textContent = now.toISOString().slice(11, 19);
  if (simUtcHour === null) {
    solarSlider.value = String((now.getUTCHours() + now.getUTCMinutes() / 60).toFixed(1));
  }
}

refreshIss();
refreshEarthquakes();
refreshSpaceWeather();
updateUtcClock();

setInterval(refreshIss, 5000);
setInterval(refreshEarthquakes, 120000);
setInterval(refreshSpaceWeather, 120000);
setInterval(updateUtcClock, 1000);

let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (solarPlaying) {
    simUtcHour = ((simUtcHour ?? 0) + dt * 2.2) % 24;
    earth.setSolarHour(simUtcHour);
    solarSlider.value = simUtcHour.toFixed(1);
    solarLabel.textContent = formatHourLabel(simUtcHour);
  }

  earth.render(now / 1000);
}

requestAnimationFrame(animate);