// Wave 2D (v62): Weather & Gear Prep (Style > 🌦️).
// Rig's approved pack: prop_weather_wipers / prop_weather_headlights / prop_weather_snow_chain
// (KHR_mesh_quantization -> dequantizeGeometry, same as the other Wave 2 props).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { dequantizeGeometry } from './garageWave2.js?v=70';

export const WEATHERS = ['sunny', 'rain', 'night', 'snow'];
const WHEEL_NAMES = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'];
const STAR_DOME_R = 800;
const WIPER_MOUNT = [0, 1.118, -0.690];
const LAMP_MOUNT = [0, 1.699, 0.70];
// v69: Rig's low-profile wipers sweep in parallel, parked (0) -> mid-sweep (-0.35 rad)
const WIPER_SWEEP = [0, -0.35];

const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

export function createGarageWeather(ctx) {
  const { scene, camera, playerRig, audio, artUrl } = ctx;
  const loader = new GLTFLoader();
  const tweens = [];
  let clock = 0;

  function tween(dur, onUpdate, onDone, ease = easeOut) {
    const tw = { t: 0, dur, onUpdate, onDone, ease };
    tweens.push(tw);
    return tw;
  }
  function stepTweens(dt) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.dur);
      tw.onUpdate(tw.ease(k), k);
      if (k >= 1) {
        tweens.splice(i, 1);
        if (tw.onDone) tw.onDone();
      }
    }
  }
  function loadProp(name) {
    return new Promise((resolve) => {
      loader.load(artUrl('props/' + name + '.glb?v=70'), (gltf) => {
        const m = gltf.scene;
        m.traverse((o) => {
          if (o.isMesh) {
            o.geometry = dequantizeGeometry(o.geometry);
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        resolve(m);
      }, undefined, (err) => { console.warn('[Weather] load failed', name, err); resolve(null); });
    });
  }

  const bodyHost = () => playerRig.root.getObjectByName('chassis_group') || playerRig.root.getObjectByName('car_player') || playerRig.root;

  const W = {
    weather: 'sunny',
    ready: false,
    active: false, // weather tab open
    wipers: null,
    armL: null,
    armR: null,
    lamps: null,
    beams: null,
    beamsSuppressed: false,
    chains: [],
    snap: null, // active snap-in tween
    snapTarget: null,
    wiperPhase: 0,
    loaded: { wipers: false, lamps: false, chains: false },
  };

  // ---------------------------------------------------------------- sky
  function skyTexture(stops) {
    const c = document.createElement('canvas');
    c.width = 4; c.height = 256;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 256);
    for (const [p, col] of stops) grd.addColorStop(p, col);
    g.fillStyle = grd;
    g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const skies = {
    rain: skyTexture([[0, '#4F7FA6'], [0.55, '#7BA6C6'], [1, '#B9D3E3']]),
    night: skyTexture([[0, '#2E3278'], [0.5, '#5B55A6'], [1, '#B9A9E0']]),
    snow: skyTexture([[0, '#A9CDF0'], [0.6, '#D4E8F8'], [1, '#F3FAFF']]),
  };
  const fogColors = { rain: 0xB9D8EA, night: 0x8E86C4, snow: 0xE4F1FB };
  let sunnyBg = null;
  let sunnyFog = null;

  // stars (night): camera-facing sprites on a far sky dome (radius > every hill), depth-tested so
  // hills, trees, props and the car always draw in front of them
  camera.far = Math.max(camera.far, STAR_DOME_R + 300);
  camera.updateProjectionMatrix();
  const starGroup = new THREE.Group();
  starGroup.name = 'weather_stars';
  starGroup.visible = false;
  scene.add(starGroup);
  const starTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.translate(32, 32);
    g.fillStyle = '#FFF3B0';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 11 : 27;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const stars = [];
  for (let i = 0; i < 46; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthWrite: false, depthTest: true, fog: false }));
    const s = 2.2 + Math.random() * 2.6;
    m.scale.set(s, s, 1);
    m.renderOrder = 0;
    // spread across the upper sky in camera space (x, y) at distance
    m.userData = { x: (Math.random() - 0.5) * 150, y: 8 + Math.random() * 60, z: -90 - Math.random() * 30, ph: Math.random() * 6.28, s };
    starGroup.add(m);
    stars.push(m);
  }
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#FFE58A';
    g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(86, 50, 44, 0, Math.PI * 2); g.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })(), transparent: true, depthWrite: false, depthTest: true, fog: false }));
  moon.scale.set(16, 16, 1);
  moon.renderOrder = 0;
  moon.userData = { x: 34, y: 46, z: -100, ph: 0, s: 16 };
  starGroup.add(moon);

  const cloudBase = [];
  if (ctx.clouds) ctx.clouds.traverse((o) => { if (o.isMesh && o.material && o.material.color) cloudBase.push([o.material, o.material.color.clone()]); });
  const cloudTint = { rain: 0x9FB4C6, night: 0x8C86C8, snow: 0xF2F8FF };
  function tintClouds() {
    for (const [m, base] of cloudBase) {
      if (W.weather === 'sunny') m.color.copy(base);
      else m.color.setHex(cloudTint[W.weather]);
    }
  }

  const nightGlow = new THREE.PointLight(0xFFE2B0, 0, 22, 1.1);
  scene.add(nightGlow);

  const _camDir = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3();
  const _starDir = new THREE.Vector3();
  function placeStars() {
    camera.getWorldDirection(_camDir);
    _right.crossVectors(_camDir, camera.up).normalize();
    _up.crossVectors(_right, _camDir).normalize();
    for (const m of starGroup.children) {
      const u = m.userData;
      // same view direction as the old layout (x, y at distance -z), pushed out onto the sky dome
      _starDir.copy(_camDir).multiplyScalar(-u.z).addScaledVector(_right, u.x).addScaledVector(_up, u.y);
      const d = _starDir.length() || 1;
      m.position.copy(camera.position).addScaledVector(_starDir, STAR_DOME_R / d);
      const k = STAR_DOME_R / d;
      m.scale.set(u.s * k, u.s * k, 1);
      const tw = 0.65 + 0.35 * Math.sin(clock * 2.4 + u.ph);
      m.material.opacity = tw;
    }
  }

  // ---------------------------------------------------------------- particles
  function makeParticles(kind) {
    const N = kind === 'rain' ? 190 : 150;
    const geo = kind === 'rain'
      ? new THREE.CylinderGeometry(0.045, 0.03, 0.62, 6)
      : new THREE.IcosahedronGeometry(0.085, 0);
    const mat = kind === 'rain'
      ? new THREE.MeshBasicMaterial({ color: 0x7CC8FF, transparent: true, opacity: 0.8, depthWrite: false })
      : new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.95, depthWrite: false });
    const mesh = new THREE.InstancedMesh(geo, mat, N);
    mesh.name = 'weather_' + kind;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    const parts = [];
    for (let i = 0; i < N; i++) parts.push({ x: 0, y: 0, z: 0, ph: Math.random() * 6.28, sp: 0.7 + Math.random() * 0.6, s: 0.7 + Math.random() * 0.6 });
    return { kind, mesh, parts, N, seeded: false };
  }
  const rain = makeParticles('rain');
  const snow = makeParticles('snow');
  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  const BOX = { x: 9, z: 11, top: 7.5 };

  function carPos(out) {
    playerRig.root.updateMatrixWorld(true);
    return playerRig.root.getWorldPosition(out);
  }
  const _car = new THREE.Vector3();

  function seedParticles(P) {
    carPos(_car);
    for (const p of P.parts) {
      p.x = _car.x + (Math.random() - 0.5) * BOX.x * 2;
      p.z = _car.z + (Math.random() - 0.5) * BOX.z * 2;
      p.y = Math.random() * BOX.top;
    }
    P.seeded = true;
  }
  function stepParticles(P, dt) {
    if (!P.mesh.visible) return;
    if (!P.seeded) seedParticles(P);
    carPos(_car);
    const fall = P.kind === 'rain' ? 9.5 : 1.35;
    for (let i = 0; i < P.N; i++) {
      const p = P.parts[i];
      p.y -= fall * p.sp * dt;
      if (P.kind === 'snow') {
        p.x += Math.sin(clock * 1.3 + p.ph) * 0.45 * dt;
        p.z += Math.cos(clock * 1.1 + p.ph) * 0.3 * dt;
      }
      if (p.y < 0.02) {
        p.y = BOX.top + Math.random() * 1.5;
        p.x = _car.x + (Math.random() - 0.5) * BOX.x * 2;
        p.z = _car.z + (Math.random() - 0.5) * BOX.z * 2;
      }
      // keep the cloud around the car as it drives
      if (p.x - _car.x > BOX.x) p.x -= BOX.x * 2; else if (p.x - _car.x < -BOX.x) p.x += BOX.x * 2;
      if (p.z - _car.z > BOX.z) p.z -= BOX.z * 2; else if (p.z - _car.z < -BOX.z) p.z += BOX.z * 2;
      _p.set(p.x, p.y, p.z);
      // particles drifting right in front of the lens would fill the screen: shrink them out
      const dc = _p.distanceTo(camera.position);
      const near = Math.max(0, Math.min(1, (dc - 2.2) / 2.6));
      _s.setScalar(p.s * near);
      _m.compose(_p, _q, _s);
      P.mesh.setMatrixAt(i, _m);
    }
    P.mesh.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- sky apply
  function applySky() {
    const w = W.weather;
    if (w === 'sunny') {
      if (sunnyBg) scene.background = sunnyBg;
      if (sunnyFog && scene.fog) scene.fog.color.copy(sunnyFog);
      sunnyBg = null;
      sunnyFog = null;
    } else {
      if (!sunnyBg || scene.background !== skies[w]) {
        if (scene.background && !Object.values(skies).includes(scene.background)) sunnyBg = scene.background;
      }
      scene.background = skies[w];
      if (scene.fog) {
        if (!sunnyFog) sunnyFog = scene.fog.color.clone();
        scene.fog.color.setHex(fogColors[w]);
      }
    }
    tintClouds();
    rain.mesh.visible = w === 'rain';
    snow.mesh.visible = w === 'snow';
    starGroup.visible = w === 'night';
    nightGlow.intensity = w === 'night' ? 2.2 : 0;
  }

  // ---------------------------------------------------------------- gear
  function settleGear(obj, mount) {
    if (!obj) return;
    obj.position.set(mount[0], mount[1], mount[2]);
    obj.scale.setScalar(1);
    obj.visible = true;
  }
  function showGear() {
    const w = W.weather;
    if (W.wipers) W.wipers.visible = w === 'rain';
    if (W.lamps) {
      W.lamps.visible = w === 'night';
      if (W.beams) W.beams.visible = w === 'night' && !W.beamsSuppressed;
    }
    for (const c of W.chains) c.visible = w === 'snow' && !W.chainsSuppressed;
  }
  function finishSnap() {
    if (W.snap) {
      const i = tweens.indexOf(W.snap);
      if (i >= 0) tweens.splice(i, 1);
      W.snap = null;
    }
    if (W.wipers) settleGear(W.wipers, WIPER_MOUNT);
    if (W.lamps) settleGear(W.lamps, LAMP_MOUNT);
    for (const c of W.chains) c.scale.setScalar(1);
    W.snapTarget = null;
    showGear();
  }

  function sparkleAt(local) {
    if (!ctx.spawnFairySparkle) return;
    const p = new THREE.Vector3(local[0], local[1], local[2]);
    playerRig.root.updateMatrixWorld(true);
    playerRig.root.localToWorld(p);
    for (let i = 0; i < 4; i++) ctx.spawnFairySparkle(p);
  }

  function snapIn(kind) {
    finishSnap();
    let objs = [];
    let mount = null;
    if (kind === 'rain' && W.wipers) { objs = [W.wipers]; mount = WIPER_MOUNT; }
    if (kind === 'night' && W.lamps) { objs = [W.lamps]; mount = LAMP_MOUNT; }
    if (kind === 'snow') objs = W.chains.slice();
    if (!objs.length) { W.snapTarget = kind; return; } // not loaded yet: snap when it arrives
    W.snapTarget = null;
    for (const o of objs) o.visible = true;
    const from = mount ? new THREE.Vector3(mount[0], mount[1] + 1.6, mount[2] + (kind === 'rain' ? -0.9 : 0.6)) : null;
    W.snap = tween(0.62, (e, k) => {
      const s = Math.max(0.05, easeOutBack(k));
      for (const o of objs) {
        o.scale.setScalar(Math.min(s, 1.25));
        if (from) o.position.copy(from).lerp(new THREE.Vector3(mount[0], mount[1], mount[2]), e);
      }
    }, () => {
      W.snap = null;
      for (const o of objs) o.scale.setScalar(1);
      if (mount) for (const o of objs) o.position.set(mount[0], mount[1], mount[2]);
      sparkleAt(mount || [0, 0.6, -0.9]);
      if (ctx.hopCar) ctx.hopCar(0.22);
    }, (t) => t);
  }

  function syncButtons() {
    document.querySelectorAll('.weather-pick-btn').forEach((b) => b.classList.toggle('active', b.dataset.weather === W.weather));
  }

  function setWeather(id, { animate = true, save = true } = {}) {
    if (!WEATHERS.includes(id)) return;
    finishSnap();
    W.weather = id;
    applySky();
    showGear();
    if (id === 'rain') seedParticles(rain);
    if (id === 'snow') seedParticles(snow);
    syncButtons();
    if (save && ctx.saveCarBuild) ctx.saveCarBuild({ weather: id });
    if (animate) {
      if (id === 'sunny') {
        audio.playPopStamp(1.2);
      } else {
        snapIn(id);
        audio.playPopStamp(1.05);
        if (id === 'night') audio.playStarChime(3); else audio.playFairyChime();
      }
    }
  }

  async function loadAll() {
    const host = bodyHost();
    const [wipers, lamps, chain] = await Promise.all([
      loadProp('prop_weather_wipers'),
      loadProp('prop_weather_headlights'),
      loadProp('prop_weather_snow_chain'),
    ]);
    if (wipers) {
      W.wipers = wipers;
      wipers.position.set(...WIPER_MOUNT);
      W.armL = wipers.getObjectByName('wiper_arm_l');
      W.armR = wipers.getObjectByName('wiper_arm_r');
      wipers.visible = false;
      host.add(wipers);
      W.loaded.wipers = true;
    }
    if (lamps) {
      W.lamps = lamps;
      lamps.position.set(...LAMP_MOUNT);
      W.beams = lamps.getObjectByName('light_beams');
      if (W.beams) {
        W.beams.visible = false;
        W.beams.traverse((o) => {
          if (o.isMesh && o.material) {
            o.material = o.material.clone();
            o.material.depthWrite = false;
            o.material.transparent = true;
            o.castShadow = false;
            o.renderOrder = 2;
          }
        });
      }
      lamps.visible = false;
      host.add(lamps);
      W.loaded.lamps = true;
    }
    if (chain) {
      for (const wn of WHEEL_NAMES) {
        const wheel = playerRig.root.getObjectByName(wn);
        if (!wheel) continue;
        const c = chain.clone(true);
        c.name = 'snow_chain_' + wn;
        c.position.set(0, 0, 0);
        c.visible = false;
        wheel.add(c);
        W.chains.push(c);
      }
      W.loaded.chains = W.chains.length === 4;
    }
    W.ready = true;
    showGear();
    if (W.snapTarget && W.snapTarget === W.weather) snapIn(W.snapTarget);
  }

  function restore(id) {
    if (WEATHERS.includes(id)) setWeather(id, { animate: false, save: false });
  }

  // Tab-switch / garage-close guard: settle any mid-flight snap-in instantly.
  function cancelMotion() {
    finishSnap();
  }

  function onTab(tab) {
    W.active = tab === 'weather';
    if (!W.active) finishSnap();
  }

  document.querySelectorAll('.weather-pick-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlock();
      setWeather(btn.dataset.weather);
    });
  });

  loadAll();
  syncButtons();

  function update(dt) {
    clock += dt;
    stepTweens(dt);
    // wipers sweep in rain, in the Garage and on the road
    if (W.wipers && W.wipers.visible && W.armL && W.armR) {
      W.wiperPhase += dt * 2.6;
      const s = 0.5 - 0.5 * Math.cos(W.wiperPhase); // 0..1 smooth
      const a = WIPER_SWEEP[0] + (WIPER_SWEEP[1] - WIPER_SWEEP[0]) * s;
      W.armL.rotation.z = a;
      W.armR.rotation.z = a;
    }
    stepParticles(rain, dt);
    stepParticles(snow, dt);
    if (starGroup.visible) placeStars();
    if (W.weather === 'night') {
      carPos(_car);
      nightGlow.position.set(_car.x, _car.y + 3.2, _car.z);
    }
    // theme changes swap the sky texture: keep the weather sky on top
    if (W.weather !== 'sunny' && scene.background !== skies[W.weather]) {
      if (scene.background && !Object.values(skies).includes(scene.background)) sunnyBg = scene.background;
      scene.background = skies[W.weather];
    }
  }

  // v68: hide the night light cones while the 4. Fix hood is open over the engine bay.
  function setChainsSuppressed(v) {
    v = !!v;
    if (v === W.chainsSuppressed) return;
    W.chainsSuppressed = v;
    for (const c of W.chains) c.visible = W.weather === 'snow' && !v;
  }

  function setBeamsSuppressed(v) {
    v = !!v;
    if (v === W.beamsSuppressed) return;
    W.beamsSuppressed = v;
    if (W.beams) W.beams.visible = W.weather === 'night' && !v;
  }

  return {
    W,
    setBeamsSuppressed,
    setChainsSuppressed,
    setWeather,
    restore,
    cancelMotion,
    onTab,
    update,
    state: () => ({
      weather: W.weather,
      weatherReady: W.ready,
      loaded: { ...W.loaded },
      wipersVisible: !!(W.wipers && W.wipers.visible),
      wiperMount: W.wipers ? W.wipers.position.toArray().map((v) => +v.toFixed(3)) : null,
      wiperParent: W.wipers && W.wipers.parent ? W.wipers.parent.name : null,
      armL: W.armL ? +W.armL.rotation.z.toFixed(3) : null,
      armR: W.armR ? +W.armR.rotation.z.toFixed(3) : null,
      lampsVisible: !!(W.lamps && W.lamps.visible),
      lampMount: W.lamps ? W.lamps.position.toArray().map((v) => +v.toFixed(3)) : null,
      beamsVisible: !!(W.beams && W.beams.visible),
      chains: W.chains.map((c) => (c.parent ? c.parent.name : null) + ':' + (c.visible ? 1 : 0)),
      rainVisible: rain.mesh.visible,
      snowVisible: snow.mesh.visible,
      starsVisible: starGroup.visible,
      snapping: !!W.snap,
      bgIsWeather: Object.values(skies).includes(scene.background),
    }),
  };
}
