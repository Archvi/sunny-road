// Toy-diorama Three.js car rig supporting Rig's .glb cars (car_player.glb / car_guide.glb)
// with procedural fallback, 1st-person cockpit mode, 6 glossy paint colors, wheel scaling,
// and hood shape decals.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const PALETTE = {
  playerRed: 0xE84A43,
  playerBlue: 0x3B9AE1,
  playerYellow: 0xF6C844,
  playerGreen: 0x4CC764,
  playerPurple: 0x9B6BFF,
  playerOrange: 0xFF8C42,
  cream: 0xFFF8EA,
  rubber: 0x2F343A,
  chrome: 0xDCE3EA,
  glass: 0xBFE6F7,
  guideMint: 0x36B59F,
  amberOn: 0xFFB020,
  amberEmissive: 0xFF9900,
  amberOff: 0xB87A28,
  headlight: 0xFFFBE6,
  taillight: 0xE53935,
};

function makeWheel(radius, width, name) {
  const g = new THREE.Group();
  g.name = name;
  g.rotation.order = 'YXZ';
  const tireMat = new THREE.MeshStandardMaterial({ color: PALETTE.rubber, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: PALETTE.chrome, roughness: 0.35, metalness: 0.45 });
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 20), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  g.add(tire);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.03, 16), rimMat);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.05, radius * 0.85, 0.09), tireMat);
  g.add(spoke);
  return g;
}

function makeLamp(color, emissive, size, name) {
  const mat = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0.0, roughness: 0.25, metalness: 0.1 });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 14, 12), mat);
  mesh.scale.set(1.0, 0.9, 0.65);
  mesh.name = name;
  return mesh;
}

function ensureHoodDecal(root) {
  let decal = root.getObjectByName('hood_decal');
  if (decal) return decal;
  const mat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    side: THREE.DoubleSide,
  });
  decal = new THREE.Mesh(new THREE.PlaneGeometry(0.70, 0.70), mat);
  decal.name = 'hood_decal';
  decal.renderOrder = 4;
  decal.rotation.x = -Math.PI / 2;
  const hoodLid = root.getObjectByName('hood_lid');
  if (hoodLid) {
    // hood_lid pivot sits at (0, 1.005, -0.68); place decal flush on top of hinged hood
    decal.position.set(0, 0.082, -0.46);
    hoodLid.add(decal);
  } else {
    // Fallback for cars without hinged hood_lid
    decal.position.set(0, 1.078, -1.16);
    const host = root.getObjectByName('chassis_group') || root;
    host.add(decal);
  }
  return decal;
}

function ensureDashBlinkers(root) {
  let l = root.getObjectByName('dash_blink_l');
  let r = root.getObjectByName('dash_blink_r');
  if (!l || !r) {
    l = makeLamp(PALETTE.amberOff, PALETTE.amberEmissive, 0.048, 'dash_blink_l');
    l.position.set(-0.28, 0.98, -0.46);
    r = makeLamp(PALETTE.amberOff, PALETTE.amberEmissive, 0.048, 'dash_blink_r');
    r.position.set(0.28, 0.98, -0.46);
    const host = root.getObjectByName('chassis_group') || root;
    host.add(l, r);
  }
  return { l, r };
}

export function buildProceduralCar(kind = 'player', paintHex = null) {
  const isGuide = kind === 'guide';
  const W = isGuide ? 1.70 : 1.80;
  const H = isGuide ? 1.55 : 1.45;
  const L = isGuide ? 3.00 : 3.10;
  const wheelR = isGuide ? 0.36 : 0.38;
  const wheelbase = isGuide ? 1.85 : 1.90;
  const bodyColor = paintHex ?? (isGuide ? PALETTE.guideMint : PALETTE.playerRed);

  const root = new THREE.Group();
  root.name = isGuide ? 'car_guide' : 'car_player';
  const chassisGroup = new THREE.Group();
  chassisGroup.name = 'chassis_group';
  root.add(chassisGroup);

  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.28, metalness: 0.12 });
  const creamMat = new THREE.MeshStandardMaterial({ color: PALETTE.cream, roughness: 0.32, metalness: 0.08 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: PALETTE.chrome, roughness: 0.35, metalness: 0.45 });
  const glassMat = new THREE.MeshStandardMaterial({ color: PALETTE.glass, roughness: 0.12, transparent: true, opacity: 0.42 });

  const bodyPaint = new THREE.Group();
  bodyPaint.name = 'body_paint';
  chassisGroup.add(bodyPaint);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, 0.56, L - 0.18), bodyMat);
  chassis.position.set(0, wheelR + 0.24, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyPaint.add(chassis);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(W - 0.22, 0.22, 0.92), bodyMat);
  hood.position.set(0, wheelR + 0.46, -L * 0.28);
  hood.castShadow = true;
  bodyPaint.add(hood);

  const cabinGroup = new THREE.Group();
  cabinGroup.name = 'cabin_group';
  chassisGroup.add(cabinGroup);

  const cabinY = wheelR + 0.50;
  const cabinH = H - cabinY;
  const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, cabinH * 0.84, L * 0.50), glassMat);
  cabinGlass.position.set(0, cabinY + cabinH * 0.42, 0.10);
  cabinGroup.add(cabinGlass);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78 + 0.08, 0.14, L * 0.50 + 0.08), creamMat);
  roof.position.set(0, H - 0.07, 0.10);
  roof.castShadow = true;
  cabinGroup.add(roof);

  if (!isGuide) {
    const wheelPivot = new THREE.Group();
    wheelPivot.name = 'cockpit_wheel';
    wheelPivot.position.set(0, wheelR + 0.56, -0.40);
    wheelPivot.rotation.x = -0.35;
    wheelPivot.add(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 10, 24), new THREE.MeshStandardMaterial({ color: 0x262B31 })));
    chassisGroup.add(wheelPivot);
  }

  const bumperGeo = new THREE.BoxGeometry(W * 0.86, 0.16, 0.18);
  const fb = new THREE.Mesh(bumperGeo, chromeMat);
  fb.position.set(0, wheelR + 0.06, -L * 0.50);
  const rb = new THREE.Mesh(bumperGeo, chromeMat);
  rb.position.set(0, wheelR + 0.06, L * 0.50);
  chassisGroup.add(fb, rb);

  const blinkSize = isGuide ? 0.18 : 0.11;
  for (const [name, x, y, z] of [
    ['blinker_fl', -W * 0.43, wheelR + 0.34, -L * 0.46],
    ['blinker_fr',  W * 0.43, wheelR + 0.34, -L * 0.46],
    ['blinker_rl', -W * 0.43, wheelR + 0.38,  L * 0.47],
    ['blinker_rr',  W * 0.43, wheelR + 0.38,  L * 0.47],
  ]) {
    const lamp = makeLamp(PALETTE.amberOff, PALETTE.amberEmissive, blinkSize, name);
    lamp.position.set(x, y, z);
    chassisGroup.add(lamp);
  }

  const trackHalf = W * 0.48;
  for (const [name, x, z] of [
    ['wheel_fl', -trackHalf, -wheelbase * 0.5],
    ['wheel_fr',  trackHalf, -wheelbase * 0.5],
    ['wheel_rl', -trackHalf,  wheelbase * 0.5],
    ['wheel_rr',  trackHalf,  wheelbase * 0.5],
  ]) {
    const w = makeWheel(wheelR, 0.28, name);
    w.position.set(x, wheelR, z);
    root.add(w);
  }

  const addAnchor = (parent, name, x, y, z) => {
    const a = new THREE.Group();
    a.name = name;
    a.position.set(x, y, z);
    parent.add(a);
  };
  addAnchor(chassisGroup, 'turn_arrow_anchor', 0, 1.70, 1.15);
  addAnchor(chassisGroup, 'cockpit_cam_anchor', 0, 1.05, -0.15);
  addAnchor(cabinGroup, 'character_seat_anchor', 0, 0.58, 0.05);
  addAnchor(cabinGroup, 'character_roof_anchor', 0, H, 0.10);

  return bindCarRig(root, wheelR);
}



const mudTexLoader = new THREE.TextureLoader();
const MUD_BASE = new URL('../art/textures/', import.meta.url);
const mudSplatTex = mudTexLoader.load(new URL('decal_mud_splat.png', MUD_BASE).href);
mudSplatTex.colorSpace = THREE.SRGBColorSpace;
const mudStreakTex = mudTexLoader.load(new URL('decal_mud_streak.png', MUD_BASE).href);
mudStreakTex.colorSpace = THREE.SRGBColorSpace;

const DIRT_COLORS = {
  countryside: [0xFFFFFF, 0xF5ECE3],
  dino:        [0xFFFFFF, 0xF0E6DB],
  beach:       [0xF6DC9B, 0xFFE9B0],
  city:        [0xC8C4BE, 0xD8D4CE],
};

function ensureMudSplatters(root, chassisGroup) {
  const host = chassisGroup || root;
  const existing = host.getObjectByName('mud_splatters');
  if (existing) return existing;
  const group = new THREE.Group();
  group.name = 'mud_splatters';
  // 14 chunky cartoon splat spots across hood, doors, fenders & rear bumper
  const spots = [
    // [x, y, z, rx, ry, rz, scale, threshold] — flush with car_player.glb hood slope & sides
    [ 0.00, 0.955, -1.08, 0, 0, 0, [0.30, 0.06, 0.26], 0.08],
    [-0.44, 0.955, -0.96, 0, 0.3, 0.12, [0.24, 0.06, 0.20], 0.15],
    [ 0.46, 0.955, -1.04, 0, -0.2, -0.1, [0.24, 0.06, 0.20], 0.22],
    [-0.895, 0.58, -0.55, 0, 0, 1.45, [0.24, 0.06, 0.30], 0.18],
    [ 0.895, 0.58, -0.45, 0, 0, -1.45, [0.24, 0.06, 0.28], 0.25],
    [-0.895, 0.56,  0.22, 0, 0, 1.48, [0.26, 0.06, 0.34], 0.32],
    [ 0.895, 0.56,  0.30, 0, 0, -1.48, [0.26, 0.06, 0.32], 0.38],
    [-0.895, 0.54,  0.88, 0, 0, 1.45, [0.22, 0.06, 0.26], 0.46],
    [ 0.895, 0.54,  0.82, 0, 0, -1.45, [0.22, 0.06, 0.26], 0.52],
    [ 0.32, 0.915, -1.32, 0, 0.5, 0, [0.20, 0.05, 0.18], 0.58],
    [-0.32, 0.915, -1.34, 0, -0.4, 0.08, [0.20, 0.05, 0.18], 0.64],
    [ 0.00, 0.68,  1.568, 1.45, 0, 0, [0.30, 0.06, 0.22], 0.70],
    [-0.45, 0.66,  1.568, 1.45, 0, 0, [0.22, 0.06, 0.18], 0.76],
    [ 0.45, 0.66,  1.568, 1.45, 0, 0, [0.22, 0.06, 0.18], 0.82],
  ];
  const planeGeo = new THREE.PlaneGeometry(1, 1);
  spots.forEach((s, idx) => {
    const isSide = Math.abs(s[0]) > 0.7;
    const mat = new THREE.MeshStandardMaterial({
      map: isSide ? mudStreakTex : mudSplatTex,
      transparent: true,
      alphaTest: 0.15,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(planeGeo, mat);
    m.position.set(s[0], s[1], s[2]);
    if (isSide) {
      m.rotation.set(0, s[0] > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
    } else if (s[2] > 1.2) {
      m.rotation.set(0, 0, 0);
    } else {
      m.rotation.set(-Math.PI / 2, 0, (idx * 0.7) % 6.28);
    }
    m.userData.baseScale = [s[6][0] * 2.4, s[6][2] * 2.4, 1];
    m.userData.threshold = s[7];
    m.userData.onHood = s[1] > 0.85 && s[2] < -0.7;
    m.userData.colorSlot = idx % 2;
    m.visible = false;
    group.add(m);
  });
  host.add(group);
  return group;
}

export function setCarDirt(rig, dirtLevel = 0, theme = 'countryside') {
  if (!rig || !rig.mudSplatters) return;
  const d = Math.max(0, Math.min(1, dirtLevel));
  const palette = DIRT_COLORS[theme] || DIRT_COLORS.countryside;
  for (const m of rig.mudSplatters.children) {
    const th = m.userData.threshold ?? 0.1;
    const local = Math.max(0, Math.min(1, (d - th) / 0.22));
    m.visible = local > 0.02 && !(m.userData.onHood && ((rig.hoodAngle || 0) > 0.08 || rig.hideHoodMud));
    if (m.visible) {
      const bs = m.userData.baseScale;
      const sc = 0.25 + local * 0.75;
      m.scale.set(bs[0] * sc, bs[1] * sc, bs[2] * sc);
      if (m.material && m.material.color) {
        m.material.color.setHex(palette[m.userData.colorSlot || 0]);
      }
    }
  }
}

export function bindCarRig(root, baseWheelR = 0.38) {
  const find = (name) => root.getObjectByName(name) || null;
  const hoodDecal = ensureHoodDecal(root);
  const dashBlink = ensureDashBlinkers(root);
  const chassisGroupFound = find('chassis_group');
  const mudSplatters = ensureMudSplatters(root, chassisGroupFound);
  const cabinGlass = find('cabin_glass');
  if (cabinGlass) {
    cabinGlass.traverse((o) => {
      if (o.isMesh && o.material) {
        o.material.transparent = true;
        o.material.opacity = 0.14;
        o.material.roughness = 0.06;
        o.material.depthWrite = false;
        o.material.needsUpdate = true;
      }
    });
  }
  const wheels = {
    fl: find('wheel_fl'),
    fr: find('wheel_fr'),
    rl: find('wheel_rl'),
    rr: find('wheel_rr'),
  };
  const wheelBaseY = {};
  for (const [k, w] of Object.entries(wheels)) {
    if (w) {
      w.rotation.order = 'YXZ';
      wheelBaseY[k] = w.position.y;
    }
  }
  const rig = {
    root,
    baseWheelR,
    wheelBaseY,
    chassisGroup: chassisGroupFound,
    mudSplatters,
    cabinGroup: find('cabin_group') || find('cabin_upper'),
    bodyPaint: find('body_paint'),
    hoodLid: find('hood_lid'),
    hoodPaint: find('hood_paint'),
    hoodAngle: 0,
    engineBayAnchor: find('engine_bay_anchor'),
    engineSlots: {
      battery: find('engine_slot_battery'),
      spark: find('engine_slot_spark'),
      gear: find('engine_slot_gear'),
    },
    engineParts: {
      battery: find('engine_part_battery'),
      spark: find('engine_part_spark'),
      gear: find('engine_part_gear'),
    },
    enginePartBaseY: {},
    hoodDecal,
    dashWheel: find('cockpit_wheel') || find('dash_wheel'),
    dashBlinkL: dashBlink.l,
    dashBlinkR: dashBlink.r,
    wheels,
    taillights: [find('taillight_l'), find('taillight_r')].filter(Boolean),
    pitchCur: 0,
    bounceCur: 0,
    blinkers: {
      fl: find('blinker_fl'),
      fr: find('blinker_fr'),
      rl: find('blinker_rl'),
      rr: find('blinker_rr'),
    },
    turnArrowAnchor: find('turn_arrow_anchor'),
    cockpitCamAnchor: find('cockpit_cam_anchor'),
    seatAnchor: find('character_seat_anchor'),
    roofAnchor: find('character_roof_anchor'),
    turnSprites: null,
  };
  for (const [k, part] of Object.entries(rig.engineParts)) {
    if (part) {
      rig.enginePartBaseY[k] = part.position.y;
      part.traverse((o) => {
        if (o.isMesh && o.material) o.material = o.material.clone();
      });
    }
  }
  for (const slot of Object.values(rig.engineSlots)) {
    if (slot) {
      slot.traverse((o) => {
        if (o.isMesh && o.material) o.material = o.material.clone();
      });
    }
  }
  return rig;
}

export function setCarPaint(rig, hexColor) {
  const targets = [rig.bodyPaint, rig.hoodPaint].filter(Boolean);
  for (const rootObj of targets) {
    rootObj.traverse((obj) => {
      if (obj.isMesh && obj.material && obj.material.color) {
        obj.material.color.setHex(hexColor);
      }
    });
  }
}

export function updateCarHoodAndEngine(rig, { hoodOpenTarget = 0, brokenPart = null, removedPart = false, time = 0, dt = 0.016 } = {}) {
  if (!rig) return;
  const target = Math.max(0, Math.min(1.2, hoodOpenTarget));
  rig.hoodAngle = (rig.hoodAngle || 0) + (target - (rig.hoodAngle || 0)) * (1 - Math.exp(-7.0 * dt));
  if (rig.hoodLid) {
    rig.hoodLid.rotation.x = rig.hoodAngle;
  }
  const parts = rig.engineParts || {};
  const slots = rig.engineSlots || {};
  for (const key of ['gear', 'battery', 'spark']) {
    const part = parts[key];
    const slot = slots[key];
    const isBroken = brokenPart === key;
    if (part) {
      const baseY = rig.enginePartBaseY?.[key] ?? part.position.y;
      if (isBroken && removedPart) {
        part.visible = false;
      } else {
        part.visible = true;
        if (isBroken) {
          part.position.y = baseY + Math.abs(Math.sin(time * 10)) * 0.055;
          part.rotation.z = Math.sin(time * 15) * 0.18;
        } else {
          part.position.y = baseY;
          part.rotation.z = 0;
        }
        part.traverse((o) => {
          if (o.isMesh && o.material && 'emissive' in o.material) {
            if (isBroken) {
              o.material.emissive.setHex(0xFF3B30);
              o.material.emissiveIntensity = 0.45 + 0.35 * Math.abs(Math.sin(time * 7));
            } else {
              o.material.emissive.setHex(0x000000);
              o.material.emissiveIntensity = 0;
            }
          }
        });
      }
    }
    if (slot) {
      slot.traverse((o) => {
        if (o.isMesh && o.material && 'emissive' in o.material) {
          if (isBroken && removedPart) {
            o.material.emissive.setHex(0x00E5FF);
            o.material.emissiveIntensity = 0.65 + 0.55 * Math.abs(Math.sin(time * 8));
          } else if (isBroken) {
            o.material.emissive.setHex(0xFF595E);
            o.material.emissiveIntensity = 0.35;
          } else {
            o.material.emissive.setHex(0x34C759);
            o.material.emissiveIntensity = 0.18;
          }
        }
      });
    }
  }
}

export function setCarDecal(rig, texture) {
  if (!rig.hoodDecal) return;
  if (!texture) {
    rig.hoodDecal.material.map = null;
    rig.hoodDecal.material.opacity = 0;
  } else {
    rig.hoodDecal.material.map = texture;
    rig.hoodDecal.material.opacity = 1;
  }
  rig.hoodDecal.material.needsUpdate = true;
}

export function setCarWheelSize(rig, wheelSize = 'medium') {
  const scaleMap = { small: 0.79, medium: 1.0, big: 1.28 };
  const s = scaleMap[wheelSize] ?? 1.0;
  const deltaY = rig.baseWheelR * (s - 1.0);
  rig.wheelScaleBase = s;
  for (const [k, w] of Object.entries(rig.wheels)) {
    if (!w) continue;
    w.scale.setScalar(s);
    w.position.y = (rig.wheelBaseY[k] ?? rig.baseWheelR) + deltaY;
  }
  if (rig.chassisGroup) {
    rig.chassisBaseY = deltaY;
    rig.chassisGroup.position.y = deltaY;
  }
}

export function setFirstPersonMode(rig, isFirstPerson) {
  if (rig.cabinGroup) {
    rig.cabinGroup.visible = !isFirstPerson;
  }
  if (rig.seatAnchor) {
    rig.seatAnchor.visible = !isFirstPerson;
  }
  if (rig.roofAnchor) {
    rig.roofAnchor.visible = !isFirstPerson;
  }
}

export function attachGuideTurnArrows(rig, texLeft, texRight) {
  if (!rig.turnArrowAnchor) return;
  const makeSprite = (tex) => {
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(1.65, 1.15, 1);
    sp.visible = false;
    return sp;
  };
  const left = makeSprite(texLeft);
  const right = makeSprite(texRight);
  left.position.set(-0.35, 0.35, 0);
  right.position.set(0.35, 0.35, 0);
  rig.turnArrowAnchor.add(left);
  rig.turnArrowAnchor.add(right);
  rig.turnSprites = { left, right };
}

export function updateCarRig(rig, { wheelSpin = 0, steer = 0, turnSignal = 'none', blinkOn = false, dashTurnSignal = 'none', dashBlinkOn = false, time = 0, throttle = 0, brake = 0, bounce = 0, wheelSquash = 0, partDrop = 0 }) {
  const steerRad = -steer * 0.45;
  if (rig.wheels.fl) {
    rig.wheels.fl.rotation.y = steerRad;
    rig.wheels.fl.rotation.x = -wheelSpin;
  }
  if (rig.wheels.fr) {
    rig.wheels.fr.rotation.y = steerRad;
    rig.wheels.fr.rotation.x = -wheelSpin;
  }
  if (rig.wheels.rl) rig.wheels.rl.rotation.x = -wheelSpin;
  if (rig.wheels.rr) rig.wheels.rr.rotation.x = -wheelSpin;

  if (rig.dashWheel) {
    rig.dashWheel.rotation.z = -steer * 1.15;
  }

  // Physical action & reaction: rear-squat on Gas, nose-dip + bright red brake lights on Brake, bouncy hop in Garage!
  if (rig.chassisGroup) {
    const targetPitch = (brake > 0.05 ? 0.068 : 0) - (throttle > 0.05 ? 0.052 : 0);
    rig.pitchCur = (rig.pitchCur || 0) + (targetPitch - (rig.pitchCur || 0)) * 0.18;
    rig.chassisGroup.rotation.x = rig.pitchCur;
    const baseY = rig.chassisBaseY != null ? rig.chassisBaseY : (rig.chassisBaseY = rig.chassisGroup.position.y);
    rig.chassisGroup.position.y = baseY + bounce;
  }
  const baseS = rig.wheelScaleBase ?? 1.0;
  if (Math.abs(wheelSquash) > 0.002) {
    const sx = baseS * (1 + wheelSquash * 0.22);
    const sy = baseS * (1 - wheelSquash * 0.18);
    const sz = baseS * (1 + wheelSquash * 0.22);
    for (const w of Object.values(rig.wheels)) {
      if (w) w.scale.set(sx, sy, sz);
    }
    rig._hadWheelSquash = true;
  } else if (rig._hadWheelSquash) {
    for (const w of Object.values(rig.wheels)) {
      if (w) w.scale.setScalar(baseS);
    }
    rig._hadWheelSquash = false;
  }
  if (rig.roofAnchor) {
    if (rig.roofBaseY == null) rig.roofBaseY = rig.roofAnchor.position.y;
    rig.roofAnchor.position.y = rig.roofBaseY + partDrop;
  }
  if (rig.seatAnchor) {
    if (rig.seatBaseY == null) rig.seatBaseY = rig.seatAnchor.position.y;
    rig.seatAnchor.position.y = rig.seatBaseY + partDrop * 0.65;
  }
  if (rig.taillights && rig.taillights.length) {
    const braking = brake > 0.05;
    for (const tl of rig.taillights) {
      tl.traverse((o) => {
        if (o.isMesh && o.material && "emissiveIntensity" in o.material) {
          if (o.material.emissive) o.material.emissive.setHex(0xFF1A1A);
          o.material.emissiveIntensity = braking ? 3.2 : 0.15;
        }
      });
    }
  }

  const setLamp = (lamp, on) => {
    if (!lamp) return;
    lamp.traverse((o) => {
      if (o.isMesh && o.material) {
        if (o.material.color) o.material.color.setHex(on ? PALETTE.amberOn : PALETTE.amberOff);
        if ('emissiveIntensity' in o.material) {
          if (o.material.emissive) o.material.emissive.setHex(PALETTE.amberEmissive);
          o.material.emissiveIntensity = on ? 2.5 : 0.0;
        }
      }
    });
  };

  setLamp(rig.blinkers.fl, turnSignal === 'left' && blinkOn);
  setLamp(rig.blinkers.rl, turnSignal === 'left' && blinkOn);
  setLamp(rig.blinkers.fr, turnSignal === 'right' && blinkOn);
  setLamp(rig.blinkers.rr, turnSignal === 'right' && blinkOn);

  setLamp(rig.dashBlinkL, dashTurnSignal === 'left' && dashBlinkOn);
  setLamp(rig.dashBlinkR, dashTurnSignal === 'right' && dashBlinkOn);

  if (rig.turnSprites) {
    const pulse = 1.0 + 0.14 * Math.sin(time * 10);
    rig.turnSprites.left.visible = turnSignal === 'left';
    rig.turnSprites.right.visible = turnSignal === 'right';
    if (turnSignal === 'left') {
      rig.turnSprites.left.scale.set(1.65 * pulse, 1.15 * pulse, 1);
      rig.turnSprites.left.material.opacity = blinkOn ? 1.0 : 0.55;
    }
    if (turnSignal === 'right') {
      rig.turnSprites.right.scale.set(1.65 * pulse, 1.15 * pulse, 1);
      rig.turnSprites.right.material.opacity = blinkOn ? 1.0 : 0.55;
    }
  }
}

// === v60 Wave 2B: headlight wink ===
// Rig's car_player.glb has no separate headlight nodes (the round lamps are baked into
// car_static_5), so we add two soft glow discs named headlight_l / headlight_r right on
// top of the lamps. If a future GLB ships real headlight_l/headlight_r nodes, those are
// flashed too.
function makeHeadlightGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,240,1)');
  grd.addColorStop(0.35, 'rgba(255,246,190,0.95)');
  grd.addColorStop(0.7, 'rgba(255,226,110,0.45)');
  grd.addColorStop(1, 'rgba(255,220,90,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
let headlightGlowTex = null;

export function ensureHornHeadlights(rig) {
  if (!rig || !rig.root || rig.hornHeadlights) return rig?.hornHeadlights || null;
  const named = ['headlight_l', 'headlight_r'].map((n) => rig.root.getObjectByName(n)).filter(Boolean);
  const lampMesh = rig.root.getObjectByName('car_static_5');
  const glows = [];
  if (lampMesh || !named.length) {
    if (!headlightGlowTex) headlightGlowTex = makeHeadlightGlowTexture();
    let cx = 0.47, cy = 0.67, cz = -1.6;
    if (lampMesh) {
      lampMesh.geometry.computeBoundingBox();
      const bb = lampMesh.geometry.boundingBox;
      cy = (bb.min.y + bb.max.y) / 2;
      cz = bb.min.z - 0.015;
      cx = Math.max(0.3, (bb.max.x - bb.min.x) * 0.34);
    }
    for (const [name, sx] of [['headlight_l', -1], ['headlight_r', 1]]) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(0.5, 0.5),
        new THREE.MeshBasicMaterial({ map: headlightGlowTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
      );
      m.name = named.length ? name + '_glow' : name;
      m.rotation.y = Math.PI; // face the front (-Z)
      m.position.set(sx * cx, cy, cz);
      m.visible = false;
      m.renderOrder = 3;
      rig.root.add(m);
      glows.push(m);
    }
  }
  for (const n of named) {
    n.traverse((o) => { if (o.isMesh && o.material) o.material = o.material.clone(); });
  }
  rig.hornHeadlights = { glows, named, level: 0 };
  return rig.hornHeadlights;
}

// level 0..1 brightness of the wink
export function setHeadlightWink(rig, level = 0) {
  const h = rig && rig.hornHeadlights;
  if (!h) return;
  const L = Math.max(0, Math.min(1, level));
  h.level = L;
  for (const m of h.glows) {
    m.visible = L > 0.01;
    m.material.opacity = L;
    const sc = 0.75 + 0.55 * L;
    m.scale.set(sc, sc, 1);
  }
  for (const n of h.named) {
    n.traverse((o) => {
      if (o.isMesh && o.material && 'emissiveIntensity' in o.material) {
        if (o.material.emissive) o.material.emissive.setHex(0xFFF4B0);
        o.material.emissiveIntensity = 0.2 + L * 3.5;
      }
    });
  }
}
export async function loadCarOrFallback(glbUrl, kind, paintHex) {
  try {
    const head = await fetch(glbUrl, { method: 'HEAD' });
    if (head.ok) {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(glbUrl);
      gltf.scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      const rig = bindCarRig(gltf.scene);
      if (paintHex != null) setCarPaint(rig, paintHex);
      return rig;
    }
  } catch {
    // Fall back to procedural toy car
  }
  return buildProceduralCar(kind, paintHex);
}

// v67: realistic flat tyre. Rim meshes are never touched; only the lower outer rubber
// vertices flatten onto the ground and bulge outward, and the axle drops a little.
// Deformation runs in the wheel's upright frame (spin + steer removed) so the flat
// spot always stays at the bottom, touching the ground.
const _flatV = new THREE.Vector3();
const _flatQ = new THREE.Quaternion();

function meshToWheelMatrix(mesh, wheel) {
  mesh.updateMatrix();
  const m = mesh.matrix.clone();
  let p = mesh.parent;
  while (p && p !== wheel) {
    p.updateMatrix();
    m.premultiply(p.matrix);
    p = p.parent;
  }
  return m;
}

function prepareFlatTyre(wheel) {
  if (wheel.userData.flatTyre) return wheel.userData.flatTyre;
  const found = [];
  let outer = 0;
  wheel.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    let skip = false;
    for (let p = o; p && p !== wheel; p = p.parent) {
      if (/rim|hub|chain|spoke/i.test(p.name || '')) skip = true;
    }
    const m = meshToWheelMatrix(o, wheel);
    const pos = o.geometry.attributes.position;
    let maxR = 0;
    for (let i = 0; i < pos.count; i++) {
      _flatV.fromBufferAttribute(pos, i).applyMatrix4(m);
      maxR = Math.max(maxR, Math.hypot(_flatV.y, _flatV.z));
    }
    outer = Math.max(outer, maxR);
    found.push({ mesh: o, m, maxR, skip });
  });
  const parts = [];
  for (const e of found) {
    // Rubber reaches the full wheel radius; anything named rim/hub/chain or well inside it is left rigid.
    if (e.skip || e.maxR <= outer * 0.9) continue;
    if (e.mesh.geometry.attributes.position.isInterleavedBufferAttribute) continue;
    e.mesh.geometry = e.mesh.geometry.clone();
    const arr = e.mesh.geometry.attributes.position.array;
    const base = new Float32Array(arr.length);
    base.set(arr);
    parts.push({ mesh: e.mesh, m: e.m, inv: e.m.clone().invert(), base, applied: -1 });
  }
  wheel.userData.flatTyre = { parts, radius: outer || 0.38 };
  return wheel.userData.flatTyre;
}

// flatness: 0 = fully inflated (restores exact original vertices), 1 = flat.
// restAxleY: wheel.position.y when inflated. groundY: ground height in the wheel parent's space.
export function setFlatTyre(wheel, flatness, restAxleY, groundY = 0) {
  if (!wheel) return;
  const ft = prepareFlatTyre(wheel);
  const f = Math.max(0, Math.min(1, flatness));
  const s = wheel.scale.y || 1;
  const R = ft.radius;
  wheel.position.y = restAxleY - f * 0.22 * R * s;
  const key = f < 0.0005 ? 0 : +f.toFixed(4);
  _flatQ.copy(wheel.quaternion);
  const invQ = _flatQ.clone().invert();
  const rimR = 0.62 * R;
  const floorU = (groundY - wheel.position.y) / s; // ground height relative to axle, wheel units
  const maxDrop = 0.22 * R;
  for (const part of ft.parts) {
    if (key === 0 && part.applied === 0) continue;
    const pos = part.mesh.geometry.attributes.position;
    const arr = pos.array;
    const base = part.base;
    if (key === 0) {
      arr.set(base);
    } else {
      for (let i = 0; i < pos.count; i++) {
        const i3 = i * 3;
        _flatV.set(base[i3], base[i3 + 1], base[i3 + 2]).applyMatrix4(part.m).applyQuaternion(_flatQ);
        const r = Math.hypot(_flatV.y, _flatV.z);
        // v68: deflated rubber on the top and sides pulls inward radially so the tyre
        // looks skinny around the (still perfectly round) rim. Fades out toward the bottom contact patch.
        if (r > rimR) {
          const low = _flatV.y < 0 ? Math.min(1, -_flatV.y / r) : 0;
          const bottomW = low * low * (3 - 2 * low);
          const radialShrink = f * 0.14 * (r - rimR) * (1 - bottomW);
          const k = Math.max(rimR, r - radialShrink) / r;
          _flatV.y *= k;
          _flatV.z *= k;
        }
        if (r > rimR && _flatV.y < 0 && _flatV.y < floorU) {
          const lower = Math.min(1, -_flatV.y / r);
          const w = lower * lower * (3 - 2 * lower);
          const compress = floorU - _flatV.y;
          const c = Math.min(1, compress / maxDrop) * w;
          _flatV.y = floorU;
          _flatV.x *= 1 + 0.61 * c; // v68: ~1.6x wider sidewall bulge
          _flatV.z += Math.sign(_flatV.z) * 0.19 * R * c; // v68: ~1.6x wider fore/aft bulge
        }
        _flatV.applyQuaternion(invQ).applyMatrix4(part.inv);
        arr[i3] = _flatV.x; arr[i3 + 1] = _flatV.y; arr[i3 + 2] = _flatV.z;
      }
    }
    pos.needsUpdate = true;
    part.mesh.geometry.computeVertexNormals();
    part.applied = key;
  }
}
