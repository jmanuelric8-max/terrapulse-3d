import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const EARTH_RADIUS = 5.0;

export function latLonToVec3(lat, lon, radius = EARTH_RADIUS) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

export function vec3ToLatLon(vec) {
  const n = vec.clone().normalize();
  const lat = 90 - Math.acos(Math.max(-1, Math.min(1, n.y))) * (180 / Math.PI);
  let theta = Math.atan2(n.z, -n.x);
  if (theta < 0) theta += Math.PI * 2;
  const lon = theta * (180 / Math.PI) - 180;
  return { lat, lon };
}

export function computeSunDirectionFromUtcHour(utcHourOverride = null) {
  const now = new Date();
  const utcHours =
    utcHourOverride !== null
      ? utcHourOverride
      : now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;

  const sunLon = (12 - utcHours) * 15;
  const startOfYear = new Date(Date.UTC(now.getUTCFullYear(), 0, 0));
  const dayOfYear = Math.floor((now - startOfYear) / 86400000);
  const sunLat = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));

  return latLonToVec3(sunLat, sunLon, 1.0).normalize();
}

const EARTH_VERTEX = `
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const EARTH_FRAGMENT = `
uniform sampler2D uDayTex;
uniform sampler2D uNightTex;
uniform vec3 uSunDir;
uniform vec3 uCamPos;

varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(uCamPos - vWorldPos);

  vec3 dayCol = texture2D(uDayTex, vUv).rgb;
  vec3 nightCol = texture2D(uNightTex, vUv).rgb * 1.55;

  float sunDot = dot(N, L);
  float dayMix = smoothstep(-0.14, 0.14, sunDot);
  float diffuse = max(0.32, sunDot * 0.9 + 0.28);
  vec3 litDay = dayCol * diffuse;

  vec3 finalCol = mix(nightCol, litDay, dayMix);

  // Atmósfera azul por efecto Fresnel en los bordes del planeta
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 atmoColor = mix(vec3(0.08, 0.25, 0.55), vec3(0.28, 0.68, 1.0), dayMix);
  finalCol += atmoColor * fresnel * 0.72;

  gl_FragColor = vec4(finalCol, 1.0);
}
`;

export class EarthScene {
  constructor(canvas, { onSelectQuake, onClickGlobe }) {
    this.canvas = canvas;
    this.onSelectQuake = onSelectQuake;
    this.onClickGlobe = onClickGlobe;

    this.quakeMarkers = [];
    this.issTrailPoints = [];
    this.flyTarget = null;
    this.utcHourOverride = null;
    this.kpValue = 2.0;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#010308');

    this.camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.1,
      300
    );
    this.camera.position.copy(latLonToVec3(-10, -76, 15.5));

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 6.8;
    this.controls.maxDistance = 32;
    this.controls.addEventListener('start', () => { this.flyTarget = null; });

    this.layers = {
      quakes: new THREE.Group(),
      iss: new THREE.Group(),
      aurora: new THREE.Group()
    };
    this.scene.add(this.layers.quakes, this.layers.iss, this.layers.aurora);

    this.#buildStarfield();
    this.#buildEarthGlobe();
    this.#buildIssObject();
    this.#buildAuroras();
    this.#buildClickPin();
    this.#setupRaycasting();
  }

  #buildStarfield() {
    const count = 2200;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 70 + Math.random() * 120;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.scene.add(
      new THREE.Points(
        geo,
        new THREE.PointsMaterial({ color: '#cbd5e1', size: 0.35, transparent: true, opacity: 0.75 })
      )
    );
  }

  #makeGridFallbackTexture(isNight) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = isNight ? '#050b18' : '#10355e';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = isNight ? 'rgba(56, 189, 248, 0.14)' : 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let y = 0; y <= 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
    return new THREE.CanvasTexture(c);
  }

  #buildEarthGlobe() {
    this.earthUniforms = {
      uDayTex: { value: this.#makeGridFallbackTexture(false) },
      uNightTex: { value: this.#makeGridFallbackTexture(true) },
      uSunDir: { value: computeSunDirectionFromUtcHour(null) },
      uCamPos: { value: this.camera.position.clone() }
    };

    const earthMat = new THREE.ShaderMaterial({
      vertexShader: EARTH_VERTEX,
      fragmentShader: EARTH_FRAGMENT,
      uniforms: this.earthUniforms
    });

    this.earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(EARTH_RADIUS, 64, 64),
      earthMat
    );
    this.scene.add(this.earthMesh);

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-day.jpg',
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        this.earthUniforms.uDayTex.value = tex;
      }
    );
    loader.load(
      'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-night.jpg',
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        this.earthUniforms.uNightTex.value = tex;
      }
    );
  }

  #buildIssObject() {
    this.issObj = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.04, 0.14),
      new THREE.MeshBasicMaterial({ color: '#facc15' })
    );
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.22, 0.27, 32),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide })
    );
    this.issObj.add(core, panel, halo);
    this.issObj.visible = false;
    this.layers.iss.add(this.issObj);

    this.issTrailGeo = new THREE.BufferGeometry();
    this.issTrailLine = new THREE.Line(
      this.issTrailGeo,
      new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.65 })
    );
    this.layers.iss.add(this.issTrailLine);
  }

  #buildAuroras() {
    const polarLatRad = (68 * Math.PI) / 180;
    const ringR = (EARTH_RADIUS + 0.08) * Math.cos(polarLatRad);
    const poleY = (EARTH_RADIUS + 0.08) * Math.sin(polarLatRad);

    this.auroraRings = [1, -1].map((sign) => {
      const geo = new THREE.CylinderGeometry(ringR * 0.92, ringR * 1.12, 0.45, 64, 1, true);
      const mat = new THREE.MeshBasicMaterial({
        color: '#10b981',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.35,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = sign * poleY;
      if (sign < 0) mesh.rotation.x = Math.PI;
      this.layers.aurora.add(mesh);
      return mesh;
    });
  }

  #buildClickPin() {
    this.clickPin = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 16, 16),
      new THREE.MeshBasicMaterial({ color: '#10b981' })
    );
    this.clickPin.visible = false;
    this.scene.add(this.clickPin);
  }

  #setupRaycasting() {
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let downXY = { x: 0, y: 0 };

    this.canvas.addEventListener('pointerdown', (e) => {
      downXY = { x: e.clientX, y: e.clientY };
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (e.button !== 0) return;
      if (Math.hypot(e.clientX - downXY.x, e.clientY - downXY.y) > 6) return;

      ndc.x = (e.clientX / window.innerWidth) * 2 - 1;
      ndc.y = -(e.clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(ndc, this.camera);

      if (this.layers.quakes.visible) {
        const hitMeshes = this.quakeMarkers.map((m) => m.hitMesh);
        const qHits = raycaster.intersectObjects(hitMeshes, false);
        if (qHits.length > 0) {
          this.onSelectQuake(qHits[0].object.userData.quake);
          return;
        }
      }

      const eHits = raycaster.intersectObject(this.earthMesh, false);
      if (eHits.length > 0) {
        const pt = eHits[0].point;
        this.clickPin.position.copy(pt.clone().multiplyScalar(1.01));
        this.clickPin.visible = true;
        const { lat, lon } = vec3ToLatLon(pt);
        this.onClickGlobe(lat, lon);
      }
    });
  }

  setKpIndex(kp) {
    this.kpValue = kp;
  }

  setSolarHour(hourOrNull) {
    this.utcHourOverride = hourOrNull;
  }

  setLayerVisible(name, visible) {
    if (this.layers[name]) this.layers[name].visible = visible;
  }

  updateIss(lat, lon) {
    const altPos = latLonToVec3(lat, lon, EARTH_RADIUS + 0.42);
    this.issObj.position.copy(altPos);
    this.issObj.lookAt(0, 0, 0);
    this.issObj.visible = true;

    this.issTrailPoints.push(altPos.clone());
    if (this.issTrailPoints.length > 80) this.issTrailPoints.shift();
    this.issTrailGeo.setFromPoints(this.issTrailPoints);
  }

  setEarthquakes(quakes) {
    for (const m of this.quakeMarkers) {
      this.layers.quakes.remove(m.group);
      m.ring.geometry.dispose();
      m.ring.material.dispose();
      m.hitMesh.geometry.dispose();
      m.hitMesh.material.dispose();
    }
    this.quakeMarkers = [];

    for (const q of quakes) {
      const pos = latLonToVec3(q.lat, q.lon, EARTH_RADIUS + 0.03);
      const group = new THREE.Group();
      group.position.copy(pos);
      group.lookAt(pos.clone().multiplyScalar(2));

      const color = q.mag >= 5.5 ? '#f43f5e' : q.mag >= 4.5 ? '#fb923c' : '#facc15';
      const baseScale = 0.07 + Math.max(0, q.mag - 2.0) * 0.045;

      const hitMesh = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(0.12, baseScale), 12, 12),
        new THREE.MeshBasicMaterial({ color })
      );
      hitMesh.userData.quake = q;

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(baseScale * 1.1, baseScale * 1.45, 24),
        new THREE.MeshBasicMaterial({
          color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85
        })
      );

      group.add(hitMesh, ring);
      this.layers.quakes.add(group);
      this.quakeMarkers.push({ group, ring, hitMesh, phase: Math.random() * 10 });
    }
  }

  flyToLatLon(lat, lon, distance = 12.5) {
    this.flyTarget = latLonToVec3(lat, lon, distance);
  }

  render(elapsedSec) {
    this.earthUniforms.uSunDir.value.copy(computeSunDirectionFromUtcHour(this.utcHourOverride));
    this.earthUniforms.uCamPos.value.copy(this.camera.position);

    for (const m of this.quakeMarkers) {
      const wave = (elapsedSec * 0.9 + m.phase) % 1;
      m.ring.scale.setScalar(1 + wave * 2.2);
      m.ring.material.opacity = 1 - wave;
    }

    const kpNorm = Math.max(0.15, Math.min(1.0, this.kpValue / 7.5));
    for (const aRing of this.auroraRings) {
      aRing.rotation.y = elapsedSec * 0.25;
      aRing.material.opacity = kpNorm * (0.4 + Math.sin(elapsedSec * 2.5) * 0.12);
      aRing.material.color.set(this.kpValue >= 5 ? '#c084fc' : '#10b981');
    }

    if (this.flyTarget) {
      this.camera.position.lerp(this.flyTarget, 0.08);
      if (this.camera.position.distanceTo(this.flyTarget) < 0.15) {
        this.flyTarget = null;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
}