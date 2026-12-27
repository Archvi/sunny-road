// 4 Kid-Magnet Road Themes with Rig's Hero .glb Landmarks, rolling diorama horizon hills,
// fluffy 3D clouds, and 10 collectible golden road stars for 1-10 counting.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const artUrl = (p) => new URL(`../art/${p}`, import.meta.url).href;

export const THEMES = {
  countryside: {
    id: 'countryside',
    name: 'Countryside Meadow',
    road: artUrl('textures/road_asphalt.webp'),
    ground: artUrl('textures/grass_meadow.webp'),
    sky: artUrl('textures/sky_gradient.png'),
    heroGlb: artUrl('props/prop_barn.glb'),
    heroScale: 1.5,
    fog: 0xD9F2FF,
    hillColor: 0x76C873,
    hemiSky: 0xBFE6FF,
    hemiGround: 0x7BC96F,
    sunColor: 0xFFF6E0,
    sunIntensity: 1.45,
  },
  city: {
    id: 'city',
    name: 'Toy City',
    road: artUrl('textures/road_city.webp'),
    ground: artUrl('textures/ground_city.webp'),
    sky: artUrl('textures/sky_city.png'),
    heroGlb: artUrl('props/prop_icecream_shop.glb'),
    heroScale: 1.5,
    fog: 0xE6F3FF,
    hillColor: 0x9BD1E5,
    hemiSky: 0xD0ECFF,
    hemiGround: 0xD9D6CE,
    sunColor: 0xFFF9EE,
    sunIntensity: 1.4,
  },
  beach: {
    id: 'beach',
    name: 'Sunny Beach',
    road: artUrl('textures/road_beach.webp'),
    ground: artUrl('textures/ground_beach.webp'),
    sky: artUrl('textures/sky_beach.png'),
    heroGlb: artUrl('props/prop_lighthouse.glb'),
    heroScale: 1.45,
    fog: 0xD8F8FF,
    hillColor: 0x5CC8DF,
    hemiSky: 0x9EEBFF,
    hemiGround: 0xF4D99B,
    sunColor: 0xFFF2C8,
    sunIntensity: 1.55,
  },
  dino: {
    id: 'dino',
    name: 'Dino Valley',
    road: artUrl('textures/road_dino.webp'),
    ground: artUrl('textures/ground_dino.webp'),
    sky: artUrl('textures/sky_dino.png'),
    heroGlb: artUrl('props/prop_dino.glb'),
    heroScale: 1.45,
    fog: 0xE8F5D8,
    hillColor: 0x62B066,
    hemiSky: 0xC5E8B7,
    hemiGround: 0x69AE57,
    sunColor: 0xFFEAC2,
    sunIntensity: 1.45,
  },
};

function loadTiledTex(loader, url, repeatX, repeatY) {
  const tex = loader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRoadRibbon(track, roadTex) {
  const pts = track.pts;
  const n = pts.length;
  const halfW = track.roadWidth * 0.5;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= n; i++) {
    const p = pts[i % n];
    const sDist = i === n ? track.totalLength : p.s;
    const v = sDist / 12.0;
    positions.push(p.x - p.rx * halfW, 0.04, p.z - p.rz * halfW);
    normals.push(0, 1, 0);
    uvs.push(0, v);
    positions.push(p.x + p.rx * halfW, 0.04, p.z + p.rz * halfW);
    normals.push(0, 1, 0);
    uvs.push(1, v);
    if (i < n) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function buildStartArch(track) {
  const start = track.sampleAtDistance(0);
  const g = new THREE.Group();
  g.position.set(start.x, 0, start.z);
  g.rotation.y = start.heading;
  const halfSpan = track.roadWidth * 0.5 + 1.2;
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xFFF8EA, roughness: 0.7 });
  const bannerMat = new THREE.MeshStandardMaterial({ color: 0xFF7043, roughness: 0.55 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xFFD93D, roughness: 0.5 });

  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 6.0, 14), pillarMat);
    pillar.position.set(side * halfSpan, 3.0, 0);
    pillar.castShadow = true;
    g.add(pillar);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), stripeMat);
    cap.position.set(side * halfSpan, 6.2, 0);
    g.add(cap);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 1.0, 1.35, 0.7), bannerMat);
  beam.position.set(0, 5.4, 0);
  beam.castShadow = true;
  g.add(beam);
  for (let i = -2; i <= 2; i++) {
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.35, 0), stripeMat);
    star.position.set(i * 2.1, 5.4, 0.45);
    g.add(star);
  }
  return g;
}

function buildRollingHills(track) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x76C873, roughness: 0.95 });
  const ringCount = 22;
  const cx = 48, cz = 10;
  for (let i = 0; i < ringCount; i++) {
    const a = (i / ringCount) * Math.PI * 2;
    const r = 34 + (i % 4) * 12;
    const maxHorizR = r * 1.5;
    let dist = 195 + (i % 3) * 28;
    let hx = cx + Math.cos(a) * dist;
    let hz = cz + Math.sin(a) * dist;
    // Push hill radially outward until its outer skirt is at least 32m clear of the road centerline
    while (Math.hypot(hx - track.closestPoint(hx, hz).x, hz - track.closestPoint(hx, hz).z) < maxHorizR + 36) {
      dist += 16;
      hx = cx + Math.cos(a) * dist;
      hz = cz + Math.sin(a) * dist;
    }
    const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), mat);
    hill.scale.set(1.5, 0.45 + (i % 3) * 0.14, 1.3);
    hill.position.set(hx, -1.5, hz);
    group.add(hill);
  }
  return { group, mat };
}

function buildCountrysideProp(idx) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 2.2, 10), new THREE.MeshStandardMaterial({ color: 0x8D6E63, roughness: 0.9 }));
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  const leafMat = new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? 0x52B788 : 0x74C69D, roughness: 0.85 });
  const crown = new THREE.Mesh(idx % 2 === 0 ? new THREE.SphereGeometry(1.75, 14, 12) : new THREE.ConeGeometry(1.8, 3.2, 12), leafMat);
  crown.position.y = 3.1;
  crown.castShadow = true;
  g.add(trunk, crown);
  if (idx % 3 === 0) {
    const appleMat = new THREE.MeshStandardMaterial({ color: 0xE84A43, roughness: 0.4 });
    for (const [ax, ay, az] of [[-0.9, 3.0, 1.3], [0.8, 3.5, 1.2], [0.2, 2.4, 1.4]]) {
      const a = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), appleMat);
      a.position.set(ax, ay, az);
      g.add(a);
    }
  }
  return g;
}

function buildCityProp(idx) {
  const g = new THREE.Group();
  const colors = [0xFFD6E0, 0xCDEAC0, 0xFFF3B0, 0xBDE0FE, 0xE2CFEA];
  const roofs = [0xFF7096, 0x52B788, 0xFFB020, 0x3B9AE1, 0x9B6BFF];
  if (idx % 4 === 0) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.8, 10), new THREE.MeshStandardMaterial({ color: 0x535B66, roughness: 0.6 }));
    pole.position.y = 2.4;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), new THREE.MeshStandardMaterial({ color: 0xFFF6C2, emissive: 0xFFD93D, emissiveIntensity: 0.8 }));
    bulb.position.y = 5.0;
    g.add(pole, bulb);
  } else {
    const h = 4.2 + (idx % 3) * 2.4;
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(5.2, h, 4.6), new THREE.MeshStandardMaterial({ color: colors[idx % colors.length], roughness: 0.82 }));
    bldg.position.y = h * 0.5;
    bldg.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.55, 5.0), new THREE.MeshStandardMaterial({ color: roofs[idx % roofs.length], roughness: 0.7 }));
    cap.position.y = h + 0.25;
    g.add(bldg, cap);
    const winMat = new THREE.MeshStandardMaterial({ color: 0xBFE6F7, roughness: 0.25 });
    for (let row = 0; row < Math.floor(h / 2.2); row++) {
      for (const sx of [-1.4, 0, 1.4]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 0.16), winMat);
        win.position.set(sx, 1.6 + row * 2.0, 2.32);
        g.add(win);
      }
    }
  }
  return g;
}

function buildBeachProp(idx) {
  const g = new THREE.Group();
  if (idx % 4 === 0) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.0, 8), new THREE.MeshStandardMaterial({ color: 0xFFF8EA }));
    pole.position.y = 1.5;
    const top = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.1, 8), new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? 0xFF6B6B : 0x36B59F, roughness: 0.75 }));
    top.position.y = 3.1;
    top.castShadow = true;
    g.add(pole, top);
  } else {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 4.4, 10), new THREE.MeshStandardMaterial({ color: 0xB88B5A, roughness: 0.9 }));
    trunk.position.y = 2.2;
    trunk.rotation.z = 0.12;
    trunk.castShadow = true;
    g.add(trunk);
    const frondMat = new THREE.MeshStandardMaterial({ color: 0x4CC764, roughness: 0.82 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 0.65), frondMat);
      frond.position.set(Math.cos(a) * 1.1 - 0.25, 4.4, Math.sin(a) * 1.1);
      frond.rotation.y = -a;
      frond.rotation.z = -0.35;
      g.add(frond);
    }
  }
  return g;
}

function buildDinoProp(idx) {
  const g = new THREE.Group();
  if (idx % 5 === 0) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), new THREE.MeshStandardMaterial({ color: 0x7A6F68, roughness: 0.92 }));
    rock.position.y = 1.4;
    rock.castShadow = true;
    g.add(rock);
  } else {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 3.0, 10), new THREE.MeshStandardMaterial({ color: 0x6F4E37, roughness: 0.9 }));
    trunk.position.y = 1.5;
    const fernMat = new THREE.MeshStandardMaterial({ color: 0x45A049, roughness: 0.85 });
    const top = new THREE.Mesh(new THREE.ConeGeometry(2.5, 2.4, 7), fernMat);
    top.position.y = 3.6;
    top.castShadow = true;
    g.add(trunk, top);
  }
  return g;
}

function buildCloud(x, y, z, scale = 1.0) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.95 });
  for (const [px, py, pz, r] of [[0,0,0,2.4], [-2.0,-0.3,0.2,1.7], [2.1,-0.2,-0.1,1.8], [0.6,0.8,0.2,1.5]]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
    m.position.set(px, py, pz);
    g.add(m);
  }
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  return g;
}

export function buildWorld(scene, track, simState) {
  const texLoader = new THREE.TextureLoader();
  const gltfLoader = new GLTFLoader();
  const heroCache = new Map();
  let activeThemeId = 'countryside';

  const themeTex = {};
  function getThemeTex(id) {
    if (!themeTex[id]) {
      const t = THEMES[id] || THEMES.countryside;
      const sky = texLoader.load(t.sky);
      sky.colorSpace = THREE.SRGBColorSpace;
      themeTex[id] = {
        road: loadTiledTex(texLoader, t.road, 1, 1),
        ground: loadTiledTex(texLoader, t.ground, 48, 48),
        sky,
      };
    }
    return themeTex[id];
  }

  const hemi = new THREE.HemisphereLight(0xBFE6FF, 0x7BC96F, 1.15);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xFFF6E0, 1.45);
  sun.position.set(55, 85, 45);
  sun.castShadow = true;
  const isMobileGpu = (typeof window !== "undefined") && (window.innerWidth <= 900 || "ontouchstart" in window);
  const shadowRes = isMobileGpu ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowRes, shadowRes);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 260;
  const d = 130;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const groundMat = new THREE.MeshStandardMaterial({
    map: getThemeTex("countryside").ground,
    roughness: 0.9,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(540, 540), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(45, 0, 10);
  ground.receiveShadow = true;
  scene.add(ground);

  const hills = buildRollingHills(track);
  scene.add(hills.group);

  const road = buildRoadRibbon(track, getThemeTex("countryside").road);
  scene.add(road);
  scene.add(buildStartArch(track));

  const propGroup = new THREE.Group();
  scene.add(propGroup);

  // Collectible floating golden stars along the road
  const starMeshes = [];
  const starGeo = new THREE.OctahedronGeometry(0.95, 0);
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xFFD93D,
    emissive: 0xFF9900,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.3,
  });
  for (const st of simState.roadStars) {
    const m = new THREE.Mesh(starGeo, starMat);
    m.position.set(st.x, 1.35, st.z);
    m.castShadow = true;
    scene.add(m);
    starMeshes.push(m);
  }

  const clouds = new THREE.Group();
  for (const [cx, cy, cz, sc] of [[-40,36,-60,2.3],[60,40,-95,2.7],[135,34,-10,2.2],[85,42,105,2.5],[-35,38,80,2.0],[35,44,15,2.0],[110,36,-80,2.4]]) {
    clouds.add(buildCloud(cx, cy, cz, sc));
  }
  scene.add(clouds);

  const texLeft = texLoader.load(artUrl('textures/turn_arrow_left.png'));
  texLeft.colorSpace = THREE.SRGBColorSpace;
  const texRight = texLoader.load(artUrl('textures/turn_arrow_right.png'));
  texRight.colorSpace = THREE.SRGBColorSpace;

  const decals = {};
  for (const name of ['star', 'heart', 'circle', 'triangle', 'lightning']) {
    const t = texLoader.load(artUrl(`textures/decal_${name}.png`));
    t.colorSpace = THREE.SRGBColorSpace;
    decals[name] = t;
  }

  function placeHeroLandmarks(themeId, heroScene) {
    if (themeId !== activeThemeId || !heroScene) return;
    const t = THEMES[themeId];
    // Place 4 hero landmarks prominently around the loop (including one right near start!)
    const spots = [
      { s: 24, side: 1, off: 10.5 },
      { s: track.totalLength * 0.28, side: -1, off: 11.5 },
      { s: track.totalLength * 0.56, side: 1, off: 11.5 },
      { s: track.totalLength * 0.82, side: -1, off: 11.0 },
    ];
    for (const sp of spots) {
      const sample = track.sampleAtDistance(sp.s);
      const px = sample.x + sample.rx * sp.side * (track.roadWidth * 0.5 + sp.off);
      const pz = sample.z + sample.rz * sp.side * (track.roadWidth * 0.5 + sp.off);
      const near = track.closestPoint(px, pz);
      if (near.distance < track.roadWidth * 0.5 + 5.5) continue;
      const clone = heroScene.clone(true);
      clone.scale.setScalar(t.heroScale ?? 1.4);
      clone.position.set(px, 0, pz);
      clone.rotation.y = Math.atan2(sample.x - px, sample.z - pz);
      propGroup.add(clone);
    }
  }

  function populateProps(themeId) {
    while (propGroup.children.length) propGroup.remove(propGroup.children[0]);
    const builders = {
      countryside: buildCountrysideProp,
      city: buildCityProp,
      beach: buildBeachProp,
      dino: buildDinoProp,
    };
    const makeProp = builders[themeId] || buildCountrysideProp;
    let idx = 0;
    // Countryside uses Rig's GLB toy trees (instanced) once the pack is loaded
    const skipScatter = (themeId === 'countryside' && cs.ready) || (themeId === 'beach' && bc.ready) || (themeId === 'city' && ct.ready) || (themeId === 'dino' && dn.ready);
    for (let s = 14; !skipScatter && s < track.totalLength - 10; s += 16) {
      const sample = track.sampleAtDistance(s);
      for (const side of [-1, 1]) {
        idx++;
        const offset = track.roadWidth * 0.5 + 8.0 + ((idx * 17) % 10);
        const px = sample.x + sample.rx * side * offset;
        const pz = sample.z + sample.rz * side * offset;
        const near = track.closestPoint(px, pz);
        if (near.distance < track.roadWidth * 0.5 + 5.8) continue;
        const prop = makeProp(idx);
        prop.position.set(px, 0, pz);
        prop.rotation.y = Math.atan2(sample.x - px, sample.z - pz);
        propGroup.add(prop);
      }
    }

    const t = THEMES[themeId];
    if (t.heroGlb) {
      if (heroCache.has(t.heroGlb)) {
        placeHeroLandmarks(themeId, heroCache.get(t.heroGlb));
      } else {
        gltfLoader.load(t.heroGlb, (gltf) => {
          gltf.scene.traverse((o) => {
            if (o.isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          heroCache.set(t.heroGlb, gltf.scene);
          placeHeroLandmarks(themeId, gltf.scene);
        }, undefined, () => {});
      }
    }
  }

  function setTheme(themeId) {
    const t = THEMES[themeId] || THEMES.countryside;
    activeThemeId = t.id;
    const tx = getThemeTex(t.id);
    scene.background = tx.sky;
    scene.fog = new THREE.Fog(t.fog, 115, 295);
    hills.mat.color.setHex(t.hillColor);
    hemi.color.setHex(t.hemiSky);
    hemi.groundColor.setHex(t.hemiGround);
    sun.color.setHex(t.sunColor);
    sun.intensity = t.sunIntensity;
    road.material.map = tx.road;
    road.material.needsUpdate = true;
    ground.material.map = tx.ground;
    ground.material.needsUpdate = true;
    populateProps(t.id);
    applyThemeVisibility();
  }

  // Phase 2 Road Play 3D Encounters: Waddling Ducklings, Friendly Traffic Lights, Waving Roadside Helpers
  const encounterGroup = new THREE.Group();
  scene.add(encounterGroup);

  function makeDuckMesh(scale = 1) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xFFD93D, roughness: 0.35 });
    const billMat = new THREE.MeshStandardMaterial({ color: 0xFF7B00, roughness: 0.4 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1A1A2E, roughness: 0.12 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), bodyMat);
    body.scale.set(1.0, 0.85, 1.22);
    body.position.set(0, 0.42, 0);
    body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.30, 14, 12), bodyMat);
    head.position.set(0, 0.86, 0.24);
    head.castShadow = true;
    g.add(head);
    const bill = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 10), billMat);
    bill.rotation.x = Math.PI / 2;
    bill.position.set(0, 0.82, 0.56);
    g.add(bill);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
      eye.position.set(sx * 0.13, 0.92, 0.47);
      g.add(eye);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.22), billMat);
      foot.position.set(sx * 0.15, 0.05, 0.04);
      g.add(foot);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 8), bodyMat);
    tail.rotation.x = -0.7;
    tail.position.set(0, 0.56, -0.46);
    g.add(tail);
    g.scale.setScalar(scale);
    return g;
  }

  function makeTrafficLightRig(lt) {
    const g = new THREE.Group();
    g.position.set(lt.x, 0, lt.z);
    g.rotation.y = lt.heading;
    const halfW = track.roadWidth * 0.5;
    // Bold white stop line painted across the road right before the light
    const stopLine = new THREE.Mesh(
      new THREE.PlaneGeometry(track.roadWidth * 0.94, 0.8),
      new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.94 })
    );
    stopLine.rotation.x = -Math.PI / 2;
    stopLine.position.set(0, 0.068, 2.4);
    g.add(stopLine);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x455A64, roughness: 0.42, metalness: 0.15 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x1E272E, roughness: 0.35 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xFFD93D, roughness: 0.35 });

    // Overhead mid-air gantry spanning both sides of the road (impossible to miss in portrait or landscape!)
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.25, 5.5, 12), poleMat);
      post.position.set(sx * (halfW + 1.05), 2.75, 0);
      post.castShadow = true;
      g.add(post);
      // Yellow safety stripe near base
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.6, 12), trimMat);
      stripe.position.set(sx * (halfW + 1.05), 0.7, 0);
      g.add(stripe);
    }
    const crossBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, track.roadWidth + 2.3, 12), poleMat);
    crossBeam.rotation.z = Math.PI / 2;
    crossBeam.position.set(0, 5.35, 0);
    crossBeam.castShadow = true;
    g.add(crossBeam);

    // Big centered mid-air hanging traffic light housing (horizontal/compact overhead or tall visible box)
    const head = new THREE.Group();
    head.position.set(-2.15, 4.15, 0);
    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.55, 8), poleMat);
    hanger.position.y = 1.1;
    head.add(hanger);

    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.75, 0.92), boxMat);
    housing.castShadow = true;
    head.add(housing);
    // Bright yellow border frame so the traffic light pops against blue sky
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 2.88, 0.78), trimMat);
    head.add(frame);

    const makeLens = (y, hex) => {
      const mat = new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.12,
        roughness: 0.18,
      });
      // Sun visor hood above each lens
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.10, 0.42), boxMat);
      visor.position.set(0, y + 0.36, 0.54);
      head.add(visor);
      const front = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 14), mat);
      front.scale.set(1, 1, 0.45);
      front.position.set(0, y, 0.44);
      head.add(front);
      const back = front.clone();
      back.position.z = -0.44;
      head.add(back);
      return mat;
    };
    const redMat = makeLens(0.80, 0xFF3B30);
    const yellowMat = makeLens(0.0, 0xFFCC00);
    const greenMat = makeLens(-0.80, 0x34C759);

    // 3D LED countdown display mounted beside the traffic light head (faces approaching driver)
    const cdCanvas = document.createElement('canvas');
    cdCanvas.width = 192; cdCanvas.height = 192;
    const cdCtx = cdCanvas.getContext('2d');
    const cdTex = new THREE.CanvasTexture(cdCanvas);
    cdTex.colorSpace = THREE.SRGBColorSpace;
    const cdBox = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.55, 0.42), boxMat);
    cdBox.position.set(-1.68, 0.45, 0);
    cdBox.castShadow = true;
    head.add(cdBox);
    const cdScreenMat = new THREE.MeshBasicMaterial({ map: cdTex });
    const cdFront = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.32), cdScreenMat);
    cdFront.position.set(-1.68, 0.45, 0.22);
    head.add(cdFront);
    const cdBack = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.32), cdScreenMat);
    cdBack.position.set(-1.68, 0.45, -0.22);
    cdBack.rotation.y = Math.PI;
    head.add(cdBack);

    const drawCountdown = (text, colorHex) => {
      cdCtx.fillStyle = '#11131A';
      cdCtx.fillRect(0, 0, 192, 192);
      cdCtx.strokeStyle = colorHex;
      cdCtx.lineWidth = 10;
      cdCtx.strokeRect(10, 10, 172, 172);
      cdCtx.fillStyle = colorHex;
      cdCtx.font = text.length > 2 ? '900 72px system-ui, sans-serif' : '900 104px system-ui, sans-serif';
      cdCtx.textAlign = 'center';
      cdCtx.textBaseline = 'middle';
      cdCtx.fillText(text, 96, 100);
      cdTex.needsUpdate = true;
    };
    drawCountdown('GO', '#34C759');

    g.add(head);
    encounterGroup.add(g);
    return { group: g, head, redMat, yellowMat, greenMat, drawCountdown, lastCdKey: 'GO' };
  }

  // Crisp CanvasTexture for the Pedestrian / Duck Crossing Diamond Sign
  function makeCrossingSignTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx2 = c.getContext('2d');
    ctx2.fillStyle = '#FFD60A';
    ctx2.fillRect(0, 0, 256, 256);
    ctx2.strokeStyle = '#1A1A2E';
    ctx2.lineWidth = 18;
    ctx2.strokeRect(14, 14, 228, 228);
    // Zebra stripes at bottom of sign
    ctx2.fillStyle = '#1A1A2E';
    for (let i = 0; i < 4; i++) ctx2.fillRect(42 + i * 48, 184, 30, 26);
    // Bold cute duck silhouette walking across
    ctx2.beginPath();
    ctx2.ellipse(122, 134, 46, 30, 0, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.beginPath();
    ctx2.arc(162, 96, 24, 0, Math.PI * 2);
    ctx2.fill();
    // Duck beak
    ctx2.beginPath();
    ctx2.moveTo(182, 90); ctx2.lineTo(208, 98); ctx2.lineTo(182, 108);
    ctx2.closePath(); ctx2.fill();
    // Legs
    ctx2.lineWidth = 10;
    ctx2.beginPath();
    ctx2.moveTo(108, 158); ctx2.lineTo(98, 182);
    ctx2.moveTo(138, 158); ctx2.lineTo(148, 182);
    ctx2.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const crossingSignTex = makeCrossingSignTexture();

  const duckRigs = (simState.roadEncounters?.ducks || []).map((d) => {
    const g = new THREE.Group();
    g.position.set(d.x, 0, d.z);
    g.rotation.y = d.heading;
    const halfW = track.roadWidth * 0.5;

    // Bold high-contrast White Pedestrian Zebra Crosswalk Lane
    const zebraMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.95 });
    for (let i = -3; i <= 3; i++) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 3.2), zebraMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(i * 1.38, 0.066, 0);
      g.add(stripe);
    }
    // Two white stop/border lines framing the pedestrian lane
    for (const sz of [-2.25, 2.25]) {
      const border = new THREE.Mesh(new THREE.PlaneGeometry(track.roadWidth * 0.94, 0.28), zebraMat);
      border.rotation.x = -Math.PI / 2;
      border.position.set(0, 0.066, sz);
      g.add(border);
    }

    // Pedestrian / Duck Crossing Diamond Signs on BOTH sides of the lane!
    const signPoleMat = new THREE.MeshStandardMaterial({ color: 0x546E7A, roughness: 0.45 });
    const signFaceMat = new THREE.MeshStandardMaterial({ map: crossingSignTex, roughness: 0.35 });
    const signBackMat = new THREE.MeshStandardMaterial({ color: 0xCFD8DC, roughness: 0.5 });
    for (const sx of [-1, 1]) {
      const signGroup = new THREE.Group();
      signGroup.position.set(sx * (halfW + 0.95), 0, 1.8);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.9, 10), signPoleMat);
      pole.position.y = 1.45;
      pole.castShadow = true;
      signGroup.add(pole);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(1.18, 1.18, 0.10),
        [signBackMat, signBackMat, signBackMat, signBackMat, signFaceMat, signFaceMat]
      );
      board.position.y = 2.85;
      // v69: sit the plaque in front of the pole (local +Z faces the approaching car) so the post never clips it
      board.position.z = 0.18;
      board.rotation.z = Math.PI / 4; // Classic yellow diamond warning sign!
      board.castShadow = true;
      signGroup.add(board);
      g.add(signGroup);
    }

    // Duck family: mama + 3 baby ducklings
    const family = [1.32, 0.84, 0.78, 0.74].map((sc) => {
      const dk = makeDuckMesh(sc);
      dk.rotation.y = d.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      g.add(dk);
      return dk;
    });
    encounterGroup.add(g);
    return { group: g, family, halfW };
  });

  // Load Rig's Phase 2 Road Play GLBs (Traffic Light, Boost Pad, Mud Puddle, Jump Ramp, Rainbow Balloons, Wave Duck)
  const loadRoadProp = (url, cb) => {
    gltfLoader.load(url, (gltf) => {
      gltf.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      cb(gltf.scene);
    }, undefined, () => {});
  };
  const lightRigs = (simState.roadEncounters?.lights || []).map((lt) => makeTrafficLightRig(lt));
  const encInit = simState.roadEncounters || {};
  loadRoadProp(artUrl('props/prop_boost_pad.glb'), (sceneObj) => {
    for (const bp of (encInit.boostPads || [])) {
      const m = sceneObj.clone(true);
      m.position.set(bp.x, 0.055, bp.z);
      m.rotation.y = bp.heading;
      encounterGroup.add(m);
    }
  });
  loadRoadProp(artUrl('props/prop_puddle.glb'), (sceneObj) => {
    for (const pd of (encInit.puddles || [])) {
      const m = sceneObj.clone(true);
      m.position.set(pd.x, 0.055, pd.z);
      m.rotation.y = pd.heading;
      encounterGroup.add(m);
    }
  });
  loadRoadProp(artUrl('props/prop_ramp.glb'), (sceneObj) => {
    for (const rm of (encInit.ramps || [])) {
      const m = sceneObj.clone(true);
      m.position.set(rm.x, 0.045, rm.z);
      m.rotation.y = rm.heading + Math.PI;
      encounterGroup.add(m);
    }
  });
  const balloonRigs = (encInit.balloons || []).map((b) => {
    const g = new THREE.Group();
    g.position.set(b.x, 0.05, b.z);
    encounterGroup.add(g);
    return g;
  });
  const balloonPalette = [0xFF5D8F, 0xFFD93D, 0x4CC9F0];
  loadRoadProp(artUrl('props/prop_road_balloon.glb'), (sceneObj) => {
    balloonRigs.forEach((host, idx) => {
      const m = sceneObj.clone(true);
      const col = balloonPalette[idx % balloonPalette.length];
      m.traverse((o) => {
        if (o.isMesh && (o.name === 'balloon_body' || o.name === 'balloon_knot')) {
          o.material = o.material.clone();
          o.material.color.setHex(col);
        }
      });
      host.add(m);
    });
  });

  function updateEncounters(encounters, time) {
    if (!encounters) return;
    // 1. Waddling ducklings
    for (let i = 0; i < encounters.ducks.length; i++) {
      const d = encounters.ducks[i];
      const rig = duckRigs[i];
      if (!rig) continue;
      const span = rig.halfW + 3.2;
      const leadX = (d.progress * 2 - 1) * span * d.dir;
      const waddleSpeed = d.quackBoost ? 16 : 9;
      for (let k = 0; k < rig.family.length; k++) {
        const dk = rig.family[k];
        const lag = k === 0 ? 0 : 1.05 + (k - 1) * 0.78;
        const x = d.phase === 'idle' ? (-span * d.dir - lag * d.dir) : (leadX - lag * d.dir);
        dk.position.x = x;
        const active = d.phase === 'crossing';
        dk.position.y = active ? Math.abs(Math.sin(time * waddleSpeed + k * 0.9)) * (d.quackBoost ? 0.45 : 0.16) : 0;
        dk.rotation.z = active ? Math.sin(time * waddleSpeed + k * 0.9) * 0.18 : 0;
      }
    }
    // 2. Friendly traffic lights
    for (let i = 0; i < encounters.lights.length; i++) {
      const lt = encounters.lights[i];
      const rig = lightRigs[i];
      if (!rig) continue;
      rig.redMat.color.setHex(lt.color === 'red' ? 0xff2222 : 0x26181a);
      rig.redMat.emissiveIntensity = lt.color === 'red' ? 2.8 : 0.03;
      rig.yellowMat.color.setHex(lt.color === 'yellow' ? 0xffd000 : 0x262418);
      rig.yellowMat.emissiveIntensity = lt.color === 'yellow' ? 2.6 : 0.03;
      if (rig.drawCountdown) {
        const secs = Math.max(0, Math.ceil(lt.timer || 0));
        const cdText = (lt.color === 'red' || lt.color === 'yellow') ? String(Math.max(1, secs)) : 'GO';
        const cdCol = lt.color === 'red' ? '#FF3B30' : (lt.color === 'yellow' ? '#FFD60A' : '#34C759');
        const key = cdText + cdCol;
        if (rig.lastCdKey !== key) {
          rig.lastCdKey = key;
          rig.drawCountdown(cdText, cdCol);
        }
      }
      rig.greenMat.color.setHex(lt.color === 'green' ? 0x1ee858 : 0x16261c);
      rig.greenMat.emissiveIntensity = lt.color === 'green' ? 2.5 : 0.03;
      rig.head.scale.setScalar(lt.color === 'red' ? 1.0 + Math.sin(time * 8) * 0.04 : 1.0);
    }
    // 2b. Poppable rainbow road balloons
    for (let i = 0; i < (encounters.balloons || []).length; i++) {
      const b = encounters.balloons[i];
      const host = balloonRigs[i];
      if (!host) continue;
      host.visible = !b.popped;
      if (host.visible) {
        host.position.y = 0.05 + Math.sin(time * 3.5 + i * 1.4) * 0.14;
        host.rotation.z = Math.sin(time * 2.2 + i) * 0.08;
      }
    }
  }

  function updateStars(roadStars, time) {
    for (let i = 0; i < roadStars.length; i++) {
      const m = starMeshes[i];
      if (!m) continue;
      m.visible = !roadStars[i].collected;
      m.rotation.y = time * 2.2 + i;
      m.position.y = 1.35 + Math.sin(time * 3.0 + i) * 0.25;
    }
  }


  // ===== Countryside upgrade (Rig's approved 10-prop pack): instanced roadside props, curbs, layered hills, sun disc =====
  const cs = { ready: false, group: new THREE.Group(), blades: [], balloons: [] };
  cs.group.name = 'countryside_pack';
  scene.add(cs.group);

  const HALF = track.roadWidth * 0.5;
  const L = track.totalLength;
  // World position at track distance s, lateral offset lat (+ = right of travel direction)
  function atLat(s, lat) {
    const p = track.sampleAtDistance(s);
    return { x: p.x + p.rx * lat, z: p.z + p.rz * lat, p };
  }
  // Rotation so the model's local +X runs along the road
  const alongRoad = (p) => Math.atan2(-p.tz, p.tx);
  const faceRoad = (x, z, p) => Math.atan2(p.x - x, p.z - z);
  function clearOfRoad(x, z, margin) {
    return track.closestPoint(x, z).distance >= HALF + margin;
  }
  const ENCOUNTER_S = [0, 112, 180, 225, 282, 390, 452];
  function nearEncounter(s, gap) {
    return ENCOUNTER_S.some((e) => {
      let d = Math.abs(((s - e) % L + L) % L);
      d = Math.min(d, L - d);
      return d < gap;
    });
  }

  // Rounded cream curbs along both road edges (profile from the approved mockup)
  function buildCurb(side) {
    const lat = side * (HALF + 0.36);
    const w = 0.4, hgt = 0.2;
    const prof = [[-w, 0.0], [-w, hgt * 0.5]];
    for (let k = 0; k <= 10; k++) {
      const a = Math.PI - (k / 10) * Math.PI;
      prof.push([Math.cos(a) * w, hgt * 0.5 + Math.sin(a) * hgt * 1.1]);
    }
    prof.push([w, 0.0]);
    const n = prof.length;
    const pts = track.pts;
    const pos = [], idx = [];
    for (let i = 0; i <= pts.length; i++) {
      const p = pts[i % pts.length];
      for (const [pl, py] of prof) pos.push(p.x + p.rx * (lat + pl), py, p.z + p.rz * (lat + pl));
    }
    for (let i = 0; i < pts.length; i++) {
      for (let j = 0; j < n - 1; j++) {
        const a = i * n + j, b = a + 1, c = a + n, e = c + 1;
        idx.push(a, c, b, b, c, e);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xF6E7C8, roughness: 0.7, side: THREE.DoubleSide }));
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
  cs.group.add(buildCurb(-1), buildCurb(1));

  // Two-tone layered hills: softer mint distant ring behind the warm green foreground hills
  const farHills = new THREE.Group();
  const farHillMat = new THREE.MeshStandardMaterial({ color: 0xA9DCCB, roughness: 0.95 });
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const r = 40 + (i % 3) * 14;
    const maxHorizR = r * 1.6;
    let dist = 270 + (i % 2) * 30;
    let hx = 48 + Math.cos(a) * dist, hz = 10 + Math.sin(a) * dist;
    while (Math.hypot(hx - track.closestPoint(hx, hz).x, hz - track.closestPoint(hx, hz).z) < maxHorizR + 36) {
      dist += 16;
      hx = 48 + Math.cos(a) * dist;
      hz = 10 + Math.sin(a) * dist;
    }
    const h = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), farHillMat);
    h.scale.set(1.6, 0.55 + (i % 3) * 0.1, 1.3);
    h.position.set(hx, -3, hz);
    farHills.add(h);
  }
  scene.add(farHills);

  // Warm glowing sun disc in the sky
  const sunGroup = new THREE.Group();
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(13, 24, 18), new THREE.MeshBasicMaterial({ color: 0xFFE066, fog: false }));
  const glowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(128, 128, 20, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,244,180,0.85)');
    g.addColorStop(0.4, 'rgba(255,236,150,0.35)');
    g.addColorStop(1, 'rgba(255,236,150,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false }));
  sunGlow.scale.setScalar(82);
  sunGroup.add(sunDisc, sunGlow);
  sunGroup.position.set(-58, 58, -150);
  scene.add(sunGroup);

  // Flatten a loaded GLB into baked {geometry, material} parts (applies node transforms + quantization scale)
  // Quantized (KHR_mesh_quantization) attributes are integer arrays; expand to float so transforms bake correctly
  function dequantizeGeometry(src) {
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
    return g;
  }

  function bakeParts(root, skip) {
    root.updateMatrixWorld(true);
    const parts = [];
    root.traverse((o) => {
      if (!o.isMesh || (skip && skip(o))) return;
      const geo = dequantizeGeometry(o.geometry);
      geo.applyMatrix4(o.matrixWorld);
      parts.push({ geo, mat: o.material });
    });
    return parts;
  }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  function instanced(parts, list) {
    if (!list.length) return;
    for (const part of parts) {
      const im = new THREE.InstancedMesh(part.geo, part.mat, list.length);
      list.forEach((t, i) => {
        _q.setFromAxisAngle(_up, t.ry || 0);
        _m.compose(_p.set(t.x, t.y || 0, t.z), _q, _s.setScalar(t.sc || 1));
        im.setMatrixAt(i, _m);
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      cs.group.add(im);
    }
  }
  function placeClone(root, t) {
    const c = root.clone(true);
    c.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    c.position.set(t.x, t.y || 0, t.z);
    c.rotation.y = t.ry || 0;
    c.scale.setScalar(t.sc || 1);
    cs.group.add(c);
    return c;
  }

  const CS_FILES = ['tree', 'bush', 'flowers', 'fence', 'hay_bale', 'windmill', 'sheep', 'cow', 'balloon', 'bunting_arch'];
  let csStarted = false;
  function loadCountrysidePack() {
    if (csStarted) return;
    csStarted = true;
    Promise.all(CS_FILES.map((n) => gltfLoader.loadAsync(artUrl('props/prop_cs_' + n + '.glb'))))
    .then((gltfs) => {
      const G = Object.fromEntries(CS_FILES.map((n, i) => [n, gltfs[i].scene]));

      // Bunting arches on gentle sections, well away from the start arch, traffic light and duck crossing
      const archS = [27, 330];
      const arches = archS.map((s) => ({ s, ...atLat(s, 0) }));

      // White picket fence every 1.1 m along both shoulders, with gaps at the start arch, bunting arches and duck crossing
      const fenceLat = HALF + 2.3;
      const fences = [];
      for (let s = 0; s < L; s += 1.1) {
        if (nearEncounter(s, 5.5) && (s < 5.5 || Math.abs(s - 390) < 5.5 || s > L - 5.5)) continue;
        if (archS.some((a) => Math.abs(s - a) < 2.2)) continue;
        for (const side of [-1, 1]) {
          const q = atLat(s, side * fenceLat);
          if (!clearOfRoad(q.x, q.z, 1.6)) continue;
          fences.push({ x: q.x, z: q.z, ry: alongRoad(q.p) });
        }
      }
      instanced(bakeParts(G.fence), fences);

      for (const a of arches) placeClone(G.bunting_arch, { x: a.x, z: a.z, ry: a.p.heading });

      // Barns (hero landmarks) for animal placement
      const barns = [
        { s: 24, side: 1, off: 10.5 },
        { s: L * 0.28, side: -1, off: 11.5 },
        { s: L * 0.56, side: 1, off: 11.5 },
        { s: L * 0.82, side: -1, off: 11.0 },
      ];

      // Roadside flowers + bushes between the fence and the trees
      const flowers = [], bushes = [];
      let k = 0;
      for (let s = 0; s < L; s += 7.5) {
        for (const side of [-1, 1]) {
          k++;
          if (nearEncounter(s, 6)) continue;
          const barnHere = barns.some((b) => b.side === side && Math.abs(s - b.s) < 14);
          if (barnHere) continue;
          if (k % 3 === 0) {
            const q = atLat(s + 2, side * (HALF + 4.2));
            if (clearOfRoad(q.x, q.z, 3.0)) bushes.push({ x: q.x, z: q.z, ry: k * 1.7, sc: 0.85 + (k % 2) * 0.2 });
          } else {
            const q = atLat(s, side * (HALF + 3.6 + ((k * 5) % 3) * 0.5));
            if (clearOfRoad(q.x, q.z, 2.6)) flowers.push({ x: q.x, z: q.z, ry: k * 0.9 });
          }
        }
      }
      instanced(bakeParts(G.flowers), flowers);
      instanced(bakeParts(G.bush), bushes);

      // Toy trees replace the primitive cone/ball trees (same scatter as before)
      const trees = [];
      let idx = 0;
      for (let s = 14; s < L - 10; s += 16) {
        const sample = track.sampleAtDistance(s);
        for (const side of [-1, 1]) {
          idx++;
          const offset = HALF + 8.0 + ((idx * 17) % 10);
          const px = sample.x + sample.rx * side * offset;
          const pz = sample.z + sample.rz * side * offset;
          if (!clearOfRoad(px, pz, 5.8)) continue;
          if (barns.some((b) => b.side === side && Math.abs(s - b.s) < 16)) continue;
          if (side === -1 && s > 56 && s < 78) continue; // windmill spot
          trees.push({ x: px, z: pz, ry: idx * 1.3, sc: 1.05 + (idx % 3) * 0.12 });
        }
      }
      instanced(bakeParts(G.tree), trees);

      // Hay bale clusters (1-3) out on the fields
      const hay = [];
      const haySpots = [[8, -1, 6.0, 0.3], [11.5, -1, 8.2, -0.2], [44, -1, 6.6, 1.2], [70, -1, 7.0, 0.5],
        [140, 1, 7.5, 0.6], [143, 1, 9.6, -0.3], [250, -1, 7.2, 0.9], [345, 1, 8.0, 0.2], [347.5, 1, 10.4, 1.1], [350, 1, 8.6, 0.4],
        [420, -1, 7.0, -0.5], [505, 1, 7.4, 0.7]];
      for (const [s, side, off, rot] of haySpots) {
        const q = atLat(s, side * (HALF + off));
        if (!clearOfRoad(q.x, q.z, 4.5)) continue;
        hay.push({ x: q.x, z: q.z, ry: rot });
      }
      // third bale of the 345 cluster stacked on top
      if (hay.length) {
        const top = atLat(348.7, HALF + 9.2);
        hay.push({ x: top.x, y: 2.2, z: top.z, ry: 0.5 });
      }
      instanced(bakeParts(G.hay_bale), hay);

      // Sheep + cows grazing by the barns (adult sheep ~1.5x, lamb 0.68x of adult, cow ~1.35x, 3/4 toward road)
      const animals = [
        // [barn index, ds along track, lateral offset from road edge, extra yaw, scale, kind]
        [0, -3.0, 8.2, -0.55, 1.5, 'sheep'],
        [0, 0.0, 6.4, -0.9, 1.5, 'sheep'],
        [0, -7.0, 6.4, -0.95, 1.5 * 0.68, 'sheep'],
        [0, -14.5, 7.4, -0.62, 1.35, 'cow'],
        [1, -6.0, 7.0, 0.6, 1.5, 'sheep'],
        [1, -2.5, 6.2, 0.9, 1.5 * 0.68, 'sheep'],
        [1, 6.5, 7.6, 0.62, 1.35, 'cow'],
        [2, -6.0, 7.2, -0.6, 1.35, 'cow'],
        [2, 5.0, 6.6, -0.8, 1.5, 'sheep'],
        [3, 5.5, 7.0, 0.65, 1.35, 'cow'],
        [3, -5.0, 6.8, 0.85, 1.5, 'sheep'],
      ];
      for (const [bi, ds, off, yaw, sc, kind] of animals) {
        const b = barns[bi];
        const q = atLat(b.s + ds, b.side * (HALF + off));
        if (!clearOfRoad(q.x, q.z, 4.0)) continue;
        // animals face +Z; turn toward the road, then angle 3/4
        placeClone(G[kind], { x: q.x, z: q.z, ry: faceRoad(q.x, q.z, q.p) + yaw * 0.5, sc });
      }

      // Windmills (spinning blades)
      for (const [s, side, off] of [[66, -1, 17], [300, 1, 22]]) {
        const q = atLat(s, side * (HALF + off));
        if (!clearOfRoad(q.x, q.z, 12)) continue;
        const wm = placeClone(G.windmill, { x: q.x, z: q.z, ry: faceRoad(q.x, q.z, q.p) });
        const blades = wm.getObjectByName('windmill_blades');
        if (blades) cs.blades.push(blades);
      }

      // Hot-air balloons drifting in the sky
      const balloonSpots = [[-30, 34, -125, 1.8], [78, 38, -170, 2.2], [8, 31, -95, 1.35], [120, 40, 60, 1.9], [-20, 36, 120, 1.6]];
      balloonSpots.forEach(([x, y, z, sc], i) => {
        const b = placeClone(G.balloon, { x, y, z, sc, ry: i * 1.1 });
        cs.balloons.push({ obj: b, x, y, z, phase: i * 1.3 });
      });

      cs.ready = true;
      cs.counts = { fences: fences.length, flowers: flowers.length, bushes: bushes.length, trees: trees.length, hay: hay.length };
      populateProps(activeThemeId);
      applyThemeVisibility();
    })
    .catch((e) => console.warn('countryside pack failed to load', e));
  }

  function applyThemeVisibility() {
    applyBeachVisibility();
    applyCityVisibility();
    applyDinoVisibility();

    const on = activeThemeId === 'countryside';
    if (on) loadCountrysidePack();
    cs.group.visible = on && cs.ready;
    farHills.visible = on;
    sunGroup.visible = on;
    hills.mat.color.setHex(on ? 0x7ED06A : THEMES[activeThemeId].hillColor);
  }

  const _sunDir = new THREE.Vector3();
  const _sunRight = new THREE.Vector3();
  function updateCountryside(time, camera) {
    if (!cs.group.visible) return;
    // Keep the sun disc in the upper sky ahead of the chase camera (portrait shows little sky)
    if (camera) {
      camera.getWorldDirection(_sunDir);
      _sunDir.y = 0;
      if (_sunDir.lengthSq() > 1e-4) {
        _sunDir.normalize();
        _sunRight.set(-_sunDir.z, 0, _sunDir.x);
        const portrait = camera.aspect < 1;
        sunGroup.position.copy(camera.position).addScaledVector(_sunDir, 230).addScaledVector(_sunRight, portrait ? -18 : -70);
        sunGroup.position.y = camera.position.y + (portrait ? 38 : 62);
      }
    }
    for (const b of cs.blades) b.rotation.z = time * 0.9;
    for (const b of cs.balloons) {
      b.obj.position.y = b.y + Math.sin(time * 0.6 + b.phase) * 1.1;
      b.obj.position.x = b.x + Math.sin(time * 0.05 + b.phase) * 6;
      b.obj.position.z = b.z + Math.cos(time * 0.04 + b.phase) * 4;
    }
  }


  // ===== Beach upgrade (Rig's approved 11-prop pack): instanced palms/umbrellas/surfboards/rope posts/hibiscus/sailboats, curbs, ocean, island hills, sun =====
  const bc = { ready: false, group: new THREE.Group(), boats: [] };
  bc.group.name = 'beach_pack';
  scene.add(bc.group);

  // Sandy-cream rounded curbs along both road edges
  for (const side of [-1, 1]) {
    const c = buildCurb(side);
    c.material.color.setHex(0xF2DFC0);
    c.material.roughness = 0.75;
    bc.group.add(c);
  }

  // Ocean on the left of the road: wet sand band, shallow turquoise, deep ocean, foam lines (wavy shoreline from the mockup)
  const SHORE = -(HALF + 17);
  const shoreLat = (s) => SHORE - 1.6 * Math.sin(s * 0.045) - 0.7 * Math.sin(s * 0.11 + 1.0);
  function oceanStrip(latA, latB, y, mat) {
    const pos = [], idx = [];
    const steps = Math.ceil(L);
    for (let i = 0; i <= steps; i++) {
      const s = (i / steps) * L;
      const a = atLat(s, latA(s)), b = atLat(s, latB(s));
      pos.push(a.x, y, a.z, b.x, y, b.z);
      if (i < steps) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    bc.group.add(m);
  }
  const DS = THREE.DoubleSide;
  oceanStrip((s) => shoreLat(s) + 3.2, (s) => shoreLat(s) + 0.2, 0.006, new THREE.MeshStandardMaterial({ color: 0xE2C48E, roughness: 0.55, side: DS }));
  oceanStrip((s) => shoreLat(s) + 0.9, (s) => shoreLat(s) - 9, 0.02, new THREE.MeshStandardMaterial({ color: 0x5FE0DA, roughness: 0.25, metalness: 0.05, side: DS }));
  oceanStrip((s) => shoreLat(s) - 8.5, (s) => shoreLat(s) - 520, 0.015, new THREE.MeshStandardMaterial({ color: 0x22B8D6, roughness: 0.22, metalness: 0.08, side: DS }));
  function foamLine(latFn, radius, mat) {
    const pts = [];
    for (let s = 0; s < L; s += 0.8) { const q = atLat(s, latFn(s)); pts.push(new THREE.Vector3(q.x, 0.05, q.z)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), pts.length * 2, radius, 6), mat);
    m.scale.y = 0.32;
    bc.group.add(m);
  }
  foamLine((s) => shoreLat(s) + 0.55, 0.22, new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.6 }));
  foamLine((s) => shoreLat(s) - 2.4 + 0.5 * Math.sin(s * 0.3), 0.12, new THREE.MeshStandardMaterial({ color: 0xE8FFFC, roughness: 0.6, transparent: true, opacity: 0.8 }));

  // Pastel tropical island hills on the horizon
  const islandHills = new THREE.Group();
  const islColors = [0x9FE3C9, 0xBFEBCF, 0xF7D9B0, 0xA7E0D8];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.2;
    const r = 26 + (i % 3) * 10;
    const maxHorizR = r * 1.7;
    let dist = 300 + (i % 2) * 25;
    let hx = 48 + Math.cos(a) * dist, hz = 10 + Math.sin(a) * dist;
    while (Math.hypot(hx - track.closestPoint(hx, hz).x, hz - track.closestPoint(hx, hz).z) < maxHorizR + 36) {
      dist += 16;
      hx = 48 + Math.cos(a) * dist;
      hz = 10 + Math.sin(a) * dist;
    }
    const h = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), new THREE.MeshStandardMaterial({ color: islColors[i % islColors.length], roughness: 0.95 }));
    h.scale.set(1.7, 0.42 + (i % 3) * 0.1, 1.2);
    h.position.set(hx, -2, hz);
    islandHills.add(h);
  }
  scene.add(islandHills);

  // Warm golden-hour sun disc (follows the camera like the Countryside sun)
  const beachSun = new THREE.Group();
  beachSun.add(new THREE.Mesh(new THREE.SphereGeometry(15, 24, 18), new THREE.MeshBasicMaterial({ color: 0xFFD45A, fog: false })));
  const beachGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false }));
  beachGlow.scale.setScalar(95);
  beachSun.add(beachGlow);
  scene.add(beachSun);

  function beachInstanced(parts, list, dynamic = false) {
    const meshes = [];
    if (!list.length) return meshes;
    for (const part of parts) {
      const im = new THREE.InstancedMesh(part.geo, part.mat, list.length);
      list.forEach((t, i) => {
        _q.setFromAxisAngle(_up, t.ry || 0);
        _m.compose(_p.set(t.x, t.y || 0, t.z), _q, _s.setScalar(t.sc || 1));
        im.setMatrixAt(i, _m);
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      if (dynamic) im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      bc.group.add(im);
      meshes.push(im);
    }
    return meshes;
  }
  function beachClone(root, t) {
    const c = root.clone(true);
    c.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry = dequantizeGeometry(o.geometry);
      o.castShadow = true;
      o.receiveShadow = true;
    });
    c.position.set(t.x, t.y || 0, t.z);
    c.rotation.y = t.ry || 0;
    c.scale.setScalar(t.sc || 1);
    bc.group.add(c);
    return c;
  }

  const BEACH_FILES = ['palm', 'umbrella', 'surfboard', 'rope_post', 'hibiscus', 'sandcastle', 'sailboat', 'arch', 'crab', 'turtle', 'seagull'];
  const LIGHTHOUSES = [
    { s: 24, side: 1, off: 10.5 },
    { s: L * 0.28, side: -1, off: 11.5 },
    { s: L * 0.56, side: 1, off: 11.5 },
    { s: L * 0.82, side: -1, off: 11.0 },
  ];
  let bcStarted = false;
  function loadBeachPack() {
    if (bcStarted) return;
    bcStarted = true;
    Promise.all(BEACH_FILES.map((n) => gltfLoader.loadAsync(artUrl('props/prop_beach_' + n + '.glb'))))
    .then((gltfs) => {
      const G = Object.fromEntries(BEACH_FILES.map((n, i) => [n, gltfs[i].scene]));
    
      // Beach arches centered on the road, away from the start arch, traffic light (180) and duck crossing (390)
      const archS = [27, 300];
      const arches = archS.map((s) => ({ s, ...atLat(s, 0) }));
      for (const a of arches) beachClone(G.arch, { x: a.x, z: a.z, ry: a.p.heading });

      // Rope-post fence tiled every 2.6 m (tile spans x -1.3..+1.3) along both shoulders
      const ropeLat = HALF + 2.0;
      const step = L / Math.round(L / 2.6);
      const gullSpots = [{ s: 11.0, side: 1 }];
      const posts = [];
      const postTop = 1.47; // rope_post.glb top of the post ball
      let gullPost = null;
      for (let s = 0; s < L; s += step) {
        if (nearEncounter(s, 4.5) && (s < 4.5 || s > L - 4.5)) continue; // start arch
        if (archS.some((a) => Math.abs(s - a) < 2.4)) continue; // arch posts sit on the rope line
        for (const side of [-1, 1]) {
          const q = atLat(s, side * ropeLat);
          if (!clearOfRoad(q.x, q.z, 1.4)) continue;
          const t = { s, side, x: q.x, z: q.z, ry: alongRoad(q.p) };
          posts.push(t);
          const g = gullSpots[0];
          if (side === g.side && (!gullPost || Math.abs(s - g.s) < Math.abs(gullPost.s - g.s))) gullPost = t;
        }
      }
      beachInstanced(bakeParts(G.rope_post), posts);
      if (gullPost) {
        const q = atLat(gullPost.s, gullPost.side * ropeLat);
        beachClone(G.seagull, { x: q.x, y: postTop, z: q.z, ry: faceRoad(q.x, q.z, q.p) + 1.15, sc: 1.2 });
      }

      // Hibiscus + sea-grass tufts between rope posts and palms
      const hib = [];
      let k = 0;
      for (let s = 0; s < L; s += 7.0) {
        for (const side of [-1, 1]) {
          k++;
          if (nearEncounter(s, 6)) continue;
          if (side === 1 && s < 27) continue; // keep the lighthouse animal beach clear
          if (LIGHTHOUSES.some((b) => b.side === side && Math.abs(s - b.s) < 12)) continue;
          const lat = side * (HALF + 3.6 + ((k * 5) % 3) * 0.5 + (k % 3 === 0 ? 0.8 : 0));
          const q = atLat(k % 3 === 0 ? s + 1.5 : s, lat);
          if (!clearOfRoad(q.x, q.z, 2.8)) continue;
          hib.push({ x: q.x, z: q.z, ry: k * 1.1, sc: k % 3 === 0 ? 0.9 + (k % 2) * 0.15 : 1.1 });
        }
      }
      beachInstanced(bakeParts(G.hibiscus), hib);

      // Palms (and every 4th spot an umbrella) replace the primitive palms/umbrellas
      const palms = [], umbrellas = [];
      let idx = 0;
      for (let s = 14; s < L - 10; s += 16) {
        for (const side of [-1, 1]) {
          idx++;
          const off = HALF + 8.0 + ((idx * 17) % 10);
          const q = atLat(s, side * off);
          if (!clearOfRoad(q.x, q.z, 5.8)) continue;
          if (LIGHTHOUSES.some((b) => b.side === side && Math.abs(s - b.s) < 16)) continue;
          if (side === 1 && s < 20) continue;
          if (idx % 4 === 0) umbrellas.push({ x: q.x, z: q.z, ry: idx * 0.7, sc: 1.15 });
          else palms.push({ x: q.x, z: q.z, ry: idx * 1.3, sc: 1.05 + (idx % 3) * 0.1 });
        }
      }
      for (const [s, side, off, ry] of [[40, -1, 9.5, 0.4], [52, 1, 12, 2.1]]) {
        const q = atLat(s, side * (HALF + off));
        if (clearOfRoad(q.x, q.z, 5.8)) umbrellas.push({ x: q.x, z: q.z, ry, sc: 1.2 });
      }
      beachInstanced(bakeParts(G.palm), palms);
      beachInstanced(bakeParts(G.umbrella), umbrellas);

      // Surfboards planted in the sand
      const boards = [];
      for (const [s, side, off, ry] of [[36, -1, 5.2, 0.3], [47, 1, 6.0, -0.4], [15.5, -1, 5.0, 0.2], [150, -1, 6.0, 1.0], [236, 1, 5.6, 2.4], [330, -1, 5.4, -1.2], [470, 1, 6.2, 0.8]]) {
        const q = atLat(s, side * (HALF + off));
        if (!clearOfRoad(q.x, q.z, 4.0)) continue;
        if (LIGHTHOUSES.some((b) => b.side === side && Math.abs(s - b.s) < 12)) continue;
        boards.push({ x: q.x, z: q.z, ry: faceRoad(q.x, q.z, q.p) + ry, sc: 1.1 });
      }
      beachInstanced(bakeParts(G.surfboard), boards);

      // Lighthouse beach: sandcastle, crab and turtle behind the rope posts, facing the road (models face +Z)
      const lh = LIGHTHOUSES[0];
      const castle = atLat(14.0, lh.side * (HALF + 11.6));
      beachClone(G.sandcastle, { x: castle.x, z: castle.z, ry: faceRoad(castle.x, castle.z, castle.p) - 0.5, sc: 1.3 });
      const crab = atLat(13.2, lh.side * (HALF + 6.8));
      beachClone(G.crab, { x: crab.x, z: crab.z, ry: faceRoad(crab.x, crab.z, crab.p) + 1.1, sc: 1.55 });
      const turtle = atLat(8.0, lh.side * (HALF + 7.2));
      beachClone(G.turtle, { x: turtle.x, z: turtle.z, ry: faceRoad(turtle.x, turtle.z, turtle.p) + 0.85, sc: 1.6 });

      // Sailboats on the ocean, gently bobbing
      const boats = [];
      for (let s = 12, i = 0; s < L; s += 46, i++) {
        const lat = shoreLat(s) - [16, 30, 40, 22][i % 4];
        const q = atLat(s, lat);
        if (!clearOfRoad(q.x, q.z, 20)) continue;
        boats.push({ x: q.x, y: 0.05, z: q.z, ry: [0.6, -0.4, 0.9, 0.2][i % 4] + alongRoad(q.p), sc: [1.5, 1.9, 1.6, 2.0][i % 4], phase: i * 1.7 });
      }
      bc.boats = boats;
      bc.boatMeshes = beachInstanced(bakeParts(G.sailboat), boats, true);

      bc.ready = true;
      bc.counts = { posts: posts.length, hib: hib.length, palms: palms.length, umbrellas: umbrellas.length, boards: boards.length, boats: boats.length, arches: arches.length };
      populateProps(activeThemeId);
      applyThemeVisibility();
    })
    .catch((e) => console.warn('beach pack failed to load', e));
  }

  function applyBeachVisibility() {
    const on = activeThemeId === 'beach';
    if (on) loadBeachPack();
    bc.group.visible = on && bc.ready;
    islandHills.visible = on;
    beachSun.visible = on;
  }

  function updateBeach(time, camera) {
    if (!bc.group.visible) return;
    if (camera) {
      camera.getWorldDirection(_sunDir);
      _sunDir.y = 0;
      if (_sunDir.lengthSq() > 1e-4) {
        _sunDir.normalize();
        _sunRight.set(-_sunDir.z, 0, _sunDir.x);
        const portrait = camera.aspect < 1;
        beachSun.position.copy(camera.position).addScaledVector(_sunDir, 230).addScaledVector(_sunRight, portrait ? -18 : -65);
        beachSun.position.y = camera.position.y + (portrait ? 40 : 62);
      }
    }
    if (bc.boatMeshes) {
      bc.boats.forEach((b, i) => {
        _q.setFromAxisAngle(_up, b.ry);
        _m.compose(_p.set(b.x, b.y + Math.sin(time * 1.2 + b.phase) * 0.12, b.z), _q, _s.setScalar(b.sc));
        for (const im of bc.boatMeshes) im.setMatrixAt(i, _m);
      });
      for (const im of bc.boatMeshes) im.instanceMatrix.needsUpdate = true;
    }
  }

  // ===== City upgrade (Rig's approved 13-prop pack): instanced lamps/planters/benches/trees/hydrants/shops, cream sidewalks + curbs, pastel hills, sun, ferris wheel, blimp =====
  const ct = { ready: false, started: false, group: new THREE.Group(), rotors: [], blimps: [] };
  ct.group.name = 'city_pack';
  scene.add(ct.group);

  // Cream sidewalk band (HALF+0.05 .. HALF+4.6) with tile seams, plus rounded cream curb
  function cityStrip(side, latA, latB, y, mat) {
    const pos = [], idx = [];
    const steps = Math.ceil(L);
    for (let i = 0; i <= steps; i++) {
      const s = (i / steps) * L;
      const a = atLat(s, side * latA), b = atLat(s, side * latB);
      pos.push(a.x, y, a.z, b.x, y, b.z);
      if (i < steps) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    ct.group.add(m);
  }
  const citySeams = [];
  for (const side of [-1, 1]) {
    cityStrip(side, HALF + 0.05, HALF + 4.6, 0.075, new THREE.MeshStandardMaterial({ color: 0xF6EBD8, roughness: 0.85, side: THREE.DoubleSide }));
    const c = buildCurb(side);
    c.material.color.setHex(0xFFF4E2);
    ct.group.add(c);
    for (let s = 0; s < L; s += 2.2) {
      const a = atLat(s, side * (HALF + 0.9)), b = atLat(s, side * (HALF + 4.5));
      citySeams.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, ry: Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2, len: Math.hypot(b.x - a.x, b.z - a.z) });
    }
  }
  {
    const seamGeo = new THREE.BoxGeometry(1, 0.01, 0.07);
    const seams = new THREE.InstancedMesh(seamGeo, new THREE.MeshStandardMaterial({ color: 0xE4D3BA, roughness: 0.85 }), citySeams.length);
    citySeams.forEach((t, i) => {
      _q.setFromAxisAngle(_up, t.ry);
      _m.compose(_p.set(t.x, 0.078, t.z), _q, _s.set(t.len, 1, 1));
      seams.setMatrixAt(i, _m);
    });
    ct.group.add(seams);
  }

  // Two-tone layered pastel hills: sky-blue front ring, lavender back ring (replace the plain hills in City)
  const cityHills = new THREE.Group();
  for (const [count, colors, dist0, yOff, phase] of [
    [14, [0xC9C3F0, 0xD3CDF4, 0xBFD0F2], 320, 0.5, 0.2],
    [18, [0xA9DDF0, 0xB4E6DC, 0xA2D8EE], 250, 0.38, 0.35],
  ]) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + phase;
      const r = 26 + (i % 3) * 9;
      const maxHorizR = r * 1.7;
      let dist = dist0 + (i % 2) * 25;
      let hx = 48 + Math.cos(a) * dist, hz = 10 + Math.sin(a) * dist;
      while (Math.hypot(hx - track.closestPoint(hx, hz).x, hz - track.closestPoint(hx, hz).z) < maxHorizR + 36) {
        dist += 16;
        hx = 48 + Math.cos(a) * dist;
        hz = 10 + Math.sin(a) * dist;
      }
      const h = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.95 }));
      h.scale.set(1.65, yOff + (i % 3) * 0.09, 1.2);
      h.position.set(hx, -2, hz);
      cityHills.add(h);
    }
  }
  scene.add(cityHills);

  // Warm sun disc (follows the camera like the Countryside/Beach suns)
  const citySun = new THREE.Group();
  citySun.add(new THREE.Mesh(new THREE.SphereGeometry(14, 24, 18), new THREE.MeshBasicMaterial({ color: 0xFFD45A, fog: false })));
  const cityGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false }));
  cityGlow.scale.setScalar(92);
  citySun.add(cityGlow);
  scene.add(citySun);

  function cityInstanced(parts, list) {
    if (!list.length) return;
    for (const part of parts) {
      const im = new THREE.InstancedMesh(part.geo, part.mat, list.length);
      list.forEach((t, i) => {
        _q.setFromAxisAngle(_up, t.ry || 0);
        _m.compose(_p.set(t.x, t.y || 0, t.z), _q, _s.setScalar(t.sc || 1));
        im.setMatrixAt(i, _m);
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      ct.group.add(im);
    }
  }
  function cityClone(root, t) {
    const c = root.clone(true);
    c.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry = dequantizeGeometry(o.geometry);
      o.castShadow = true;
      o.receiveShadow = true;
    });
    c.position.set(t.x, t.y || 0, t.z);
    c.rotation.y = t.ry || 0;
    c.scale.setScalar(t.sc || 1);
    ct.group.add(c);
    return c;
  }

  const CITY_FILES = ['lamp', 'planter', 'hydrant', 'bench', 'tree', 'shop_bakery', 'shop_toys', 'ferris_wheel', 'blimp', 'arch', 'puppy', 'cat', 'pigeon'];
  // Ice cream shop hero landmarks (same spots as placeHeroLandmarks)
  const CITY_HEROES = [
    { s: 24, side: 1, off: 10.5 },
    { s: L * 0.28, side: -1, off: 11.5 },
    { s: L * 0.56, side: 1, off: 11.5 },
    { s: L * 0.82, side: -1, off: 11.0 },
  ];
  const nearHero = (s, side, gap) => CITY_HEROES.some((h) => h.side === side && Math.abs(s - h.s) < gap);
  function loadCityPack() {
    if (ct.started) return;
    ct.started = true;
    Promise.all(CITY_FILES.map((n) => gltfLoader.loadAsync(artUrl('props/prop_city_' + n + '.glb'))))
      .then((gltfs) => {
        const G = Object.fromEntries(CITY_FILES.map((n, i) => [n, gltfs[i].scene]));

        // Festival arches centered on the road, away from the start arch, traffic light (180) and duck crossing (390)
        const archS = [27, 330];
        for (const s of archS) {
          const a = atLat(s, 0);
          cityClone(G.arch, { x: a.x, z: a.z, ry: a.p.heading });
        }
        const nearArch = (s, gap) => archS.some((a) => Math.abs(s - a) < gap);

        // Teal vintage streetlamps every 12 m on both sidewalks
        const lamps = [];
        for (let s = 4; s < L; s += 12) {
          if (nearEncounter(s, 5) || nearArch(s, 2.5)) continue;
          for (const side of [-1, 1]) {
            const q = atLat(s, side * (HALF + 1.55));
            if (!clearOfRoad(q.x, q.z, 1.2)) continue;
            lamps.push({ x: q.x, z: q.z, ry: faceRoad(q.x, q.z, q.p) });
          }
        }
        cityInstanced(bakeParts(G.lamp), lamps);

        // Flower planter boxes along the outer sidewalk edge
        const planters = [];
        let k = 0;
        for (let s = 10; s < L; s += 12) {
          for (const side of [-1, 1]) {
            k++;
            if (nearEncounter(s, 5) || nearArch(s, 3)) continue;
            if (side === 1 && s < 16) continue; // hydrant + animals corner
            const q = atLat(s, side * (HALF + 3.9));
            if (!clearOfRoad(q.x, q.z, 3.2)) continue;
            planters.push({ x: q.x, z: q.z, ry: alongRoad(q.p) });
          }
        }
        cityInstanced(bakeParts(G.planter), planters);

        // Park benches facing the road, a few turned to face along the sidewalk
        const benches = [];
        for (const [s, side, off, flip] of [[8.6, 1, 3.2, 1], [21, 1, 3.2, 0], [13.4, 1, 7.9, 1], [60, -1, 3.3, 0], [150, 1, 3.3, 0], [240, -1, 3.3, 0], [420, 1, 3.3, 0], [470, -1, 3.3, 0]]) {
          const q = atLat(s, side * (HALF + off));
          if (!clearOfRoad(q.x, q.z, 2.6)) continue;
          benches.push({ x: q.x, z: q.z, ry: faceRoad(q.x, q.z, q.p) + (flip ? Math.PI : 0) });
        }
        cityInstanced(bakeParts(G.bench), benches);

        // Red fire hydrants on the sidewalk edge
        const hydrants = [];
        for (const [s, side] of [[11.2, 1], [70, -1], [160, 1], [260, -1], [350, 1], [440, -1]]) {
          const q = atLat(s, side * (HALF + 4.7));
          if (!clearOfRoad(q.x, q.z, 4.0)) continue;
          if (nearEncounter(s, 6)) continue;
          hydrants.push({ s, side, x: q.x, z: q.z, p: q.p, ry: -0.4 });
        }
        cityInstanced(bakeParts(G.hydrant), hydrants.map((h) => ({ ...h, sc: 1.25 })));

        // Pigeons perched on hydrant tops (hydrant 1.59 m tall x 1.25)
        hydrants.forEach((h, i) => {
          if (i % 2) return;
          cityClone(G.pigeon, { x: h.x, y: 1.56 * 1.25, z: h.z, ry: faceRoad(h.x, h.z, h.p) - 0.45, sc: 1.0 });
        });

        // Puffy park trees replace the primitive city blocks
        const trees = [];
        let idx = 0;
        for (let s = 14; s < L - 10; s += 16) {
          for (const side of [-1, 1]) {
            idx++;
            const off = HALF + 8.0 + ((idx * 17) % 10);
            const q = atLat(s, side * off);
            if (!clearOfRoad(q.x, q.z, 5.8)) continue;
            if (nearHero(s, side, 16)) continue;
            if (side === 1 && s < 20) continue;
            trees.push({ x: q.x, z: q.z, ry: idx * 1.3, sc: 1.1 });
          }
        }
        for (const [s, side, off] of [[4, -1, 9], [33, 1, 20], [58, 1, 21], [70, -1, 20]]) {
          const q = atLat(s, side * (HALF + off));
          if (clearOfRoad(q.x, q.z, 5.8) && !nearHero(s, side, 14)) trees.push({ x: q.x, z: q.z, ry: s, sc: 1.1 });
        }
        cityInstanced(bakeParts(G.tree), trees);

        // Toy shopfronts behind the sidewalks, facing the road (shops face +Z)
        const bakeries = [], toyShops = [];
        const shopSpots = [
          [16, -1, 13.5, 'bakery', 1.15], [44, 1, 12.5, 'toy', 1.15], [62, 1, 13, 'bakery', 1.15], [76, -1, 13, 'toy', 1.15],
          [130, 1, 13, 'bakery', 1.15], [140, -1, 13.5, 'toy', 1.15], [200, -1, 13, 'bakery', 1.15], [212, 1, 13, 'toy', 1.15],
          [250, 1, 13, 'bakery', 1.15], [262, -1, 13, 'toy', 1.15], [310, -1, 13, 'bakery', 1.15], [320, 1, 13.5, 'toy', 1.15],
          [370, 1, 13, 'bakery', 1.15], [380, -1, 13, 'toy', 1.15], [440, -1, 13, 'bakery', 1.15], [480, 1, 13, 'toy', 1.15],
        ];
        for (const [s, side, off, kind, sc] of shopSpots) {
          const q = atLat(s, side * (HALF + off));
          if (!clearOfRoad(q.x, q.z, 9)) continue;
          if (nearHero(s, side, 18)) continue;
          (kind === 'bakery' ? bakeries : toyShops).push({ x: q.x, z: q.z, ry: faceRoad(q.x, q.z, q.p), sc });
        }
        cityInstanced(bakeParts(G.shop_bakery), bakeries);
        cityInstanced(bakeParts(G.shop_toys), toyShops);

        // Puppy + cat on the right sidewalk by the first ice cream shop, facing the road (animals face +Z)
        const pup = atLat(7.6, HALF + 1.7);
        cityClone(G.puppy, { x: pup.x, z: pup.z, ry: faceRoad(pup.x, pup.z, pup.p) - 0.12, sc: 1.35 });
        const cat = atLat(8.8, HALF + 7.8);
        cityClone(G.cat, { x: cat.x, z: cat.z, ry: faceRoad(cat.x, cat.z, cat.p) - 0.45, sc: 1.4 });
        // a second pair by the left-side ice cream shop
        const h2 = CITY_HEROES[1];
        const pup2 = atLat(h2.s - 9, h2.side * (HALF + 2.4));
        if (clearOfRoad(pup2.x, pup2.z, 1.8)) cityClone(G.puppy, { x: pup2.x, z: pup2.z, ry: faceRoad(pup2.x, pup2.z, pup2.p) + 0.3, sc: 1.35 });
        const cat2 = atLat(h2.s + 8, h2.side * (HALF + 6.5));
        if (clearOfRoad(cat2.x, cat2.z, 4)) cityClone(G.cat, { x: cat2.x, z: cat2.z, ry: faceRoad(cat2.x, cat2.z, cat2.p) - 0.3, sc: 1.4 });

        // Ferris wheels on the horizon, rotor spinning around its hub
        for (const [s, side, off, ry] of [[40, -1, 62, 0.25], [250, 1, 70, -0.3], [430, -1, 66, 0.4]]) {
          const q = atLat(s, side * (HALF + off));
          if (!clearOfRoad(q.x, q.z, 30)) continue;
          const fw = cityClone(G.ferris_wheel, { x: q.x, z: q.z, ry: faceRoad(q.x, q.z, q.p) + ry, sc: 1.25 });
          const rotor = fw.getObjectByName('ferris_wheel_rotor');
          if (rotor) ct.rotors.push(rotor);
        }

        // Blimps drifting in the sky
        [[48, 40, -150, 1.35, 0.55], [-90, 44, -60, 1.35, -0.4], [110, 42, 90, 1.35, 1.2]].forEach(([x, y, z, sc, ry], i) => {
          const b = cityClone(G.blimp, { x, y, z, ry, sc });
          ct.blimps.push({ obj: b, x, y, z, phase: i * 2.1 });
        });

        ct.ready = true;
        ct.counts = { lamps: lamps.length, planters: planters.length, benches: benches.length, hydrants: hydrants.length, trees: trees.length, bakeries: bakeries.length, toyShops: toyShops.length, ferris: ct.rotors.length, blimps: ct.blimps.length };
        populateProps(activeThemeId);
        applyThemeVisibility();
      })
      .catch((e) => console.warn('city pack failed to load', e));
  }

  function applyCityVisibility() {
    const on = activeThemeId === 'city';
    if (on) loadCityPack();
    ct.group.visible = on && ct.ready;
    cityHills.visible = on;
    citySun.visible = on;
    hills.group.visible = !on;
  }

  function updateCity(time, camera) {
    if (!ct.group.visible) return;
    if (camera) {
      camera.getWorldDirection(_sunDir);
      _sunDir.y = 0;
      if (_sunDir.lengthSq() > 1e-4) {
        _sunDir.normalize();
        _sunRight.set(-_sunDir.z, 0, _sunDir.x);
        const portrait = camera.aspect < 1;
        citySun.position.copy(camera.position).addScaledVector(_sunDir, 230).addScaledVector(_sunRight, portrait ? -18 : -65);
        citySun.position.y = camera.position.y + (portrait ? 40 : 62);
      }
    }
    for (const r of ct.rotors) r.rotation.z = time * 0.25;
    for (const b of ct.blimps) {
      b.obj.position.y = b.y + Math.sin(time * 0.5 + b.phase) * 1.0;
      b.obj.position.x = b.x + Math.sin(time * 0.04 + b.phase) * 7;
      b.obj.position.z = b.z + Math.cos(time * 0.035 + b.phase) * 5;
    }
  }

  // ===== Dino upgrade (Rig's approved 12-prop pack): instanced cycads/ferns/mushrooms/boulders/log fences/egg nests, mossy-stone curbs, jungle hills, sun, volcano, pterodactyls, Dino Park arches, baby dinos =====
  const dn = { ready: false, started: false, group: new THREE.Group(), pteros: [] };
  dn.group.name = 'dino_pack';
  scene.add(dn.group);

  // Mossy-stone rounded curbs (profile + vertex colors from the approved mockup)
  function dinoCurb(side) {
    const lat = side * (HALF + 0.38);
    const w = 0.42, hgt = 0.26;
    const prof = [[-w, 0.0], [-w, hgt * 0.45]];
    for (let k = 0; k <= 10; k++) {
      const a = Math.PI - (k / 10) * Math.PI;
      prof.push([Math.cos(a) * w, hgt * 0.45 + Math.sin(a) * hgt * 1.15]);
    }
    prof.push([w, 0.0]);
    const n = prof.length;
    const pts = track.pts;
    const pos = [], idx = [], col = [];
    const stone = new THREE.Color(0xC9B58C), moss = new THREE.Color(0x7FB85A);
    for (let i = 0; i <= pts.length; i++) {
      const p = pts[i % pts.length];
      for (const [pl, py] of prof) {
        pos.push(p.x + p.rx * (lat + pl), py, p.z + p.rz * (lat + pl));
        const topness = Math.max(0, Math.min(1, (py - 0.08) / 0.25));
        const c = stone.clone().lerp(moss, topness * 0.85);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < pts.length; i++) {
      for (let j = 0; j < n - 1; j++) {
        const a = i * n + j, b = a + 1, c = a + n, e = c + 1;
        idx.push(a, c, b, b, c, e);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
    m.castShadow = true;
    m.receiveShadow = true;
    dn.group.add(m);
  }
  dinoCurb(-1);
  dinoCurb(1);

  // Two-tone layered jungle hills: misty teal-green distant ridges + warm moss-green foreground
  const dinoHills = new THREE.Group();
  for (const [count, colors, dist0, yOff, phase] of [
    [14, [0x7FC4B0, 0x8ACCB6, 0x74BCAE], 320, 0.55, 0.2],
    [18, [0x8CCB5E, 0x97D467, 0x82C258], 250, 0.4, 0.35],
  ]) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + phase;
      const r = 26 + (i % 3) * 9;
      const maxHorizR = r * 1.7;
      let dist = dist0 + (i % 2) * 25;
      let hx = 48 + Math.cos(a) * dist, hz = 10 + Math.sin(a) * dist;
      while (Math.hypot(hx - track.closestPoint(hx, hz).x, hz - track.closestPoint(hx, hz).z) < maxHorizR + 36) {
        dist += 16;
        hx = 48 + Math.cos(a) * dist;
        hz = 10 + Math.sin(a) * dist;
      }
      const h = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.95 }));
      h.scale.set(1.65, yOff + (i % 3) * 0.09, 1.2);
      h.position.set(hx, -2, hz);
      dinoHills.add(h);
    }
  }
  scene.add(dinoHills);

  // Warm sun disc (follows the camera like the other theme suns)
  const dinoSun = new THREE.Group();
  dinoSun.add(new THREE.Mesh(new THREE.SphereGeometry(15, 24, 18), new THREE.MeshBasicMaterial({ color: 0xFFD45A, fog: false })));
  const dinoGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false }));
  dinoGlow.scale.setScalar(95);
  dinoSun.add(dinoGlow);
  scene.add(dinoSun);

  function dinoInstanced(parts, list) {
    if (!list.length) return;
    for (const part of parts) {
      const im = new THREE.InstancedMesh(part.geo, part.mat, list.length);
      list.forEach((t, i) => {
        _q.setFromAxisAngle(_up, t.ry || 0);
        _m.compose(_p.set(t.x, t.y || 0, t.z), _q, _s.setScalar(t.sc || 1));
        im.setMatrixAt(i, _m);
      });
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      dn.group.add(im);
    }
  }
  function dinoClone(root, t) {
    const c = root.clone(true);
    c.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry = dequantizeGeometry(o.geometry);
      o.castShadow = true;
      o.receiveShadow = true;
    });
    c.position.set(t.x, t.y || 0, t.z);
    c.rotation.y = t.ry || 0;
    c.scale.setScalar(t.sc || 1);
    dn.group.add(c);
    return c;
  }

  const DINO_FILES = ['cycad', 'fern', 'mushrooms', 'boulder', 'fence', 'egg_nest', 'volcano', 'pterodactyl', 'arch', 'triceratops', 'stegosaurus', 'baby_trex_egg'];
  const DINO_HEROES = [
    { s: 24, side: 1, off: 10.5 },
    { s: L * 0.28, side: -1, off: 11.5 },
    { s: L * 0.56, side: 1, off: 11.5 },
    { s: L * 0.82, side: -1, off: 11.0 },
  ];
  const nearDinoHero = (s, side, gap) => DINO_HEROES.some((h) => h.side === side && Math.abs(s - h.s) < gap);
  const DINO_ARCH_S = [27, 300];
  const nearDinoArch = (s, gap) => DINO_ARCH_S.some((a) => Math.abs(s - a) < gap);
  // Baby dino groups: [trike, stego, hatch] as [s offset, side, lateral from road center, face tweak, scale]
  const DINO_GROUPS = [
    { s: 0, side: 1 },
    { s: L * 0.42, side: -1 },
    { s: L * 0.7, side: 1 },
  ];

  function loadDinoPack() {
    if (dn.started) return;
    dn.started = true;
    Promise.all(DINO_FILES.map((n) => gltfLoader.loadAsync(artUrl('props/prop_dino_' + n + '.glb'))))
      .then((gltfs) => {
        const G = Object.fromEntries(DINO_FILES.map((n, i) => [n, gltfs[i].scene]));

        // Dino Park arches centered on the road, away from the start arch, traffic light (180) and duck crossing (390)
        for (const s of DINO_ARCH_S) {
          const a = atLat(s, 0);
          dinoClone(G.arch, { x: a.x, z: a.z, ry: a.p.heading });
        }

        // Log-and-vine fences tiled every 6.0 m (tile spans x -3.04..+3.04) at 7.0 m from road center
        const fenceLat = 7.0;
        const step = L / Math.round(L / 6.0);
        const fences = [];
        for (let s = step / 2; s < L; s += step) {
          let d0 = Math.min(s, L - s);
          if (d0 < 4.5) continue; // start arch
          if (nearDinoArch(s, 3.6)) continue; // arch posts sit on the fence line
          if (nearEncounter(s, 3.6)) continue; // traffic-light gantry posts / crossing signs
          for (const side of [-1, 1]) {
            const q = atLat(s, side * fenceLat);
            if (!clearOfRoad(q.x, q.z, 1.2)) continue;
            fences.push({ x: q.x, z: q.z, ry: alongRoad(q.p) });
          }
        }
        dinoInstanced(bakeParts(G.fence), fences);

        // Cycads behind the fences (mockup 1.1-1.4x)
        const cycads = [];
        for (const [s, side, off, sc, ry] of [[2, -1, 9, 1.15, 0.3], [12, -1, 12, 1.3, 1.1], [31, -1, 9, 1.2, 2.0], [40, 1, 17, 1.35, 0.7], [52, -1, 9, 1.2, 2.6], [58, 1, 12, 1.3, 1.7], [70, -1, 18, 1.4, 0.9], [36, 1, 9, 1.1, 2.2], [84, 1, 10, 1.3, 0.2], [86, -1, 10, 1.3, 1.4]]) {
          const q = atLat(s, side * (HALF + off));
          if (clearOfRoad(q.x, q.z, 6)) cycads.push({ x: q.x, z: q.z, ry, sc });
        }
        let idx = 0;
        for (let s = 96; s < L - 10; s += 16) {
          for (const side of [-1, 1]) {
            idx++;
            const off = HALF + 8.5 + ((idx * 17) % 10);
            const q = atLat(s, side * off);
            if (!clearOfRoad(q.x, q.z, 5.8)) continue;
            if (nearDinoHero(s, side, 14)) continue;
            if (DINO_GROUPS.some((g) => g.side === side && Math.abs(s - g.s) < 16)) continue;
            cycads.push({ x: q.x, z: q.z, ry: idx * 1.3, sc: 1.1 + (idx % 4) * 0.1 });
          }
        }
        dinoInstanced(bakeParts(G.cycad), cycads);

        // Giant ferns along the shoulders, behind the fences (0.95-1.2x)
        const ferns = [];
        for (const [s, side, off, sc, ry] of [[7.5, -1, 4.2, 0.95, 0.2], [17, -1, 3.6, 1.2, 1.3], [24, -1, 3.5, 1.0, 2.4], [35, -1, 3.8, 1.2, 0.8], [4.2, 1, 10.6, 1.0, 1.9], [23.5, 1, 3.6, 1.0, 0.5], [31, 1, 3.6, 1.15, 2.8], [44, 1, 3.6, 1.2, 1.1], [46, -1, 3.6, 1.1, 2.0]]) {
          const q = atLat(s, side * (HALF + off));
          if (clearOfRoad(q.x, q.z, 2.6)) ferns.push({ x: q.x, z: q.z, ry, sc });
        }
        let fk = 0;
        for (let s = 54; s < L; s += 9.0) {
          for (const side of [-1, 1]) {
            fk++;
            if (fk % 3 === 0) continue;
            if (nearEncounter(s, 5) || nearDinoArch(s, 4)) continue;
            if (DINO_GROUPS.some((g) => g.side === side && Math.abs(s - g.s) < 14)) continue;
            const q = atLat(s, side * (HALF + 3.5 + ((fk * 5) % 3) * 0.35));
            if (!clearOfRoad(q.x, q.z, 2.6)) continue;
            ferns.push({ x: q.x, z: q.z, ry: fk * 1.1, sc: 0.95 + (fk % 3) * 0.12 });
          }
        }
        dinoInstanced(bakeParts(G.fern), ferns);

        // Spotted mushrooms (1x)
        const mush = [];
        for (const [s, side, off, ry] of [[11.5, -1, 3.2, 0.4], [28.5, -1, 3.3, 1.6], [13.5, 1, 9.6, 2.2], [27, 1, 3.4, 0.9], [40, -1, 3.4, 2.9], [38, 1, 3.5, 1.2]]) {
          const q = atLat(s, side * (HALF + off));
          if (clearOfRoad(q.x, q.z, 2.4)) mush.push({ x: q.x, z: q.z, ry, sc: 1.0 });
        }
        let mk = 0;
        for (let s = 50; s < L; s += 13.0) {
          for (const side of [-1, 1]) {
            mk++;
            if (mk % 2 === 0) continue;
            if (nearEncounter(s, 5) || nearDinoArch(s, 4)) continue;
            if (DINO_GROUPS.some((g) => g.side === side && Math.abs(s - g.s) < 14)) continue;
            const q = atLat(s + 3, side * (HALF + 3.3));
            if (!clearOfRoad(q.x, q.z, 2.4)) continue;
            mush.push({ x: q.x, z: q.z, ry: mk * 0.9, sc: 1.0 });
          }
        }
        dinoInstanced(bakeParts(G.mushrooms), mush);

        // Mossy boulders + egg nests
        const rocks = [], nests = [];
        for (const [s, lat, sc, ry] of [[11.8, HALF + 13.0, 1.0, 0.4], [20, -(HALF + 7.5), 1.1, 1.2]]) {
          const q = atLat(s, lat);
          if (clearOfRoad(q.x, q.z, 3)) rocks.push({ x: q.x, z: q.z, ry, sc });
        }
        {
          const q = atLat(38, HALF + 7.5);
          if (clearOfRoad(q.x, q.z, 3)) nests.push({ x: q.x, z: q.z, ry: 0.3, sc: 1.1 });
        }
        for (let s = 60, k = 0; s < L; s += 38, k++) {
          const side = k % 2 ? 1 : -1;
          if (nearEncounter(s, 8) || nearDinoHero(s, side, 12)) continue;
          const q = atLat(s, side * (HALF + 8 + (k % 3) * 2));
          if (!clearOfRoad(q.x, q.z, 3.5)) continue;
          if (k % 3 === 2) nests.push({ x: q.x, z: q.z, ry: k * 0.8, sc: 1.1 });
          else rocks.push({ x: q.x, z: q.z, ry: k * 1.1, sc: 1.0 + (k % 2) * 0.1 });
        }
        dinoInstanced(bakeParts(G.boulder), rocks);
        dinoInstanced(bakeParts(G.egg_nest), nests);

        // Baby dinos behind the fences, facing the road / player (models face +Z)
        let babies = 0;
        for (const grp of DINO_GROUPS) {
          const side = grp.side;
          const spots = [
            ['triceratops', grp.s + 18.0, HALF + 3.6, -0.35, 1.45],
            ['stegosaurus', grp.s + 8.6, HALF + 9.6, -0.95, 1.6],
            ['baby_trex_egg', grp.s + 5.6, HALF + 3.4, -0.1, 1.25],
          ];
          for (const [name, s0, lat, face, sc] of spots) {
            const s = ((s0 % L) + L) % L;
            if (nearDinoHero(s, side, 7) && grp.s !== 0) continue;
            const q = atLat(s, side * lat);
            if (!clearOfRoad(q.x, q.z, 2.6)) continue;
            // face the road, turned a little toward oncoming drivers
            const ry = faceRoad(q.x, q.z, q.p) + side * face * 0.6;
            dinoClone(G[name], { x: q.x, z: q.z, ry, sc });
            babies++;
          }
        }

        // Smoking toy volcano on the left horizon near the start
        {
          // Mockup puts it at (-62, -125): left of the start straight, ahead of the chase camera
          let x = -62, z = -125, push = 0;
          while (!clearOfRoad(x, z, 30) && push < 10) { x -= 12; z -= 8; push++; }
          dinoClone(G.volcano, { x, z, ry: 0.6, sc: 1.25 });
          dn.volcano = { x, z };
        }

        // Gliding pterodactyls in the sky (lavender, with pink + yellow tints), circling gently
        const pteroTints = [null, 0xFFB8CC, 0xFFE0A0];
        const pteroSpots = [
          [95, -34, 27, 2.3], [130, 62, 33, 2.5], [150, 8, 36, 2.1],
          [L * 0.35, 40, 30, 2.3], [L * 0.6, -45, 34, 2.2], [L * 0.85, 38, 29, 2.4],
        ];
        pteroSpots.forEach(([s, lat, y, sc], i) => {
          const q = atLat(((s % L) + L) % L, lat);
          const c = dinoClone(G.pterodactyl, { x: q.x, y, z: q.z, ry: q.p.heading + Math.PI, sc });
          const tint = pteroTints[i % 3];
          if (tint) c.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.setHex(tint); } });
          dn.pteros.push({ obj: c, cx: q.x, cz: q.z, y, phase: i * 1.3, r: 9 + (i % 3) * 3 });
        });

        dn.ready = true;
        dn.counts = { fences: fences.length, cycads: cycads.length, ferns: ferns.length, mushrooms: mush.length, boulders: rocks.length, nests: nests.length, babies, pteros: dn.pteros.length, arches: DINO_ARCH_S.length };
        populateProps(activeThemeId);
        applyThemeVisibility();
      })
      .catch((e) => console.warn('dino pack failed to load', e));
  }

  function applyDinoVisibility() {
    const on = activeThemeId === 'dino';
    if (on) loadDinoPack();
    dn.group.visible = on && dn.ready;
    dinoHills.visible = on;
    dinoSun.visible = on;
    if (on) hills.group.visible = false;
  }

  function updateDino(time, camera) {
    if (!dn.group.visible) return;
    if (camera) {
      camera.getWorldDirection(_sunDir);
      _sunDir.y = 0;
      if (_sunDir.lengthSq() > 1e-4) {
        _sunDir.normalize();
        _sunRight.set(-_sunDir.z, 0, _sunDir.x);
        const portrait = camera.aspect < 1;
        dinoSun.position.copy(camera.position).addScaledVector(_sunDir, 230).addScaledVector(_sunRight, portrait ? -18 : -65);
        dinoSun.position.y = camera.position.y + (portrait ? 40 : 62);
      }
    }
    for (const p of dn.pteros) {
      const a = time * 0.12 + p.phase;
      p.obj.position.set(p.cx + Math.cos(a) * p.r, p.y + Math.sin(time * 0.8 + p.phase) * 1.2, p.cz + Math.sin(a) * p.r);
      // face along the circle tangent (model faces +Z)
      p.obj.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
      p.obj.rotation.z = Math.sin(time * 0.8 + p.phase) * 0.12;
    }
  }

  setTheme('countryside');

  return { road, clouds, texLeft, texRight, decals, setTheme, updateStars, updateEncounters, updateCountryside, updateBeach, updateCity, updateDino, countryside: cs, beach: bc, city: ct, dino: dn };
}
