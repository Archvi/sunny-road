// Wave 2 (v61): 2A Fuel & Pump (Checkup > 5. Fuel) + 2C Sticker Stamp (Style > ⭐).
// Uses Rig's approved Wave 2 pack (KHR_mesh_quantization). GLTFLoader applies the
// quantization node scale; dequantizeGeometry() then expands integer attributes to float.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// v66: Sprout-locked color + symbol pairs (Red ♥ / Blue 💧 / Yellow ⚡ marigold).
export const FUEL_COLORS = {
  red: 0xF0544F,
  blue: 0x3DA5F5,
  yellow: 0xF5A623,
};
// v66: Rig's hinged fuel door mount on car_player (upper rear-left fender).
const FUEL_DOOR_MOUNT = [-0.868, 0.885, 1.385];
const FUEL_DOOR_OPEN_Y = -1.85; // ~106° forward
// v66: pump parked off the rear-left corner so it never covers the open fuel door.
const FUEL_PUMP_AT = [-2.80, 0, 0.55];
const FUEL_KEYS = ['red', 'blue', 'yellow'];
export const STICKER_IDS = ['sun', 'star', 'paw', 'heart', 'bolt', 'rainbow'];
const MAX_STICKERS = 12;
const FILL_HOLD_SEC = 2.2;
const TAP_FILL = 0.25;

const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

// Expand quantized (integer / normalized) attributes to plain Float32 so later
// geometry edits (bounds, raycasts) behave exactly like non-quantized meshes.
export function dequantizeGeometry(src) {
  let changed = false;
  for (const name of Object.keys(src.attributes)) {
    const attr = src.getAttribute(name);
    if (!(attr.array instanceof Float32Array) || attr.normalized) { changed = true; break; }
  }
  if (!changed) return src;
  const g = src.clone();
  for (const name of Object.keys(g.attributes)) {
    const attr = g.getAttribute(name);
    if (attr.array instanceof Float32Array && !attr.normalized) continue;
    const n = attr.itemSize;
    const arr = new Float32Array(attr.count * n);
    for (let i = 0; i < attr.count; i++) {
      arr[i * n] = attr.getX(i);
      if (n > 1) arr[i * n + 1] = attr.getY(i);
      if (n > 2) arr[i * n + 2] = attr.getZ(i);
      if (n > 3) arr[i * n + 3] = attr.getW(i);
    }
    g.setAttribute(name, new THREE.BufferAttribute(arr, n));
  }
  if (g.index && !(g.index.array instanceof Uint32Array) && g.attributes.position.count > 65535) {
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(g.index.array), 1));
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export function createGarageWave2(ctx) {
  const { scene, camera, playerRig, audio, artUrl } = ctx;
  const loader = new GLTFLoader();
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tweens = [];
  const timers = new Set();
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();

  function tween(dur, onUpdate, onDone, ease = easeOut, tag = null) {
    const tw = { t: 0, dur, onUpdate, onDone, ease, tag };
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
  function later(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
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
      }, undefined, (err) => { console.warn('[Wave2] load failed', name, err); resolve(null); });
    });
  }
  function cloneMats(root) {
    root.traverse((o) => {
      if (o.isMesh && o.material) o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    });
  }

  // Rig's car_player.glb has no chassis_group: its root ('car_player') is the body host.
  const chassis = () => playerRig.root.getObjectByName('chassis_group') || playerRig.root.getObjectByName('car_player') || playerRig.root;

  // Car-local -> world (car local: front -Z, rear +Z, left -X)
  function carLocalToWorld(x, y, z, out = new THREE.Vector3()) {
    out.set(x, y, z);
    playerRig.root.updateMatrixWorld(true);
    return playerRig.root.localToWorld(out);
  }

  // ======================================================================
  // 2A FUEL & PUMP
  // ======================================================================
  const fuel = {
    ready: false,
    active: false,
    root: new THREE.Group(),
    pump: null,
    port: null,
    portRingMats: [],
    nozzles: {},
    holsters: {},
    hosePort: null,
    hose: null,
    levelBar: null,
    levelMesh: null,
    levelMat: null,
    bubbles: null,
    target: 'red',
    beat: 'match', // match | fly | fill | full | returning
    docked: null,
    level: 0,
    holding: false,
    busy: false,
    fills: 0,
    shakeT: 0,
    pulseBoost: 0,
    glugAcc: 0,
    portNormal: new THREE.Vector3(-1, 0, 0),
    portAnchorLocal: new THREE.Vector3(...FUEL_DOOR_MOUNT),
    // v66 hinged door
    lid: null,
    tether: null,
    badges: {},
    doorOpen: false,
    doorTween: null,
    celebrated: false,
    pullBack: false,
  };
  fuel.root.name = 'wave2_fuel_station';
  fuel.root.visible = false;
  scene.add(fuel.root);

  const hoseMat = new THREE.MeshStandardMaterial({ color: 0x2F3542, roughness: 0.55, metalness: 0.05 });

  // Find the rear-left fender surface by casting inward from the car's left side.
  function findPortAnchor() {
    const host = chassis();
    host.updateMatrixWorld(true);
    const meshes = [];
    host.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      let p = o, skip = false;
      while (p) { if (/^wheel_|mud|decal|sticker|fuel_port|headlight_glow/i.test(p.name || '')) { skip = true; break; } p = p.parent; }
      if (!skip) meshes.push(o);
    });
    const candidates = [[0.80, 1.30], [0.78, 1.26], [0.82, 1.34], [0.74, 1.32], [0.84, 1.24]];
    for (const [y, z] of candidates) {
      const o = carLocalToWorld(-2.4, y, z);
      const d = new THREE.Vector3(-1, 0, 0).transformDirection(playerRig.root.matrixWorld).negate();
      raycaster.set(o, d);
      raycaster.far = 2.2;
      const hits = raycaster.intersectObjects(meshes, false);
      raycaster.far = Infinity;
      if (hits.length) {
        const h = hits[0];
        const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(-1, 0, 0).transformDirection(playerRig.root.matrixWorld);
        if (n.dot(new THREE.Vector3(-1, 0, 0).transformDirection(playerRig.root.matrixWorld)) < 0.3) continue;
        const local = playerRig.root.worldToLocal(h.point.clone());
        const nLocal = n.clone().transformDirection(new THREE.Matrix4().copy(playerRig.root.matrixWorld).invert());
        return { local, nLocal };
      }
    }
    return { local: new THREE.Vector3(-0.88, 0.80, 1.30), nLocal: new THREE.Vector3(-1, 0, 0) };
  }

  async function loadFuel() {
    const [pump, port, red, blue, yellow] = await Promise.all([
      loadProp('prop_fuel_pump'), loadProp('prop_fuel_cap_port'),
      loadProp('prop_fuel_nozzle_red'), loadProp('prop_fuel_nozzle_blue'), loadProp('prop_fuel_nozzle_yellow'),
    ]);
    if (!pump || !port) return;
    fuel.pump = pump;
    fuel.root.add(pump);
    fuel.levelBar = pump.getObjectByName('fuel_level_bar');
    fuel.levelMesh = pump.getObjectByName('fuel_level_bar_mesh');
    fuel.bubbles = pump.getObjectByName('fuel_bubbles');
    fuel.hosePort = pump.getObjectByName('hose_port');
    for (const k of FUEL_KEYS) fuel.holsters[k] = pump.getObjectByName('holster_' + k);
    if (fuel.levelMesh) {
      cloneMats(fuel.levelMesh);
      fuel.levelMat = fuel.levelMesh.material;
    }
    if (fuel.bubbles) fuel.bubbles.visible = false;

    // Fuel port mounted on the rear-left fender, parented to the car so it drives along.
    fuel.port = port;
    cloneMats(port);
    port.name = 'fuel_port';
    port.traverse((o) => {
      if (o.isMesh && (o.name === 'port_ring' || o.parent?.name === 'port_ring')) fuel.portRingMats.push(o.material);
      if (o.isMesh && o.material && o.material.name === 'port_ring_mat') fuel.portRingMats.push(o.material);
    });
    fuel.portRingMats = [...new Set(fuel.portRingMats)];
    // v66: Rig's tested mount, parented straight to the car root (clear of wheel_rl).
    fuel.portAnchorLocal.set(...FUEL_DOOR_MOUNT);
    fuel.portNormalLocal = new THREE.Vector3(-1, 0, 0);
    port.position.set(...FUEL_DOOR_MOUNT);
    port.rotation.set(0, -Math.PI / 2, 0);
    port.visible = false;
    playerRig.root.add(port);
    fuel.lid = port.getObjectByName('fuel_door_lid');
    fuel.tether = port.getObjectByName('tethered_cap');
    for (const k of FUEL_KEYS) fuel.badges[k] = port.getObjectByName('badge_' + k);
    fuel.badgeBase = {};
    for (const k of FUEL_KEYS) if (fuel.badges[k]) fuel.badgeBase[k] = fuel.badges[k].scale.x || 1;
    setDoorShut();
    showBadge(fuel.target);
    // tab=fuel deep link can enter before the props finish loading
    if (fuel.active) {
      port.visible = true;
      placeFuelStation();
      if (fuel.beat === 'fill') openFuelDoor(false); else openFuelDoor(true);
    }

    const nz = { red, blue, yellow };
    for (const k of FUEL_KEYS) {
      const n = nz[k];
      if (!n) continue;
      n.name = 'fuel_nozzle_' + k;
      n.userData.color = k;
      fuel.nozzles[k] = n;
      fuel.root.add(n);
    }
    fuel.hose = new THREE.Mesh(new THREE.BufferGeometry(), hoseMat);
    fuel.hose.name = 'fuel_hose';
    fuel.hose.castShadow = true;
    fuel.root.add(fuel.hose);
    fuel.ready = true;
    placeFuelStation();
    holsterAll();
    setLevelVisual(0.02);
    syncFuelUI();
  }

  // Holstered pose: spout up, handle in the holster cup on the pump's +X side.
  const HOLSTER_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

  function holsterNozzle(k) {
    const n = fuel.nozzles[k];
    const h = fuel.holsters[k];
    if (!n || !h || !fuel.pump) return;
    fuel.pump.updateMatrixWorld(true);
    const wp = h.getWorldPosition(new THREE.Vector3());
    fuel.root.worldToLocal(wp);
    n.position.copy(wp);
    n.quaternion.copy(fuel.pump.quaternion).multiply(HOLSTER_Q);
    n.scale.setScalar(1);
    n.visible = true;
  }
  function holsterAll() {
    for (const k of FUEL_KEYS) holsterNozzle(k);
  }

  function placeFuelStation() {
    if (!fuel.pump) return;
    playerRig.root.updateMatrixWorld(true);
    // Pump beside the rear-left of the car, front (+Z) turned toward the rear-left camera.
    // pump stands behind the rear-left corner, its gauge front (+Z) turned to the rear-left camera,
    // holster side (+X) facing the car's fuel port
    const p = carLocalToWorld(...FUEL_PUMP_AT);
    fuel.root.position.copy(p);
    fuel.root.quaternion.copy(playerRig.root.quaternion);
    fuel.root.rotateY(-0.62);
    fuel.root.updateMatrixWorld(true);
  }

  function portWorld(out = new THREE.Vector3()) {
    if (!fuel.port) return out.set(0, 0, 0);
    fuel.port.updateMatrixWorld(true);
    // opening sits slightly out along the port's +Z
    // v66: filler-neck mouth of the hinged door (port_ring sits at local z ≈ 0.13)
    return fuel.port.localToWorld(out.set(0, 0.012, 0.15));
  }
  function portNormalWorld(out = new THREE.Vector3()) {
    if (!fuel.port) return out.set(-1, 0, 0);
    fuel.port.updateMatrixWorld(true);
    return out.set(0, 0, 1).transformDirection(fuel.port.matrixWorld).normalize();
  }

  // Docked pose: spout (+Z) points into the port (-normal), grip hangs down.
  function dockPose(k) {
    const n = portNormalWorld(new THREE.Vector3());
    const aim = n.clone().negate();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), aim);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    if (up.y < 0) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI));
    const tipLocal = new THREE.Vector3(0, 0.118, 0.475).applyQuaternion(q);
    const tipTarget = portWorld(new THREE.Vector3()).addScaledVector(n, 0.03);
    const pos = tipTarget.sub(tipLocal);
    fuel.root.updateMatrixWorld(true);
    fuel.root.worldToLocal(pos);
    const rootQ = fuel.root.getWorldQuaternion(new THREE.Quaternion()).invert();
    return { pos, quat: rootQ.multiply(q) };
  }

  function setLevelVisual(level) {
    if (fuel.levelBar) fuel.levelBar.scale.y = Math.max(0.02, Math.min(1, level));
  }

  function tintLevel(k) {
    if (!fuel.levelMat) return;
    const hex = FUEL_COLORS[k] ?? 0xFFB627;
    fuel.levelMat.color.setHex(hex);
    if (fuel.levelMat.emissive) {
      fuel.levelMat.emissive.setHex(hex);
      fuel.levelMat.emissiveIntensity = 0.35;
    }
  }

  function pickTarget(exclude) {
    const opts = FUEL_KEYS.filter((k) => k !== exclude);
    return opts[Math.floor(Math.random() * opts.length)];
  }

  function updateHose() {
    if (!fuel.hose || !fuel.hosePort) return;
    const k = fuel.docked || fuel.flyingKey || fuel.target;
    const n = fuel.nozzles[k];
    if (!n) return;
    fuel.root.updateMatrixWorld(true);
    const a = fuel.root.worldToLocal(fuel.hosePort.getWorldPosition(new THREE.Vector3()));
    const attach = n.getObjectByName('hose_attach');
    const b = attach ? fuel.root.worldToLocal(attach.getWorldPosition(new THREE.Vector3())) : n.position.clone();
    const mid1 = a.clone().lerp(b, 0.3); mid1.y = Math.min(a.y, b.y) * 0.25 + 0.06; mid1.x += 0.25;
    const mid2 = a.clone().lerp(b, 0.68); mid2.y = 0.07; mid2.z += 0.35;
    const end = b.clone();
    const curve = new THREE.CatmullRomCurve3([a, mid1, mid2, end]);
    const geo = new THREE.TubeGeometry(curve, 36, 0.045, 10, false);
    fuel.hose.geometry.dispose();
    fuel.hose.geometry = geo;
  }

  // ---- v66 hinged fuel door ----
  function showBadge(k) {
    for (const key of FUEL_KEYS) if (fuel.badges[key]) fuel.badges[key].visible = key === k;
  }

  // v70: landscape door stays framed; enlarge the inside-door badge so the symbol reads.
  function scaleFuelBadges() {
    const land = window.innerHeight <= 460;
    const mul = land ? 1.7 : 1;
    for (const k of FUEL_KEYS) {
      const badge = fuel.badges[k];
      if (!badge) continue;
      const base = fuel.badgeBase && fuel.badgeBase[k] ? fuel.badgeBase[k] : 1;
      badge.scale.setScalar(base * mul);
    }
  }
  function cancelDoorTween() {
    if (fuel.doorTween) {
      const i = tweens.indexOf(fuel.doorTween);
      if (i >= 0) tweens.splice(i, 1);
      fuel.doorTween = null;
    }
  }
  function setDoorShut() {
    cancelDoorTween();
    fuel.doorOpen = false;
    if (fuel.lid) fuel.lid.rotation.y = 0;
    if (fuel.tether) fuel.tether.visible = false;
  }
  function openFuelDoor(animate = true) {
    if (!fuel.lid) return;
    showBadge(fuel.target);
    if (fuel.tether) fuel.tether.visible = true;
    if (fuel.doorOpen && !fuel.doorTween) { fuel.lid.rotation.y = FUEL_DOOR_OPEN_Y; return; }
    cancelDoorTween();
    fuel.doorOpen = true;
    if (!animate) { fuel.lid.rotation.y = FUEL_DOOR_OPEN_Y; return; }
    const from = fuel.lid.rotation.y;
    audio.playPopStamp(1.35); // cute click as the flap swings open
    fuel.doorTween = tween(0.55, (e) => {
      // slight overshoot so the flap pops open
      const back = 1 + 1.4 * Math.pow(e - 1, 3) + 0.4 * Math.pow(e - 1, 2);
      fuel.lid.rotation.y = from + (FUEL_DOOR_OPEN_Y - from) * back;
    }, () => { fuel.lid.rotation.y = FUEL_DOOR_OPEN_Y; fuel.doorTween = null; }, (k) => k, 'fueldoor');
  }
  function snapFuelDoorShut(onDone) {
    if (!fuel.lid) { if (onDone) onDone(); return; }
    cancelDoorTween();
    fuel.doorOpen = false;
    const from = fuel.lid.rotation.y;
    fuel.doorTween = tween(0.22, (e) => {
      fuel.lid.rotation.y = from * (1 - e * e); // accelerate into the shut
    }, () => {
      fuel.lid.rotation.y = 0;
      if (fuel.tether) fuel.tether.visible = false;
      fuel.doorTween = null;
      if (audio.playWrenchClick) audio.playWrenchClick(2); // clack!
      audio.playPopStamp(0.55);
      if (onDone) onDone();
    }, (k) => k, 'fueldoor');
  }

  // ---- UI ----
  const ui = {
    match: document.getElementById('fuel-match-row'),
    fillBtn: document.getElementById('btn-fuel-fill'),
    doneRow: document.getElementById('fuel-done-row'),
  };
  function syncFuelUI() {
    const b = fuel.beat;
    if (ui.match) ui.match.style.display = b === 'match' || b === 'fly' ? 'flex' : 'none';
    if (ui.fillBtn) ui.fillBtn.style.display = b === 'fill' ? 'inline-flex' : 'none';
    if (ui.doneRow) ui.doneRow.style.display = (b === 'full' || b === 'returning') && fuel.celebrated ? 'flex' : 'none';
    document.querySelectorAll('.fuel-nozzle-btn').forEach((btn) => {
      btn.classList.toggle('wanted', btn.dataset.fuel === fuel.target && b === 'match');
    });
  }

  function resetFuelRound(newColor = true) {
    fuel.holding = false;
    fuel.busy = false;
    fuel.docked = null;
    fuel.flyingKey = null;
    fuel.level = 0;
    fuel.beat = 'match';
    if (newColor) fuel.target = pickTarget(fuel.fills > 0 ? fuel.target : null);
    fuel.celebrated = false;
    holsterAll();
    setLevelVisual(0.02);
    if (fuel.bubbles) fuel.bubbles.visible = false;
    syncFuelUI();
  }

  function enterFuel() {
    fuel.active = true;
    fuel.pullBack = false;
    fuel.root.visible = fuel.ready;
    if (fuel.port) fuel.port.visible = true;
    placeFuelStation();
    if (fuel.beat === 'full' || fuel.beat === 'returning' || fuel.beat === 'closing') resetFuelRound(true);
    else if (fuel.beat !== 'fill') resetFuelRound(false);
    // door swings open as the camera settles on the rear-left fender
    if (fuel.beat === 'fill') { showBadge(fuel.target); openFuelDoor(false); }
    else later(() => { if (fuel.active && fuel.beat === 'match') openFuelDoor(true); }, 450);
    syncFuelUI();
  }
  function leaveFuel() {
    fuel.active = false;
    fuel.pullBack = false;
    fuel.root.visible = false;
    if (fuel.port) fuel.port.visible = false;
    fuel.holding = false;
    for (const id of timers) clearTimeout(id);
    timers.clear();
    setDoorShut();
    if (fuel.beat === 'closing') { fuel.beat = 'full'; fuel.docked = null; holsterAll(); }
  }

  function wobbleBtn(el) {
    if (!el) return;
    el.classList.remove('u2-wobble');
    void el.offsetWidth;
    el.classList.add('u2-wobble');
    setTimeout(() => el.classList.remove('u2-wobble'), 520);
  }

  function wrongColor(btn) {
    audio.playFuelBoing && audio.playFuelBoing();
    wobbleBtn(btn);
    fuel.shakeT = 0.5;
    fuel.pulseBoost = 1.2;
    const target = fuel.nozzles[fuel.target];
    if (target) {
      const base = target.rotation.z;
      tween(0.5, (e, k) => { target.rotation.z = base + Math.sin(k * Math.PI * 5) * 0.18 * (1 - k); }, () => { target.rotation.z = base; }, (k) => k, 'fuel');
    }
  }

  function chooseNozzle(k, btn) {
    if (!fuel.ready || !fuel.active) return;
    if (fuel.beat !== 'match' || fuel.busy) return;
    if (!FUEL_KEYS.includes(k)) return;
    if (k !== fuel.target) { wrongColor(btn); return; }
    fuel.busy = true;
    fuel.beat = 'fly';
    fuel.flyingKey = k;
    syncFuelUI();
    audio.playPopStamp(1.2);
    const n = fuel.nozzles[k];
    const fromPos = n.position.clone();
    const fromQ = n.quaternion.clone();
    tween(0.85, (e) => {
      const pose = dockPose(k);
      const lift = Math.sin(e * Math.PI) * 0.55;
      n.position.lerpVectors(fromPos, pose.pos, e);
      n.position.y += lift;
      n.quaternion.slerpQuaternions(fromQ, pose.quat, e);
    }, () => {
      const pose = dockPose(k);
      n.position.copy(pose.pos);
      n.quaternion.copy(pose.quat);
      fuel.docked = k;
      fuel.flyingKey = null;
      fuel.beat = 'fill';
      fuel.busy = false;
      fuel.level = 0;
      tintLevel(k);
      setLevelVisual(0.02);
      audio.playPopStamp(0.85);
      ctx.hopCar(0.16);
      syncFuelUI();
    }, easeInOut, 'fuel');
  }

  function addFill(amount) {
    if (fuel.beat !== 'fill') return;
    fuel.level = Math.min(1, fuel.level + amount);
    if (fuel.level >= 0.999) finishFill();
  }

  function pumpTap() {
    if (fuel.beat !== 'fill') return;
    audio.playFuelGlug && audio.playFuelGlug(fuel.level);
    ctx.hopCar(0.08);
    addFill(TAP_FILL);
  }

  function finishFill() {
    if (fuel.beat !== 'fill') return;
    fuel.beat = 'full';
    fuel.holding = false;
    fuel.level = 1;
    fuel.fills += 1;
    setLevelVisual(1);
    if (fuel.levelMat && fuel.levelMat.emissive) fuel.levelMat.emissiveIntensity = 1.1;
    if (fuel.bubbles) fuel.bubbles.visible = false;
    fuel.celebrated = false;
    ctx.hopCar(0.2);
    syncFuelUI();
    // nozzle returns cleanly to its holster
    const k = fuel.docked;
    later(() => {
      if (fuel.beat !== 'full' || !k) return;
      fuel.beat = 'returning';
      const n = fuel.nozzles[k];
      const fromPos = n.position.clone();
      const fromQ = n.quaternion.clone();
      tween(0.8, (e) => {
        holsterNozzle(k);
        const hp = n.position.clone();
        const hq = n.quaternion.clone();
        n.position.lerpVectors(fromPos, hp, e);
        n.position.y += Math.sin(e * Math.PI) * 0.5;
        n.quaternion.slerpQuaternions(fromQ, hq, e);
      }, () => {
        holsterNozzle(k);
        fuel.docked = null;
        fuel.beat = 'closing';
        syncFuelUI();
        // v66: snap the fuel door shut with a clack, then celebrate
        snapFuelDoorShut(() => {
          if (!fuel.active) { fuel.beat = 'full'; return; }
          // v70: ease back to the normal garage view, then celebrate
          fuel.pullBack = true;
          fuel.celebrateAfterPull = true;
        });
      }, easeInOut, 'fuel');
    }, 650);
  }

  function celebrateFuel() {
    fuel.beat = 'full';
    fuel.celebrated = true;
    audio.playStarChime(fuel.fills + 2);
    audio.playFairyChime && audio.playFairyChime();
    ctx.hopCar(0.46);
    const pw = portWorld(new THREE.Vector3()).project(camera);
    const sx = (pw.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-pw.y * 0.5 + 0.5) * window.innerHeight;
    [0xFF595E, 0xFFCA3A, 0x8AC926, 0x1982C4, 0x9B6BFF].forEach((c) => ctx.spawnSplatter(sx, sy, c, 9));
    const starAt = portWorld(new THREE.Vector3());
    for (let i = 0; i < 6; i++) ctx.spawnFairySparkle(starAt);
    ctx.recordSkill && ctx.recordSkill('Fuel & Pump (Color Match)');
    ctx.onStationComplete && ctx.onStationComplete('fuel'); // v63 star jar
    const pill = document.getElementById('step-pill-fuel');
    if (pill) pill.classList.add('done');
    syncFuelUI();
  }

  function fillAgain() {
    if (fuel.beat !== 'full' && fuel.beat !== 'returning' && fuel.beat !== 'closing') return;
    for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].tag === 'fuel') tweens.splice(i, 1);
    audio.playPopStamp(1.1);
    resetFuelRound(true);
    openFuelDoor(true);
  }

  function fuelTap3D(clientX, clientY) {
    if (!fuel.ready || fuel.beat !== 'match') return false;
    ndc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const list = FUEL_KEYS.map((k) => fuel.nozzles[k]).filter(Boolean);
    const hits = raycaster.intersectObjects(list, true);
    let key = null;
    if (hits.length) {
      let o = hits[0].object;
      while (o && !o.userData.color) o = o.parent;
      key = o ? o.userData.color : null;
    } else {
      let best = 76;
      for (const k of FUEL_KEYS) {
        const n = fuel.nozzles[k];
        if (!n) continue;
        const s = n.getWorldPosition(tmpV).project(camera);
        const sx = (s.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-s.y * 0.5 + 0.5) * window.innerHeight;
        const d = Math.hypot(sx - clientX, sy - clientY);
        if (d < best) { best = d; key = k; }
      }
    }
    if (!key) return false;
    chooseNozzle(key, document.querySelector('.fuel-nozzle-btn[data-fuel="' + key + '"]'));
    return true;
  }

  function updateFuel(dt, time) {
    if (!fuel.ready) return;
    if (!fuel.active) return;
    fuel.root.visible = true;
    placeFuelStation();
    // keep docked nozzle seated while the car bounces
    if (fuel.docked && (fuel.beat === 'fill' || fuel.beat === 'full')) {
      const pose = dockPose(fuel.docked);
      fuel.nozzles[fuel.docked].position.copy(pose.pos);
      fuel.nozzles[fuel.docked].quaternion.copy(pose.quat);
    }
    // hold to fill
    if (fuel.holding && fuel.beat === 'fill') {
      addFill(dt / FILL_HOLD_SEC);
      fuel.glugAcc += dt;
      if (fuel.glugAcc > 0.22) { fuel.glugAcc = 0; audio.playFuelGlug && audio.playFuelGlug(fuel.level); }
    }
    if (fuel.beat === 'fill') {
      const shown = Math.max(0.02, fuel.level);
      if (fuel.levelBar) fuel.levelBar.scale.y += (shown - fuel.levelBar.scale.y) * Math.min(1, dt * 10);
      if (fuel.bubbles) {
        fuel.bubbles.visible = fuel.level > 0.02;
        fuel.bubbles.position.y = 0.38 + ((time * 0.35) % 1) * Math.max(0.05, fuel.level * 0.9);
      }
    }
    // pulsing port ring in the target color
    fuel.pulseBoost = Math.max(0, fuel.pulseBoost - dt * 1.6);
    const pulse = 0.55 + 0.45 * Math.sin(time * 6.5);
    const col = fuel.beat === 'fill' || fuel.beat === 'full' || fuel.beat === 'returning' ? (fuel.docked || fuel.target) : fuel.target;
    for (const m of fuel.portRingMats) {
      if (!m) continue;
      m.color.setHex(FUEL_COLORS[col]);
      if (m.emissive) {
        m.emissive.setHex(FUEL_COLORS[col]);
        m.emissiveIntensity = 0.45 + pulse * (0.9 + fuel.pulseBoost * 1.6);
      }
    }
    if (fuel.port) {
      const s = 1 + pulse * 0.06 + fuel.pulseBoost * 0.12;
      fuel.port.scale.setScalar(s);
      if (fuel.shakeT > 0) {
        fuel.shakeT -= dt;
        fuel.port.rotateZ(Math.sin(fuel.shakeT * 40) * 0.12 * Math.max(0, fuel.shakeT));
      }
    }
    updateHose();
  }

  // Camera framing for the fuel station: rear-left quarter, sees port + pump + nozzles.
  function fuelCamera(desiredCam, desiredLook, { w, h, isLandMobile }) {
    scaleFuelBadges();
    playerRig.root.updateMatrixWorld(true);
    const port = fuel.port ? portWorld(new THREE.Vector3()) : carLocalToWorld(-0.95, 0.9, 1.385);
    const portrait = w <= 680 && !isLandMobile;
    // v70: close on the open fuel door so its badge reads, while the docked nozzle and rear fender stay in frame.
    const center = port.clone();
    center.y = 0.92;
    const dir = new THREE.Vector3(-0.72, 0, 0.69).transformDirection(playerRig.root.matrixWorld).normalize();
    const dist = isLandMobile ? 1.55 : (portrait ? 3.15 : 2.8);
    desiredCam.copy(center).addScaledVector(dir, dist);
    desiredCam.y = isLandMobile ? 1.55 : 1.7;
    desiredLook.copy(center);
    desiredLook.y = 0.9;
  }

  // ======================================================================
  // 2C STICKER STAMP
  // ======================================================================
  const stickers = {
    ready: false,
    active: false,
    selected: 'sun',
    placed: [], // { id, mesh, pos:[], normal:[] }
    stamper: null,
    stampAnim: null,
    textures: {},
    group: new THREE.Group(),
    busy: false,
  };
  stickers.group.name = 'car_stickers';

  const texLoader = new THREE.TextureLoader();
  function loadStickerTextures() {
    return Promise.all(STICKER_IDS.map((id) => new Promise((resolve) => {
      texLoader.load(artUrl('stickers/sticker_' + id + '.png?v=70'), (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        stickers.textures[id] = t;
        // v68: restored decals created before this PNG arrived get their texture now.
        for (const s of stickers.placed) {
          if (s.id === id && s.mesh && s.mesh.material) {
            s.mesh.material.map = t;
            s.mesh.material.needsUpdate = true;
            s.mesh.visible = true;
          }
        }
        resolve(t);
      }, undefined, () => resolve(null));
    })));
  }

  function makeDecal(id) {
    const mat = new THREE.MeshBasicMaterial({
      map: stickers.textures[id] || null,
      transparent: true,
      alphaTest: 0.1,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), mat);
    m.name = 'sticker_decal_' + id;
    // v68: never flash a solid white untextured square while the PNG is still loading.
    if (!stickers.textures[id]) m.visible = false;
    m.renderOrder = 4;
    return m;
  }

  function orientDecal(mesh, pos, normal) {
    const n = new THREE.Vector3().fromArray(normal).normalize();
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    mesh.position.fromArray(pos).addScaledVector(n, 0.015);
  }

  function attachGroup() {
    const host = chassis();
    if (stickers.group.parent !== host) host.add(stickers.group);
  }

  function persistStickers() {
    ctx.saveCarBuild({ stickers: stickers.placed.map((s) => ({ id: s.id, pos: s.pos, normal: s.normal })) });
  }

  function addSticker(id, pos, normal, { save = true, animate = false } = {}) {
    attachGroup();
    const mesh = makeDecal(id);
    orientDecal(mesh, pos, normal);
    stickers.group.add(mesh);
    const rec = { id, mesh, pos: pos.slice(), normal: normal.slice() };
    stickers.placed.push(rec);
    if (animate) {
      mesh.scale.setScalar(0.2);
      tween(0.32, (e) => { mesh.scale.setScalar(0.2 + 0.8 * e + Math.sin(e * Math.PI) * 0.18); }, () => mesh.scale.setScalar(1), (k) => k, 'sticker');
    }
    while (stickers.placed.length > MAX_STICKERS) {
      const old = stickers.placed.shift();
      fadeOutSticker(old.mesh);
    }
    if (save) persistStickers();
    return rec;
  }

  function fadeOutSticker(mesh) {
    const mat = mesh.material;
    mat.transparent = true;
    tween(0.4, (e) => { mat.opacity = 1 - e; }, () => {
      stickers.group.remove(mesh);
      mesh.geometry.dispose();
      mat.dispose();
    }, (k) => k, 'sticker');
  }

  function restoreStickers(list) {
    if (!Array.isArray(list)) return;
    for (const s of list) {
      if (!s || !STICKER_IDS.includes(s.id) || !Array.isArray(s.pos) || !Array.isArray(s.normal)) continue;
      addSticker(s.id, s.pos.map(Number), s.normal.map(Number), { save: false });
    }
  }

  function clearStickers() {
    for (const s of stickers.placed) {
      stickers.group.remove(s.mesh);
      s.mesh.geometry.dispose();
      s.mesh.material.dispose();
    }
    stickers.placed.length = 0;
    persistStickers();
    audio.playPopStamp(0.8);
  }

  function undoSticker() {
    const last = stickers.placed.pop();
    if (!last) { audio.playPopStamp(0.7); return; }
    fadeOutSticker(last.mesh);
    persistStickers();
    audio.playPopStamp(0.9);
  }

  function selectSticker(id) {
    if (!STICKER_IDS.includes(id)) return;
    stickers.selected = id;
    document.querySelectorAll('.sticker-pick-btn').forEach((b) => b.classList.toggle('active', b.dataset.sticker === id));
    audio.playPopStamp(1.05);
  }

  function carMeshes() {
    const host = playerRig.root;
    const out = [];
    host.updateMatrixWorld(true);
    host.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      let p = o, skip = false;
      while (p && p !== host.parent) {
        const nm = p.name || '';
        if (/^wheel_|sticker_decal|fuel_port|mud|shadow|glow|sparkle|driver_/i.test(nm)) { skip = true; break; }
        if (p.visible === false) { skip = true; break; }
        p = p.parent;
      }
      if (!skip && o.material && !(o.material.transparent && o.material.opacity < 0.5)) out.push(o);
    });
    return out;
  }

  function stampAt(clientX, clientY) {
    if (!stickers.active) return false;
    ndc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(carMeshes(), false);
    const hit = hits.find((h) => h.face);
    if (!hit) return false;
    const nWorld = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
    if (nWorld.dot(raycaster.ray.direction) > 0) nWorld.negate();
    const host = chassis();
    host.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(host.matrixWorld).invert();
    const posLocal = hit.point.clone().applyMatrix4(inv);
    const nLocal = nWorld.clone().transformDirection(inv).normalize();
    const id = stickers.selected;
    playStampAnim(hit.point.clone(), nWorld.clone(), () => {
      addSticker(id, posLocal.toArray(), nLocal.toArray(), { animate: true });
    });
    audio.playStickerPop && audio.playStickerPop();
    ctx.hopCar(0.2);
    for (let i = 0; i < 4; i++) ctx.spawnFairySparkle(hit.point);
    ctx.spawnSplatter(clientX, clientY, 0xFFD93D, 8);
    ctx.recordSkill && ctx.recordSkill('Sticker Stamp');
    return true;
  }

  function playStampAnim(point, normal, onPress) {
    const st = stickers.stamper;
    if (!st) { onPress(); return; }
    if (stickers.stampAnim) {
      const i = tweens.indexOf(stickers.stampAnim);
      if (i >= 0) tweens.splice(i, 1);
    }
    st.visible = true;
    st.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    const start = point.clone().addScaledVector(normal, 0.75);
    const press = point.clone().addScaledVector(normal, 0.02);
    let pressed = false;
    stickers.stampAnim = tween(0.62, (e, k) => {
      // down fast (0..0.45), hold, lift (0.6..1)
      let d;
      if (k < 0.45) d = easeOut(k / 0.45);
      else if (k < 0.62) d = 1;
      else d = 1 - easeInOut((k - 0.62) / 0.38);
      st.position.lerpVectors(start, press, d);
      const squash = k >= 0.42 && k < 0.62 ? 0.86 : 1;
      st.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash));
      if (!pressed && k >= 0.45) { pressed = true; onPress(); }
    }, () => {
      if (!pressed) onPress();
      st.visible = false;
      st.scale.setScalar(1);
      stickers.stampAnim = null;
    }, (k) => k, 'sticker');
  }

  async function loadStickers() {
    const [stamper] = await Promise.all([loadProp('prop_sticker_stamper'), loadStickerTextures()]);
    if (stamper) {
      stickers.stamper = stamper;
      stamper.visible = false;
      scene.add(stamper);
    }
    stickers.ready = true;
    attachGroup();
  }

  function enterStickers() {
    stickers.active = true;
    document.querySelectorAll('.sticker-pick-btn').forEach((b) => b.classList.toggle('active', b.dataset.sticker === stickers.selected));
  }
  function leaveStickers() {
    stickers.active = false;
    if (stickers.stamper) stickers.stamper.visible = false;
  }

  // Tab-switch / garage-close guard: cancel motion, settle state, clear busy flags.
  function cancelMotion() {
    for (const id of timers) clearTimeout(id);
    timers.clear();
    for (let i = tweens.length - 1; i >= 0; i--) {
      if (tweens[i].tag === 'fuel' || tweens[i].tag === 'sticker' || tweens[i].tag === 'fueldoor') tweens.splice(i, 1);
    }
    fuel.busy = false;
    fuel.holding = false;
    fuel.flyingKey = null;
    if (fuel.ready) {
      if (fuel.beat === 'fly') { fuel.beat = 'match'; holsterAll(); }
      else if (fuel.beat === 'returning' || fuel.beat === 'closing') { fuel.beat = 'full'; fuel.docked = null; holsterAll(); fuel.celebrated = true; }
      else if (fuel.beat === 'match') holsterAll();
      if (fuel.docked && fuel.nozzles[fuel.docked]) {
        const pose = dockPose(fuel.docked);
        fuel.nozzles[fuel.docked].position.copy(pose.pos);
        fuel.nozzles[fuel.docked].quaternion.copy(pose.quat);
      }
      for (const k of FUEL_KEYS) if (fuel.nozzles[k]) fuel.nozzles[k].rotation.z = fuel.nozzles[k].rotation.z; // keep
      syncFuelUI();
    }
    if (stickers.stamper) { stickers.stamper.visible = false; stickers.stamper.scale.setScalar(1); }
    stickers.stampAnim = null;
    stickers.busy = false;
    for (const s of stickers.placed) s.mesh.scale.setScalar(1);
  }

  function onTab(tab) {
    if (tab === 'fuel') enterFuel(); else if (fuel.active) leaveFuel();
    if (tab === 'stickers') enterStickers(); else if (stickers.active) leaveStickers();
  }

  // UI wiring
  document.querySelectorAll('.fuel-nozzle-btn').forEach((btn) => {
    btn.addEventListener('click', () => { audio.unlock(); chooseNozzle(btn.dataset.fuel, btn); });
  });
  const fillBtn = ui.fillBtn;
  if (fillBtn) {
    let downAt = 0;
    fillBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.unlock();
      if (fuel.beat !== 'fill') return;
      fuel.holding = true;
      downAt = performance.now();
      fillBtn.classList.add('pumping');
    });
    const release = () => {
      if (!fuel.holding) { fillBtn.classList.remove('pumping'); return; }
      fuel.holding = false;
      fillBtn.classList.remove('pumping');
      // short press = a tap: +25%
      if (performance.now() - downAt < 260) pumpTap();
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
  }
  const againBtn = document.getElementById('btn-fuel-again');
  if (againBtn) againBtn.addEventListener('click', () => { audio.unlock(); fillAgain(); });

  document.querySelectorAll('.sticker-pick-btn').forEach((btn) => {
    btn.addEventListener('click', () => { audio.unlock(); selectSticker(btn.dataset.sticker); });
  });
  const clearBtn = document.getElementById('btn-sticker-clear');
  if (clearBtn) clearBtn.addEventListener('click', () => { audio.unlock(); undoSticker(); });

  loadFuel();
  loadStickers();

  return {
    fuel,
    stickers,
    onTab,
    cancelMotion,
    fuelTap3D,
    stampAt,
    clearStickers,
    restoreStickers,
    fuelCamera,
    celebrateFuel,
    update(dt, time) {
      stepTweens(dt);
      updateFuel(dt, time);
    },
    state: () => ({
      fuelReady: fuel.ready, fuelBeat: fuel.beat, fuelTarget: fuel.target, fuelDocked: fuel.docked,
      fuelLevel: +fuel.level.toFixed(3), fuelBarY: fuel.levelBar ? +fuel.levelBar.scale.y.toFixed(3) : null,
      fuelBusy: fuel.busy, fuelHolding: fuel.holding, fills: fuel.fills,
      portVisible: !!(fuel.port && fuel.port.visible), pumpVisible: fuel.root.visible,
      doorLidY: fuel.lid ? +fuel.lid.rotation.y.toFixed(3) : null, doorOpen: fuel.doorOpen,
      tetherVisible: !!(fuel.tether && fuel.tether.visible), celebrated: fuel.celebrated,
      badges: Object.fromEntries(FUEL_KEYS.map((k) => [k, !!(fuel.badges[k] && fuel.badges[k].visible)])),
      portPos: fuel.port ? fuel.port.position.toArray().map((v) => +v.toFixed(3)) : null,
      portRotY: fuel.port ? +fuel.port.rotation.y.toFixed(4) : null,
      portParent: fuel.port && fuel.port.parent ? fuel.port.parent.name : null,
      dockCheck: (() => {
        const k = fuel.docked; if (!k || !fuel.nozzles[k]) return null;
        const tip = fuel.nozzles[k].getObjectByName('spout_tip');
        if (!tip) return null;
        const t = tip.getWorldPosition(new THREE.Vector3());
        const pw = portWorld(new THREE.Vector3());
        const tl = fuel.port.worldToLocal(t.clone());
        return { tipLocal: tl.toArray().map((v) => +v.toFixed(3)), dist: +t.distanceTo(pw).toFixed(3) };
      })(),
      ringHex: fuel.portRingMats[0] ? fuel.portRingMats[0].color.getHexString() : null,
      screen: (() => {
        const pr = (v) => { const s = v.project(camera); return [Math.round((s.x * 0.5 + 0.5) * window.innerWidth), Math.round((-s.y * 0.5 + 0.5) * window.innerHeight)]; };
        const o = {};
        if (fuel.port) o.door = pr(fuel.port.getWorldPosition(new THREE.Vector3()));
        const bk = FUEL_KEYS.find((k) => fuel.badges[k] && fuel.badges[k].visible);
        if (bk) o.badge = pr(fuel.badges[bk].getWorldPosition(new THREE.Vector3()));
        if (fuel.tether) o.cap = pr(fuel.tether.getWorldPosition(new THREE.Vector3()));
        if (fuel.pump) o.pump = pr(fuel.pump.getWorldPosition(new THREE.Vector3()));
        return o;
      })(),
      portAnchor: fuel.portAnchorLocal.toArray().map((v) => +v.toFixed(3)),
      portNormal: fuel.portNormalLocal ? fuel.portNormalLocal.toArray().map((v) => +v.toFixed(2)) : null,
      ringMats: fuel.portRingMats.length,
      nozzleScreen: Object.fromEntries(FUEL_KEYS.map((k) => {
        const n = fuel.nozzles[k];
        if (!n) return [k, null];
        const s = n.getWorldPosition(new THREE.Vector3()).project(camera);
        return [k, [Math.round((s.x * 0.5 + 0.5) * window.innerWidth), Math.round((-s.y * 0.5 + 0.5) * window.innerHeight)]];
      })),
      stickersReady: stickers.ready, stickerSel: stickers.selected, stickerCount: stickers.placed.length,
      stickerParent: stickers.group.parent ? stickers.group.parent.name : null,
      stickerIds: stickers.placed.map((s) => s.id),
      texLoaded: Object.keys(stickers.textures).length,
    }),
  };
}
