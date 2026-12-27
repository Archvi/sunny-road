import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createTrack } from './track.js';
import { createSimState, stepSim, applyTuning, setPlayerDirt, mapTiltToSteer } from './sim.js?v=70';
import {
  PALETTE,
  loadCarOrFallback,
  attachGuideTurnArrows,
  updateCarRig,
  updateCarHoodAndEngine,
  setCarPaint,
  setCarDecal,
  setCarWheelSize,
  setFlatTyre,
  setCarDirt,
  setFirstPersonMode,
  ensureHornHeadlights, setHeadlightWink,
} from './carBuilder.js?v=70';
import { createGarageUnit2 } from './garageUnit2.js?v=70';
import { createGaragePaint } from './garagePaint.js?v=70';
import { createGarageWave2 } from './garageWave2.js?v=70';
import { createGarageWeather, WEATHERS } from './garageWeather.js?v=70';
import { createGarageWave3 } from './garageWave3.js?v=70';
import { mountCharacter, updateMountedCharacter, loadDriverModel, animateHeroJoints } from './characters.js';
import { buildWorld, THEMES } from './worldBuilder.js?v=70';
import { createAudio } from './audio.js?v=70';
const artUrl = (p) => new URL(`../art/${p}`, import.meta.url).href;

const params = new URLSearchParams(location.search);
const startOverlayEarly = document.getElementById('start-overlay');
const btnPlayEarly = document.getElementById('btn-play');
if (params.get('autostart') === '1' && startOverlayEarly) {
  startOverlayEarly.classList.add('hidden');
}
let earlyStarted = false;
let motionPermissionState = (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') ? 'needs-tap' : 'auto';
let latestRawTiltDeg = 0;
let earlyPermissionPromise = null;
if (btnPlayEarly && startOverlayEarly) {
  btnPlayEarly.addEventListener('click', () => {
    earlyStarted = true;
    startOverlayEarly.classList.add('hidden');
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function' && !earlyPermissionPromise) {
      earlyPermissionPromise = DeviceMotionEvent.requestPermission()
        .then((res) => { motionPermissionState = res; return res; })
        .catch(() => { motionPermissionState = 'denied'; return 'denied'; });
    }
  });
}
const autoStart = params.get('autostart') === '1';
const demoMode = params.get('demo') === '1';
const initTheme = params.get('theme') || 'countryside';
const initCam = params.get('cam') === 'first' ? 'first' : 'third';
const initGarage = params.get('garage') === '1';

const wrap = document.getElementById('canvas-wrap');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const isMobileDevice = window.innerWidth <= 900 || 'ontouchstart' in window;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobileDevice ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = isMobileDevice ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.12, 460);

const track = createTrack();
const sim = createSimState(track);
const world = buildWorld(scene, track, sim);
const audio = createAudio();
window.__audioDebug = () => audio._debugState();

// Load Rig's .glb cars (with procedural fallback)
const [playerRig, guideRig] = await Promise.all([
  loadCarOrFallback(artUrl('car_player.glb?v=70'), 'player', PALETTE.playerRed),
  loadCarOrFallback(artUrl('car_guide.glb?v=40'), 'guide', PALETTE.guideMint),
]);
scene.add(playerRig.root);
scene.add(guideRig.root);

// v65: dedicated clean 360° Toy Garage Stage — shown only while the Garage is open,
// so no roadside tree, hill, fence, arch pillar or the guide car can ever sit between
// the orbiting Garage camera and the player's car.
const worldGroup = new THREE.Group();
worldGroup.name = 'worldGroup';
scene.add(worldGroup);
for (const child of [...scene.children]) {
  if (child === worldGroup || child.isLight || child === playerRig.root || child === guideRig.root) continue;
  worldGroup.add(child); // re-parents; async pack loads add into these groups, so they follow
}
const garageStageGroup = new THREE.Group();
garageStageGroup.name = 'garageStageGroup';
garageStageGroup.visible = false;
scene.add(garageStageGroup);
{
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(60, 72),
    new THREE.MeshStandardMaterial({ color: 0xFDF3DC, roughness: 0.95, metalness: 0 })
  );
  floor.name = 'garage_stage_floor';
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  floor.receiveShadow = true;
  garageStageGroup.add(floor);

  // soft distant pastel horizon band (open sky above = the active Weather sky)
  const horizon = new THREE.Mesh(
    new THREE.CylinderGeometry(58, 58, 16, 72, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xDDF4EA, side: THREE.BackSide, transparent: true, opacity: 0.55, fog: false, depthWrite: false })
  );
  horizon.name = 'garage_stage_horizon';
  horizon.position.y = 4;
  garageStageGroup.add(horizon);

  // chunky toy turntable: sky-blue / sunny-yellow striped rim around a glossy warm cream centre
  const tc = document.createElement('canvas');
  tc.width = tc.height = 512;
  const tg = tc.getContext('2d');
  const stripes = 32;
  for (let i = 0; i < stripes; i++) {
    tg.fillStyle = i % 2 ? '#5EC8F2' : '#FFD23F';
    tg.beginPath();
    tg.moveTo(256, 256);
    tg.arc(256, 256, 256, (i / stripes) * Math.PI * 2, ((i + 1) / stripes) * Math.PI * 2);
    tg.closePath();
    tg.fill();
  }
  tg.fillStyle = '#FFF4DC';
  tg.beginPath(); tg.arc(256, 256, 206, 0, Math.PI * 2); tg.fill();
  tg.strokeStyle = 'rgba(255,255,255,0.9)';
  tg.lineWidth = 7;
  tg.beginPath(); tg.arc(256, 256, 200, 0, Math.PI * 2); tg.stroke();
  const turnTex = new THREE.CanvasTexture(tc);
  turnTex.colorSpace = THREE.SRGBColorSpace;
  turnTex.anisotropy = 4;
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(3.42, 3.5, 0.07, 72),
    new THREE.MeshStandardMaterial({ color: 0x7ED3F5, roughness: 0.5 })
  );
  rim.name = 'garage_turntable_rim';
  rim.position.y = 0.015;
  rim.receiveShadow = true;
  rim.castShadow = false;
  garageStageGroup.add(rim);
  const pad = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 72),
    new THREE.MeshStandardMaterial({ map: turnTex, roughness: 0.38, metalness: 0.02 })
  );
  pad.name = 'garage_turntable_pad';
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.052;
  pad.receiveShadow = true;
  garageStageGroup.add(pad);
}
function syncGarageStage() {
  const on = garageOpen;
  garageStageGroup.visible = on;
  worldGroup.visible = !on;
  if (on) {
    guideRig.root.visible = false;
    garageStageGroup.position.set(playerRig.root.position.x, 0, playerRig.root.position.z);
    garageStageGroup.quaternion.copy(playerRig.root.quaternion);
  }
}
attachGuideTurnArrows(guideRig, world.texLeft, world.texRight);

// Default driver + roof topper + hood sticker
let mountedDriver = await mountCharacter(playerRig, 'driver_bear');
let mountedTopper = await mountCharacter(playerRig, 'star_antenna');
setCarDecal(playerRig, world.decals.star);

// State for Camera, Theme, and Kid Garage
let cameraMode = initCam; // 'third' | 'first'
let garageOpen = false;
let currentTheme = THEMES[initTheme] ? initTheme : 'countryside';
let lastSpokenTurn = 'none';
let lastTurnSpokenAt = -10;

// Input state (merged from keyboard, touch buttons, mobile tilt, and WS iPhone controller)
const input = { steer: 0, throttle: 0, brake: 0, horn: false };
const keys = new Set();
let driveMode = 'auto'; // 'auto' (default) | 'manual'
let gameStarted = false;
let touchGas = 0;
let touchBrake = 0;
const btnDriveMode = document.getElementById('btn-drive-mode');
const btnMute = document.getElementById('btn-mute');
function syncDriveMode() {
  sim.autoCruise = gameStarted && !garageOpen && !charSelectActive && driveMode === 'auto';
  if (btnDriveMode) {
    btnDriveMode.textContent = driveMode === 'auto' ? 'AUTO' : 'MANUAL';
    btnDriveMode.classList.toggle('manual', driveMode === 'manual');
  }
}
function setAutoDrive(on) {
  gameStarted = Boolean(on);
  syncDriveMode();
}
if (btnDriveMode) {
  btnDriveMode.addEventListener('click', (e) => {
    e.preventDefault();
    driveMode = driveMode === 'auto' ? 'manual' : 'auto';
    if (!garageOpen && !charSelectActive) gameStarted = true;
    syncDriveMode();
  });
}
if (btnMute) {
  btnMute.addEventListener('click', (e) => {
    e.preventDefault();
    const nextMuted = !audio.isMuted();
    audio.setMuted(nextMuted);
    if (!nextMuted) audio.unlock();
    btnMute.textContent = nextMuted ? '🔇' : '🔊';
  });
}
let remoteInput = { connected: false, steer: 0, throttle: 0, brake: 0 };
let localTiltSteer = null;

// --- UI References ---
const starCountEl = document.getElementById('star-count');
const roadEventPill = document.getElementById('road-event-pill');
let roadEventTimer = null;
function showRoadEvent(text, tone = '') {
  if (!roadEventPill || garageOpen) return;
  roadEventPill.textContent = text;
  roadEventPill.className = 'show' + (tone ? ' tone-' + tone : '');
  clearTimeout(roadEventTimer);
  roadEventTimer = setTimeout(() => { roadEventPill.className = ''; }, 2300);
}
const turnBanner = document.getElementById('turn-banner');
const turnBannerImg = document.getElementById('turn-banner-img');
const startOverlay = document.getElementById('start-overlay');
const btnGuide = document.getElementById('btn-guide');
const btnCam = document.getElementById('btn-cam');
const btnGarage = document.getElementById('btn-garage');
const garageDrawer = document.getElementById('garage-drawer');
const steamNote = document.getElementById('steam-note');
const phoneModal = document.getElementById('phone-modal');
const btnPhone = document.getElementById('btn-phone');
const phoneUrlEl = document.getElementById('phone-url');
const phoneStatusEl = document.getElementById('phone-status');
const parentSummaryEl = document.getElementById('parent-summary');
const practicedSkills = new Set();
function recordSkill(label) {
  practicedSkills.add(label);
  if (parentSummaryEl) {
    parentSummaryEl.innerHTML = `<strong>👩‍👧 Practiced Today:</strong> ${Array.from(practicedSkills).join(' • ')}`;
  }
}

function setSteamNote(html, spoken = null) {
  steamNote.innerHTML = `💡 <strong>Learning:</strong> ${html}`;
  if (spoken) audio.speak(spoken);
}

function applyTheme(themeId, speakIt = false) {
  if (!THEMES[themeId]) return;
  currentTheme = themeId;
  world.setTheme(themeId);
  document.querySelectorAll('.theme-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.theme === themeId);
  });
  if (speakIt) audio.speak(THEMES[themeId].name);
}

function applyCameraMode(mode, speakIt = false) {
  cameraMode = mode;
  const isFirst = mode === 'first' && !garageOpen;
  setFirstPersonMode(playerRig, isFirst);
  btnCam.classList.toggle('active', mode === 'first');
  if (speakIt) audio.speak(mode === 'first' ? 'Inside the car!' : 'Outside view!');
}

// === Full-Screen App Store Kids Garage + Progressive Dirt ===
let activeGarageTab = 'wash';
let washScrub = 0;
let pumpTaps = 0;
let chargeTaps = 0;
let hoodSnapped = new Set();
let checkupAllCelebrated = false;
const checkupDone = { wash: false, air: false, charge: false };
let wheelSquash = 0;
let wheelSquashVel = 0;
let partDrop = 0;
let garageOrbitOffset = 0;
let garageOrbitVel = 0;
let hintTimer = null;
const hintHand = document.getElementById('garage-hint-hand');
const btnRinseHose = document.getElementById('btn-rinse-hose');
const btnSplashMud = document.getElementById('btn-splash-mud');
const btnTirePump = document.getElementById('btn-tire-pump');
const btnSolarCharge = document.getElementById('btn-solar-charge');
const btnHoodFix = document.getElementById('btn-hood-fix');
const pumpLabel = document.getElementById('pump-label');
const chargeLabel = document.getElementById('charge-label');
const hoodLabel = document.getElementById('hood-label');
const hoodFixTray = document.getElementById('hood-fix-tray');
const btnHoodClose = document.getElementById('btn-hood-close');

function markCheckup(key) {
  checkupDone[key] = true;
  const el = document.getElementById(`badge-${key}`);
  if (el) el.classList.add('done');
  const stepEl = document.getElementById(`step-pill-${key === 'charge' ? 'fix' : key}`);
  if (stepEl) stepEl.classList.add('done');
  if (!checkupAllCelebrated && checkupDone.wash && checkupDone.air && checkupDone.charge) {
    checkupAllCelebrated = true;
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.36;
    [0xFF595E, 0xFFCA3A, 0x8AC926, 0x1982C4, 0x9B6BFF].forEach((c) => spawnSplatter(cx, cy, c, 8));
    audio.playLapChime();
    hopCar(0.44);
  }
}

function triggerPartSnap() {
  partDrop = 0.65;
  hopCar(0.28);
}

function closeHoodTray() {
  if (hoodFixTray) hoodFixTray.classList.remove('open');
}
const stepDots = [1, 2, 3, 4].map((i) => document.getElementById('step-dot-' + i));
const stepDotsEl = document.getElementById('garage-step-dots');

// === Garage Unit 1 (v56): 4-angle wash + 1-by-1 tyre pump ===
const WASH_SIDES = ['front', 'left', 'back', 'right'];
let WASH_SIDE_DONE_AT = 0.75; // auto-finish a side at ~75% scrubbed (no speck chasing); v63 age band adjusts it
let washSide = 0;
let washSideProg = [0, 0, 0, 0];
let washAllDone = false;
let washLockUntil = 0;          // ignore scrubs while the camera orbits to the next side
// v59 pacing: 1.1s celebration hold on the finished side/tyre, then a 1.2s ease-in-out camera glide.
const CELEBRATE_HOLD_MS = 1100;
const GLIDE_DUR = 1.2;
let washCamSide = 0;            // side the camera frames (lags washSide during the celebration hold)
let washAdvanceAt = 0;          // when the hold ends and the glide to the next side starts
let washPendingSide = -1;
let garageGlideT = -1;          // >= 0 while a timed 1.2s glide plays
let fuelCamSeen = false;
let fuelPullSeen = false;
let fuelPullArc = false;
let washSpinT = -1;             // >= 0 while the celebratory 360° sparkle spin plays
const WASH_SPIN_DUR = 2.6;

const TYRE_ORDER = ['fl', 'fr', 'rl', 'rr'];
let PUMPS_PER_TYRE = 3;       // 2–3 quick pumps; 3 plump taps fill a tyre; v63 Builder band uses 4
let tyreIdx = 0;
let tyrePumps = [0, 0, 0, 0];
let airAllDone = false;
let airAdvanceAt = 0;
let tyreBounce = [0, 0, 0, 0];
let tyreBounceVel = [0, 0, 0, 0];
let pumpStrokeT = 0;

function kidSay(text, fallback) {
  let spoken = false;
  try { spoken = Boolean(audio.speakKid && audio.speakKid(text)); } catch { spoken = false; }
  if (!spoken && fallback) { try { fallback(); } catch {} }
  return spoken;
}

function resetAngleWash() {
  washSide = 0;
  washSideProg = [0, 0, 0, 0];
  washAllDone = false;
  washLockUntil = 0;
  washSpinT = -1;
  washScrub = 0;
  washCamSide = 0;
  washAdvanceAt = 0;
  washPendingSide = -1;
  garageGlideT = -1;
}

function washSideOfSplatter(m) {
  const x = m.position.x, z = m.position.z;
  if (Math.abs(x) > 0.7) return (x < 0) === (leftSideSign() < 0) ? 'left' : 'right';
  return z > 0.6 ? 'back' : 'front';
}

function leftSideSign() {
  const fl = playerRig.wheels && playerRig.wheels.fl;
  return fl && fl.position.x > 0.05 ? 1 : -1;
}

// Per-side mud: finished sides are spotless; the active side fades as it is scrubbed.
function applyAngleWashDirt() {
  if (!garageOpen || activeGarageTab !== 'wash' || !playerRig.mudSplatters) return;
  if (washAllDone) return;
  for (const m of playerRig.mudSplatters.children) {
    if (!m.visible) continue;
    const i = WASH_SIDES.indexOf(washSideOfSplatter(m));
    if (washSideProg[i] >= 1) { m.visible = false; continue; }
    const remain = 1 - washSideProg[i] / WASH_SIDE_DONE_AT;
    m.scale.multiplyScalar(0.35 + 0.65 * Math.max(0, remain));
  }
}

function syncStepDots(kind) {
  if (!stepDotsEl) return;
  const show = garageOpen && (kind === 'wash' || kind === 'air');
  stepDotsEl.classList.toggle('show', show);
  stepDotsEl.dataset.kind = kind;
  if (!show) return;
  stepDots.forEach((d, i) => {
    if (!d) return;
    let done, cur;
    if (kind === 'wash') {
      done = washAllDone || washSideProg[i] >= 1;
      cur = !washAllDone && i === washSide;
    } else {
      done = airAllDone || tyrePumps[i] >= PUMPS_PER_TYRE;
      cur = !airAllDone && i === tyreIdx;
    }
    d.classList.toggle('done', done);
    d.classList.toggle('current', cur);
    d.textContent = kind === 'wash' ? (done ? '✨' : '🫧') : (done ? '✅' : '🛞');
  });
}

function celebrateWashSide(x, y) {
  audio.playFairyChime();
  spawnBubbles(x, y, 26);
  spawnSplatter(x, y, 0x4CC9F0, 14);
  spawnSplatter(x, y, 0xFFF7AE, 10);
  hopCar(0.22);
}

function finishAngleWash() {
  washAllDone = true;
  washScrub = 1;
  setPlayerDirt(sim, 0);
  setCarDirt(playerRig, 0, currentTheme);
  washSpinT = 0;
  audio.playStarChime(6);
  audio.playLapChime();
  const cx = window.innerWidth * 0.5;
  const cy = window.innerHeight * 0.40;
  spawnBubbles(cx, cy, 36);
  [0xFF595E, 0xFFCA3A, 0x8AC926, 0x1982C4, 0x9B6BFF].forEach((c) => spawnSplatter(cx, cy, c, 7));
  hopCar(0.4);
  markCheckup('wash');
  awardCheckupStar('wash');
  recordSkill('Sequencing & Care (Car Wash)');
  hideHintHand();
  updateWashUI();
}

function addSideScrub(amount, x, y) {
  if (washAllDone) return;
  const now = performance.now();
  if (now < washLockUntil) return;
  washSideProg[washSide] = Math.min(1, washSideProg[washSide] + amount);
  washScrub = washSideProg.reduce((a, b) => a + Math.min(1, b / WASH_SIDE_DONE_AT), 0) / 4;
  setPlayerDirt(sim, Math.max(0.12, sim.player.dirt - amount * 0.3));
  setCarDirt(playerRig, sim.player.dirt, currentTheme);
  if (washSideProg[washSide] >= WASH_SIDE_DONE_AT) {
    washSideProg[washSide] = 1;
    celebrateWashSide(x, y);
    const next = washSideProg.findIndex((v) => v < 1);
    if (next === -1) {
      finishAngleWash();
      return;
    }
    // Hold on the finished side for the celebration, then glide (see updateGaragePacing).
    washPendingSide = next;
    washAdvanceAt = now + CELEBRATE_HOLD_MS;
    washLockUntil = now + CELEBRATE_HOLD_MS + GLIDE_DUR * 1000;
  }
  updateWashUI();
}

function resetTyrePump() {
  tyreIdx = 0;
  tyrePumps = [0, 0, 0, 0];
  airAllDone = false;
  airAdvanceAt = 0;
  tyreBounce = [0, 0, 0, 0];
  tyreBounceVel = [0, 0, 0, 0];
  tireAirPct = 0;
}

function syncTyrePumpUI() {
  const frac = airAllDone ? 1 : tyrePumps[tyreIdx] / PUMPS_PER_TYRE;
  tireAirPct = frac;
  const pct = Math.round(frac * 100);
  if (pumpPctLabel) pumpPctLabel.textContent = airAllDone ? '4/4' : (Math.min(4, tyreIdx + 1) + '/4');
  if (pumpBarFill) pumpBarFill.style.width = pct + '%';
  if (holdPumpText) holdPumpText.textContent = airAllDone ? '✅ ALL PUMPED!' : 'PUMP!';
  syncStepDots('air');
}

function pumpActiveTyre(x, y) {
  const cx = x ?? window.innerWidth * 0.5;
  const cy = y ?? window.innerHeight * 0.45;
  if (airAllDone) {
    resetTyrePump();
    audio.playPopStamp(0.9);
    syncTyrePumpUI();
    return;
  }
  if (airAdvanceAt) return;
  const i = tyreIdx;
  tyrePumps[i] = Math.min(PUMPS_PER_TYRE, tyrePumps[i] + 1);
  pumpStrokeT = 0.24;
  tyreBounceVel[i] += 3.2;
  audio.playBubblePop(tyrePumps[i] / PUMPS_PER_TYRE);
  spawnBubbles(cx, cy, 6);
  if (tyrePumps[i] >= PUMPS_PER_TYRE) {
    tyreBounceVel[i] += 4.5;
    const n = i + 1;
    audio.playStarChime(n + 2); // Ding!
    kidSay(n + '!', () => audio.playFairyChime());
    spawnSplatter(cx, cy, 0x22C55E, 14);
    airAdvanceAt = performance.now() + CELEBRATE_HOLD_MS;
  }
  syncTyrePumpUI();
}

function beginGarageGlide() {
  garageGlideFromPos.copy(camPos);
  garageGlideFromLook.copy(camLook);
  garageGlideT = 0;
}

// After the 1.1s celebration hold, move the wash camera on to the next side and start the 1.2s glide.
function updateWashAdvance() {
  if (!washAdvanceAt || performance.now() < washAdvanceAt) return;
  washAdvanceAt = 0;
  washSide = washPendingSide;
  washCamSide = washPendingSide;
  washPendingSide = -1;
  beginGarageGlide();
  updateWashUI();
}

function updateTyrePumpSequence() {
  if (!airAdvanceAt || performance.now() < airAdvanceAt) return;
  airAdvanceAt = 0;
  beginGarageGlide();
  if (tyreIdx < 3) {
    tyreIdx += 1;
  } else {
    airAllDone = true;
    hopCar(0.46);
    audio.playLapChime();
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.38;
    [0xFF595E, 0xFFCA3A, 0x8AC926, 0x1982C4, 0x9B6BFF].forEach((c) => spawnSplatter(cx, cy, c, 7));
    markCheckup('air');
    awardCheckupStar('air');
    recordSkill('Car Checkup (Tire Pump)');
    const pill = document.getElementById('step-pill-air');
    if (pill) pill.classList.add('done');
  }
  syncTyrePumpUI();
}

// v67 realistic flat tyre: the rim stays perfectly round; only the lower rubber flattens
// onto the ground and bulges, and the axle drops. flatness 0 = full, 1 = flat.
const tyreFlatShown = [0, 0, 0, 0];
function tyreRestAxleY(k) {
  const s = playerRig.wheelScaleBase ?? 1.0;
  return (playerRig.wheelBaseY?.[k] ?? playerRig.baseWheelR ?? 0.38) + (playerRig.baseWheelR ?? 0.38) * (s - 1.0);
}
function tyreFlatness(i) {
  if (airAllDone) return 0;
  return 1 - tyrePumps[i] / PUMPS_PER_TYRE;
}
function applyTyreAirVisuals(dt) {
  const inAir = garageOpen && activeGarageTab === 'air';
  const baseS = playerRig.wheelScaleBase ?? 1.0;
  for (let i = 0; i < 4; i++) {
    tyreBounce[i] += tyreBounceVel[i] * dt * 9;
    tyreBounceVel[i] -= tyreBounce[i] * dt * 42;
    tyreBounceVel[i] *= Math.exp(-8 * dt);
    if (Math.abs(tyreBounce[i]) < 0.002 && Math.abs(tyreBounceVel[i]) < 0.002) { tyreBounce[i] = 0; tyreBounceVel[i] = 0; }
  }
  const pump = playerRig.root.getObjectByName('toy_air_pump');
  if (pump && pump.userData.sagQuat) { pump.quaternion.copy(pump.userData.sagQuat); pump.userData.sagQuat = null; }
  if (!inAir) {
    if (playerRig._tyreAirVisual) {
      TYRE_ORDER.forEach((k) => {
        const w = playerRig.wheels && playerRig.wheels[k];
        if (!w) return;
        w.scale.setScalar(baseS);
        if (w.userData.sagBase) { w.position.x = w.userData.sagBase[0]; w.position.z = w.userData.sagBase[1]; }
        if (w.userData.sagQuat) w.quaternion.copy(w.userData.sagQuat);
        setFlatTyre(w, 0, tyreRestAxleY(k), 0);
      });
      playerRig._tyreAirVisual = false;
    }
    return;
  }
  playerRig._tyreAirVisual = true;
  TYRE_ORDER.forEach((k, i) => {
    const w = playerRig.wheels && playerRig.wheels[k];
    if (!w) return;
    // Undo last frame's sag compensation so the drop is computed from the true wheel spot.
    if (w.userData.sagBase) {
      w.position.x = w.userData.sagBase[0];
      w.position.z = w.userData.sagBase[1];
    }
    if (w.userData.sagQuat) w.quaternion.copy(w.userData.sagQuat);
    w.scale.setScalar(baseS);
    // Pump bounce briefly rounds the tyre out a touch past its current fill.
    const f = Math.max(0, Math.min(1, tyreFlatness(i) - tyreBounce[i] * 0.10));
    tyreFlatShown[i] = f;
    setFlatTyre(w, f, tyreRestAxleY(k), 0);
    w.userData.sagBase = [w.position.x, w.position.z];
  });
}

// Body sag: tilt the whole car toward the flat corner(s), then keep the wheels (and the
// pump standing beside them) upright and planted, so only the body leans.
const _sagQ = new THREE.Quaternion();
const _sagE = new THREE.Euler();
const _sagV = new THREE.Vector3();
let sagRollApplied = 0;
function applyFlatTyreSag() {
  const root = playerRig.root;
  // rotation.z is not reset every frame (horn fx owns it), so undo our previous roll first.
  if (sagRollApplied) { root.rotation.z -= sagRollApplied; sagRollApplied = 0; }
  const inAir = garageOpen && activeGarageTab === 'air' && playerRig._tyreAirVisual;
  if (!inAir) return;
  const f = Object.fromEntries(TYRE_ORDER.map((k, i) => [k, tyreFlatShown[i]]));
  const left = (f.fl + f.rl) * 0.5, right = (f.fr + f.rr) * 0.5;
  const front = (f.fl + f.fr) * 0.5, rear = (f.rl + f.rr) * 0.5;
  const roll = (left - right) * 0.075;     // +z roll drops the left side
  const pitch = (front - rear) * 0.06;     // +x pitch drops the nose
  const drop = (left + right) * 0.5 * 0.035;
  if (Math.abs(roll) < 1e-4 && Math.abs(pitch) < 1e-4 && drop < 1e-4) return;
  root.rotation.z += roll;
  root.rotation.x += pitch;
  root.position.y -= drop;
  sagRollApplied = roll;
  _sagE.set(pitch, 0, roll, root.rotation.order);
  _sagQ.setFromEuler(_sagE).invert();
  const keep = [];
  for (const k of TYRE_ORDER) if (playerRig.wheels?.[k]) keep.push(playerRig.wheels[k]);
  const pump = root.getObjectByName('toy_air_pump');
  if (pump) keep.push(pump);
  for (const o of keep) {
    // Keep world placement: undo the root drop, then undo the sag rotation.
    _sagV.copy(o.position);
    _sagV.y += drop;
    _sagV.applyQuaternion(_sagQ);
    o.position.copy(_sagV);
    o.userData.sagQuat = o.quaternion.clone();
    o.quaternion.premultiply(_sagQ);
  }
}

function hideHintHand() {
  clearTimeout(hintTimer);
  if (hintHand) hintHand.classList.remove('show');
}

function scheduleHintHand() {
  hideHintHand();
  if (!garageOpen) return;
  const needsSwipe =
    (activeGarageTab === 'wash' && !washAllDone) ||
    false;
  if (!needsSwipe) return;
  hintTimer = setTimeout(() => {
    if (garageOpen && hintHand) hintHand.classList.add('show');
  }, 1600);
}

function updateWashUI() {
  if (btnRinseHose) btnRinseHose.classList.toggle('ready', !washAllDone);
  syncStepDots(activeGarageTab);
}

const CHECKUP_TABS = new Set(['wash', 'air', 'tire', 'fix', 'fuel', 'cargo']);
const STYLE_TABS = new Set(['paint', 'wheels', 'driver', 'worlds', 'horn', 'stickers', 'weather']);
let activeGarageMode = 'checkup'; // 'checkup' | 'style'
let lastCheckupTab = 'wash';
let lastStyleTab = 'paint';

// Checkup Step 2: Close-Up Tire Pump state
let tireAirPct = 0.35;
let isHoldingPump = false;
let pumpPulseAccum = 0;
const pumpPctLabel = document.getElementById('pump-pct-label');
const pumpBarFill = document.getElementById('pump-bar-fill');
const btnHoldPump = document.getElementById('btn-hold-pump');
const holdPumpText = document.getElementById('hold-pump-text');

function syncTirePumpUI() {
  const pct = Math.round(Math.max(0, Math.min(1, tireAirPct)) * 100);
  if (pumpPctLabel) pumpPctLabel.textContent = `${pct}%`;
  if (pumpBarFill) pumpBarFill.style.width = `${pct}%`;
  if (holdPumpText) holdPumpText.textContent = pct >= 100 ? '✅ FULL AIR!' : 'HOLD TO PUMP!';
  const pill = document.getElementById('step-pill-air');
  if (pill && pct >= 100) pill.classList.add('done');
}

// Checkup Step 3: 2-Beat Open-Hood 3D Engine Fix state
const ENGINE_PARTS_META = [
  { key: 'gear',    name: 'gear',       img: artUrl('textures/ui_part_gear.png') },
  { key: 'battery', name: 'battery',    img: artUrl('textures/ui_part_battery.png') },
  { key: 'spark',   name: 'spark plug', img: artUrl('textures/ui_part_spark.png') },
];
let enginePartIdx = 0;
let engineFixBeat = 'remove'; // 'remove' | 'replace' | 'done'
const fixStepTitle = document.getElementById('fix-step-title');
const fixStepSub = document.getElementById('fix-step-sub');
const btnFixAction = document.getElementById('btn-fix-action');
const fixPartImg = document.getElementById('fix-part-img');
const fixActionLabel = document.getElementById('fix-action-label');

function getCurrentEngineMeta() {
  return ENGINE_PARTS_META[enginePartIdx % ENGINE_PARTS_META.length];
}
function syncEngineFixUI() {
  const meta = getCurrentEngineMeta();
  if (fixPartImg) fixPartImg.src = meta.img;
  if (!fixStepTitle || !fixStepSub || !btnFixAction || !fixActionLabel) return;
  fixStepTitle.className = `fix-step-title ${engineFixBeat === 'remove' ? 'beat1' : engineFixBeat === 'replace' ? 'beat2' : 'done'}`;
  btnFixAction.className = `fix-action-btn ${engineFixBeat === 'remove' ? 'beat1' : engineFixBeat === 'replace' ? 'beat2' : 'done'}`;
  if (engineFixBeat === 'remove') {
    fixStepTitle.textContent = `1. Take out the smoky ${meta.name}!`;
    fixStepSub.textContent = 'Tap the wobbly part inside the open hood';
    fixActionLabel.textContent = 'Tap to Remove';
  } else if (engineFixBeat === 'replace') {
    fixStepTitle.textContent = `2. Put in the shiny new ${meta.name}!`;
    fixStepSub.textContent = 'Tap here or the glowing cyan socket';
    fixActionLabel.textContent = 'Snap New In!';
  } else {
    fixStepTitle.textContent = '✨ Engine Purring Smoothly!';
    fixStepSub.textContent = 'Hood closed — ready to roll!';
    fixActionLabel.textContent = 'Fix Another';
    const pill = document.getElementById('step-pill-fix');
    if (pill) pill.classList.add('done');
  }
}

function advanceEngineFixBeat(clientX, clientY) {
  const cx = clientX ?? window.innerWidth * 0.5;
  const cy = clientY ?? window.innerHeight * 0.40;
  if (engineFixBeat === 'remove') {
    engineFixBeat = 'replace';
    audio.playWrenchClick(1);
    hopCar(0.18);
    spawnBubbles(cx, cy, 8);
    syncEngineFixUI();
  } else if (engineFixBeat === 'replace') {
    engineFixBeat = 'done';
    audio.playWrenchClick(2);
    audio.playFairyChime();
    audio.playStarChime(6);
    triggerPartSnap();
    hopCar(0.40);
    [0xFF595E, 0xFFCA3A, 0x8AC926, 0x1982C4, 0x9B6BFF].forEach((col) => spawnSplatter(cx, cy, col, 6));
    markCheckup('charge');
    recordSkill('Engine Fix (Open Hood)');
    syncEngineFixUI();
  } else {
    enginePartIdx = (enginePartIdx + 1) % ENGINE_PARTS_META.length;
    engineFixBeat = 'remove';
    audio.playWrenchClick(1);
    syncEngineFixUI();
  }
}

// === Garage Unit 2 (v57): Tyre Change + Repair Box ===
const garageU2 = createGarageUnit2({
  scene, camera, playerRig, audio, artUrl,
  spawnSplatter, spawnBubbles, hopCar, kidSay,
  markTireDone: () => { const pill = document.getElementById('step-pill-tire'); if (pill) pill.classList.add('done'); awardCheckupStar('tire'); recordSkill('Tyre Change (3-Shape Lug Nuts)'); },
  markFixDone: () => { markCheckup('charge'); awardCheckupStar('fix'); recordSkill('Engine Fix (Repair Box)'); },
});

function setGarageMode(mode, targetTab = null) {
  activeGarageMode = mode === 'style' ? 'style' : 'checkup';
  document.body.classList.toggle('garage-mode-style', activeGarageMode === 'style');
  document.body.classList.toggle('garage-mode-checkup', activeGarageMode === 'checkup');
  document.querySelectorAll('.mode-switch-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.gmode === activeGarageMode);
  });
  const nextTab = targetTab || (activeGarageMode === 'style' ? lastStyleTab : lastCheckupTab);
  setGarageTab(nextTab);
}

// === v61 Wave 2: Fuel & Pump + Sticker Stamp ===
const wave2 = createGarageWave2({
  scene, camera, playerRig, audio, artUrl,
  spawnSplatter, spawnBubbles, spawnFairySparkle, hopCar,
  saveCarBuild: (patch) => saveCarBuild(patch),
  recordSkill,
  onStationComplete: (station) => awardCheckupStar(station),
});

// === v63 Wave 3A: Star Jar, Mystery Crate & Parent Gate ===
function applyAgeBand(band) {
  const builder = band === 'builder';
  // 3-4 Explorer: extra-forgiving wash + 3 gentle pumps. 5-6 Builder: a bit more scrubbing + 4 pumps.
  WASH_SIDE_DONE_AT = builder ? 0.9 : 0.62;
  PUMPS_PER_TYRE = builder ? 4 : 3;
}
const RIM_NODES = ['paint_rim_fl', 'paint_rim_fr', 'paint_rim_rl', 'paint_rim_rr'];
const wave3 = createGarageWave3({
  scene, camera, playerRig, audio, artUrl,
  spawnSplatter, hopCar,
  onAgeBand: (band) => applyAgeBand(band),
  paintAll: (hex) => {
    garagePaint.paintAll(hex);
    saveCarBuild({ paintZones: garagePaint.getColors() });
  },
  rainbowRims: (palette) => {
    RIM_NODES.forEach((n, i) => {
      const node = playerRig.root.getObjectByName(n);
      if (!node) return;
      node.traverse((m) => { if (m.isMesh && m.material && m.material.color) m.material.color.setHex(palette[(i * 2 + 1) % palette.length]); });
    });
  },
  spawnFairySparkle,
  kidSay: (text) => kidSay(text),
  getSavedCargo: () => { try { return JSON.parse(localStorage.getItem('sunnyRoadCarBuild') || '{}').cargoLoaded || null; } catch { return null; } },
  saveCarBuild: (patch) => saveCarBuild(patch),
  drive: () => setGarageOpen(false),
  equipHorn: (id) => chooseHorn(id),
  chooseHorn: (id, btn) => chooseHorn(id, btn),
  getHorn: () => equippedHorn,
});
function awardCheckupStar(station) {
  wave3.awardStar(station, { x: window.innerWidth * 0.5, y: window.innerHeight * 0.4 });
}

// === v62 Wave 2D: Weather & Gear Prep ===
const weatherFx = createGarageWeather({
  scene, camera, playerRig, audio, artUrl,
  clouds: world.clouds,
  spawnFairySparkle, hopCar,
  saveCarBuild: (patch) => saveCarBuild(patch),
});

function setGarageTab(tab) {
  garageU2.cancelStationMotion();
  wave2.cancelMotion(); // v59: never carry a mid-animation busy flag / timer across tabs
  weatherFx.cancelMotion(); // v62: settle any mid-flight weather gear snap
  wave3.cancelMotion(); // v64: settle any mid-flight cargo piece
  garageGlideT = -1;
  if (tab === 'parts') tab = 'wheels';
  if (tab === 'turbo') tab = 'air';
  activeGarageTab = tab;
  if (CHECKUP_TABS.has(tab)) {
    activeGarageMode = 'checkup';
    lastCheckupTab = tab;
    document.body.classList.remove('garage-mode-style');
    document.body.classList.add('garage-mode-checkup');
  } else if (STYLE_TABS.has(tab)) {
    activeGarageMode = 'style';
    lastStyleTab = tab;
    document.body.classList.add('garage-mode-style');
    document.body.classList.remove('garage-mode-checkup');
  }
  closeHoodTray();
  document.querySelectorAll('.mode-switch-btn').forEach((b) => b.classList.toggle('active', b.dataset.gmode === activeGarageMode));
  document.querySelectorAll('.step-pill-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.style-pill-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.dock-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.garage-subtray').forEach((p) => p.classList.toggle('active', p.dataset.panel === tab));
  document.body.classList.toggle('garage-paint-tab', tab === 'paint');
  document.body.classList.toggle('garage-sticker-tab', tab === 'stickers');
  document.body.classList.toggle('garage-weather-tab', tab === 'weather');
  wave2.onTab(tab);
  weatherFx.onTab(tab);
  wave3.onTab(tab, true); // v64 Cargo Load-Up
  document.body.classList.toggle('garage-hide-banner', tab === 'tire' || tab === 'fix' || tab === 'fuel' || tab === 'weather' || tab === 'cargo');
  if (tab === 'wash') {
    if (sim.player.dirt < 0.35) {
      setPlayerDirt(sim, 0.65);
      setCarDirt(playerRig, sim.player.dirt, currentTheme);
    }
    resetAngleWash();
    activeMiniGame = { type: 'wash', progress: 0 };
    updateWashUI();
  } else if (tab === 'air') {
    activeMiniGame = null;
    resetTyrePump();
    syncTyrePumpUI();
  } else if (tab === 'tire') {
    activeMiniGame = null;
    garageU2.resetTire();
  } else if (tab === 'fix') {
    activeMiniGame = null;
    garageU2.resetFix();
    // v59: pop the hood open right away, even when 4. Fix is tapped directly.
    playerRig.hoodAngle = 1.15;
    if (playerRig.hoodLid) playerRig.hoodLid.rotation.x = 1.15;
  } else {
    activeMiniGame = null;
  }
  isHoldingPump = false;
  syncStepDots(tab);
  scheduleHintHand();
}

document.querySelectorAll('.mode-switch-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    audio.playPopStamp(1.08);
    setGarageMode(btn.dataset.gmode);
  });
});
document.querySelectorAll('.step-pill-btn, .style-pill-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    audio.playPopStamp(1.1);
    setGarageTab(btn.dataset.tab);
  });
});
document.querySelectorAll('[data-jump-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    audio.playPopStamp(1.15);
    setGarageTab(btn.dataset.jumpTab);
  });
});
if (btnHoldPump) {
  btnHoldPump.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.unlock();
    btnHoldPump.classList.add('pumping');
    pumpActiveTyre();
  });
  const unpump = () => btnHoldPump.classList.remove('pumping');
  window.addEventListener('pointerup', unpump);
  window.addEventListener('pointercancel', unpump);
}
// v57: btn-fix-action is handled by garageUnit2 (Tighten!)
const btnSolarChargeQuick = document.getElementById('btn-solar-charge-quick');
if (btnSolarChargeQuick) {
  btnSolarChargeQuick.addEventListener('click', () => {
    audio.unlock();
    audio.playGasRev();
    hopCar(0.32);
    spawnExhaustPuff(4);
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.40;
    [0xFF595E, 0xFFCA3A, 0x8AC926, 0x1982C4, 0x9B6BFF].forEach((col, i) => spawnSplatter(cx + (i - 2) * 24, cy, col, 6));
    markCheckup('charge');
  });
}

// Spoken red-light countdown: last 5 seconds "5" ... "1", then "GO!" when it turns green.
let redCdLastSpoken = null;
let redCdLightId = null;
function updateRedLightCountdown() {
  const lights = sim.roadEncounters && sim.roadEncounters.lights;
  if (!lights) return;
  const lt = lights.find((l) => l.color === 'red' || l.color === 'yellow');
  if (!lt) { redCdLastSpoken = null; redCdLightId = null; return; }
  if (garageOpen || charSelectActive) return;
  if (redCdLightId !== lt.id) { redCdLightId = lt.id; redCdLastSpoken = null; }
  if (lt.color !== 'red') return;
  const stopped = (sim.player.speed || 0) < 1.5;
  if (!stopped) return;
  const n = Math.ceil(lt.timer);
  if (n >= 1 && n <= 5 && n !== redCdLastSpoken) {
    redCdLastSpoken = n;
    kidSay(String(n), () => audio.playPopStamp && audio.playPopStamp(1.0 + (5 - n) * 0.08));
  }
}

function setGarageOpen(open) {
  garageOpen = open;
  garageDrawer.classList.toggle('open', open);
  document.body.classList.toggle('garage-open', open);
  btnGarage.classList.toggle('active', open);
  setFirstPersonMode(playerRig, !open && cameraMode === 'first');
  if (!open) {
    garageU2.cancelStationMotion();
    wave2.cancelMotion();
    wave2.onTab(null);
    weatherFx.cancelMotion();
    weatherFx.onTab(null);
    wave3.cancelMotion();
    wave3.onTab(null, false);
    garageGlideT = -1;
    activeMiniGame = null;
    isRubbingCar = false;
    isSpinningCar = false;
    closeHoodTray();
    hideHintHand();
    if (stepDotsEl) stepDotsEl.classList.remove('show');
    if (startOverlay.classList.contains('hidden')) gameStarted = true;
  } else {
    setGarageTab(sim.player.dirt >= 0.25 ? 'wash' : activeGarageTab);
  }
  syncDriveMode();
}

document.querySelectorAll('.dock-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    audio.playPopStamp(1.1);
    setGarageTab(btn.dataset.tab);
  });
});

// Theme buttons
document.querySelectorAll('.theme-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    audio.playPopStamp(1.0);
    hopCar(0.18);
    applyTheme(btn.dataset.theme, true);
    setCarDirt(playerRig, sim.player.dirt, currentTheme);
  });
});

// Camera toggle button
btnCam.addEventListener('click', () => {
  audio.unlock();
  applyCameraMode(cameraMode === 'third' ? 'first' : 'third', true);
});

// Garage toggle
btnGarage.addEventListener('click', () => {
  audio.unlock();
  setGarageOpen(!garageOpen);
});
// v61 Fuel: big green [car] arrow after a full tank drives off to Sunny Road
const btnFuelDrive = document.getElementById('btn-fuel-drive');
if (btnFuelDrive) btnFuelDrive.addEventListener('click', () => {
  audio.unlock();
  audio.playPopStamp(1.15);
  setGarageOpen(false);
});
document.getElementById('btn-garage-close').addEventListener('click', () => {
  audio.unlock();
  audio.playPopStamp(1.15);
  setGarageOpen(false);
});

// === 2D FX Particles (Soap Bubbles, Water Spray, Paint Splatters) ===
const fxCanvas = document.getElementById('paint-fx-canvas');
const fxCtx = fxCanvas ? fxCanvas.getContext('2d') : null;
const fxParticles = [];
let fxDirty = false;
const bubbleImg = new Image();
bubbleImg.src = new URL('../art/textures/fx_bubble.png', import.meta.url).href;
let carBounceVel = 0;
let carBounceY = 0;
let currentPaintHex = PALETTE.playerRed;
let activeMiniGame = null;

function resizeFxCanvas() {
  if (!fxCanvas) return;
  fxCanvas.width = window.innerWidth;
  fxCanvas.height = window.innerHeight;
}
resizeFxCanvas();
window.addEventListener('resize', resizeFxCanvas);

function hopCar(strength = 0.24) {
  carBounceVel = Math.max(carBounceVel, strength);
}

// === v60 Wave 2B: Horn & Sound Studio ===
const HORN_IDS = ['duck', 'rev', 'giggle', 'yawn', 'party'];
let equippedHorn = null;
const hornFx = { t: -1, dur: 1.0 };
ensureHornHeadlights(playerRig);

function syncHornButtons() {
  document.querySelectorAll('.horn-pick-btn').forEach((b) => b.classList.toggle('active', b.dataset.horn === equippedHorn));
}

function triggerHornFx() {
  hornFx.t = 0;
  hopCar(0.5);
  const front = new THREE.Vector3(sim.player.x - Math.sin(sim.player.heading) * 1.7, 0.95, sim.player.z - Math.cos(sim.player.heading) * 1.7);
  for (let i = 0; i < 5; i++) spawnFairySparkle(front);
}

// Play + equip a horn from the 🎺 tab (tap always plays, even re-tapping the active one).
function chooseHorn(id, btn) {
  if (!HORN_IDS.includes(id)) return;
  equippedHorn = id;
  audio.setHornStyle(id);
  audio.playHorn(id);
  saveCarBuild({ horn: id });
  syncHornButtons();
  triggerHornFx();
  if (btn) {
    btn.classList.remove('honking');
    void btn.offsetWidth;
    btn.classList.add('honking');
    const r = btn.getBoundingClientRect();
    spawnSplatter(r.left + r.width / 2, r.top + r.height / 2, 0xFFD93D, 8);
  }
  recordSkill('Horn & Sound Studio');
}

// Live horn while driving (Horn button, Space, remote phone, tapping the car).
function honkLiveHorn() {
  audio.playHorn();
  triggerHornFx();
  wave3.onHonk(); // v63 Rainbow Confetti Boost / Party Horn
}

// Per-frame playful bounce + tilt + headlight wink.
function updateHornFx(dt) {
  if (hornFx.t < 0) return;
  hornFx.t += dt;
  const t = hornFx.t;
  if (t >= hornFx.dur) {
    hornFx.t = -1;
    playerRig.root.rotation.z = 0;
    setHeadlightWink(playerRig, 0);
    return;
  }
  const decay = Math.max(0, 1 - t / hornFx.dur);
  const hop = Math.abs(Math.sin(t * Math.PI * 2.6)) * 0.34 * decay;
  playerRig.root.position.y += hop;
  playerRig.root.rotation.z = Math.sin(t * Math.PI * 3.2) * 0.11 * decay;
  // two bright winks: 0-0.18s and 0.30-0.50s
  let wink = 0;
  if (t < 0.18) wink = Math.sin((t / 0.18) * Math.PI);
  else if (t > 0.30 && t < 0.52) wink = Math.sin(((t - 0.30) / 0.22) * Math.PI);
  setHeadlightWink(playerRig, wink);
}

document.querySelectorAll('.horn-pick-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    chooseHorn(btn.dataset.horn, btn);
  });
});

function spawnBubbles(x, y, count = 8) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 35 + Math.random() * 105;
    fxParticles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 75,
      r: 9 + Math.random() * 13,
      color: i % 2 === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(166,238,255,0.88)',
      bubble: true,
      life: 0.7 + Math.random() * 0.45,
      maxLife: 1.05,
    });
  }
}

function spawnSplatter(x, y, colorHex, count = 10) {
  const css = '#' + colorHex.toString(16).padStart(6, '0');
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 55 + Math.random() * 155;
    fxParticles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 45,
      r: 5 + Math.random() * 9,
      color: i % 3 === 0 ? '#FFF7AE' : css,
      life: 0.48 + Math.random() * 0.35,
      maxLife: 0.78,
    });
  }
}

function lerpHex(fromHex, toHex, t) {
  const c1 = new THREE.Color(fromHex);
  const c2 = new THREE.Color(toHex);
  return c1.lerp(c2, Math.max(0, Math.min(1, t))).getHex();
}

// Wash Rinse Hose & Splash Mud buttons
if (btnRinseHose) {
  btnRinseHose.addEventListener('click', () => {
    audio.unlock();
    hideHintHand();
    if (washAllDone) {
      audio.playFairyChime();
      spawnBubbles(window.innerWidth * 0.5, window.innerHeight * 0.42, 18);
      return;
    }
    // Rinse finishes the current side and glides on to the next angle.
    washLockUntil = 0;
    addSideScrub(1, window.innerWidth * 0.5, window.innerHeight * 0.42);
  });
}

if (btnSplashMud) {
  btnSplashMud.addEventListener('click', () => {
    audio.unlock();
    setPlayerDirt(sim, 0.92);
    setCarDirt(playerRig, sim.player.dirt, currentTheme);
    resetAngleWash();
    if (activeGarageTab !== 'wash') setGarageTab('wash');
    setPlayerDirt(sim, 0.92);
    setCarDirt(playerRig, sim.player.dirt, currentTheme);
    activeMiniGame = { type: 'wash', progress: 0 };
    updateWashUI();
    audio.playPopStamp(0.8);
    hopCar(0.26);
    spawnSplatter(window.innerWidth * 0.5, window.innerHeight * 0.42, 0x7D5029, 18);
    scheduleHintHand();
  });
}

// Phase 1.5: Squishy Tire Pump (3 taps -> inflate + Air badge!)
if (btnTirePump) {
  btnTirePump.addEventListener('click', () => {
    audio.unlock();
    pumpTaps = pumpTaps >= 3 ? 1 : pumpTaps + 1;
    wheelSquashVel = 4.2;
    hopCar(0.18 + pumpTaps * 0.07);
    audio.playPopStamp(0.92 + pumpTaps * 0.14);
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.52;
    spawnBubbles(cx - 50, cy, 6);
    spawnBubbles(cx + 50, cy, 6);
    if (pumpTaps >= 3) {
      if (pumpLabel) pumpLabel.textContent = '✅';
      btnTirePump.classList.add('done');
      audio.playStarChime(5);
      spawnSplatter(cx, cy - 20, 0x4CC9F0, 18);
      markCheckup('air');
      recordSkill('Car Checkup (Tire Pump)');
    } else {
      btnTirePump.classList.remove('done');
      if (pumpLabel) pumpLabel.textContent = `${pumpTaps}/3`;
    }
  });
}

// Phase 1.5: Rainbow Solar Charger (3 taps -> rainbow sparks + Charge badge!)
const RAINBOW_HEX = [0xFF595E, 0xFFCA3A, 0x8AC926, 0x1982C4, 0x9B6BFF];
if (btnSolarCharge) {
  btnSolarCharge.addEventListener('click', () => {
    audio.unlock();
    chargeTaps = chargeTaps >= 3 ? 1 : chargeTaps + 1;
    audio.playGasRev();
    hopCar(0.20 + chargeTaps * 0.08);
    spawnExhaustPuff(2 + chargeTaps);
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.42;
    RAINBOW_HEX.forEach((col, i) => {
      if (i <= chargeTaps + 1) spawnSplatter(cx + (i - 2) * 26, cy, col, 6);
    });
    if (chargeTaps >= 3) {
      if (chargeLabel) chargeLabel.textContent = '✅';
      btnSolarCharge.classList.add('done');
      audio.playLapChime();
      markCheckup('charge');
      recordSkill('Car Checkup (Solar Charge)');
    } else {
      btnSolarCharge.classList.remove('done');
      if (chargeLabel) chargeLabel.textContent = `${chargeTaps}/3`;
    }
  });
}

// Phase 1.5: Pop-the-Hood Shape Fix (Circle Gear, Square Battery, Triangle Spark)
function resetHoodPuzzle() {
  hoodSnapped = new Set();
  document.querySelectorAll('#hood-slots .hood-slot').forEach((s) => s.classList.remove('snapped'));
  document.querySelectorAll('#hood-parts .hood-part-btn').forEach((b) => b.classList.remove('snapped'));
  if (hoodLabel) hoodLabel.textContent = '0/3';
  if (btnHoodFix) btnHoodFix.classList.remove('done');
}
if (btnHoodFix && hoodFixTray) {
  btnHoodFix.addEventListener('click', () => {
    audio.unlock();
    audio.playWrenchClick(1);
    if (hoodSnapped.size >= 3) resetHoodPuzzle();
    hoodFixTray.classList.toggle('open');
  });
}
if (btnHoodClose) {
  btnHoodClose.addEventListener('click', () => {
    audio.unlock();
    closeHoodTray();
  });
}
document.querySelectorAll('#hood-parts .hood-part-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    const shape = btn.dataset.part;
    if (!shape || hoodSnapped.has(shape)) return;
    hoodSnapped.add(shape);
    btn.classList.add('snapped');
    const slot = document.querySelector(`#hood-slots .hood-slot[data-slot="${shape}"]`);
    if (slot) slot.classList.add('snapped');
    audio.playWrenchClick(2);
    triggerPartSnap();
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.40;
    spawnSplatter(cx, cy, 0xFFD93D, 14);
    if (hoodLabel) hoodLabel.textContent = hoodSnapped.size >= 3 ? '✅' : `${hoodSnapped.size}/3`;
    if (hoodSnapped.size >= 3) {
      if (btnHoodFix) btnHoodFix.classList.add('done');
      audio.playFairyChime();
      audio.playStarChime(6);
      hopCar(0.42);
      spawnSplatter(cx, cy, 0x4CC764, 22);
      recordSkill('Shape Matching (Pop-the-Hood)');
      setTimeout(() => closeHoodTray(), 900);
    }
  });
});

let isRubbingCar = false;
let isSpinningCar = false;
let spinStartX = 0;
let spinStartY = 0;
let spinMoved = false;
let lastRubX = 0, lastRubY = 0, lastStrokeSfx = 0;

function isOverOpenCarArea(clientX, clientY) {
  if (!garageOpen) return false;
  const rect = garageDrawer.getBoundingClientRect();
  if (clientY >= rect.top - 6) return false;
  return true;
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!garageOpen || !isOverOpenCarArea(e.clientX, e.clientY)) return;
  audio.unlock();
  hideHintHand();

  if (activeGarageTab === 'wash') {
    isRubbingCar = true;
    lastRubX = e.clientX;
    lastRubY = e.clientY;
    spawnBubbles(e.clientX, e.clientY, 10);
    audio.playBubblePop(washSideProg[washSide]);
    hopCar(0.14);
    addSideScrub(0.30, e.clientX, e.clientY);
    return;
  }

  if (activeGarageTab === 'air') {
    pumpActiveTyre(e.clientX, e.clientY);
    return;
  }
  if (activeGarageTab === 'fix') {
    garageU2.fixTap(e.clientX, e.clientY);
    return;
  }
  if (activeGarageTab === 'tire') {
    garageU2.tireTap(e.clientX, e.clientY);
    return;
  }
  if (activeGarageTab === 'fuel') {
    wave2.fuelTap3D(e.clientX, e.clientY);
    return;
  }
  if (activeGarageMode === 'checkup') return;
  // 1-Finger 360° Garage Turntable Spin in Style mode
  isSpinningCar = true;
  spinStartX = e.clientX;
  spinStartY = e.clientY;
  lastRubX = e.clientX;
  lastRubY = e.clientY;
  spinMoved = false;
});

window.addEventListener('pointermove', (e) => {
  if (!garageOpen) return;
  if (isSpinningCar) {
    const dx = e.clientX - lastRubX;
    lastRubX = e.clientX;
    if (Math.hypot(e.clientX - spinStartX, e.clientY - spinStartY) > 10) spinMoved = true;
    garageOrbitOffset -= dx * 0.011;
    garageOrbitVel = -dx * 0.011;
    return;
  }
  if (!isRubbingCar) return;
  const dist = Math.hypot(e.clientX - lastRubX, e.clientY - lastRubY);
  if (dist < 16) return;
  lastRubX = e.clientX;
  lastRubY = e.clientY;
  const now = performance.now();

  if (activeGarageTab === 'wash') {
    spawnBubbles(e.clientX, e.clientY, 6);
    if (now - lastStrokeSfx > 110) { audio.playBubblePop(washSideProg[washSide]); hopCar(0.10); lastStrokeSfx = now; }
    addSideScrub(Math.min(0.22, dist / 240), e.clientX, e.clientY);
  }
});
window.addEventListener('pointerup', (e) => {
  if (isSpinningCar && !spinMoved && garageOpen && activeGarageTab === 'paint') {
    // v58 Coloring Book: a short tap paints the tapped zone with the selected swatch.
    garagePaint.tap(e.clientX, e.clientY);
  } else if (isSpinningCar && !spinMoved && garageOpen && activeGarageTab === 'stickers') {
    // v61 Sticker Stamp: a short tap stamps the selected sticker onto the car surface.
    wave2.stampAt(e.clientX, e.clientY);
  } else if (isSpinningCar && !spinMoved && garageOpen) {
    // Sago Mini style: tapping the car anytime plays a silly horn + bouncy hop!
    honkLiveHorn();
    hopCar(0.28);
    spawnSplatter(e.clientX, e.clientY, 0xFFD93D, 10);
  }
  isRubbingCar = false;
  isSpinningCar = false;
});
window.addEventListener('pointercancel', () => { isRubbingCar = false; isSpinningCar = false; });

// Wheel Size -> 1-Tap Boing!
document.querySelectorAll('#wheel-row .choice-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    const sz = btn.dataset.wheel;
    document.querySelectorAll('#wheel-row .choice-btn').forEach((b) => b.classList.toggle('active', b === btn));
    applyTuning(sim, { wheelSize: sz });
    setCarWheelSize(playerRig, sz);
    audio.playWrenchClick(2);
    wheelSquashVel = 3.2;
    hopCar(0.32);
    spawnSplatter(window.innerWidth * 0.5, window.innerHeight * 0.45, 0x4CC764, 14);
    recordSkill(`Wheel Physics (${sz})`);
  });
});

// Speed Tier -> 1-Tap instant select!
document.querySelectorAll('#speed-row .choice-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    const tier = Number(btn.dataset.speed);
    document.querySelectorAll('#speed-row .choice-btn').forEach((b) => b.classList.toggle('active', b === btn));
    applyTuning(sim, { engineTier: tier });
    audio.playGasRev();
    hopCar(0.24);
    spawnExhaustPuff(tier + 1);
  });
});

// Shape Stickers (Geometry!)
const DECAL_NOTES = {
  star:      { note: 'Shapes: A <strong>Star</strong> has 5 bright points!', speech: 'Star!' },
  heart:     { note: 'Shapes: A <strong>Heart</strong> is warm and friendly!', speech: 'Heart!' },
  circle:    { note: 'Shapes: A <strong>Circle</strong> is round just like our wheels!', speech: 'Circle!' },
  triangle:  { note: 'Shapes: A <strong>Triangle</strong> has 3 straight sides!', speech: 'Triangle!' },
  lightning: { note: 'Shapes: A <strong>Lightning</strong> bolt zig-zags fast!', speech: 'Lightning bolt!' },
};
document.querySelectorAll('#decal-row .choice-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    const d = btn.dataset.decal;
    setCarDecal(playerRig, world.decals[d]);
    audio.playPopStamp();
    hopCar(0.22);
    document.querySelectorAll('#decal-row .choice-btn').forEach((b) => b.classList.toggle('active', b === btn));
    const info = DECAL_NOTES[d];
    if (info) setSteamNote(info.note, info.speech);
  });
});

// Drivers (.glb characters) & Roof Toppers
document.querySelectorAll('#driver-row .choice-btn').forEach((btn) => {
  btn.addEventListener('click', async () => {
    audio.unlock();
    const id = btn.dataset.driver;
    mountedDriver = await mountCharacter(playerRig, id);
    audio.playPopStamp(1.08);
    triggerPartSnap();
    spawnSplatter(window.innerWidth * 0.5, window.innerHeight * 0.40, 0xFFD93D, 12);
    setFirstPersonMode(playerRig, !garageOpen && cameraMode === 'first');
    document.querySelectorAll('#driver-row .choice-btn').forEach((b) => b.classList.toggle('active', b === btn));
    saveCarBuild({ driver: id });
    const label = id.replace('driver_', '');
    setSteamNote(`Driver: <strong>${label[0].toUpperCase() + label.slice(1)}</strong> is ready to steer!`, `${label} is driving!`);
  });
});
document.querySelectorAll('#topper-row .choice-btn').forEach((btn) => {
  btn.addEventListener('click', async () => {
    audio.unlock();
    const id = btn.dataset.topper;
    mountedTopper = await mountCharacter(playerRig, id);
    audio.playPopStamp();
    triggerPartSnap();
    setFirstPersonMode(playerRig, !garageOpen && cameraMode === 'first');
    document.querySelectorAll('#topper-row .choice-btn').forEach((b) => b.classList.toggle('active', b === btn));
    const name = id === 'none' ? 'No topper' : id.replace('_', ' ');
    setSteamNote(`Roof Topper: <strong>${name}</strong>!`, id === 'none' ? 'Clean roof!' : name);
  });
});

// Phone Modal (keeps main HUD clean)
btnPhone.addEventListener('click', () => phoneModal.classList.add('open'));
document.getElementById('btn-share-link')?.addEventListener('click', async (e) => {
  const shareUrl = location.origin + '/';
  try {
    if (navigator.share) await navigator.share({ title: 'Sunny Road — 3D Kids Car Game', url: shareUrl });
    else if (navigator.clipboard) await navigator.clipboard.writeText(shareUrl);
    e.target.textContent = '✅ Link Copied!';
    setTimeout(() => { e.target.textContent = '🔗 Share with a Friend'; }, 1800);
  } catch {}
});
document.getElementById('btn-phone-close').addEventListener('click', () => phoneModal.classList.remove('open'));
phoneModal.addEventListener('click', (e) => { if (e.target === phoneModal) phoneModal.classList.remove('open'); });

// Driving Controls
function bindHold(id, onDown, onUp) {
  const el = document.getElementById(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); audio.unlock(); onDown(); });
  const up = () => onUp();
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', up);
}
function bindPedal(id, onDown, onUp) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!audio.isMuted()) audio.unlock(); el.classList.add('pressed'); onDown(); });
  const up = () => { el.classList.remove('pressed'); onUp(); };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', up);
}

let touchSteerL = 0;
let touchSteerR = 0;
let dragSteer = 0;
let dragSteerActive = false;
let dragSteerOriginX = 0;

bindPedal('btn-steer-left', () => { touchSteerL = 1; }, () => { touchSteerL = 0; });
bindPedal('btn-steer-right', () => { touchSteerR = 1; }, () => { touchSteerR = 0; });

// Slide anywhere on the road to steer smoothly (works on every iPhone/Android browser & WebView!)
renderer.domElement.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (garageOpen) return;
  dragSteerActive = true;
  dragSteerOriginX = e.clientX;
  dragSteer = 0;
});
window.addEventListener('pointermove', (e) => {
  if (!dragSteerActive || garageOpen) return;
  const dx = e.clientX - dragSteerOriginX;
  dragSteer = Math.max(-1, Math.min(1, dx / 58));
});
const endDragSteer = () => { dragSteerActive = false; dragSteer = 0; };
window.addEventListener('pointerup', endDragSteer);
window.addEventListener('pointercancel', endDragSteer);

bindPedal('btn-gas', () => {
  touchGas = 1;
  audio.playGasRev(1.0);
  spawnExhaustPuff(2);
}, () => { touchGas = 0; });
bindPedal('btn-brake', () => {
  touchBrake = 1;
  audio.playBrakeSound(sim.player.speed);
}, () => { touchBrake = 0; });
document.getElementById('btn-horn').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  audio.unlock();
  honkLiveHorn();
  if (mountedDriver) mountedDriver.cheerTimer = 1.2;
});
btnGuide.addEventListener('click', () => {
  audio.unlock();
  sim.guideEnabled = !sim.guideEnabled;
  guideRig.root.visible = sim.guideEnabled;
  btnGuide.classList.toggle('dimmed', !sim.guideEnabled);
  btnGuide.classList.toggle('active', sim.guideEnabled);
  btnGuide.textContent = sim.guideEnabled ? '🚗 Guide Car: ON' : '🚗 Guide Car: OFF';
});

window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Space') { audio.unlock(); honkLiveHorn(); }
  if ((e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat) { audio.playGasRev(1.0); spawnExhaustPuff(2); }
  if ((e.code === 'ArrowDown' || e.code === 'KeyS') && !e.repeat) { audio.playBrakeSound(sim.player.speed); }
  if (e.code === 'KeyG') btnGuide.click();
  if (e.code === 'KeyV') btnCam.click();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

// Gimbal-lock-free mobile steering-wheel tilt (works held flat OR upright at 90° on iPhone & Android!)
let tiltListening = false;
function enableLocalTilt() {
  if (tiltListening) return;
  tiltListening = true;
  const attachTiltListeners = () => {
    if (window.__sunnyTiltAttached) return;
    window.__sunnyTiltAttached = true;
    attachMotionAndOrient();
  };
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
    const p = earlyPermissionPromise || DeviceMotionEvent.requestPermission();
    earlyPermissionPromise = p;
    p.then((res) => {
      motionPermissionState = res;
      if (res === 'granted') attachTiltListeners();
    }).catch(() => { motionPermissionState = 'denied'; });
  } else {
    motionPermissionState = 'auto';
    attachTiltListeners();
  }
  function attachMotionAndOrient() {
  let gotMotion = false;
  let smoothedTilt = 0;

  // Primary: devicemotion accelerationIncludingGravity (zero gimbal lock at any hold angle!)
  window.addEventListener('devicemotion', (e) => {
    const ag = e.accelerationIncludingGravity;
    if (!ag || (ag.x == null && ag.y == null)) return;
    const ax = ag.x || 0, ay = ag.y || 0, az = ag.z || 0;
    const mag = Math.hypot(ax, ay, az);
    if (mag < 2.0) return;
    gotMotion = true;
    const isLandscape = window.innerWidth > window.innerHeight;
    let rawDeg = 0;
    const orient = (screen.orientation && typeof screen.orientation.angle === 'number')
      ? screen.orientation.angle
      : (typeof window.orientation === 'number' ? window.orientation : 0);
    if (isLandscape) {
      const sideSign = (orient === 270 || orient === -90) ? -1 : 1;
      rawDeg = -Math.asin(Math.max(-1, Math.min(1, ay / mag))) * (180 / Math.PI) * sideSign;
    } else {
      rawDeg = Math.asin(Math.max(-1, Math.min(1, ax / mag))) * (180 / Math.PI);
    }
    latestRawTiltDeg = rawDeg;
    const sm = sim.cfg.tiltSmooth ?? 0.45;
    smoothedTilt += (rawDeg - smoothedTilt) * sm;
    localTiltSteer = mapTiltToSteer(smoothedTilt, {
      deadzoneDeg: sim.cfg.tiltDeadzoneDeg,
      maxDeg: sim.cfg.tiltMaxDeg,
    });
  });

  // Fallback: deviceorientation (if devicemotion isn't provided)
  window.addEventListener('deviceorientation', (e) => {
    if (gotMotion) return;
    if (e.beta == null && e.gamma == null) return;
    const isLandscape = window.innerWidth > window.innerHeight;
    const orient = (screen.orientation && typeof screen.orientation.angle === 'number')
      ? screen.orientation.angle
      : (typeof window.orientation === 'number' ? window.orientation : 0);
    let rawAngle = 0;
    if (isLandscape) {
      const sign = (orient === 270 || orient === -90) ? -1 : 1;
      rawAngle = (e.beta ?? 0) * sign;
    } else {
      rawAngle = (e.gamma ?? 0);
    }
    latestRawTiltDeg = rawAngle;
    const sm = sim.cfg.tiltSmooth ?? 0.45;
    smoothedTilt += (rawAngle - smoothedTilt) * sm;
    localTiltSteer = mapTiltToSteer(smoothedTilt, {
      deadzoneDeg: sim.cfg.tiltDeadzoneDeg,
      maxDeg: sim.cfg.tiltMaxDeg,
    });
  });
  }
}

const STORAGE_ONBOARD_KEY = 'sunnyRoadOnboarded';
const STORAGE_BUILD_KEY = 'sunnyRoadCarBuild';
if (params.get('reset') === '1') {
  try { localStorage.removeItem(STORAGE_ONBOARD_KEY); localStorage.removeItem(STORAGE_BUILD_KEY); localStorage.removeItem('sunnyRoad_wave3_v1'); } catch {}
}

function readSavedBuild() {
  try {
    const raw = localStorage.getItem('sunnyRoadCarBuild');
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}
function saveCarBuild(patch = {}) {
  try {
    const cur = readSavedBuild();
    localStorage.setItem(STORAGE_BUILD_KEY, JSON.stringify({ ...cur, ...patch }));
  } catch {}
}
function isOnboarded() {
  try { return localStorage.getItem(STORAGE_ONBOARD_KEY) === '1'; } catch { return false; }
}
function markOnboarded() {
  try { localStorage.setItem(STORAGE_ONBOARD_KEY, '1'); } catch {}
  document.body.classList.remove('onboarding-build');
}

// === Garage Unit 3 (v58): 6-zone Coloring-Book Paint ===
const garagePaint = createGaragePaint({
  rig: playerRig,
  camera,
  dom: renderer.domElement,
  fx: (x, y, hex) => { spawnSplatter(x, y, hex, 22); hopCar(0.22); },
  onPainted: (zone) => {
    if (zone === 'all') audio.playStarChime(5);
    else audio.playPopStamp(1.25);
    saveCarBuild({ paintZones: garagePaint.getColors() });
    recordSkill('Coloring Book Paint');
  },
});
document.querySelectorAll('#paint-row .paint-swatch').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    garagePaint.setSelected(btn.dataset.color);
    document.querySelectorAll('#paint-row .paint-swatch').forEach((b) => b.classList.toggle('active', b === btn));
    audio.playPopStamp(1.05);
  });
});
const btnPaintAll = document.getElementById('btn-paint-all');
if (btnPaintAll) {
  btnPaintAll.addEventListener('click', () => {
    audio.unlock();
    const r = renderer.domElement.getBoundingClientRect();
    garagePaint.paintAll(garagePaint.getSelected().hex, { x: r.left + r.width * 0.5, y: r.top + r.height * 0.42 });
  });
}

// Restore saved car build on return visits
const savedBuild = readSavedBuild();
if (savedBuild.stickers) wave2.restoreStickers(savedBuild.stickers);
if (savedBuild.weather) weatherFx.restore(savedBuild.weather); // v62 Weather & Gear Prep
if (HORN_IDS.includes(savedBuild.horn)) {
  equippedHorn = savedBuild.horn;
  audio.setHornStyle(equippedHorn);
}
syncHornButtons();
if (savedBuild.driver && savedBuild.driver !== 'driver_bear') {
  mountCharacter(playerRig, savedBuild.driver).then((m) => { if (m) mountedDriver = m; });
  document.querySelectorAll('#driver-row .choice-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.driver === savedBuild.driver);
  });
}
if (savedBuild.paintZones) {
  garagePaint.restore(savedBuild.paintZones);
} else if (savedBuild.paintHex) {
  currentPaintHex = savedBuild.paintHex;
  setCarPaint(playerRig, savedBuild.paintHex);
}
wave3.restoreRewards(); // v63 bonus rewards (after paint restore so Rainbow Rims win)
if (savedBuild.wheels) {
  applyTuning(sim, { wheelSize: savedBuild.wheels });
  setCarWheelSize(playerRig, savedBuild.wheels);
  document.querySelectorAll('#wheel-row .choice-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.wheel === savedBuild.wheels);
  });
}
if (savedBuild.decal && world.decals[savedBuild.decal]) {
  setCarDecal(playerRig, world.decals[savedBuild.decal]);
  document.querySelectorAll('#decal-row .choice-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.decal === savedBuild.decal);
  });
}
if (savedBuild.topper) {
  mountCharacter(playerRig, savedBuild.topper).then((m) => { if (m) mountedTopper = m; });
  document.querySelectorAll('#topper-row .choice-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.topper === savedBuild.topper);
  });
}

const onboardDriverStep = document.getElementById('onboard-driver-step');
const returnStartStep = document.getElementById('return-start-step');
const btnStartGarage = document.getElementById('btn-start-garage');

const DRIVER_META = {
  driver_bear:  { name: '🐻 Bear',  tag: 'Cozy Cruiser',    img: artUrl('textures/ui_driver_bear.png'),  ring: 0xFFB84D },
  driver_bunny: { name: '🐰 Bunny', tag: 'Speed Hopper',    img: artUrl('textures/ui_driver_bunny.png'), ring: 0xFF8EC7 },
  driver_dino:  { name: '🦕 Dino',  tag: 'Stomp Explorer',  img: artUrl('textures/ui_driver_dino.png'),  ring: 0x5CE07B },
  driver_cat:   { name: '🐱 Cat',   tag: 'Tabby Drifter',   img: artUrl('textures/ui_driver_cat.png'),   ring: 0xFF9F43 },
  driver_panda: { name: '🐼 Panda', tag: 'Bamboo Buddy',    img: artUrl('textures/ui_driver_panda.png'), ring: 0x4CC764 },
  driver_robot: { name: '🤖 Robot', tag: 'Turbo Bot',       img: artUrl('textures/ui_driver_robot.png'), ring: 0x4CC9F0 },
};
let selectedHeroDriver = savedBuild.driver || 'driver_bear';
let charSelectActive = false;

// Live 3D Hero Showcase Pedestal for Character Selection
const heroStage = new THREE.Group();
heroStage.visible = false;
const podiumBase = new THREE.Mesh(
  new THREE.CylinderGeometry(1.15, 1.32, 0.24, 32),
  new THREE.MeshStandardMaterial({ color: 0xFFF8EA, roughness: 0.35, metalness: 0.08 })
);
podiumBase.position.y = 0.12;
podiumBase.receiveShadow = true;
const podiumRingMat = new THREE.MeshStandardMaterial({ color: 0xFFD93D, emissive: 0xFFB84D, emissiveIntensity: 0.65, roughness: 0.25 });
const podiumRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.065, 12, 40), podiumRingMat);
podiumRing.rotation.x = Math.PI / 2;
podiumRing.position.y = 0.24;
const heroAnchor = new THREE.Group();
heroAnchor.position.y = 0.24;
const heroKeyLight = new THREE.PointLight(0xFFF8E7, 1.8, 12);
heroKeyLight.position.set(0.8, 2.3, -2.6);
heroStage.add(podiumBase, podiumRing, heroAnchor, heroKeyLight);
scene.add(heroStage);

const heroAnim = { model: null, spin: 0, jump: 0, scalePop: 1 };
const rosterSlotImg = document.getElementById('roster-slot-img');
const heroNameEl = document.getElementById('hero-name');
const heroTagEl = document.getElementById('hero-tag');
const btnConfirmDriver = document.getElementById('btn-confirm-driver');

async function previewHeroDriver(id, withCelebration = true) {
  selectedHeroDriver = id;
  const meta = DRIVER_META[id] || DRIVER_META.driver_bear;
  document.querySelectorAll('[data-pick-driver]').forEach((b) => {
    b.classList.toggle('active', b.dataset.pickDriver === id);
  });
  if (rosterSlotImg) rosterSlotImg.src = meta.img;
  if (heroNameEl) heroNameEl.textContent = meta.name;
  if (heroTagEl) heroTagEl.textContent = meta.tag;
  podiumRingMat.color.setHex(meta.ring);
  podiumRingMat.emissive.setHex(meta.ring);

  const model = await loadDriverModel(id);
  if (!model) return;
  while (heroAnchor.children.length) heroAnchor.remove(heroAnchor.children[0]);
  const s = id === 'driver_bunny' ? 2.25 : 2.55;
  model.scale.setScalar(s);
  heroAnchor.add(model);
  heroAnim.model = model;
  heroAnim.spin = withCelebration ? Math.PI * 2 : 0;
  heroAnim.jump = withCelebration ? 1.0 : 0.35;
  heroAnim.scalePop = withCelebration ? 1.22 : 1.0;

  if (withCelebration) {
    for (let i = 0; i < 8; i++) {
      spawnFairySparkle(new THREE.Vector3(heroStage.position.x, heroStage.position.y + 1.1, heroStage.position.z));
    }
  }
}

function syncStartOverlayStep(forceCharSelect = false) {
  charSelectActive = forceCharSelect || (!autoStart && !earlyStarted && !initGarage);
  if (onboardDriverStep) onboardDriverStep.classList.toggle('active', charSelectActive);
  if (returnStartStep) returnStartStep.classList.toggle('active', false);
  startOverlay.classList.toggle('char-select-mode', charSelectActive);
  document.body.classList.toggle('char-select-active', charSelectActive);
  heroStage.visible = charSelectActive;
  playerRig.root.visible = !charSelectActive;
  guideRig.root.visible = !garageOpen && !charSelectActive && !(garageOpen && activeGarageTab === 'tire');
  if (charSelectActive) {
    const fx0 = -Math.sin(sim.player.heading);
    const fz0 = -Math.cos(sim.player.heading);
    heroStage.position.set(sim.player.x + fx0 * 10.5, 0, sim.player.z + fz0 * 10.5);
    previewHeroDriver(selectedHeroDriver, false);
  }
}
syncStartOverlayStep();

function requestTiltFromGesture() {
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function' && !earlyPermissionPromise) {
    earlyPermissionPromise = DeviceMotionEvent.requestPermission()
      .then((res) => { motionPermissionState = res; return res; })
      .catch(() => { motionPermissionState = 'denied'; return 'denied'; });
  }
  enableLocalTilt();
}

function startGame() {
  requestTiltFromGesture();
  audio.unlock();
  markOnboarded();
  startOverlay.classList.add('hidden');
  setAutoDrive(true);
}
document.getElementById('btn-play').addEventListener('click', startGame);

if (btnStartGarage) {
  btnStartGarage.addEventListener('click', () => {
    requestTiltFromGesture();
    audio.unlock();
    startOverlay.classList.add('hidden');
    setGarageOpen(true);
    setGarageTab('paint');
  });
}

// First-time Step 1: tap side roster to preview animated 3D driver live on podium
document.querySelectorAll('[data-pick-driver]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.pickDriver;
    audio.unlock();
    audio.playStarChime(id === 'driver_bear' ? 2 : id === 'driver_bunny' ? 4 : 6);
    previewHeroDriver(id, true);
  });
});

const btnDriveDriver = document.getElementById('btn-drive-driver');
if (btnDriveDriver) {
  btnDriveDriver.addEventListener('click', async () => {
    const id = selectedHeroDriver;
    requestTiltFromGesture();
    audio.unlock();
    charSelectActive = false;
    heroStage.visible = false;
    startOverlay.classList.remove('char-select-mode');
    document.body.classList.remove('char-select-active');
    mountedDriver = await mountCharacter(playerRig, id);
    if (mountedDriver) mountedDriver.cheerTimer = 1.6;
    document.querySelectorAll('#driver-row .choice-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.driver === id);
    });
    saveCarBuild({ driver: id });
    markOnboarded();
    audio.playStarChime(5);
    startOverlay.classList.add('hidden');
    setAutoDrive(true);
  });
}

// Confirm chosen driver -> hop into car -> open Garage ("Build your car!")
if (btnConfirmDriver) {
  btnConfirmDriver.addEventListener('click', async () => {
    const id = selectedHeroDriver;
    requestTiltFromGesture();
    audio.unlock();
    charSelectActive = false;
    heroStage.visible = false;
    startOverlay.classList.remove('char-select-mode');
    document.body.classList.remove('char-select-active');
    mountedDriver = await mountCharacter(playerRig, id);
    if (mountedDriver) mountedDriver.cheerTimer = 1.6;
    document.querySelectorAll('#driver-row .choice-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.driver === id);
    });
    saveCarBuild({ driver: id });
    carBounceVel = 2.8;
    audio.playStarChime(5);
    startOverlay.classList.add('hidden');
    document.body.classList.add('onboarding-build');
    setGarageOpen(true);
    setGarageTab('paint');
  });
}

// Mark onboarded as soon as player leaves Garage to drive
const btnNewCar = document.getElementById('btn-new-car');
if (btnNewCar) {
  btnNewCar.addEventListener('click', () => {
    try { localStorage.removeItem(STORAGE_ONBOARD_KEY); } catch {}
    setAutoDrive(false);
    setGarageOpen(false);
    syncStartOverlayStep(true);
    startOverlay.classList.remove('hidden');
  });
}

const btnGarageClose = document.getElementById('btn-garage-close');
if (btnGarageClose) {
  btnGarageClose.addEventListener('click', () => {
    markOnboarded();
  });
}

// Persist customization changes automatically
document.querySelectorAll('#wheel-row .choice-btn').forEach((b) => {
  b.addEventListener('click', () => saveCarBuild({ wheels: b.dataset.wheel }));
});
document.querySelectorAll('#decal-row .choice-btn').forEach((b) => {
  b.addEventListener('click', () => saveCarBuild({ decal: b.dataset.decal }));
});
document.querySelectorAll('#driver-row .choice-btn').forEach((b) => {
  b.addEventListener('click', () => saveCarBuild({ driver: b.dataset.driver }));
});
document.querySelectorAll('#topper-row .choice-btn').forEach((b) => {
  b.addEventListener('click', () => saveCarBuild({ topper: b.dataset.topper }));
});

// Apply URL params (for deterministic testing & demos)
applyTheme(savedBuild.theme || currentTheme, false);
applyCameraMode(cameraMode, false);
if (initGarage) { startOverlay.classList.add('hidden'); setGarageOpen(true); const t = params.get('tab'); if (t) setGarageTab(t); if (params.get('hood') === '1' && hoodFixTray) hoodFixTray.classList.add('open'); }
const qaEnc = params.get('encounter');
if (qaEnc && sim.roadEncounters) {
  let targetS = null;
  if (qaEnc === 'ducks' && sim.roadEncounters.ducks[0]) targetS = Math.max(0, sim.roadEncounters.ducks[0].s - 28);
  if (qaEnc === 'light' && sim.roadEncounters.lights[0]) targetS = Math.max(0, sim.roadEncounters.lights[0].s - 28);
  if (qaEnc === 'boost' && sim.roadEncounters.boostPads?.[0]) targetS = Math.max(0, sim.roadEncounters.boostPads[0].s - 10);
  if (qaEnc === 'puddle' && sim.roadEncounters.puddles?.[0]) targetS = Math.max(0, sim.roadEncounters.puddles[0].s - 10);
  if (qaEnc === 'ramp' && sim.roadEncounters.ramps?.[0]) targetS = Math.max(0, sim.roadEncounters.ramps[0].s - 12);
  if (qaEnc === 'balloons' && sim.roadEncounters.balloons?.[0]) targetS = Math.max(0, sim.roadEncounters.balloons[0].s - 10);
  if (targetS !== null) {
    const sp = track.sampleAtDistance(targetS);
    sim.player.x = sp.x; sim.player.z = sp.z; sim.player.heading = sp.heading; sim.player.trackS = targetS; sim.player.speed = 6.5;
    const gsp = track.sampleAtDistance(track.wrapS(targetS + 14));
    sim.guide.x = gsp.x; sim.guide.z = gsp.z; sim.guide.heading = gsp.heading; sim.guide.trackS = track.wrapS(targetS + 14);
  }
}
if (autoStart || earlyStarted) { startOverlay.classList.add('hidden'); setAutoDrive(true); if (earlyStarted) enableLocalTilt(); }

// WebSocket connection for dual-screen iPhone Steering Wheel (/controller)
// Quietly caps retries so solo play / static hosting never spams console errors.
let ws = null;
let wsFailures = 0;
function connectWS(force = false) {
  if (force) wsFailures = 0;
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
  if (wsFailures >= 2) return;
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  try {
    ws = new WebSocket(`${proto}//${location.host}`);
  } catch {
    wsFailures = 2;
    return;
  }
  let opened = false;
  ws.addEventListener('open', () => {
    opened = true;
    wsFailures = 0;
    ws.send(JSON.stringify({ type: 'register', role: 'display' }));
  });
  ws.addEventListener('message', (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    if (msg.type === 'server_info') {
      phoneUrlEl.textContent = msg.controllerUrl;
      const qrEl = document.getElementById('phone-qr');
      if (qrEl) qrEl.src = `/api/qr?text=${encodeURIComponent(msg.controllerUrl)}`;
    } else if (msg.type === 'controller_status') {
      remoteInput.connected = msg.connected;
      document.body.classList.toggle('tv-mode', msg.connected);
      btnPhone.classList.toggle('connected', msg.connected);
      phoneStatusEl.textContent = msg.connected ? '✅ iPhone Steering Wheel Connected!' : 'Waiting for phone...';
      if (msg.connected) startOverlay.classList.add('hidden');
    } else if (msg.type === 'control') {
      remoteInput.steer = msg.steer ?? 0;
      remoteInput.throttle = msg.throttle ?? 0;
      remoteInput.brake = msg.brake ?? 0;
      if (msg.horn) {
        audio.unlock();
        honkLiveHorn();
        if (mountedDriver) mountedDriver.cheerTimer = 1.2;
      }
      if (msg.toggleGuide) btnGuide.click();
    }
  });
  ws.addEventListener('close', () => {
    if (!opened) wsFailures += 1;
    if (wsFailures < 2) setTimeout(() => connectWS(false), opened ? 2000 : 4000);
  });
}
connectWS();
btnPhone.addEventListener('click', () => connectWS(true));


// === Live Constants Debug Panel ===
const debugPanel = document.getElementById('debug-panel');
const btnDebug = document.getElementById('btn-debug');
const btnDebugClose = document.getElementById('btn-debug-close');
const btnReqTilt = document.getElementById('btn-req-tilt');
const btnDbgCopy = document.getElementById('btn-dbg-copy');
const btnDbgReset = document.getElementById('btn-dbg-reset');
const dbgSlidersHost = document.getElementById('dbg-sliders');
const dbgRawDeg = document.getElementById('dbg-rawdeg');
const dbgSteer = document.getElementById('dbg-steer');
const dbgSpeed = document.getElementById('dbg-speed');
const dbgPerm = document.getElementById('dbg-perm');

const DEBUG_SPECS = [
  { key: 'maxSteerRate',        label: 'maxSteerRate (rad/s)', min: 0.8,  max: 3.5,  step: 0.05 },
  { key: 'steerSmooth',         label: 'steerSmooth',          min: 3,    max: 20,   step: 0.5 },
  { key: 'tiltDeadzoneDeg',     label: 'tiltDeadzoneDeg (°)',  min: 0,    max: 15,   step: 0.5 },
  { key: 'tiltMaxDeg',          label: 'tiltMaxDeg (°)',       min: 12,   max: 60,   step: 1 },
  { key: 'tiltSmooth',          label: 'tiltSmooth',           min: 0.1,  max: 1.0,  step: 0.05 },
  { key: 'guideAssistStrength', label: 'guideAssistStrength',  min: 0,    max: 1.5,  step: 0.05 },
  { key: 'activeSteerYield',    label: 'activeSteerYield',     min: 0,    max: 1.0,  step: 0.05 },
  { key: 'maxSpeed',            label: 'maxSpeed',             min: 4,    max: 24,   step: 0.5 },
  { key: 'autoCruiseSpeed',     label: 'autoCruiseSpeed',      min: 4,    max: 20,   step: 0.5 },
  { key: 'fairyTriggerSec',     label: 'fairyTriggerSec (s)',  min: 0.4,  max: 3.0,  step: 0.1 },
  { key: 'fairyTriggerLat',     label: 'fairyTriggerLat (m)',  min: 4.5,  max: 7.5,  step: 0.25 },
  { key: 'redLightSec',         label: 'redLightSec (s)',      min: 2,    max: 25,   step: 1 },
  { key: 'duckWalkSpeed',       label: 'duckWalkSpeed (/s)',   min: 0.10, max: 0.60, step: 0.02 },
];
const DEFAULT_DEBUG_SNAPSHOT = {};
for (const sp of DEBUG_SPECS) DEFAULT_DEBUG_SNAPSHOT[sp.key] = sim.cfg[sp.key];
const debugInputs = new Map();

function buildDebugSliders() {
  if (!dbgSlidersHost) return;
  dbgSlidersHost.innerHTML = '';
  for (const sp of DEBUG_SPECS) {
    const row = document.createElement('div');
    row.className = 'dbg-row';
    const top = document.createElement('div');
    top.className = 'dbg-row-top';
    const lbl = document.createElement('span');
    lbl.textContent = sp.label;
    const valEl = document.createElement('span');
    const curVal = sim.cfg[sp.key];
    valEl.textContent = String(curVal);
    top.append(lbl, valEl);

    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = String(sp.min);
    inp.max = String(sp.max);
    inp.step = String(sp.step);
    inp.value = String(curVal);
    inp.addEventListener('input', () => {
      const v = Number(inp.value);
      sim.cfg[sp.key] = v;
      valEl.textContent = String(v);
    });
    debugInputs.set(sp.key, { inp, valEl });
    row.append(top, inp);
    dbgSlidersHost.appendChild(row);
  }
}
buildDebugSliders();

// === Engine Sound Tuner (debug panel) ===
const ENG_SPECS = [
  { key: 'engineGain',  label: 'Volume',         min: 0.2, max: 2.0,  step: 0.05, fmt: (v) => v.toFixed(2) },
  { key: 'highRateMin', label: 'Pitch Min',      min: 0.4, max: 1.0,  step: 0.01, fmt: (v) => v.toFixed(2) + 'x' },
  { key: 'highRateMax', label: 'Pitch Max',      min: 1.0, max: 2.4,  step: 0.01, fmt: (v) => v.toFixed(2) + 'x' },
  { key: 'shiftCutMs',  label: 'Shift Cut (ms)', min: 0,   max: 250,  step: 5,    fmt: (v) => String(Math.round(v)) },
  { key: 'popGain',     label: 'Shift Pop',      min: 0,   max: 0.6,  step: 0.01, fmt: (v) => v.toFixed(2) },
  { key: 'gearCount',   label: 'Gears (4/5/6/8)', min: 0,  max: 3,    step: 1,    fmt: (v) => String(v), gears: [4, 5, 6, 8] },
];
const engSlidersHost = document.getElementById('eng-sliders');
const engReadout = document.getElementById('eng-readout');
const engInputs = new Map();
function syncEngineTunerUI() {
  const t = audio.getEngineTuning();
  for (const sp of ENG_SPECS) {
    const ref = engInputs.get(sp.key);
    if (!ref) continue;
    const v = sp.gears ? sp.gears.indexOf(t[sp.key]) : t[sp.key];
    ref.inp.value = String(v);
    ref.valEl.textContent = sp.fmt(t[sp.key]);
  }
}
if (engSlidersHost) {
  for (const sp of ENG_SPECS) {
    const row = document.createElement('div');
    row.className = 'dbg-row';
    const top = document.createElement('div');
    top.className = 'dbg-row-top';
    const lbl = document.createElement('span');
    lbl.textContent = sp.label;
    const valEl = document.createElement('span');
    top.append(lbl, valEl);
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.id = 'eng-' + sp.key;
    inp.min = String(sp.min);
    inp.max = String(sp.max);
    inp.step = String(sp.step);
    inp.addEventListener('input', () => {
      const raw = Number(inp.value);
      const t = audio.setEngineTuning({ [sp.key]: sp.gears ? sp.gears[raw] : raw });
      valEl.textContent = sp.fmt(t[sp.key]);
    });
    engInputs.set(sp.key, { inp, valEl });
    row.append(top, inp);
    engSlidersHost.appendChild(row);
  }
  syncEngineTunerUI();
}
document.getElementById('btn-eng-launch')?.addEventListener('click', () => audio.triggerLaunchTest());
document.getElementById('btn-eng-reset')?.addEventListener('click', () => {
  audio.resetEngineTuning();
  syncEngineTunerUI();
});
function updateEngineReadout() {
  if (!engReadout) return;
  const e = audio.getEngineTelemetry();
  engReadout.textContent = 'Gear ' + e.gear + ' · ' + e.rpm + ' RPM · ' + e.highRate.toFixed(2) + 'x' + (e.launchTest ? ' · ▶ test' : '');
}

if (btnDebug && debugPanel) {
  btnDebug.addEventListener('click', () => debugPanel.classList.toggle('open'));
}
if (btnDebugClose && debugPanel) {
  btnDebugClose.addEventListener('click', () => debugPanel.classList.remove('open'));
}
if (btnReqTilt) {
  btnReqTilt.addEventListener('click', () => {
    tiltListening = false;
    earlyPermissionPromise = null;
    motionPermissionState = 'requesting...';
    if (dbgPerm) dbgPerm.textContent = motionPermissionState;
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      const reqs = [DeviceMotionEvent.requestPermission()];
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        reqs.push(DeviceOrientationEvent.requestPermission().catch(() => 'denied'));
      }
      earlyPermissionPromise = Promise.all(reqs).then(([mRes, oRes]) => {
        const res = (mRes === 'granted' || oRes === 'granted') ? 'granted' : (mRes || 'denied');
        motionPermissionState = res;
        btnReqTilt.textContent = res === 'granted' ? '✅ Tilt Sensor Active!' : '❌ Denied (reopen tab to retry)';
        return res;
      }).catch((err) => {
        motionPermissionState = 'err:' + (err && err.name ? err.name : 'denied');
        btnReqTilt.textContent = '❌ Motion blocked — check Safari settings';
        return 'denied';
      });
    } else {
      motionPermissionState = 'auto';
      btnReqTilt.textContent = '✅ Tilt Active (no prompt needed)';
    }
    enableLocalTilt();
  });
}
if (btnDbgReset) {
  btnDbgReset.addEventListener('click', () => {
    for (const sp of DEBUG_SPECS) {
      const def = DEFAULT_DEBUG_SNAPSHOT[sp.key];
      sim.cfg[sp.key] = def;
      const ref = debugInputs.get(sp.key);
      if (ref) { ref.inp.value = String(def); ref.valEl.textContent = String(def); }
    }
  });
}
if (btnDbgCopy) {
  btnDbgCopy.addEventListener('click', async () => {
    const out = {};
    for (const sp of DEBUG_SPECS) out[sp.key] = sim.cfg[sp.key];
    const txt = JSON.stringify(out, null, 2);
    try {
      await navigator.clipboard.writeText(txt);
      btnDbgCopy.textContent = '✅ Copied!';
      setTimeout(() => { btnDbgCopy.textContent = '📋 Copy JSON'; }, 1500);
    } catch {
      window.prompt('Copy your tuned constants JSON:', txt);
    }
  });
}

// Camera helper vectors
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();
const garageGlideFromPos = new THREE.Vector3();
const garageGlideFromLook = new THREE.Vector3();
const desiredCam = new THREE.Vector3();
const _tmpWheelPos = new THREE.Vector3();
const _tmpBayPos = new THREE.Vector3();
const desiredLook = new THREE.Vector3();
const worldCockpitPos = new THREE.Vector3();
const worldForward = new THREE.Vector3();
let lastTime = performance.now();
let lastBlinkState = false;
let lastWsPush = 0;

if (demoMode) {
  for (let i = 0; i < 140; i++) {
    stepSim(sim, track, { throttle: 1, steer: 0, brake: 0 }, 1 / 60);
  }
}

function updateInput() {
  let kSteer = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) kSteer -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) kSteer += 1;
  let kThrottle = (keys.has('ArrowUp') || keys.has('KeyW')) ? 1 : 0;
  let kBrake = (keys.has('ArrowDown') || keys.has('KeyS')) ? 1 : 0;

  if (garageOpen || charSelectActive) {
    input.steer = 0;
    input.throttle = 0;
    input.brake = 1;
    return;
  }

  if (remoteInput.connected) {
    input.steer = remoteInput.steer;
    input.throttle = remoteInput.throttle;
    input.brake = remoteInput.brake;
  } else {
    const btnSteer = touchSteerR - touchSteerL;
    input.steer = kSteer !== 0 ? kSteer : (btnSteer !== 0 ? btnSteer : (Math.abs(dragSteer) > 0.04 ? dragSteer : (localTiltSteer ?? 0)));
    input.throttle = (touchBrake || kBrake) ? 0 : Math.max(kThrottle, touchGas, demoMode ? 1 : 0);
    input.brake = Math.max(kBrake, touchBrake);
  }
}

// Load 3D Toy Air Pump (prop_air_pump.glb) mounted beside front-right wheel on Checkup -> 2. Air
const airPumpRig = { root: new THREE.Group(), handle: null, needle: null };
airPumpRig.root.name = 'toy_air_pump';
airPumpRig.root.visible = false;
airPumpRig.root.position.set(0.845, 0, -0.95);
playerRig.root.add(airPumpRig.root);
new GLTFLoader().load(new URL('../art/props/prop_air_pump.glb', import.meta.url).href, (gltf) => {
  const m = gltf.scene;
  m.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  airPumpRig.root.add(m);
  airPumpRig.handle = m.getObjectByName('pump_handle') || null;
  airPumpRig.needle = m.getObjectByName('pump_needle') || null;
}, undefined, (err) => console.warn('[AirPump] GLB load failed:', err));

// Load 3D Sparkle Fairy Elf (helper_fairy.glb) for gentle off-road rescues
const fairyRig = { root: new THREE.Group(), wingL: null, wingR: null, wandStar: null, halo: null, visAlpha: 0 };
fairyRig.root.visible = false;
scene.add(fairyRig.root);
new GLTFLoader().load(artUrl('characters/helper_fairy.glb'), (gltf) => {
  const m = gltf.scene;
  m.scale.setScalar(1.35);
  fairyRig.root.add(m);
  fairyRig.wingL = m.getObjectByName('wing_l') || null;
  fairyRig.wingR = m.getObjectByName('wing_r') || null;
  fairyRig.wandStar = m.getObjectByName('wand_star') || null;
  fairyRig.halo = m.getObjectByName('sparkle_halo') || null;
}, undefined, () => {});

const fairySparkles = [];
const sparkleGeo = new THREE.OctahedronGeometry(0.14, 0);
const sparkleMat = new THREE.MeshStandardMaterial({ color: 0xFFE066, emissive: 0xFFD93D, emissiveIntensity: 2.2, roughness: 0.2, transparent: true, opacity: 0.95 });
let fairySparkleAccum = 0;
function spawnFairySparkle(pos) {
  const s = new THREE.Mesh(sparkleGeo, sparkleMat.clone());
  s.position.set(pos.x + (Math.random() - 0.5) * 0.7, pos.y + (Math.random() - 0.5) * 0.5, pos.z + (Math.random() - 0.5) * 0.7);
  scene.add(s);
  fairySparkles.push({ mesh: s, vy: 0.4 + Math.random() * 0.6, life: 0.65, maxLife: 0.65 });
}

// v59: Garage station lighting (tyre change + repair box)
const garageStationPad = new THREE.Mesh(
  new THREE.CircleGeometry(4.6, 48),
  new THREE.MeshBasicMaterial({ color: 0xF8EBCF })
);
garageStationPad.rotation.x = -Math.PI / 2;
garageStationPad.receiveShadow = true;
garageStationPad.visible = false;
scene.add(garageStationPad);
const garageFillLight = new THREE.PointLight(0xFFF6E0, 0, 16, 1.2);
scene.add(garageFillLight);
const garageBayLight = new THREE.PointLight(0xFFFFFF, 0, 5, 1.4);
scene.add(garageBayLight);

// Lightweight 3D cartoon exhaust puffs when pressing Gas or revving in Garage
const exhaustPuffs = [];
const puffGeo = new THREE.SphereGeometry(0.18, 8, 8);
const puffMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 1, transparent: true, opacity: 0.78 });
// Dedicated 3D FX particles for Turbo Boost, Mud Splash, and Rainbow Jump!
const roadFxParticles = [];
const fxOrbGeo = new THREE.SphereGeometry(0.17, 7, 7);
const FX_RAINBOW_HEX = [0xFF4757, 0xFFA502, 0xFFD93D, 0x2ED573, 0x1E90FF, 0x9B59B6];
function spawnRoadFxBurst(kind, count = 16) {
  const fx = -Math.sin(sim.player.heading);
  const fz = -Math.cos(sim.player.heading);
  const rx = Math.cos(sim.player.heading);
  const rz = -Math.sin(sim.player.heading);
  for (let i = 0; i < count; i++) {
    let hex = 0x4CC9F0;
    let sc = 1.0;
    let vx = 0, vy = 1.5, vz = 0;
    let grav = 9.0;
    let life = 0.55;
    let ox = sim.player.x, oy = (sim.player.jumpY || 0) + 0.35, oz = sim.player.z;

    if (kind === 'turbo') {
      hex = i % 2 === 0 ? 0x00F5FF : 0xFFD93D;
      sc = 0.85 + Math.random() * 0.85;
      const side = (Math.random() - 0.5) * 1.1;
      ox = sim.player.x - fx * 1.9 + rx * side;
      oz = sim.player.z - fz * 1.9 + rz * side;
      oy = (sim.player.jumpY || 0) + 0.28 + Math.random() * 0.35;
      vx = -fx * (5 + Math.random() * 6) + rx * side * 2.2;
      vz = -fz * (5 + Math.random() * 6) + rz * side * 2.2;
      vy = 0.6 + Math.random() * 1.4;
      grav = 1.5;
      life = 0.38 + Math.random() * 0.22;
    } else if (kind === 'mud') {
      hex = i % 3 === 0 ? 0x6D4C2F : (i % 3 === 1 ? 0x8D5B32 : 0x4E342E);
      sc = 0.7 + Math.random() * 1.0;
      const side = (i % 2 === 0 ? 1 : -1) * (0.75 + Math.random() * 0.45);
      const back = (Math.random() - 0.5) * 1.8;
      ox = sim.player.x + rx * side + fx * back;
      oz = sim.player.z + rz * side + fz * back;
      oy = 0.22 + Math.random() * 0.25;
      vx = rx * side * (2.6 + Math.random() * 2.8) - fx * (1.2 + Math.random() * 2.2);
      vz = rz * side * (2.6 + Math.random() * 2.8) - fz * (1.2 + Math.random() * 2.2);
      vy = 3.2 + Math.random() * 3.4;
      grav = 13.5;
      life = 0.55 + Math.random() * 0.3;
    } else if (kind === 'rainbow') {
      hex = FX_RAINBOW_HEX[i % FX_RAINBOW_HEX.length];
      sc = 0.95 + Math.random() * 0.8;
      const spread = (Math.random() - 0.5) * 1.6;
      ox = sim.player.x - fx * 1.6 + rx * spread;
      oz = sim.player.z - fz * 1.6 + rz * spread;
      oy = (sim.player.jumpY || 0) + 0.3 + Math.random() * 0.5;
      vx = -fx * (1.5 + Math.random() * 3.0) + rx * spread * 1.8;
      vz = -fz * (1.5 + Math.random() * 3.0) + rz * spread * 1.8;
      vy = 1.6 + Math.random() * 2.6;
      grav = 4.2;
      life = 0.65 + Math.random() * 0.35;
    }

    const mat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.95 });
    const mesh = new THREE.Mesh(fxOrbGeo, mat);
    mesh.position.set(ox, oy, oz);
    mesh.scale.setScalar(sc);
    scene.add(mesh);
    roadFxParticles.push({ mesh, vx, vy, vz, grav, life, maxLife: life, baseScale: sc });
  }
}
let roadTrailAccum = 0;

function spawnExhaustPuff(count = 1) {
  const fx = -Math.sin(sim.player.heading);
  const fz = -Math.cos(sim.player.heading);
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(puffGeo, puffMat.clone());
    m.position.set(
      sim.player.x - fx * 1.85 + (Math.random() - 0.5) * 0.3,
      0.34 + Math.random() * 0.14,
      sim.player.z - fz * 1.85 + (Math.random() - 0.5) * 0.3
    );
    scene.add(m);
    exhaustPuffs.push({ mesh: m, vy: 0.7 + Math.random() * 0.5, life: 0.55, maxLife: 0.55 });
  }
}
let gasPuffAccum = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  updateInput();
  stepSim(sim, track, input, dt);
  audio.updateDriving(sim.player.speed, sim.player.offroad, input.throttle, input.brake, sim.player.steer, sim.player.jumpY, garageOpen || charSelectActive);

  if (debugPanel && debugPanel.classList.contains('open')) {
    if (dbgRawDeg) dbgRawDeg.textContent = latestRawTiltDeg.toFixed(1) + '°';
    if (dbgSteer) dbgSteer.textContent = (input.steer || 0).toFixed(2);
    if (dbgSpeed) dbgSpeed.textContent = (sim.player.speed || 0).toFixed(1);
    if (dbgPerm) dbgPerm.textContent = motionPermissionState;
    updateEngineReadout();
  }

  const stepEvents = (sim.events && sim.events.length) ? sim.events : (sim.lastEvent ? [sim.lastEvent] : []);
  for (const ev of stepEvents) {
    if (ev.type === 'star_collected') {
      starCountEl.textContent = `${ev.count} / 10`;
      audio.playStarChime(ev.count); recordSkill(`Counting 1-${Math.max(ev.count, 1)}`);
      if (mountedDriver) mountedDriver.cheerTimer = 1.4;
    } else if (ev.type === 'fairy_rescue_start') {
      audio.playFairyChime();
      if (mountedDriver) mountedDriver.cheerTimer = 1.4;
    } else if (ev.type === 'lap_complete') {
      audio.playLapChime();
      showRoadEvent(`🏁 Lap ${ev.laps} Complete! +3 ⭐`, 'green');
      if (mountedDriver) mountedDriver.cheerTimer = 1.6;
    } else if (ev.type === 'ducks_crossing') {
      showRoadEvent('🦆 Ducklings Crossing — Wait!');
      audio.playPop?.();
    } else if (ev.type === 'ducks_honk_boost') {
      showRoadEvent('🦆 Quack! Happy Ducklings!');
      carBounceVel = Math.max(carBounceVel, 2.2);
    } else if (ev.type === 'ducks_cleared') {
      starCountEl.textContent = `${ev.count} / 10`;
      audio.playStarChime(ev.count);
      showRoadEvent('🦆 Thanks for Waiting! +1 ⭐', 'green');
      if (mountedDriver) mountedDriver.cheerTimer = 1.5;
      recordSkill('Kindness & Waiting');
    } else if (ev.type === 'traffic_red') {
      showRoadEvent('🔴 Red Light — Stop!', 'red');
      audio.playPop?.();
    } else if (ev.type === 'traffic_green') {
      if (redCdLastSpoken !== null) kidSay('GO!');
      redCdLastSpoken = null;
      starCountEl.textContent = `${ev.count} / 10`;
      audio.playStarChime(ev.count);
      showRoadEvent('🟢 Green Light — GO! +1 ⭐', 'green');
      carBounceVel = Math.max(carBounceVel, 2.6);
      if (mountedDriver) mountedDriver.cheerTimer = 1.5;
      recordSkill('Red Light / Green Light');
    } else if (ev.type === 'boost_pad') {
      showRoadEvent('⚡ TURBO BOOST!', 'green');
      audio.playTurboBoost?.();
      carBounceVel = Math.max(carBounceVel, 2.4);
      spawnRoadFxBurst('turbo', 22);
      if (mountedDriver) mountedDriver.cheerTimer = 1.5;
    } else if (ev.type === 'mud_puddle') {
      showRoadEvent(ev.wheelSize === 'big' ? '💦 Monster Splash! Plowed Right Through!' : '💦 Muddy Splash! Wash in Garage!');
      audio.playMudSplash?.();
      carBounceVel = Math.max(carBounceVel, 2.0);
      spawnRoadFxBurst('mud', 26);
    } else if (ev.type === 'ramp_jump') {
      showRoadEvent('🌈 WOOHOO! Rainbow Jump!', 'green');
      audio.playRainbowJump?.();
      spawnRoadFxBurst('rainbow', 26);
      if (mountedDriver) mountedDriver.cheerTimer = 1.8;
    } else if (ev.type === 'balloon_pop') {
      starCountEl.textContent = `${ev.count} / 10`;
      audio.playPop?.();
      audio.playStarChime?.(ev.count);
      showRoadEvent('🎈 POP! +1 ⭐', 'green');
      if (mountedDriver) mountedDriver.cheerTimer = 1.3;
    }
  }

  // Sync Player Car
  playerRig.root.position.set(sim.player.x, sim.player.jumpY || 0, sim.player.z);
  playerRig.root.rotation.order = 'YXZ';
  playerRig.root.rotation.y = sim.player.heading;
  playerRig.root.rotation.x = sim.player.rampPitch || 0;
  updateHornFx(dt);
  carBounceY += carBounceVel * dt * 8;
  carBounceVel -= carBounceY * dt * 28;
  carBounceVel *= Math.exp(-7 * dt);
  if (Math.abs(carBounceY) < 0.002 && Math.abs(carBounceVel) < 0.002) { carBounceY = 0; carBounceVel = 0; }

  wheelSquash += wheelSquashVel * dt * 9;
  wheelSquashVel -= wheelSquash * dt * 42;
  wheelSquashVel *= Math.exp(-8 * dt);
  if (Math.abs(wheelSquash) < 0.002 && Math.abs(wheelSquashVel) < 0.002) { wheelSquash = 0; wheelSquashVel = 0; }

  if (partDrop > 0.002) {
    partDrop *= Math.exp(-12 * dt);
    if (partDrop < 0.002) partDrop = 0;
  }
  garagePaint.update(dt);
  wave2.update(dt, sim.time);
  weatherFx.update(dt);
  // v68: while 4. Fix has the hood open, hide night light cones so they never cover the engine sockets.
  // v70: every Checkup station hides stickers (stamp decals + the hood shape decal) and snow chains.
  // Style and driving show them again exactly as equipped.
  {
    const fixBayOpen = garageOpen && activeGarageTab === 'fix' && !garageU2.fixDone();
    const checkupHide = garageOpen && activeGarageMode === 'checkup';
    if (wave2.stickers && wave2.stickers.group) wave2.stickers.group.visible = !checkupHide;
    if (playerRig.hoodDecal) playerRig.hoodDecal.visible = !checkupHide;
    weatherFx.setBeamsSuppressed(fixBayOpen);
    weatherFx.setChainsSuppressed(checkupHide);
  }
  wave3.update(dt, sim.time);
  if (!isSpinningCar && Math.abs(garageOrbitVel) > 0.0005) {
    garageOrbitOffset += garageOrbitVel;
    garageOrbitVel *= Math.exp(-6 * dt);
  }

  if (!garageOpen && input.throttle > 0.1) {
    gasPuffAccum += dt;
    if (gasPuffAccum > 0.14) { gasPuffAccum = 0; spawnExhaustPuff(1); }
  }
  for (let i = exhaustPuffs.length - 1; i >= 0; i--) {
    const pf = exhaustPuffs[i];
    pf.life -= dt;
    if (pf.life <= 0) {
      scene.remove(pf.mesh);
      pf.mesh.material.dispose();
      exhaustPuffs.splice(i, 1);
    } else {
      const k = 1 - pf.life / pf.maxLife;
      pf.mesh.position.y += pf.vy * dt;
      pf.mesh.scale.setScalar(1 + k * 1.9);
      pf.mesh.material.opacity = (1 - k) * 0.72;
    }
  }

  if (fxCtx && fxCanvas && (fxParticles.length > 0 || fxDirty)) {
    fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    fxDirty = false;
    if (fxParticles.length > 0) {
      fxDirty = true;
      for (let i = fxParticles.length - 1; i >= 0; i--) {
        const pt = fxParticles[i];
        pt.life -= dt;
        if (pt.life <= 0) { fxParticles.splice(i, 1); continue; }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 260 * dt;
        fxCtx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        fxCtx.fillStyle = pt.color;
        fxCtx.beginPath();
        fxCtx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        fxCtx.fill();
      }
      fxCtx.globalAlpha = 1;
    }
  }

  playerRig.hideHoodMud = Boolean(garageOpen && activeGarageTab === 'air');
  setCarDirt(playerRig, sim.player.dirt, currentTheme);
  applyAngleWashDirt();
  btnGarage.classList.toggle('muddy-cue', !garageOpen && sim.player.dirt >= 0.45);

  // Sync 3D Toy Air Pump visibility, wheel anchor, T-handle plunge, and live pressure dial
  if (airPumpRig.root.parent !== playerRig.root) {
    playerRig.root.add(airPumpRig.root);
  }
  const showAirPump = Boolean(garageOpen && activeGarageTab === 'air');
  airPumpRig.root.visible = showAirPump;
  if (showAirPump) {
    const tw = playerRig.wheels && playerRig.wheels[TYRE_ORDER[tyreIdx]];
    const wx = tw ? tw.position.x : 0.845;
    const wz = tw ? tw.position.z : -0.95;
    airPumpRig.root.position.set(wx, 0, wz);
    airPumpRig.root.rotation.y = wx < 0 ? Math.PI : 0;
    pumpStrokeT = Math.max(0, pumpStrokeT - dt);
    if (airPumpRig.handle) {
      const targetHandleY = pumpStrokeT > 0 ? 0.39 : 0.59;
      airPumpRig.handle.position.y += (targetHandleY - airPumpRig.handle.position.y) * Math.min(1, dt * 18);
    }
    if (airPumpRig.needle) {
      airPumpRig.needle.rotation.x = 1.7 - Math.max(0, Math.min(1, tireAirPct)) * 3.3;
    }
  }
  if (garageOpen && activeGarageTab === 'air') updateTyrePumpSequence();
  if (garageOpen && activeGarageTab === 'wash') updateWashAdvance();
  applyTyreAirVisuals(dt);
  if (washSpinT >= 0) {
    washSpinT += dt;
    if (washSpinT >= WASH_SPIN_DUR) washSpinT = -1;
    else if (Math.random() < dt * 14) {
      spawnBubbles(window.innerWidth * (0.3 + Math.random() * 0.4), window.innerHeight * (0.25 + Math.random() * 0.3), 3);
    }
  }
  updateRedLightCountdown();

  // v59: soft local fill light + bright pad under the Tyre Change hub / open hood
  const stationLit = Boolean(garageOpen && (activeGarageTab === 'tire' || activeGarageTab === 'fix'));
  garageStationPad.visible = stationLit;
  garageFillLight.intensity = stationLit ? 2.6 : 0;
  garageBayLight.intensity = stationLit && activeGarageTab === 'fix' ? 2.2 : 0;
  if (stationLit) {
    garageStationPad.position.set(sim.player.x, 0.056, sim.player.z); // v65: just above the Garage turntable top (0.052)
    garageFillLight.position.set(sim.player.x, 3.2, sim.player.z - 2.2);
    const bay = playerRig.engineBayAnchor;
    if (bay) { bay.getWorldPosition(garageBayLight.position); garageBayLight.position.y += 1.1; }
    else garageBayLight.position.set(sim.player.x, 2.2, sim.player.z - 1.2);
  }

  const hoodShouldOpen = garageOpen && activeGarageTab === 'fix' && !garageU2.fixDone();
  updateCarHoodAndEngine(playerRig, {
    hoodOpenTarget: hoodShouldOpen ? 1.15 : 0,
    brokenPart: null,
    removedPart: false,
    time: sim.time,
    dt,
  });
  const tireStationActive = Boolean(garageOpen && activeGarageTab === 'tire');
  garageU2.update(dt, sim.time, { tireActive: tireStationActive, fixActive: garageOpen && activeGarageTab === 'fix' });
  if (tireStationActive && garageU2.tire.ready) {
    garageU2.tire.root.position.set(sim.player.x, 0, sim.player.z);
    garageU2.tire.root.rotation.y = sim.player.heading + Math.PI; // hub face (+Z) toward the front-side camera
  }
  playerRig.root.visible = !tireStationActive;


  updateCarRig(playerRig, {
    wheelSpin: sim.player.wheelSpin,
    steer: sim.player.steer,
    turnSignal: Math.abs(sim.player.steer) > 0.35 ? (sim.player.steer < 0 ? 'left' : 'right') : 'none',
    blinkOn: sim.guide.blinkOn,
    dashTurnSignal: sim.guideEnabled ? sim.guide.turnSignal : 'none',
    dashBlinkOn: sim.guide.blinkOn,
    time: sim.time,
    throttle: garageOpen ? 0 : input.throttle,
    brake: garageOpen ? 0 : input.brake,
    bounce: carBounceY,
    wheelSquash,
    partDrop,
  });

  // Sync Guide Car
  guideRig.root.position.set(sim.guide.x, 0, sim.guide.z);
  guideRig.root.rotation.y = sim.guide.heading;
  updateCarRig(guideRig, {
    wheelSpin: sim.guide.wheelSpin,
    steer: sim.guide.turnSignal === 'left' ? -0.45 : sim.guide.turnSignal === 'right' ? 0.45 : 0,
    turnSignal: sim.guide.turnSignal,
    blinkOn: sim.guide.blinkOn,
    time: sim.time,
  });

  updateMountedCharacter(mountedDriver, { steer: sim.player.steer, speed: sim.player.speed, time: sim.time, dt });
  updateMountedCharacter(mountedTopper, { steer: sim.player.steer, speed: sim.player.speed, time: sim.time, dt });
  world.updateStars(sim.roadStars, sim.time);
  world.updateEncounters?.(sim.roadEncounters, sim.time);
  world.updateCountryside?.(sim.time, camera);
  world.updateBeach?.(sim.time, camera);
  world.updateCity?.(sim.time, camera);
  world.updateDino?.(sim.time, camera);

  // Animate 3D Sparkle Fairy Elf swooping beside the car during off-road rescue
  const fairyActive = Boolean(sim.player.fairy && sim.player.fairy.active && !garageOpen);
  fairyRig.visAlpha += ((fairyActive ? 1 : 0) - fairyRig.visAlpha) * Math.min(1, dt * 6);
  if (fairyRig.visAlpha > 0.02) {
    fairyRig.root.visible = true;
    const fx = -Math.sin(sim.player.heading);
    const fz = -Math.cos(sim.player.heading);
    const side = sim.player.lateral >= 0 ? -1 : 1;
    const rx = Math.cos(sim.player.heading) * side;
    const rz = -Math.sin(sim.player.heading) * side;
    const swoopY = 2.0 + (1 - fairyRig.visAlpha) * 2.8 + Math.sin(sim.time * 6) * 0.18;
    fairyRig.root.position.set(
      sim.player.x + rx * 1.9 + fx * 0.9,
      swoopY,
      sim.player.z + rz * 1.9 + fz * 0.9
    );
    fairyRig.root.rotation.y = sim.player.heading + (side > 0 ? -0.45 : 0.45);
    const flap = Math.sin(sim.time * 24) * 0.45;
    if (fairyRig.wingL) fairyRig.wingL.rotation.y = flap;
    if (fairyRig.wingR) fairyRig.wingR.rotation.y = -flap;
    if (fairyRig.wandStar) fairyRig.wandStar.rotation.z = Math.sin(sim.time * 8) * 0.35;
    if (fairyRig.halo) fairyRig.halo.rotation.y = sim.time * 2.4;
    fairySparkleAccum += dt;
    if (fairySparkleAccum > 0.07) {
      fairySparkleAccum = 0;
      spawnFairySparkle(fairyRig.root.position);
    }
  } else {
    fairyRig.root.visible = false;
  }
  for (let i = fairySparkles.length - 1; i >= 0; i--) {
    const sp = fairySparkles[i];
    sp.life -= dt;
    if (sp.life <= 0) {
      scene.remove(sp.mesh);
      sp.mesh.material.dispose();
      fairySparkles.splice(i, 1);
    } else {
      const k = 1 - sp.life / sp.maxLife;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.rotation.y += 5 * dt;
      sp.mesh.scale.setScalar(1 - k * 0.7);
      sp.mesh.material.opacity = (1 - k) * 0.95;
    }
  }

  // Spoken Left/Right spatial cues + Blinker tick
  if (sim.guideEnabled && sim.guide.turnSignal !== 'none' && !garageOpen) {
    if (sim.guide.blinkOn && !lastBlinkState) audio.playBlinkerTick(true);
    if (sim.guide.turnSignal !== lastSpokenTurn && sim.time - lastTurnSpokenAt > 4.0) {
      audio.speak(sim.guide.turnSignal === 'left' ? 'Turn left!' : 'Turn right!'); recordSkill('Left / Right Directions');
      lastSpokenTurn = sim.guide.turnSignal;
      lastTurnSpokenAt = sim.time;
    }
    turnBanner.style.display = (roadEventPill && roadEventPill.classList.contains('show')) ? 'none' : 'flex';
    turnBannerImg.src = sim.guide.turnSignal === 'left'
      ? artUrl('textures/turn_arrow_left.png')
      : artUrl('textures/turn_arrow_right.png');
  } else {
    turnBanner.style.display = 'none';
    if (sim.guide.turnSignal === 'none') lastSpokenTurn = 'none';
  }
  lastBlinkState = sim.guide.blinkOn;

  // Continuous Turbo Boost & Rainbow Jump trails + 3D road FX particle physics
  roadTrailAccum += dt;
  if (roadTrailAccum > 0.04) {
    roadTrailAccum = 0;
    if ((sim.player.boostTimer || 0) > 0 && !garageOpen && !charSelectActive) spawnRoadFxBurst('turbo', 3);
    if ((sim.player.jumpY || 0) > 0.18 && !garageOpen && !charSelectActive) spawnRoadFxBurst('rainbow', 3);
  }
  for (let i = roadFxParticles.length - 1; i >= 0; i--) {
    const p = roadFxParticles[i];
    p.life -= dt;
    if (p.life <= 0) {
      scene.remove(p.mesh);
      p.mesh.material.dispose();
      roadFxParticles.splice(i, 1);
    } else {
      p.vy -= p.grav * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      const t = p.life / p.maxLife;
      p.mesh.material.opacity = t * 0.95;
      p.mesh.scale.setScalar(p.baseScale * (0.4 + t * 0.75));
    }
  }
  // Subtle dynamic FOV speed-rush kick during Turbo Boost
  const targetFov = (!garageOpen && !charSelectActive && (sim.player.boostTimer || 0) > 0) ? 68 : 58;
  if (Math.abs(camera.fov - targetFov) > 0.08) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 7);
    camera.updateProjectionMatrix();
  }

  // Drift fluffy clouds gently
  world.clouds.rotation.y = sim.time * 0.008;

  // Camera modes: Garage Hero Orbit, 1st-Person Cockpit, or 3rd-Person Chase
  const fx = -Math.sin(sim.player.heading);
  const fz = -Math.cos(sim.player.heading);

  playerRig.root.visible = !charSelectActive && !(garageOpen && activeGarageTab === "tire");
  guideRig.root.visible = !garageOpen && !charSelectActive && !(garageOpen && activeGarageTab === 'tire');
  if (charSelectActive) {
    // Animate live 3D hero on turntable podium (idle breathing, sway, spin-in, joyful jump!)
    const t = sim.time;
    const fx0 = -Math.sin(sim.player.heading);
    const fz0 = -Math.cos(sim.player.heading);
    heroStage.position.set(sim.player.x + fx0 * 10.5, 0, sim.player.z + fz0 * 10.5);
    podiumRing.rotation.z = t * 0.9;
    if (heroAnim.spin > 0.01) heroAnim.spin *= Math.exp(-7.5 * dt); else heroAnim.spin = 0;
    if (heroAnim.jump > 0.01) heroAnim.jump = Math.max(0, heroAnim.jump - dt * 1.9);
    heroAnim.scalePop += (1 - heroAnim.scalePop) * Math.min(1, dt * 10);

    const jumpArc = Math.sin(heroAnim.jump * Math.PI) * 0.65;
    const idleBob = Math.abs(Math.sin(t * 3.4)) * 0.07;
    heroAnchor.position.y = 0.04 + idleBob + jumpArc;
    heroAnchor.rotation.y = sim.player.heading + Math.sin(t * 1.15) * 0.34 + heroAnim.spin;
    const breath = 1 + Math.sin(t * 3.4) * 0.03;
    heroAnchor.scale.set(heroAnim.scalePop / breath, heroAnim.scalePop * breath, heroAnim.scalePop / breath);
    animateHeroJoints(heroAnim.model, t, heroAnim.jump);

    // Frame hero prominently on the right side clear of the left roster panel!
    const w = window.innerWidth;
    const h = window.innerHeight;
    const leftShift = w <= 680 ? -w * 0.14 : -w * 0.16;
    const topShift = w <= 680 ? h * 0.03 : 0;
    camera.setViewOffset(w, h, leftShift, topShift, w, h);

    const dist = w <= 680 ? 5.8 : 4.5;
    desiredCam.set(
      heroStage.position.x + fx0 * dist,
      1.75,
      heroStage.position.z + fz0 * dist
    );
    desiredLook.set(heroStage.position.x, 1.25, heroStage.position.z);
    if (sim.time < 0.05 || camPos.lengthSq() < 0.1) {
      camPos.copy(desiredCam);
      camLook.copy(desiredLook);
    } else {
      camPos.lerp(desiredCam, Math.min(1, dt * 7));
      camLook.lerp(desiredLook, Math.min(1, dt * 9));
    }
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  } else if (garageOpen) {
    // Smooth 3D task-focused Garage cameras (~0.55s ease, zero hard cuts)
    const w = window.innerWidth;
    const h = window.innerHeight;
    const rect = garageDrawer.getBoundingClientRect();
    const coveredH = Math.max(0, h - rect.top);
    const isLandMobile = h <= 460;
    // v69: landscape 4. Fix sits lower in frame so the open engine bay clears the top step pills
    const fixLandShift = isLandMobile && activeGarageTab === 'fix' && !garageU2.fixDone() ? 0.30 : 0;
    camera.setViewOffset(w, h, 0, coveredH * ((isLandMobile ? 0.46 : 0.44) - fixLandShift), w, h);
    playerRig.root.updateMatrixWorld(true);
    // v70: 1.2s glide into the fuel-door close-up, and back out after the door shuts
    {
      const onFuel = activeGarageTab === 'fuel';
      const pulled = !!(wave2.fuel && wave2.fuel.pullBack);
      if (onFuel && !fuelCamSeen) beginGarageGlide();
      if (onFuel && pulled && !fuelPullSeen) { beginGarageGlide(); fuelPullArc = true; }
      fuelCamSeen = onFuel;
      fuelPullSeen = onFuel && pulled;
      if (!onFuel || !pulled) fuelPullArc = false;
    }
    const rx = Math.cos(sim.player.heading);
    const rz = -Math.sin(sim.player.heading);

    if (wave3.crateActive()) {
      // v64: frame the 3D Mystery Crate on the road pad in front of the car
      wave3.crateCamera(desiredCam, desiredLook, { w, h, isLandMobile });
    } else if (activeGarageTab === 'air' && !airAllDone) {
      const tw = playerRig.wheels && playerRig.wheels[TYRE_ORDER[tyreIdx]];
      const wx = tw ? tw.position.x : 0.845;
      const wz = tw ? tw.position.z : -0.95;
      const wp = _tmpWheelPos.set(wx, 0.36, wz);
      playerRig.root.localToWorld(wp);
      const dist = isLandMobile ? 2.35 : (w <= 680 ? 6.2 : 2.75);
      const sideSign = wx < 0 ? -1 : 1;
      const endSign = wz < 0 ? -1 : 1;
      desiredCam.set(wp.x + rx * sideSign * dist + fx * endSign * 0.85, wp.y + 0.56, wp.z + rz * sideSign * dist + fz * endSign * 0.85);
      // v59: look dead-center on the active tyre
      desiredLook.set(wp.x, wp.y + 0.04, wp.z);
    } else if (activeGarageTab === 'wash' && !washAllDone) {
      // 4-angle wash: Front -> Left -> Back -> Right, smooth orbit to the active side
      const leftOff = leftSideSign() < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      const sideOff = [0, leftOff, Math.PI, -leftOff][washCamSide];
      const orbit = sim.player.heading + sideOff;
      // v59: portrait pulled back ~13% so the car edges never clip
      const portraitWash = w <= 680 && !isLandMobile;
      const camDist = portraitWash ? 7.5 : (w <= 680 ? 6.6 : (isLandMobile ? 6.2 : 5.4));
      const camY = isLandMobile ? 2.05 : 2.2;
      desiredCam.set(
        sim.player.x - Math.sin(orbit) * camDist,
        camY,
        sim.player.z - Math.cos(orbit) * camDist
      );
      desiredLook.set(sim.player.x, 0.8, sim.player.z);
    } else if (activeGarageTab === 'wash' && washAllDone) {
      // Celebratory 360 sparkle refresh turntable spin, then settle on the hero 3/4 view
      const t = washSpinT >= 0 ? Math.min(1, washSpinT / WASH_SPIN_DUR) : 1;
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const orbit = sim.player.heading - 0.68 + ease * Math.PI * 2;
      const camDist = w <= 680 ? 7.4 : (isLandMobile ? 7.0 : 5.8);
      desiredCam.set(sim.player.x - Math.sin(orbit) * camDist, isLandMobile ? 2.25 : 2.35, sim.player.z - Math.cos(orbit) * camDist);
      desiredLook.set(sim.player.x, 0.88, sim.player.z);
    } else if (activeGarageTab === 'tire') {
      const st = garageU2.tire.root;
      const portrait = w <= 680 && !isLandMobile;
      const dist = isLandMobile ? 5.0 : (portrait ? 6.4 : 5.4);
      const faceYaw = sim.player.heading + Math.PI;
      const vx = Math.sin(faceYaw), vz = Math.cos(faceYaw);
      desiredCam.set(st.position.x + vx * dist + Math.cos(faceYaw) * 0.3, 1.75, st.position.z + vz * dist - Math.sin(faceYaw) * 0.3);
      desiredLook.set(st.position.x, isLandMobile ? 1.05 : 0.95, st.position.z + 0.45);
    } else if (activeGarageTab === 'fix' && !garageU2.fixDone()) {
      const bp = _tmpBayPos;
      if (playerRig.engineBayAnchor) {
        playerRig.engineBayAnchor.getWorldPosition(bp);
      } else {
        bp.set(sim.player.x + fx * 1.06, 0.90, sim.player.z + fz * 1.06);
      }
      // v57: tight close-up on the open hood, with the Repair Box in front of the bumper
      const liftY = isLandMobile ? 1.55 : (w <= 680 ? 2.6 : 2.05);
      const fwdOff = isLandMobile ? 2.3 : (w <= 680 ? 2.5 : 1.9);
      desiredCam.set(bp.x + fx * fwdOff, bp.y + liftY, bp.z + fz * fwdOff);
      desiredLook.set(bp.x + fx * 0.55, bp.y - 0.22, bp.z + fz * 0.55);
    } else if (activeGarageTab === 'wheels') {
      const orbit = sim.player.heading - Math.PI * 0.5 + garageOrbitOffset;
      const camDist = isLandMobile ? 5.2 : 5.6;
      desiredCam.set(sim.player.x - Math.sin(orbit) * camDist, 1.25, sim.player.z - Math.cos(orbit) * camDist);
      desiredLook.set(sim.player.x, 0.65, sim.player.z);
    } else if (activeGarageTab === 'driver') {
      const orbit = sim.player.heading - 0.55 + garageOrbitOffset;
      const camDist = isLandMobile ? 4.3 : 4.8;
      desiredCam.set(sim.player.x - Math.sin(orbit) * camDist, 2.05, sim.player.z - Math.cos(orbit) * camDist);
      desiredLook.set(sim.player.x, 1.18, sim.player.z);
    } else if (activeGarageTab === 'fuel' && !(wave2.fuel && wave2.fuel.pullBack)) {
      wave2.fuelCamera(desiredCam, desiredLook, { w, h, isLandMobile });
    } else if (activeGarageTab === 'cargo') {
      wave3.cargoCamera(desiredCam, desiredLook, { w, h, isLandMobile });
    } else if (activeGarageTab === 'stickers') {
      // v61 Sticker Stamp: same comfortable front 3/4 hero view as Paint
      const orbit = sim.player.heading + PAINT_HERO_ANGLE + garageOrbitOffset + paintSpin.target;
      const camDist = isLandMobile ? 7.0 * 0.75 : (w <= 680 ? 8.4 : 5.8);
      desiredCam.set(sim.player.x - Math.sin(orbit) * camDist, isLandMobile ? 2.05 : 2.35, sim.player.z - Math.cos(orbit) * camDist);
      desiredLook.set(sim.player.x, 0.88, sim.player.z);
    } else if (activeGarageTab === 'weather') {
      // v62 Weather & Gear Prep: front 3/4 hero angle (wipers, rally lamps + beams, snow chains all visible)
      const orbit = sim.player.heading + PAINT_HERO_ANGLE + garageOrbitOffset + paintSpin.target;
      const camDist = isLandMobile ? 7.0 * 0.78 : (w <= 680 ? 8.2 : 5.8);
      desiredCam.set(sim.player.x - Math.sin(orbit) * camDist, isLandMobile ? 2.15 : 2.45, sim.player.z - Math.cos(orbit) * camDist);
      desiredLook.set(sim.player.x, 0.95, sim.player.z);
    } else if (activeGarageTab === 'horn') {
      // v60 Horn Studio: front 3/4 hero angle so toddlers see the headlight wink + bounce
      const orbit = sim.player.heading + PAINT_HERO_ANGLE;
      const camDist = isLandMobile ? 7.0 * 0.75 : (w <= 680 ? 8.0 : 5.8);
      const camY = isLandMobile ? 2.05 : 2.35;
      desiredCam.set(
        sim.player.x - Math.sin(orbit) * camDist,
        camY,
        sim.player.z - Math.cos(orbit) * camDist
      );
      desiredLook.set(sim.player.x, 0.88, sim.player.z);
    } else if (activeGarageTab === 'paint') {
      // v58 Coloring Book: 3/4 front-side hero angle (~38°), landscape zoomed ~25% closer
      const orbit = sim.player.heading + PAINT_HERO_ANGLE + garageOrbitOffset + paintSpin.target;
      const camDist = isLandMobile ? 7.0 * 0.75 : (w <= 680 ? 8.4 : 5.8);
      const camY = isLandMobile ? 2.05 : 2.35;
      desiredCam.set(
        sim.player.x - Math.sin(orbit) * camDist,
        camY,
        sim.player.z - Math.cos(orbit) * camDist
      );
      desiredLook.set(sim.player.x, 0.88, sim.player.z);
    } else {
      const spinOff = activeGarageMode === 'style' ? garageOrbitOffset : 0;
      const orbit = sim.player.heading - 0.68 + Math.sin(sim.time * 0.35) * 0.12 + spinOff;
      const camDist = w <= 680 ? 7.4 : (isLandMobile ? 7.0 : 5.8);
      const camY = isLandMobile ? 2.25 : 2.35;
      desiredCam.set(
        sim.player.x - Math.sin(orbit) * camDist,
        camY,
        sim.player.z - Math.cos(orbit) * camDist
      );
      desiredLook.set(sim.player.x, 0.88, sim.player.z);
    }
    if (sim.time < 0.05 || camPos.lengthSq() < 0.1) {
      camPos.copy(desiredCam);
      camLook.copy(desiredLook);
      garageGlideT = -1;
    } else if (garageGlideT >= 0) {
      // v59: slow ease-in-out glide (~1.2s) from the finished side/tyre to the next one
      garageGlideT += dt;
      const t = Math.min(1, garageGlideT / GLIDE_DUR);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      if (fuelPullArc) {
        // v70: swing around the outside of the car so the pull-back never crosses the cabin
        const cx = sim.player.x, cz = sim.player.z;
        const sx = garageGlideFromPos.x - cx, sz = garageGlideFromPos.z - cz;
        const ex = desiredCam.x - cx, ez = desiredCam.z - cz;
        const sr = Math.hypot(sx, sz), er = Math.hypot(ex, ez);
        const sa = Math.atan2(sx, sz);
        let da = Math.atan2(ex, ez) - sa;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        const pump = scene.getObjectByName('prop_fuel_pump');
        if (pump) {
          const pv = pump.getWorldPosition(new THREE.Vector3());
          const other = da > 0 ? da - Math.PI * 2 : da + Math.PI * 2;
          const clear = (delta) => {
            const midA = sa + delta * 0.5;
            const midR = (sr + er) * 0.5;
            return Math.hypot(cx + Math.sin(midA) * midR - pv.x, cz + Math.cos(midA) * midR - pv.z);
          };
          if (clear(other) > clear(da)) da = other;
        }
        const a = sa + da * e;
        const r = sr + (er - sr) * e;
        camPos.set(cx + Math.sin(a) * r, garageGlideFromPos.y + (desiredCam.y - garageGlideFromPos.y) * e, cz + Math.cos(a) * r);
      } else {
        camPos.lerpVectors(garageGlideFromPos, desiredCam, e);
      }
      camLook.lerpVectors(garageGlideFromLook, desiredLook, e);
      if (t >= 1) {
        garageGlideT = -1;
        if (fuelPullArc && wave2.fuel && wave2.fuel.celebrateAfterPull && wave2.celebrateFuel) {
          wave2.fuel.celebrateAfterPull = false;
          wave2.celebrateFuel();
        }
        fuelPullArc = false;
      }
    } else {
      const k = 1 - Math.exp(-6.5 * dt);
      camPos.lerp(desiredCam, k);
      camLook.lerp(desiredLook, k);
    }
    camera.position.copy(camPos);
    camera.lookAt(camLook);


  } else if (cameraMode === 'first') {
    if (camera.view && camera.view.enabled) camera.clearViewOffset();
    playerRig.root.updateMatrixWorld(true);
    if (playerRig.cockpitCamAnchor) {
      playerRig.cockpitCamAnchor.getWorldPosition(worldCockpitPos);
    } else {
      worldCockpitPos.set(sim.player.x, 1.15, sim.player.z);
    }
    // Sit cleanly forward of the convertible windshield header bar on the hood/dash line with an unobstructed road view
    worldCockpitPos.y += 0.16;
    worldCockpitPos.x += fx * 0.42;
    worldCockpitPos.z += fz * 0.42;
    worldForward.set(fx, -0.03, fz).normalize();
    camera.position.copy(worldCockpitPos);
    camera.lookAt(
      worldCockpitPos.x + worldForward.x * 18,
      worldCockpitPos.y + worldForward.y * 18,
      worldCockpitPos.z + worldForward.z * 18
    );
  } else {
    if (camera.view && camera.view.enabled) camera.clearViewOffset();
    desiredCam.set(sim.player.x - fx * 9.2, 4.4, sim.player.z - fz * 9.2);
    desiredLook.set(sim.player.x + fx * 6.5, 1.1, sim.player.z + fz * 6.5);
    if (sim.time < 0.05) {
      camPos.copy(desiredCam);
      camLook.copy(desiredLook);
    } else {
      camPos.lerp(desiredCam, Math.min(1, dt * 5.5));
      camLook.lerp(desiredLook, Math.min(1, dt * 7.5));
    }
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  }

  // Push HUD state to connected iPhone controller at 12Hz
  if (ws && ws.readyState === 1 && now - lastWsPush > 80) {
    lastWsPush = now;
    ws.send(JSON.stringify({
      type: 'hud',
      turnSignal: sim.guideEnabled ? sim.guide.turnSignal : 'none',
      blinkOn: sim.guide.blinkOn,
      stars: sim.stars,
      starCycle: sim.starCountCycle,
      speed: Math.round(sim.player.speed),
      guideEnabled: sim.guideEnabled,
    }));
  }

  syncGarageStage();
  applyFlatTyreSag();
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

requestAnimationFrame(animate);
window.__pickQA = (x, y) => garagePaint.pickZone(x, y);
// v58: big rotate button in Paint spins the car 90° so toddlers can reach the back
const PAINT_HERO_ANGLE = -0.66;
const paintSpin = { target: 0 };
const btnPaintRotate = document.getElementById('btn-paint-rotate');
if (btnPaintRotate) {
  btnPaintRotate.addEventListener('click', () => {
    audio.unlock();
    audio.playPopStamp(1.1);
    paintSpin.target += Math.PI / 2;
    garageOrbitVel = 0;
  });
}

window.__rimQA = () => ['paint_rim_fl','paint_rim_fr','paint_rim_rl','paint_rim_rr'].map((n) => { const o = playerRig.root.getObjectByName(n); let hex = null; if (o) o.traverse((m) => { if (hex == null && m.isMesh && m.material && m.material.color) hex = m.material.color.getHex(); }); return hex; });
window.__paintQA = () => ({ colors: garagePaint.getColors(), selected: garagePaint.getSelected().key, zones: garagePaint.available(), pts: garagePaint.zoneScreenPoints(), open: garageOpen, tab: activeGarageTab, orbit: +garageOrbitOffset.toFixed(3) });
window.__garageQA = () => ({ tab: activeGarageTab, open: garageOpen, washSide, washSideProg: [...washSideProg], washAllDone, washSpinT, tyreIdx, tyrePumps: [...tyrePumps], airAllDone, dirt: sim.player.dirt, cam: camera.position.toArray().map((v) => +v.toFixed(2)), wheels: Object.fromEntries(Object.entries(playerRig.wheels || {}).map(([k, w]) => [k, w ? [+w.position.x.toFixed(2), +w.position.z.toFixed(2), +w.scale.y.toFixed(2)] : null])), redLightSec: sim.cfg.redLightSec, lights: (sim.roadEncounters?.lights || []).map((l) => ({ color: l.color, timer: +l.timer.toFixed(2) })), speed: +sim.player.speed.toFixed(2) });
window.__v59QA = () => ({
  tab: activeGarageTab, washSide, washCamSide, washSideProg: [...washSideProg], washAdvanceAt: washAdvanceAt ? Math.round(washAdvanceAt - performance.now()) : 0, glideT: +garageGlideT.toFixed(2),
  tyreIdx, airAdvanceAt: airAdvanceAt ? Math.round(airAdvanceAt - performance.now()) : 0,
  hoodAngle: +(playerRig.hoodAngle || 0).toFixed(3), hoodLidRot: playerRig.hoodLid ? +playerRig.hoodLid.rotation.x.toFixed(3) : null,
  u2: garageU2.state(),
  engineParts: Object.fromEntries(['battery', 'spark', 'gear'].map((k) => { const p = playerRig.engineParts?.[k]; return [k, p ? p.visible : null]; })),
  rings: Object.fromEntries(['battery', 'spark', 'gear'].map((k) => { const s = playerRig.engineSlots?.[k]; const r = s && s.getObjectByName('engine_socket_ring_' + k); return [k, r ? r.name : null]; })),
  cam: camera.position.toArray().map((v) => +v.toFixed(2)),
});

window.__v65QA = () => ({ open: garageOpen, tab: activeGarageTab, washSide, washCamSide, worldVisible: worldGroup.visible, stageVisible: garageStageGroup.visible, guideVisible: guideRig.root.visible, worldKids: worldGroup.children.length, stageAt: garageStageGroup.position.toArray().map((v) => +v.toFixed(2)), straySceneKids: scene.children.filter((c) => c.visible && !c.isLight && ![playerRig.root, guideRig.root, worldGroup, garageStageGroup].includes(c)).map((c) => c.name || c.type) });
window.__v64QA = () => ({ tab: activeGarageTab, mode: activeGarageMode, open: garageOpen, hoodLid: !!playerRig.hoodLid, savedCargo: readSavedBuild().cargoLoaded || null, driving: !garageOpen, cam: camera.position.toArray().map((v) => +v.toFixed(2)), ...wave3.state() });
window.__v63Award = (station = 'qa') => awardCheckupStar(station); // QA hook: calls the real star-award path
window.__v63QA = () => ({ tab: activeGarageTab, mode: activeGarageMode, open: garageOpen, hoodLid: !!playerRig.hoodLid, ageBand: window.__ageBand, washDoneAt: WASH_SIDE_DONE_AT, pumpsPerTyre: PUMPS_PER_TYRE, horn: equippedHorn, washAllDone, airAllDone, storage: (() => { try { return JSON.parse(localStorage.getItem('sunnyRoad_wave3_v1') || 'null'); } catch { return null; } })(), ...wave3.state() });
window.__v62QA = () => ({ tab: activeGarageTab, mode: activeGarageMode, open: garageOpen, hoodLid: !!playerRig.hoodLid, savedWeather: readSavedBuild().weather || null, driving: !garageOpen, cam: camera.position.toArray().map((v) => +v.toFixed(2)), ...weatherFx.state() });
window.__v61QA = () => ({ tab: activeGarageTab, mode: activeGarageMode, open: garageOpen, hoodLid: !!playerRig.hoodLid, savedStickers: (readSavedBuild().stickers || []).length, orbit: +garageOrbitOffset.toFixed(3), ...wave2.state() });
window.__v60QA = () => ({ tab: activeGarageTab, mode: activeGarageMode, open: garageOpen, horn: equippedHorn, audioHorn: audio.getHornStyle(), hornFxT: +hornFx.t.toFixed(2), wink: playerRig.hornHeadlights ? +playerRig.hornHeadlights.level.toFixed(2) : null, glows: (playerRig.hornHeadlights?.glows || []).map((m) => m.name + '@' + m.position.toArray().map((v) => +v.toFixed(2)).join('/')), rootY: +playerRig.root.position.y.toFixed(3), rootRoll: +playerRig.root.rotation.z.toFixed(3), hoodLid: !!playerRig.hoodLid, saved: readSavedBuild().horn || null, driving: !garageOpen });

window.__v70QA = () => {
  const names = [];
  playerRig.root.traverse((o) => { if (/fuel|badge|hood_decal|sticker|snow_chain/i.test(o.name || '')) names.push(o.name + ':' + (o.visible ? 1 : 0)); });
  const boxOf = (obj) => {
    if (!obj) return null;
    obj.updateMatrixWorld(true);
    const pts = [];
    obj.traverse((m) => {
      if (!m.isMesh || !m.geometry) return;
      m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox;
      if (!bb) return;
      for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
        const v = m.localToWorld(new (m.position.constructor)(x, y, z));
        v.project(camera);
        pts.push([(v.x + 1) * 0.5 * window.innerWidth, (1 - v.y) * 0.5 * window.innerHeight]);
      }
    });
    if (!pts.length) return null;
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { w: +(Math.max(...xs) - Math.min(...xs)).toFixed(1), h: +(Math.max(...ys) - Math.min(...ys)).toFixed(1), x0: +Math.min(...xs).toFixed(1), x1: +Math.max(...xs).toFixed(1) };
  };
  const lid = playerRig.root.getObjectByName('fuel_door_lid');
  const port = playerRig.root.getObjectByName('fuel_port');
  const hood = playerRig.hoodDecal;
  return {
    tab: activeGarageTab, mode: activeGarageMode, open: garageOpen, hoodLid: !!playerRig.hoodLid,
    hoodDecalVisible: hood ? hood.visible : null,
    stickersVisible: wave2.stickers && wave2.stickers.group ? wave2.stickers.group.visible : null,
    chains: weatherFx.state().chains,
    pullBack: !!(wave2.fuel && wave2.fuel.pullBack),
    fuelBeat: wave2.fuel ? wave2.fuel.beat : null,
    doorOpen: wave2.fuel ? wave2.fuel.doorOpen : null,
    cam: camera.position.toArray().map(v => +v.toFixed(2)),
    lidBox: boxOf(lid), portBox: boxOf(port),
    names,
    audioState: (() => { try { return window.__audioDebug(); } catch (e) { return 'err'; } })(),
    muted: audio.isMuted ? audio.isMuted() : null,
  };
};
