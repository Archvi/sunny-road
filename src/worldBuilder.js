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
    for (let s = 14; s < track.totalLength - 10; s += 16) {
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
    // White stop line painted across the road right before the light
    const stopLine = new THREE.Mesh(
      new THREE.PlaneGeometry(track.roadWidth * 0.92, 0.65),
      new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.88 })
    );
    stopLine.rotation.x = -Math.PI / 2;
    stopLine.position.set(0, 0.065, 2.2);
    g.add(stopLine);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x455A64, roughness: 0.45 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.4 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xFFD93D, roughness: 0.4 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 5.4, 12), poleMat);
    post.position.set(halfW + 1.25, 2.7, 0);
    post.castShadow = true;
    g.add(post);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.6, 10), poleMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(halfW - 0.35, 5.05, 0);
    arm.castShadow = true;
    g.add(arm);

    const head = new THREE.Group();
    head.position.set(halfW - 1.55, 4.35, 0);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.65, 0.85), boxMat);
    housing.castShadow = true;
    head.add(housing);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.22, 0.98), trimMat);
    cap.position.y = 1.38;
    head.add(cap);

    const makeLens = (y, hex) => {
      const mat = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.1, roughness: 0.2 });
      const front = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), mat);
      front.scale.set(1, 1, 0.45);
      front.position.set(0, y, 0.40);
      head.add(front);
      const back = front.clone();
      back.position.z = -0.40;
      head.add(back);
      return mat;
    };
    const redMat = makeLens(0.75, 0xFF3B30);
    const yellowMat = makeLens(0.0, 0xFFCC00);
    const greenMat = makeLens(-0.75, 0x34C759);
    g.add(head);
    encounterGroup.add(g);
    return { group: g, head, redMat, yellowMat, greenMat };
  }

  function makeRoadsideHelperRig(h, idx) {
    const g = new THREE.Group();
    g.position.set(h.x, 0, h.z);
    g.rotation.y = h.heading;
    const matColors = [0x4ECDC4, 0xFF6B8B, 0xFFA94D];
    const shirtHex = matColors[idx % matColors.length];
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.25, 0.12, 18),
      new THREE.MeshStandardMaterial({ color: 0xFFF3BF, roughness: 0.6 })
    );
    pad.position.y = 0.06;
    g.add(pad);

    const bodyRoot = new THREE.Group();
    g.add(bodyRoot);
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.46, 0.58, 8, 14),
      new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.4 })
    );
    torso.position.y = 0.85;
    torso.castShadow = true;
    bodyRoot.add(torso);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 16, 14),
      new THREE.MeshStandardMaterial({ color: 0xFFE0B2, roughness: 0.42 })
    );
    head.position.y = 1.66;
    head.castShadow = true;
    bodyRoot.add(head);

    const hat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.52, 0.24, 16),
      new THREE.MeshStandardMaterial({ color: 0xFFD93D, roughness: 0.4 })
    );
    hat.position.y = 2.04;
    bodyRoot.add(hat);

    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1A1A2E, roughness: 0.15 });
    const cheekMat = new THREE.MeshStandardMaterial({ color: 0xFF8FA3, roughness: 0.5 });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeMat);
      eye.position.set(sx * 0.16, 1.72, 0.40);
      bodyRoot.add(eye);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), cheekMat);
      cheek.scale.set(1.2, 0.7, 0.4);
      cheek.position.set(sx * 0.26, 1.58, 0.36);
      bodyRoot.add(cheek);
    }

    const armMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.4 });
    const armL = new THREE.Group();
    armL.position.set(-0.52, 1.12, 0);
    const armLMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.48, 6, 10), armMat);
    armLMesh.position.set(0, -0.22, 0);
    armL.add(armLMesh);
    bodyRoot.add(armL);

    const armR = new THREE.Group();
    armR.position.set(0.52, 1.12, 0);
    const armRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.48, 6, 10), armMat);
    armRMesh.position.set(0, -0.22, 0);
    armR.add(armRMesh);
    bodyRoot.add(armR);

    encounterGroup.add(g);
    return { group: g, bodyRoot, armL, armR };
  }

  const duckRigs = (simState.roadEncounters?.ducks || []).map((d) => {
    const g = new THREE.Group();
    g.position.set(d.x, 0, d.z);
    g.rotation.y = d.heading;
    const halfW = track.roadWidth * 0.5;
    // Cheerful yellow/white crosswalk stripes
    for (let i = -3; i <= 3; i++) {
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(0.75, 2.3),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xFFF9DB : 0xFFE066, transparent: true, opacity: 0.9 })
      );
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(i * 1.32, 0.062, 0);
      g.add(stripe);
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
  loadRoadProp(artUrl('props/prop_traffic_light.glb'), (sceneObj) => {
    const halfW = track.roadWidth * 0.5;
    lightRigs.forEach((rig) => {
      const m = sceneObj.clone(true);
      m.position.set(halfW + 1.25, 0, 0);
      m.scale.setScalar(1.15);
      // Remove procedural post/arm/head, keep stopLine (child 0)
      while (rig.group.children.length > 1) rig.group.remove(rig.group.children[1]);
      rig.group.add(m);
      rig.head = m;
      const bindLens = (name, hex) => {
        const obj = m.getObjectByName(name);
        if (!obj) return null;
        let mat = null;
        obj.traverse((o) => {
          if (o.isMesh && !mat) {
            o.material = o.material.clone();
            o.material.emissive = new THREE.Color(hex);
            o.material.emissiveIntensity = 0.08;
            mat = o.material;
          }
        });
        return mat;
      };
      rig.redMat = bindLens('light_red', 0xFF3B30) || rig.redMat;
      rig.yellowMat = bindLens('light_yellow', 0xFFD60A) || rig.yellowMat;
      rig.greenMat = bindLens('light_green', 0x34C759) || rig.greenMat;
    });
  });
  const encInit = simState.roadEncounters || {};
  loadRoadProp(artUrl('props/prop_boost_pad.glb'), (sceneObj) => {
    for (const bp of (encInit.boostPads || [])) {
      const m = sceneObj.clone(true);
      m.position.set(bp.x, 0.055, bp.z);
      m.rotation.y = bp.heading + Math.PI;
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
  const helperRigs = (simState.roadEncounters?.helpers || []).map((h, i) => {
    const fallback = makeRoadsideHelperRig(h, i);
    loadRoadProp(artUrl('props/prop_wave_duck.glb'), (sceneObj) => {
      const m = sceneObj.clone(true);
      m.scale.setScalar(1.25);
      while (fallback.bodyRoot.children.length) fallback.bodyRoot.remove(fallback.bodyRoot.children[0]);
      fallback.bodyRoot.add(m);
      fallback.duckHead = m.getObjectByName('head') || null;
      fallback.armL = m.getObjectByName('wing_l') || fallback.armL;
      fallback.armR = m.getObjectByName('wing_r') || fallback.armR;
    });
    return fallback;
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
      rig.redMat.emissiveIntensity = lt.color === 'red' ? 2.4 : 0.08;
      rig.yellowMat.emissiveIntensity = lt.color === 'yellow' ? 2.4 : 0.08;
      rig.greenMat.emissiveIntensity = lt.color === 'green' ? 2.2 : 0.08;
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
    // 3. Roadside waving helpers
    for (let i = 0; i < encounters.helpers.length; i++) {
      const h = encounters.helpers[i];
      const rig = helperRigs[i];
      if (!rig) continue;
      if (h.celebrating > 0) {
        rig.bodyRoot.position.y = Math.abs(Math.sin(time * 10 + i)) * 0.85;
        rig.bodyRoot.rotation.y = Math.sin(time * 8 + i) * 0.5;
        rig.armL.rotation.z = -2.4 + Math.sin(time * 14) * 0.35;
        rig.armR.rotation.z = 2.4 - Math.sin(time * 14) * 0.35;
      } else if (h.waving > 0) {
        rig.bodyRoot.position.y = Math.abs(Math.sin(time * 6 + i)) * 0.15;
        rig.bodyRoot.rotation.y = 0;
        rig.armL.rotation.z = -0.25;
        rig.armR.rotation.z = 2.2 + Math.sin(time * 12) * 0.45;
      } else {
        rig.bodyRoot.position.y = Math.sin(time * 2.5 + i) * 0.04;
        rig.bodyRoot.rotation.y = 0;
        rig.armL.rotation.z = -0.2;
        rig.armR.rotation.z = 0.2;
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

  setTheme('countryside');

  return { road, clouds, texLeft, texRight, decals, setTheme, updateStars, updateEncounters };
}
