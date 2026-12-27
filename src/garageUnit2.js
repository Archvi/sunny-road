// Garage Unit 2 (v57): Tyre Change + 3-shape lug-nut matching, and the Under-the-Hood 3-piece Repair Box.
// Uses Rig's Units 2-3 GLB pack (native KHR_mesh_quantization, handled by GLTFLoader).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const NUT_KEYS = ['circle', 'triangle', 'star'];
const PART_KEYS = ['battery', 'spark', 'gear'];
const PART_NAMES = { battery: 'Battery', spark: 'Spark Plug', gear: 'Gear' };

const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const bounceOut = (t) => {
  const n1 = 7.5625, d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
};

export function createGarageUnit2(ctx) {
  const { scene, camera, playerRig, audio, artUrl } = ctx;
  const loader = new GLTFLoader();
  const tweens = [];
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();

  function tween(dur, onUpdate, onDone, ease = easeOut) {
    tweens.push({ t: 0, dur, onUpdate, onDone, ease });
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
      loader.load(artUrl(`props/${name}.glb?v=61`), (gltf) => {
        const m = gltf.scene;
        m.traverse((o) => {
          if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
        });
        resolve(m);
      }, undefined, (err) => { console.warn('[GarageU2] load failed', name, err); resolve(null); });
    });
  }
  function cloneMats(root) {
    root.traverse((o) => {
      if (o.isMesh && o.material) o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
    });
  }
  function setGlow(root, hex, intensity) {
    root.traverse((o) => {
      if (o.isMesh && o.material && 'emissive' in o.material) {
        o.material.emissive.setHex(intensity > 0 ? hex : 0x000000);
        o.material.emissiveIntensity = intensity;
      }
    });
  }
  function screenOf(obj) {
    if (!obj) return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.4 };
    obj.getWorldPosition(tmpV);
    tmpV.project(camera);
    return { x: (tmpV.x * 0.5 + 0.5) * window.innerWidth, y: (-tmpV.y * 0.5 + 0.5) * window.innerHeight };
  }
  function pickObjects(clientX, clientY, objects) {
    const list = objects.filter((o) => o && o.visible !== false);
    if (!list.length || clientX == null) return null;
    ndc.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(list, true);
    if (hits.length) return hits[0].object;
    // Forgiving toddler hitbox: nearest projected object within ~70px
    let best = null, bestD = 72;
    for (const o of list) {
      const s = screenOf(o);
      const d = Math.hypot(s.x - clientX, s.y - clientY);
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }
  function ownerOf(obj, owners) {
    let o = obj;
    while (o) {
      if (owners.has(o)) return o;
      o = o.parent;
    }
    return null;
  }
  function celebrate(x, y) {
    const cx = x ?? window.innerWidth * 0.5;
    const cy = y ?? window.innerHeight * 0.36;
    [0xFF595E, 0xFFCA3A, 0x8AC926, 0x1982C4, 0x9B6BFF].forEach((c) => ctx.spawnSplatter(cx, cy, c, 8));
    ctx.spawnBubbles(cx, cy, 18);
  }
  // v59 tab-switch guard: every delayed station step goes through later() so it can be cancelled.
  const pendingTimers = new Set();
  function later(fn, ms) {
    const id = setTimeout(() => { pendingTimers.delete(id); fn(); }, ms);
    pendingTimers.add(id);
  }
  function cancelStationMotion() {
    for (const id of pendingTimers) clearTimeout(id);
    pendingTimers.clear();
    tweens.length = 0;
    tire.busy = false;
    fix.busy = false;
    tire.wrenchSpin = 0;
    fix.wrenchSpin = 0;
    if (fix.wrench) fix.wrench.visible = false;
    for (const f of fix.flying) scene.remove(f);
    fix.flying.clear();
  }

  function wobble(el) {
    if (!el) return;
    el.classList.remove('u2-wobble');
    void el.offsetWidth;
    el.classList.add('u2-wobble');
    setTimeout(() => el.classList.remove('u2-wobble'), 520);
  }
  function wobbleObj(obj) {
    if (!obj) return;
    const base = obj.rotation.z;
    tween(0.45, (e, k) => { obj.rotation.z = base + Math.sin(k * Math.PI * 4) * 0.22 * (1 - k); }, () => { obj.rotation.z = base; }, (k) => k);
  }

  // ======================================================================
  // TYRE CHANGE
  // ======================================================================
  const tire = {
    root: new THREE.Group(),
    ready: false,
    beat: 'pop',          // 'pop' | 'swap' | 'match' | 'done'
    popped: new Set(),
    matched: new Set(),
    busy: false,
    oldHub: null,
    newHub: null,
    tray: null,
    wrench: null,
    nuts: {},             // key -> nut object (the ones used on the hub / matched)
    trayNuts: {},         // key -> nut shown on tray during match beat
    rings: {},
    wrenchSpin: 0,
    activeKey: null,
  };
  tire.root.name = 'garage_u2_tyre_station';
  tire.root.visible = false;
  scene.add(tire.root);

  const traySlots = { circle: -0.62, triangle: 0, star: 0.62 };

  async function loadTire() {
    const [hub, tray, wrench, ...nutModels] = await Promise.all([
      loadProp('prop_wheel_hub_3nut'), loadProp('prop_parts_tray'), loadProp('prop_toy_wrench'),
      ...NUT_KEYS.map((k) => loadProp('prop_lug_nut_' + k)),
    ]);
    if (!hub) return;
    tire.oldHub = hub;
    tire.newHub = hub.clone(true);
    tire.root.add(tire.oldHub, tire.newHub);
    tire.newHub.visible = false;
    if (tray) { tire.tray = tray; tray.position.set(0, 0, 1.25); tire.root.add(tray); }
    if (wrench) {
      tire.wrench = new THREE.Group();
      wrench.rotation.z = 0.35;
      tire.wrench.add(wrench);
      tire.wrench.position.set(1.45, 0.34, 1.0);
      tire.wrench.scale.setScalar(0.8);
      tire.root.add(tire.wrench);
    }
    NUT_KEYS.forEach((k, i) => {
      const model = nutModels[i];
      if (!model) return;
      const nut = model;
      tire.nuts[k] = nut;
      const socket = tire.oldHub.getObjectByName('socket_' + k);
      if (socket) socket.add(nut);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.3, 0.035, 10, 40),
        new THREE.MeshStandardMaterial({ color: 0xFFF176, emissive: 0xFFD93D, emissiveIntensity: 1.2, roughness: 0.4 })
      );
      ring.position.z = 0.03;
      ring.visible = false;
      if (socket) socket.add(ring);
      tire.rings[k] = ring;
      const trayNut = model.clone(true);
      trayNut.visible = false;
      tire.root.add(trayNut);
      tire.trayNuts[k] = trayNut;
    });
    tire.ready = true;
    resetTire();
  }

  function placeTrayNut(k) {
    const n = tire.trayNuts[k];
    if (!n) return;
    n.position.set(traySlots[k], 0.2 + (k === 'circle' ? 0.215 : 0.2), 1.25 + 0.02);
    n.rotation.set(0, 0, 0);
    n.scale.setScalar(1);
  }

  function resetTire() {
    if (!tire.ready) { tire.beat = 'pop'; tire.popped = new Set(); tire.matched = new Set(); return; }
    tire.beat = 'pop';
    tire.popped = new Set();
    tire.matched = new Set();
    tire.busy = false;
    tire.oldHub.visible = true;
    tire.oldHub.position.set(0, 0, 0);
    tire.oldHub.rotation.set(0, 0, 0);
    tire.newHub.visible = false;
    tire.newHub.position.set(0, 0, 0);
    for (const k of NUT_KEYS) {
      const nut = tire.nuts[k];
      const socket = tire.oldHub.getObjectByName('socket_' + k);
      if (nut && socket) {
        socket.add(nut);
        nut.position.set(0, 0, 0);
        nut.rotation.set(0, 0, 0);
        nut.scale.setScalar(1);
        nut.visible = true;
      }
      if (tire.rings[k]) tire.rings[k].visible = false;
      const tn = tire.trayNuts[k];
      if (tn) { tn.visible = false; placeTrayNut(k); }
    }
    syncTireUI();
  }

  function spinWrench(turns = 2) {
    tire.wrenchSpin = Math.PI * 2 * turns;
    try { audio.playWrenchClick(2); } catch {}
  }

  function trayTargetWorld(k, out) {
    out.set(traySlots[k], 0.2 + (k === 'circle' ? 0.215 : 0.2), 1.25);
    return tire.root.localToWorld(out);
  }

  function popNut(key) {
    if (!tire.ready || tire.beat !== 'pop' || tire.busy) return;
    let k = key && !tire.popped.has(key) ? key : NUT_KEYS.find((x) => !tire.popped.has(x));
    if (!k) return;
    const nut = tire.nuts[k];
    if (!nut) return;
    tire.busy = true;
    tire.popped.add(k);
    spinWrench(1.5);
    tire.root.attach(nut);
    const start = nut.position.clone();
    const end = trayTargetWorld(k, new THREE.Vector3());
    const lift = start.clone().add(new THREE.Vector3(0, 0.25, 0.55));
    tween(0.7, (e) => {
      // out of socket, then arc into the tray
      if (e < 0.35) {
        nut.position.lerpVectors(start, lift, e / 0.35);
      } else {
        const u = (e - 0.35) / 0.65;
        nut.position.lerpVectors(lift, end, u);
        nut.position.y += Math.sin(u * Math.PI) * 0.45;
      }
      nut.rotation.z = e * Math.PI * 3;
    }, () => {
      nut.rotation.z = 0;
      nut.position.copy(end);
      const s = screenOf(nut);
      ctx.spawnBubbles(s.x, s.y, 8);
      const n = tire.popped.size;
      ctx.kidSay(String(n));
      if (n >= 3) slideOldTyreOff();
      else { tire.busy = false; syncTireUI(); }
    });
    syncTireUI();
  }

  function slideOldTyreOff() {
    const hub = tire.oldHub;
    tween(0.8, (e) => {
      hub.position.x = e * 3.4;
      hub.rotation.z = -e * 1.2;
    }, () => {
      hub.visible = false;
      for (const k of NUT_KEYS) if (tire.nuts[k]) tire.nuts[k].visible = false;
      tire.beat = 'swap';
      tire.busy = false;
      try { audio.playPopStamp(0.9); } catch {}
      syncTireUI();
    }, easeInOut);
  }

  function swapNewTyre() {
    if (!tire.ready || tire.beat !== 'swap' || tire.busy) return;
    tire.busy = true;
    const hub = tire.newHub;
    hub.visible = true;
    hub.position.set(-3.6, 0, 0);
    hub.rotation.set(0, 0, 0);
    try { audio.playPopStamp(1.2); } catch {}
    tween(0.85, (e) => {
      hub.position.x = -3.6 * (1 - e);
    }, () => {
      hub.position.x = 0;
      tween(0.45, (e, k) => {
        hub.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.08);
        hub.position.y = Math.sin(k * Math.PI) * 0.12;
      }, () => {
        hub.scale.setScalar(1);
        hub.position.y = 0;
        tire.beat = 'match';
        tire.busy = false;
        for (const k of NUT_KEYS) {
          const tn = tire.trayNuts[k];
          if (tn) { placeTrayNut(k); tn.visible = true; tn.scale.setScalar(0.01); }
          tween(0.35, (e2) => { if (tn) tn.scale.setScalar(Math.max(0.01, e2)); }, null, bounceOut);
        }
        ctx.kidSay('Match the shapes!');
        syncTireUI();
      }, (k) => k);
    }, easeOut);
    syncTireUI();
  }

  function nextActiveSocket() {
    return NUT_KEYS.find((k) => !tire.matched.has(k)) || null;
  }

  function matchNut(key, btnEl) {
    if (!tire.ready || tire.beat !== 'match' || tire.busy) return;
    if (tire.matched.has(key)) return;
    const active = nextActiveSocket();
    if (key !== active) {
      wobble(btnEl || document.querySelector(`.tire-nut-btn[data-nut="${key}"]`));
      wobbleObj(tire.trayNuts[key]);
      try { audio.playPopStamp(0.7); } catch {}
      return;
    }
    tire.busy = true;
    const nut = tire.trayNuts[key];
    const socket = tire.newHub.getObjectByName('socket_' + key);
    const start = nut.position.clone();
    const end = new THREE.Vector3();
    socket.getWorldPosition(end);
    tire.root.worldToLocal(end);
    tween(0.55, (e) => {
      nut.position.lerpVectors(start, end, e);
      nut.position.y += Math.sin(e * Math.PI) * 0.5;
      nut.position.z += Math.sin(e * Math.PI) * 0.3;
    }, () => {
      socket.attach(nut);
      nut.position.set(0, 0, 0.25);
      tween(0.25, (e) => { nut.position.z = 0.25 * (1 - e); }, () => { nut.position.z = 0; });
      spinWrench(2);
      try { audio.playFairyChime(); } catch {}
      const s = screenOf(nut);
      ctx.spawnSplatter(s.x, s.y, 0xFFD93D, 10);
      tire.matched.add(key);
      if (tire.matched.size >= 3) {
        later(() => {
          tire.beat = 'done';
          tire.busy = false;
          celebrate();
          try { audio.playLapChime(); } catch {}
          ctx.hopCar(0.4);
          ctx.markTireDone();
          ctx.kidSay('All done! Great job!');
          syncTireUI();
        }, 650);
      } else {
        tire.busy = false;
      }
      syncTireUI();
    }, easeInOut);
    syncTireUI();
  }

  const tireTitle = document.getElementById('tire-step-title');
  const tireSub = document.getElementById('tire-step-sub');
  const btnTireAction = document.getElementById('btn-tire-action');
  const tireNutRow = document.getElementById('tire-nut-row');
  const btnTireNext = document.getElementById('btn-tire-next');

  function syncTireUI() {
    if (!btnTireAction) return; // v59: prompt text removed (zero-text UI)
    const b = tire.beat;
    btnTireAction.style.display = (b === 'match') ? 'none' : '';
    if (tireNutRow) tireNutRow.style.display = (b === 'match') ? 'flex' : 'none';
    if (btnTireNext) btnTireNext.style.display = (b === 'done') ? '' : 'none';
    btnTireAction.className = 'fix-action-btn ' + (b === 'pop' ? 'beat1' : b === 'swap' ? 'beat2' : 'done');
    if (b === 'pop') btnTireAction.textContent = '🔧 Unscrew!';
    else if (b === 'swap') btnTireAction.textContent = '🛞 New Tire!';
    if (!tireTitle || !tireSub) {
      // zero-text: nothing to write
    } else if (b === 'pop') {
      tireTitle.textContent = `1. Pop off the 3 lug nuts! (${tire.popped.size}/3)`;
      tireSub.textContent = 'Tap the lug nuts or the button';
      btnTireAction.textContent = '🔧 Unscrew!';
    } else if (b === 'swap') {
      tireTitle.textContent = '2. Put on the new tire!';
      tireSub.textContent = 'Tap New Tire! or the hub';
      btnTireAction.textContent = '🛞 New Tire!';
    } else if (b === 'match') {
      const a = nextActiveSocket();
      const label = { circle: 'Red ●', triangle: 'Blue ▲', star: 'Yellow ★' }[a] || '';
      tireTitle.textContent = `3. Match the ${label}! (${tire.matched.size}/3)`;
      tireSub.textContent = 'Tap the nut that fits the glowing hole';
    } else {
      tireTitle.textContent = '✨ New Tire On!';
      tireSub.textContent = 'All 3 lug nuts locked tight!';
      btnTireAction.style.display = 'none';
    }
    document.querySelectorAll('.tire-nut-btn').forEach((btn) => {
      btn.classList.toggle('used', tire.matched.has(btn.dataset.nut));
      btn.classList.toggle('wanted', b === 'match' && btn.dataset.nut === nextActiveSocket());
    });
    const pill = document.getElementById('step-pill-tire');
    if (pill && b === 'done') pill.classList.add('done');
  }

  if (btnTireAction) btnTireAction.addEventListener('click', () => {
    audio.unlock();
    if (tire.beat === 'pop') popNut(null);
    else if (tire.beat === 'swap') swapNewTyre();
  });
  document.querySelectorAll('.tire-nut-btn').forEach((btn) => {
    btn.addEventListener('click', () => { audio.unlock(); matchNut(btn.dataset.nut, btn); });
  });

  function tireTap(clientX, clientY) {
    if (!tire.ready) return;
    if (tire.beat === 'pop') {
      const owners = new Map();
      for (const k of NUT_KEYS) if (tire.nuts[k] && !tire.popped.has(k)) owners.set(tire.nuts[k], k);
      const hit = pickObjects(clientX, clientY, [...owners.keys(), tire.oldHub]);
      const owner = hit ? ownerOf(hit, owners) : null;
      popNut(owner ? owners.get(owner) : null);
    } else if (tire.beat === 'swap') {
      swapNewTyre();
    } else if (tire.beat === 'match') {
      const owners = new Map();
      for (const k of NUT_KEYS) if (tire.trayNuts[k] && !tire.matched.has(k)) owners.set(tire.trayNuts[k], k);
      const hit = pickObjects(clientX, clientY, [...owners.keys()]);
      const owner = hit ? ownerOf(hit, owners) : null;
      if (owner) matchNut(owners.get(owner), null);
    }
  }

  function updateTire(dt, time, active) {
    tire.root.visible = active && tire.ready;
    if (!tire.root.visible) return;
    if (tire.wrenchSpin > 0 && tire.wrench) {
      const step = Math.min(tire.wrenchSpin, dt * 22);
      tire.wrench.children[0].rotation.z -= step;
      tire.wrenchSpin -= step;
    }
    const a = tire.beat === 'match' ? nextActiveSocket() : null;
    for (const k of NUT_KEYS) {
      const ring = tire.rings[k];
      if (!ring) continue;
      // rings live on old hub sockets; move to new hub socket when matching
      const wantHub = tire.newHub;
      const sock = wantHub.getObjectByName('socket_' + k);
      if (sock && ring.parent !== sock) sock.add(ring);
      ring.visible = a === k;
      if (ring.visible) {
        const p = 1 + Math.sin(time * 7) * 0.12;
        ring.scale.setScalar(p);
        ring.material.emissiveIntensity = 0.9 + 0.6 * Math.abs(Math.sin(time * 7));
      }
    }
    if (tire.beat === 'match') {
      for (const k of NUT_KEYS) {
        const tn = tire.trayNuts[k];
        if (tn && tn.visible && !tire.busy && tn.parent === tire.root) tn.rotation.y = Math.sin(time * 2 + NUT_KEYS.indexOf(k)) * 0.15;
      }
    }
  }

  // ======================================================================
  // REPAIR BOX (Fix)
  // ======================================================================
  const slotOf = (k) => (playerRig.engineSlots && playerRig.engineSlots[k]) || playerRig.root.getObjectByName("engine_slot_" + k) || null;
  const partOf = (k) => (playerRig.engineParts && playerRig.engineParts[k]) || playerRig.root.getObjectByName('engine_part_' + k) || null;

  const fix = {
    ready: false,
    root: new THREE.Group(),
    toolbox: null,
    lid: null,
    wrench: null,
    trayParts: {},
    slotParts: {},
    rings: {},
    idx: 0,
    phase: 'pick',     // 'pick' | 'tighten' | 'done'
    busy: false,
    installed: new Set(),
    wrenchSpin: 0,
    flying: new Set(),
  };
  fix.root.name = 'garage_u2_repair_box';
  fix.root.visible = false;
  playerRig.root.add(fix.root);

  async function loadFix() {
    const [tb, wrench, ...parts] = await Promise.all([
      loadProp('prop_repair_toolbox'), loadProp('prop_toy_wrench'), ...PART_KEYS.map((k) => loadProp('prop_part_' + k)),
    ]);
    if (!tb) return;
    fix.toolbox = tb;
    fix.root.add(tb);
    fix.lid = tb.getObjectByName('toolbox_lid');
    // place toolbox in front of the bumper (car front = -Z), turned so the open lid faces away from the camera? keep default
    tb.position.set(0, 0, -2.3);
    tb.scale.setScalar(0.8);
    if (wrench) {
      fix.wrench = new THREE.Group();
      wrench.scale.setScalar(0.42);
      fix.wrench.add(wrench);
      fix.wrench.visible = false;
      playerRig.root.add(fix.wrench);
    }
    PART_KEYS.forEach((k, i) => {
      const m = parts[i];
      if (!m) return;
      const anchor = tb.getObjectByName('tray_' + k);
      if (anchor) anchor.add(m);
      fix.trayParts[k] = m;
      const slotPart = m.clone(true);
      slotPart.visible = false;
      const slot = slotOf(k);
      if (slot) slot.add(slotPart);
      fix.slotParts[k] = slotPart;
    });
    for (const k of PART_KEYS) {
      const slot = slotOf(k);
      if (!slot) continue;
      let ring = slot.getObjectByName('engine_socket_ring_' + k);
      if (!ring) {
        // Optimizer merged ring names: the mint emissive collar is the ring mesh.
        ring = slot.children.find((c) => c.isMesh && c.material && c.material.emissive && c.material.emissive.getHex() !== 0) || null;
      }
      if (ring && ring.isMesh && ring.material) ring.material = ring.material.clone();
      fix.rings[k] = ring;
    }
    fix.ready = true;
  }

  function resetFix() {
    fix.idx = 0;
    fix.phase = 'pick';
    fix.busy = false;
    fix.installed = new Set();
    for (const k of PART_KEYS) {
      const tp = fix.trayParts[k];
      if (tp) { tp.visible = true; tp.scale.setScalar(1); }
      const sp = fix.slotParts[k];
      if (sp) { sp.visible = false; sp.position.set(0, 0, 0); }
      const built = partOf(k);
      if (built && built.userData.seatY != null) built.position.y = built.userData.seatY;
    }
    syncFixUI();
  }

  const fixTitle = document.getElementById('fix-step-title');
  const fixSub = document.getElementById('fix-step-sub');
  const btnFixAction = document.getElementById('btn-fix-action');
  const fixPartRow = document.getElementById('fix-part-row');

  function activeFixKey() { return PART_KEYS[fix.idx] || null; }

  function syncFixUI() {
    if (!btnFixAction) return; // v59: prompt text removed (zero-text UI)
    const done = fix.phase === 'done';
    if (fixPartRow) fixPartRow.style.display = done ? 'none' : 'flex';
    btnFixAction.style.display = (fix.phase === 'tighten' || done) ? '' : 'none';
    btnFixAction.className = 'fix-action-btn ' + (done ? 'done' : 'beat2');
    if (!fixTitle || !fixSub) {
      if (fix.phase === 'tighten') btnFixAction.textContent = '🔧 Tighten!';
      else if (fix.phase === 'done') btnFixAction.textContent = '🔁 Fix Again';
    } else if (fix.phase === 'pick') {
      const k = activeFixKey();
      fixTitle.textContent = `Put in the ${PART_NAMES[k]}! (${fix.installed.size}/3)`;
      fixSub.textContent = 'Tap the matching part in the Repair Box';
    } else if (fix.phase === 'tighten') {
      fixTitle.textContent = `Tighten the ${PART_NAMES[activeFixKey()]}!`;
      fixSub.textContent = 'Tap Tighten! or the part';
      btnFixAction.textContent = '🔧 Tighten!';
    } else {
      fixTitle.textContent = '✨ Engine Purring Smoothly!';
      fixSub.textContent = 'Hood closed — ready to roll!';
      btnFixAction.textContent = '🔁 Fix Again';
    }
    document.querySelectorAll('.fix-part-btn').forEach((btn) => {
      btn.classList.toggle('used', fix.installed.has(btn.dataset.part));
      btn.classList.toggle('wanted', fix.phase === 'pick' && btn.dataset.part === activeFixKey());
    });
    const pill = document.getElementById('step-pill-fix');
    if (pill && done) pill.classList.add('done');
  }

  function pickFixPart(key, btnEl) {
    if (!fix.ready || fix.phase !== 'pick' || fix.busy) return;
    if (fix.installed.has(key)) return;
    const active = activeFixKey();
    if (key !== active) {
      wobble(btnEl || document.querySelector(`.fix-part-btn[data-part="${key}"]`));
      wobbleObj(fix.trayParts[key]);
      try { audio.playPopStamp(0.7); } catch {}
      return;
    }
    fix.busy = true;
    const src = fix.trayParts[key];
    const dst = fix.slotParts[key];
    const slot = slotOf(key);
    // fly a temp clone from tray to slot in world space
    const fly = src.clone(true);
    scene.add(fly);
    fix.flying.add(fly);
    const flyScale0 = fly.scale.x;
    // v59: toolbox pieces are bigger than the shaped pockets; shrink as they fly in
    const flyScaleEnd = flyScale0 * (key === 'spark' ? 0.8 : 0.45);
    src.getWorldPosition(tmpV);
    fly.position.copy(tmpV);
    fly.quaternion.copy(src.getWorldQuaternion(new THREE.Quaternion()));
    const start = fly.position.clone();
    src.visible = false;
    try { audio.playPopStamp(1.15); } catch {}
    tween(0.7, (e) => {
      if (slot) slot.getWorldPosition(tmpV2); else tmpV2.copy(start).setY(start.y + 0.6);
      tmpV2.y += 0.02;
      fly.position.lerpVectors(start, tmpV2, e);
      fly.position.y += Math.sin(e * Math.PI) * 0.7;
      fly.scale.setScalar(flyScale0 + (flyScaleEnd - flyScale0) * e);
    }, () => {
      scene.remove(fly);
      fix.flying.delete(fly);
      // v59: seat Rig's built-in engine_part_* mesh, vertex-fitted to the shaped pocket
      const built = partOf(key);
      if (built) {
        built.visible = true;
        const baseY = built.userData.seatY ?? built.position.y;
        built.userData.seatY = baseY;
        built.position.y = baseY + 0.12;
        tween(0.22, (e) => { built.position.y = baseY + 0.12 * (1 - e); }, () => { built.position.y = baseY; });
      }
      if (dst) dst.visible = false;
      fix.phase = 'tighten';
      fix.busy = false;
      const s = screenOf(slot);
      ctx.spawnBubbles(s.x, s.y, 8);
      syncFixUI();
    }, easeInOut);
    syncFixUI();
  }

  function tightenFix() {
    if (!fix.ready || fix.busy) return;
    if (fix.phase === 'done') { resetFix(); return; }
    if (fix.phase !== 'tighten') return;
    fix.busy = true;
    const key = activeFixKey();
    const slot = slotOf(key);
    if (fix.wrench && slot) {
      slot.getWorldPosition(tmpV);
      playerRig.root.worldToLocal(tmpV);
      fix.wrench.position.set(tmpV.x + 0.55, tmpV.y + 0.55, tmpV.z - 0.05);
      fix.wrench.rotation.set(-Math.PI / 2.6, 0, 0);
      fix.wrench.visible = true;
    }
    fix.wrenchSpin = Math.PI * 4;
    try { audio.playWrenchClick(2); } catch {}
    later(() => {
      try { audio.playFairyChime(); } catch {}
      const s = screenOf(slot);
      ctx.spawnSplatter(s.x, s.y, 0xFFD93D, 10);
      fix.installed.add(key);
      if (fix.wrench) fix.wrench.visible = false;
      if (fix.installed.size >= 3) {
        fix.phase = 'done';
        fix.busy = false;
        celebrate();
        try { audio.playLapChime(); audio.playGasRev(); } catch {}
        ctx.hopCar(0.4);
        ctx.markFixDone();
        ctx.kidSay('Engine purring! Great job!');
      } else {
        fix.idx += 1;
        fix.phase = 'pick';
        fix.busy = false;
      }
      syncFixUI();
    }, 650);
    syncFixUI();
  }

  document.querySelectorAll('.fix-part-btn').forEach((btn) => {
    btn.addEventListener('click', () => { audio.unlock(); pickFixPart(btn.dataset.part, btn); });
  });

  function fixTap(clientX, clientY) {
    if (!fix.ready) return;
    if (fix.phase === 'done') return;
    if (fix.phase === 'tighten') { tightenFix(); return; }
    const owners = new Map();
    for (const k of PART_KEYS) if (fix.trayParts[k] && fix.trayParts[k].visible) owners.set(fix.trayParts[k], k);
    const hit = pickObjects(clientX, clientY, [...owners.keys()]);
    const owner = hit ? ownerOf(hit, owners) : null;
    if (owner) pickFixPart(owners.get(owner), null);
  }

  if (btnFixAction) btnFixAction.addEventListener('click', () => { audio.unlock(); tightenFix(); });

  function updateFix(dt, time, active) {
    fix.root.visible = active && fix.ready && fix.phase !== 'done';
    const slots = Object.fromEntries(PART_KEYS.map((k) => [k, slotOf(k)]));
    const parts = Object.fromEntries(PART_KEYS.map((k) => [k, partOf(k)]));
    if (!active) {
      for (const k of PART_KEYS) {
        if (fix.slotParts[k]) fix.slotParts[k].visible = false;
        if (parts[k]) parts[k].visible = true;
      }
      if (fix.wrench) fix.wrench.visible = false;
      return;
    }
    if (!fix.ready) return;
    // During the repair the bay starts empty; original parts come back once the hood closes.
    const repairing = fix.phase !== 'done';
    for (const k of PART_KEYS) {
      const seated = fix.installed.has(k) || (fix.phase === 'tighten' && k === activeFixKey());
      if (parts[k]) parts[k].visible = !repairing || seated;
      if (fix.slotParts[k]) fix.slotParts[k].visible = false;
      const ring = fix.rings[k];
      const slot = slots[k];
      const isActive = repairing && k === activeFixKey();
      if (slot) {
        slot.traverse((o) => {
          if (o.isMesh && o.material && 'emissive' in o.material && o !== ring) {
            o.material.emissive.setHex(isActive ? 0x22D3EE : 0x000000);
            o.material.emissiveIntensity = isActive ? 0.35 + 0.3 * Math.abs(Math.sin(time * 6)) : 0;
          }
        });
      }
      if (ring && ring.material && 'emissive' in ring.material) {
        ring.material.emissive.setHex(isActive ? 0x7CFFB2 : (fix.installed.has(k) || !repairing ? 0x34C759 : 0x2AAE9C));
        ring.material.emissiveIntensity = isActive ? 1.4 + 1.2 * Math.abs(Math.sin(time * 7)) : 0.35;
        const p = isActive ? 1 + Math.sin(time * 7) * 0.1 : 1;
        ring.scale.setScalar(p);
      }
      const tp = fix.trayParts[k];
      if (tp && tp.visible) {
        const want = isActive && fix.phase === 'pick';
        setGlow(tp, 0xFFF176, want ? 0.25 + 0.25 * Math.abs(Math.sin(time * 6)) : 0);
      }
    }
    if (fix.wrench && fix.wrench.visible && fix.wrenchSpin > 0) {
      const step = Math.min(fix.wrenchSpin, dt * 22);
      fix.wrench.children[0].rotation.z -= step;
      fix.wrenchSpin -= step;
    }
  }

  loadTire();
  loadFix();

  return {
    tire,
    fix,
    cancelStationMotion,
    resetTire,
    resetFix,
    tireTap,
    fixTap,
    syncTireUI,
    syncFixUI,
    update(dt, time, { tireActive, fixActive }) {
      stepTweens(dt);
      updateTire(dt, time, tireActive);
      updateFix(dt, time, fixActive);
    },
    tireDone: () => tire.beat === 'done',
    fixDone: () => fix.phase === 'done',
    state: () => ({
      tireReady: tire.ready, tireBeat: tire.beat, popped: [...tire.popped], matched: [...tire.matched], tireBusy: tire.busy,
      fixReady: fix.ready, fixPhase: fix.phase, fixIdx: fix.idx, installed: [...fix.installed], fixBusy: fix.busy,
      rings: Object.fromEntries(PART_KEYS.map((k) => [k, fix.rings[k] ? (fix.rings[k].name || 'mesh') : null])),
    }),
  };
}
