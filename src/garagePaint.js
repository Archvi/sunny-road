import * as THREE from 'three';

// Garage Unit 3 (v58): 6-zone Coloring-Book car.
export const PAINT_COLORS = [
  { key: 'red', name: 'Red', hex: 0xE84A43 },
  { key: 'orange', name: 'Orange', hex: 0xFF8C42 },
  { key: 'yellow', name: 'Yellow', hex: 0xF6C844 },
  { key: 'green', name: 'Green', hex: 0x4CC764 },
  { key: 'sky', name: 'Sky Blue', hex: 0x3B9AE1 },
  { key: 'purple', name: 'Purple', hex: 0x9B6BFF },
  { key: 'pink', name: 'Pink', hex: 0xFF6FB5 },
  { key: 'mint', name: 'Mint', hex: 0x7FE3CF },
];

export const PAINT_ZONES = ['hood', 'body', 'bumpers', 'seats', 'rims', 'accent'];

const ZONE_NODES = {
  hood: ['hood_paint'],
  body: ['paint_body'],
  bumpers: ['paint_bumpers'],
  seats: ['paint_seats'],
  rims: ['paint_rim_fl', 'paint_rim_fr', 'paint_rim_rl', 'paint_rim_rr'],
  accent: ['paint_accent'],
};

// Ancestor node name -> zone, for forgiving hit mapping.
const ANCESTOR_ZONE = [
  [/^paint_rim_|^wheel_(fl|fr|rl|rr)$/, 'rims'],
  [/^hood_paint$|^paint_hood$|^hood_lid$/, 'hood'],
  [/^paint_body$/, 'body'],
  [/^paint_bumpers$/, 'bumpers'],
  [/^paint_seats$|^character_seat_anchor$/, 'seats'],
  [/^paint_accent$/, 'accent'],
];

const SHIMMER_SEC = 0.45;
const NEAR_MISS_PX = 48;

export function createGaragePaint({ rig, camera, dom, fx, onPainted }) {
  const zones = {};
  for (const [zone, names] of Object.entries(ZONE_NODES)) {
    const meshes = [];
    for (const n of names) {
      const node = rig.root.getObjectByName(n);
      if (!node) continue;
      node.traverse((o) => {
        if (o.isMesh && o.material && o.material.color) {
          o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
          meshes.push(o);
        }
      });
    }
    zones[zone] = { meshes, baseScale: meshes.map((m) => m.scale.clone()), shimmer: 0 };
  }
  const colors = {};
  for (const z of PAINT_ZONES) {
    const m = zones[z].meshes[0];
    colors[z] = m ? m.material.color.getHex() : null;
  }

  let selected = PAINT_COLORS[0];
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmp = new THREE.Vector3();

  function applyZone(zone, hex) {
    for (const m of zones[zone].meshes) m.material.color.setHex(hex);
    colors[zone] = hex;
  }

  function setZone(zone, hex, { fxAt = null, quiet = false } = {}) {
    if (!zones[zone] || !zones[zone].meshes.length) return false;
    applyZone(zone, hex);
    zones[zone].shimmer = SHIMMER_SEC;
    if (!quiet) {
      if (fxAt && fx) fx(fxAt.x, fxAt.y, hex, zone);
      if (onPainted) onPainted(zone, hex);
    }
    return true;
  }

  function paintAll(hex, fxAt = null) {
    for (const z of PAINT_ZONES) setZone(z, hex, { quiet: true });
    if (fxAt && fx) fx(fxAt.x, fxAt.y, hex, 'all');
    if (onPainted) onPainted('all', hex);
  }

  function zoneOfObject(obj) {
    for (let o = obj; o && o !== rig.root.parent; o = o.parent) {
      if (!o.visible && o !== obj) return null;
      for (const [re, zone] of ANCESTOR_ZONE) if (re.test(o.name || '')) return zone;
    }
    return null;
  }

  function isUnder(obj, root) {
    for (let o = obj; o; o = o.parent) if (o === root) return true;
    return false;
  }

  function setRay(clientX, clientY) {
    const r = dom.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
  }

  function project(v) {
    tmp.copy(v).project(camera);
    const r = dom.getBoundingClientRect();
    return { x: r.left + (tmp.x + 1) * 0.5 * r.width, y: r.top + (1 - tmp.y) * 0.5 * r.height, behind: tmp.z > 1 };
  }

  const box = new THREE.Box3();
  function zoneCenterWorld(zone) {
    box.makeEmpty();
    for (const m of zones[zone].meshes) box.expandByObject(m);
    return box.isEmpty() ? null : box.getCenter(new THREE.Vector3());
  }

  // Nearest zone (screen space) to a point, optionally limited to maxPx.
  function nearestZone(clientX, clientY, maxPx = Infinity, only = null) {
    let best = null, bestD = maxPx;
    for (const z of only || PAINT_ZONES) {
      const c = zoneCenterWorld(z);
      if (!c) continue;
      const p = project(c);
      if (p.behind) continue;
      const d = Math.hypot(p.x - clientX, p.y - clientY);
      if (d < bestD) { bestD = d; best = z; }
    }
    return best;
  }

  function pickZone(clientX, clientY) {
    setRay(clientX, clientY);
    rig.root.updateMatrixWorld(true);
    const hits = raycaster.intersectObject(rig.root, true);
    for (const h of hits) {
      let visible = true;
      for (let o = h.object; o; o = o.parent) if (!o.visible) { visible = false; break; }
      if (!visible) continue;
      const z = zoneOfObject(h.object);
      if (z) return z;
      // Hit some other car part (glass, lights, driver...): use the closest zone to that point.
      let best = null, bestD = Infinity;
      for (const zz of PAINT_ZONES) {
        const c = zoneCenterWorld(zz);
        if (!c) continue;
        const d = c.distanceTo(h.point);
        if (d < bestD) { bestD = d; best = zz; }
      }
      return best;
    }
    return nearestZone(clientX, clientY, NEAR_MISS_PX);
  }

  function tap(clientX, clientY) {
    const zone = pickZone(clientX, clientY);
    if (!zone) return null;
    setZone(zone, selected.hex, { fxAt: { x: clientX, y: clientY } });
    return zone;
  }

  function update(dt) {
    for (const z of PAINT_ZONES) {
      const zs = zones[z];
      if (zs.shimmer <= 0) continue;
      zs.shimmer = Math.max(0, zs.shimmer - dt);
      const t = zs.shimmer / SHIMMER_SEC;
      const pop = 1 + Math.sin(t * Math.PI) * 0.07;
      zs.meshes.forEach((m, i) => {
        m.scale.copy(zs.baseScale[i]).multiplyScalar(pop);
        if (m.material.emissive) {
          m.material.emissive.copy(m.material.color).multiplyScalar(0.55 * t);
        }
      });
      if (zs.shimmer === 0) {
        zs.meshes.forEach((m, i) => {
          m.scale.copy(zs.baseScale[i]);
          if (m.material.emissive) m.material.emissive.setHex(0x000000);
        });
      }
    }
  }

  function restore(saved) {
    if (!saved || typeof saved !== 'object') return;
    for (const z of PAINT_ZONES) if (Number.isFinite(saved[z])) applyZone(z, saved[z]);
  }

  return {
    tap,
    pickZone,
    setZone,
    paintAll,
    update,
    restore,
    getColors: () => ({ ...colors }),
    getSelected: () => selected,
    setSelected: (key) => { const c = PAINT_COLORS.find((p) => p.key === key); if (c) selected = c; return selected; },
    zoneScreenPoints: () => Object.fromEntries(PAINT_ZONES.map((z) => {
      const pts = zones[z].meshes.map((m) => { const p = project(new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3())); return [Math.round(p.x), Math.round(p.y)]; });
      return [z, pts];
    })),
    available: () => Object.fromEntries(PAINT_ZONES.map((z) => [z, zones[z].meshes.length])),
    isUnder,
  };
}
