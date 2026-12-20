// Cartoon Driver (.glb) & Roof Topper Registry (DESIGN_BIBLE.md Sections 4 & 9).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const artUrl = (p) => new URL(`../art/${p}`, import.meta.url).href;

const registry = new Map();
const glbCache = new Map();
const loader = new GLTFLoader();

export function registerCharacter(id, def) {
  registry.set(id, {
    id,
    name: def.name ?? id,
    emoji: def.emoji ?? '⭐',
    slot: def.slot ?? 'seat',
    glbUrl: def.glbUrl ?? null,
    build: def.build ?? null,
  });
}

export function listCharacters(slot = null) {
  const all = Array.from(registry.values());
  return slot ? all.filter((c) => c.slot === slot) : all;
}

function buildFallbackDriver(colorHex) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), mat);
  body.position.y = 0.22;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), mat);
  head.name = 'head';
  head.position.y = 0.54;
  g.add(body, head);
  return g;
}

function buildStarAntenna() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.035, 0.36, 10),
    new THREE.MeshStandardMaterial({ color: 0xDCE3EA, metalness: 0.4, roughness: 0.35 })
  );
  pole.position.y = 0.18;
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshStandardMaterial({ color: 0xFFD93D, emissive: 0xFFB020, emissiveIntensity: 0.35, roughness: 0.3 })
  );
  star.name = 'spinner';
  star.position.y = 0.40;
  g.add(pole, star);
  return g;
}

function buildPropellerTopper() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.16, 0.14, 12),
    new THREE.MeshStandardMaterial({ color: 0x3B9AE1, roughness: 0.4 })
  );
  base.position.y = 0.07;
  const rotor = new THREE.Group();
  rotor.name = 'spinner';
  rotor.position.y = 0.18;
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xF6C844, roughness: 0.35 });
  rotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 0.11), bladeMat));
  rotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.62), bladeMat));
  g.add(base, rotor);
  return g;
}

function buildFriendlySiren() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.10, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xFFF8EA, roughness: 0.4 })
  );
  base.position.y = 0.05;
  const red = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xFF4D4D, emissive: 0xFF2222, emissiveIntensity: 0.9, roughness: 0.25 })
  );
  red.name = 'siren_l';
  red.position.set(-0.15, 0.14, 0);
  const blue = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x3B9AE1, emissive: 0x2288FF, emissiveIntensity: 0.9, roughness: 0.25 })
  );
  blue.name = 'siren_r';
  blue.position.set(0.15, 0.14, 0);
  g.add(base, red, blue);
  return g;
}

function buildCrownTopper() {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xFFD93D, metalness: 0.45, roughness: 0.25 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.16, 16), gold);
  band.position.y = 0.08;
  g.add(band);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 8), gold);
    spike.position.set(Math.cos(a) * 0.18, 0.22, Math.sin(a) * 0.18);
    g.add(spike);
  }
  return g;
}

// 3 Cartoon Drivers from Rig (/art/characters/*.glb)
registerCharacter('driver_bear', {
  name: 'Bear',
  emoji: '🐻',
  slot: 'seat',
  glbUrl: artUrl('characters/driver_bear.glb'),
  build: () => buildFallbackDriver(0xC98A55),
});
registerCharacter('driver_bunny', {
  name: 'Bunny',
  emoji: '🐰',
  slot: 'seat',
  glbUrl: artUrl('characters/driver_bunny.glb'),
  build: () => buildFallbackDriver(0xF5F0EA),
});
registerCharacter('driver_dino', {
  name: 'Dino',
  emoji: '🦕',
  slot: 'seat',
  glbUrl: artUrl('characters/driver_dino.glb'),
  build: () => buildFallbackDriver(0x62C370),
});
registerCharacter('driver_cat', {
  name: 'Cat',
  emoji: '🐱',
  slot: 'seat',
  glbUrl: artUrl('characters/driver_cat.glb'),
  build: () => buildFallbackDriver(0xFF9F43),
});
registerCharacter('driver_panda', {
  name: 'Panda',
  emoji: '🐼',
  slot: 'seat',
  glbUrl: artUrl('characters/driver_panda.glb'),
  build: () => buildFallbackDriver(0xF5F6FA),
});
registerCharacter('driver_robot', {
  name: 'Robot',
  emoji: '🤖',
  slot: 'seat',
  glbUrl: artUrl('characters/driver_robot.glb'),
  build: () => buildFallbackDriver(0x54C7EC),
});

// Roof Toppers (character_roof_anchor)
registerCharacter('star_antenna', { name: 'Star', emoji: '⭐', slot: 'roof', build: buildStarAntenna });
registerCharacter('propeller', { name: 'Propeller', emoji: '🚁', slot: 'roof', build: buildPropellerTopper });
registerCharacter('siren', { name: 'Siren', emoji: '🚨', slot: 'roof', build: buildFriendlySiren });
registerCharacter('crown', { name: 'Crown', emoji: '👑', slot: 'roof', build: buildCrownTopper });
registerCharacter('none', { name: 'None', emoji: '✖️', slot: 'roof', build: () => new THREE.Group() });


export async function loadDriverModel(id) {
  const def = registry.get(id);
  if (!def) return null;
  if (def.glbUrl) {
    try {
      if (!glbCache.has(def.glbUrl)) {
        const gltf = await loader.loadAsync(def.glbUrl);
        gltf.scene.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        glbCache.set(def.glbUrl, gltf.scene);
      }
      return glbCache.get(def.glbUrl).clone(true);
    } catch {
      return def.build ? def.build() : null;
    }
  }
  return def.build ? def.build() : null;
}

export async function mountCharacter(carRig, id) {
  const def = registry.get(id);
  if (!def) return null;
  const anchor = def.slot === 'roof' ? carRig.roofAnchor : carRig.seatAnchor;
  if (!anchor) return null;

  while (anchor.children.length) anchor.remove(anchor.children[0]);
  if (id === 'none') return null;

  let obj = null;
  if (def.glbUrl) {
    try {
      if (!glbCache.has(def.glbUrl)) {
        const gltf = await loader.loadAsync(def.glbUrl);
        gltf.scene.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        glbCache.set(def.glbUrl, gltf.scene);
      }
      obj = glbCache.get(def.glbUrl).clone(true);
    } catch {
      obj = def.build ? def.build() : null;
    }
  } else if (def.build) {
    obj = def.build();
  }
  if (!obj) return null;
  let baseY = 0;
  if (def.slot === 'seat') {
    // Rig's updated car_player.glb places character_seat_anchor at (0, 0.54, 0.14) under a 1.59m roof
    const scale = id === 'driver_bunny' ? 0.92 : 1.0;
    baseY = 0;
    obj.scale.setScalar(scale);
    obj.position.set(0, baseY, 0);
  }
  anchor.add(obj);
  return { id, obj, slot: def.slot, baseY, cheerTimer: 0 };
}

export function updateMountedCharacter(mounted, { steer = 0, speed = 0, time = 0, dt = 1 / 60, cheer = false }) {
  if (!mounted || !mounted.obj) return;
  if (cheer) mounted.cheerTimer = 1.4;
  if (mounted.cheerTimer > 0) mounted.cheerTimer = Math.max(0, mounted.cheerTimer - dt);

  const spinner = mounted.obj.getObjectByName('spinner');
  if (spinner) spinner.rotation.y += (3.5 + speed * 0.8) * dt;

  const sirenL = mounted.obj.getObjectByName('siren_l');
  const sirenR = mounted.obj.getObjectByName('siren_r');
  if (sirenL && sirenR) {
    const flip = Math.floor(time * 5) % 2 === 0;
    sirenL.material.emissiveIntensity = flip ? 2.2 : 0.1;
    sirenR.material.emissiveIntensity = flip ? 0.1 : 2.2;
  }

  if (mounted.slot === 'seat') {
    const baseY = mounted.baseY ?? 0;
    const bounceAmp = mounted.cheerTimer > 0 ? 0.038 : 0.012 + Math.min(0.016, speed * 0.0014);
    mounted.obj.position.y = baseY + Math.abs(Math.sin(time * (mounted.cheerTimer > 0 ? 14 : 6))) * bounceAmp;
    mounted.obj.rotation.z = -steer * 0.16;
  }
}

// Animate Rig's named character joints (head, arm_l, arm_r, ear_l, ear_r, tail)
export function animateHeroJoints(model, time = 0, excite = 0) {
  if (!model) return;
  const ex = Math.max(0, Math.min(1, excite));
  const head = model.getObjectByName('head');
  const armL = model.getObjectByName('arm_l');
  const armR = model.getObjectByName('arm_r');
  const earL = model.getObjectByName('ear_l');
  const earR = model.getObjectByName('ear_r');
  const tail = model.getObjectByName('tail');

  if (head) {
    head.rotation.z = Math.sin(time * 2.4) * (0.08 + ex * 0.14);
    head.rotation.y = Math.sin(time * 1.5) * 0.18;
    head.rotation.x = Math.sin(time * 3.2) * (0.04 + ex * 0.08);
  }
  if (armL) {
    armL.rotation.z = 0.28 + Math.sin(time * (4.2 + ex * 8)) * (0.22 + ex * 0.55);
    armL.rotation.x = -0.15 - ex * 0.35;
  }
  if (armR) {
    armR.rotation.z = -0.28 - Math.sin(time * (4.2 + ex * 8) + 0.6) * (0.22 + ex * 0.55);
    armR.rotation.x = -0.15 - ex * 0.35;
  }
  if (earL) earL.rotation.z = Math.sin(time * (3.6 + ex * 7)) * (0.10 + ex * 0.22);
  if (earR) earR.rotation.z = -Math.sin(time * (3.6 + ex * 7) + 0.4) * (0.10 + ex * 0.22);
  if (tail) tail.rotation.y = Math.sin(time * (5.0 + ex * 8)) * (0.35 + ex * 0.35);
}
