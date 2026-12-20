import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createTrack } from './track.js';
import { createSimState, stepSim, applyTuning } from './sim.js';
import {
  PALETTE,
  loadCarOrFallback,
  attachGuideTurnArrows,
  updateCarRig,
  setCarPaint,
  setCarDecal,
  setCarWheelSize,
  setFirstPersonMode,
} from './carBuilder.js';
import { mountCharacter, updateMountedCharacter } from './characters.js';
import { buildWorld, THEMES } from './worldBuilder.js';
import { createAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const startOverlayEarly = document.getElementById('start-overlay');
const btnPlayEarly = document.getElementById('btn-play');
if (params.get('autostart') === '1' && startOverlayEarly) {
  startOverlayEarly.classList.add('hidden');
}
let earlyStarted = false;
if (btnPlayEarly && startOverlayEarly) {
  btnPlayEarly.addEventListener('click', () => { earlyStarted = true; startOverlayEarly.classList.add('hidden'); });
}
const autoStart = params.get('autostart') === '1';
const demoMode = params.get('demo') === '1';
const initTheme = params.get('theme') || 'countryside';
const initCam = params.get('cam') === 'first' ? 'first' : 'third';
const initGarage = params.get('garage') === '1';

const wrap = document.getElementById('canvas-wrap');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.12, 460);

const track = createTrack();
const sim = createSimState(track);
const world = buildWorld(scene, track, sim);
const audio = createAudio();

// Load Rig's .glb cars (with procedural fallback)
const [playerRig, guideRig] = await Promise.all([
  loadCarOrFallback('./art/car_player.glb', 'player', PALETTE.playerRed),
  loadCarOrFallback('./art/car_guide.glb', 'guide', PALETTE.guideMint),
]);
scene.add(playerRig.root);
scene.add(guideRig.root);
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
  sim.autoCruise = gameStarted && driveMode === 'auto';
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

function setGarageOpen(open) {
  garageOpen = open;
  garageDrawer.classList.toggle('open', open);
  document.body.classList.toggle('garage-open', open);
  btnGarage.classList.toggle('active', open);
  // Always show full exterior car while customizing in Garage
  setFirstPersonMode(playerRig, !open && cameraMode === 'first');
  if (!open) { activeMiniGame = null; isRubbingCar = false; if (mgBar) mgBar.classList.remove('show'); }
  if (open) audio.speak('Welcome to the Garage! Let us build your car!');
}

// Theme buttons
document.querySelectorAll('.theme-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    applyTheme(btn.dataset.theme, true);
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
document.getElementById('btn-garage-close').addEventListener('click', () => setGarageOpen(false));

// === Interactive Garage Mini-Games + 2D Paint Splatter FX ===
const fxCanvas = document.getElementById('paint-fx-canvas');
const fxCtx = fxCanvas ? fxCanvas.getContext('2d') : null;
const mgBar = document.getElementById('garage-minigame-bar');
const mgIcon = document.getElementById('mg-icon');
const mgLabel = document.getElementById('mg-label');
const TOOL_ICONS = {
  paint:  './art/textures/ui_tool_brush.png',
  wash:   './art/textures/ui_tool_sponge.png',
  wheel:  './art/textures/ui_tool_wrench.png',
  speed:  './art/textures/ui_tool_pump.png',
};
const mgFill = document.getElementById('mg-fill');
const mgQuick = document.getElementById('mg-quick');
const fxParticles = [];
let carBounceVel = 0;
let carBounceY = 0;
let currentPaintHex = PALETTE.playerRed;
let activeMiniGame = null;
let mgHideTimer = null;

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

function spawnBubbles(x, y, count = 7) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 28 + Math.random() * 90;
    fxParticles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 65,
      r: 7 + Math.random() * 11,
      color: i % 2 === 0 ? 'rgba(255,255,255,0.88)' : 'rgba(166,238,255,0.85)',
      bubble: true,
      life: 0.65 + Math.random() * 0.45,
      maxLife: 1.0,
    });
  }
}

function spawnSplatter(x, y, colorHex, count = 7) {
  const css = '#' + colorHex.toString(16).padStart(6, '0');
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 45 + Math.random() * 140;
    fxParticles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 35,
      r: 4 + Math.random() * 8,
      color: i % 3 === 0 ? '#FFF7AE' : css,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.75,
    });
  }
}

function positionMiniGameBar() {
  if (!mgBar) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const rect = garageDrawer.getBoundingClientRect();
  if (w <= 680) {
    const openH = Math.max(120, rect.top);
    mgBar.style.left = '50%';
    mgBar.style.top = Math.max(66, openH - 54) + 'px';
    mgBar.style.transform = 'translateX(-50%)';
  } else {
    const openW = Math.max(200, rect.left);
    mgBar.style.left = Math.round(openW * 0.5) + 'px';
    mgBar.style.top = (h - 62) + 'px';
    mgBar.style.transform = 'translateX(-50%)';
  }
}

function showMiniGameBar(text, pct, colorHex, showQuick = true, toolKey = null) {
  if (mgIcon && toolKey && TOOL_ICONS[toolKey]) mgIcon.src = TOOL_ICONS[toolKey];
  if (!mgBar) return;
  clearTimeout(mgHideTimer);
  mgLabel.textContent = text;
  mgFill.style.width = Math.round(pct * 100) + '%';
  mgFill.style.background = '#' + colorHex.toString(16).padStart(6, '0');
  mgQuick.style.display = showQuick ? '' : 'none';
  positionMiniGameBar();
  mgBar.classList.add('show');
}

function finishMiniGameBanner(text, colorHex) {
  showMiniGameBar(text, 1, colorHex, false);
  clearTimeout(mgHideTimer);
  mgHideTimer = setTimeout(() => { if (mgBar) mgBar.classList.remove('show'); }, 1500);
}

function lerpHex(fromHex, toHex, t) {
  const c1 = new THREE.Color(fromHex);
  const c2 = new THREE.Color(toHex);
  return c1.lerp(c2, Math.max(0, Math.min(1, t))).getHex();
}

function completeActiveMiniGame(cx, cy) {
  if (!activeMiniGame) return;
  const mg = activeMiniGame;
  activeMiniGame = null;
  if (mg.type === 'paint') {
    currentPaintHex = mg.targetHex;
    setCarPaint(playerRig, mg.targetHex);
    audio.playStarChime(5);
    hopCar(0.32);
    spawnSplatter(cx, cy, mg.targetHex, 22);
    finishMiniGameBanner(`✨ ${mg.colorName} Fresh Paint!`, mg.targetHex);
  } else if (mg.type === 'wash') {
    audio.playStarChime(6);
    hopCar(0.32);
    spawnBubbles(cx, cy, 20);
    spawnSplatter(cx, cy, 0xFFF7AE, 14);
    finishMiniGameBanner('✨ Sparkling Clean!', 0x4CC9F0);
    recordSkill('Sequencing & Care (Car Wash)');
  } else if (mg.type === 'wheel') {
    applyTuning(sim, { wheelSize: mg.wheelSize });
    setCarWheelSize(playerRig, mg.wheelSize);
    audio.playStarChime(4);
    hopCar(0.36);
    spawnSplatter(cx, cy, 0xFFD93D, 18);
    finishMiniGameBanner(`🛞 4/4 ${mg.wheelSize.toUpperCase()} Wheels Bolted!`, 0x4CC764);
  } else if (mg.type === 'speed') {
    applyTuning(sim, { engineTier: mg.tier });
    audio.playGasRev(0.65 + mg.tier * 0.30);
    audio.playStarChime(mg.tier + 2);
    hopCar(0.30);
    spawnExhaustPuff(4);
    spawnSplatter(cx, cy, 0xFF9F1C, 16);
    const names = { 1: 'Turtle', 2: 'Bunny', 3: 'Cheetah' };
    finishMiniGameBanner(`⚡ ${names[mg.tier]} Speed Charged!`, 0xFF9F1C);
  }
}

if (mgQuick) {
  mgQuick.addEventListener('click', (e) => {
    e.stopPropagation();
    const rect = mgBar.getBoundingClientRect();
    completeActiveMiniGame(rect.left + rect.width * 0.5, rect.top);
  });
}

let isRubbingCar = false;
let lastRubX = 0, lastRubY = 0, lastStrokeSfx = 0;

function isOverOpenCarArea(clientX, clientY) {
  if (!garageOpen) return false;
  const rect = garageDrawer.getBoundingClientRect();
  if (clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom) return false;
  return true;
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!garageOpen || !activeMiniGame || !isOverOpenCarArea(e.clientX, e.clientY)) return;
  audio.unlock();
  if (activeMiniGame.type === 'paint') {
    isRubbingCar = true;
    lastRubX = e.clientX;
    lastRubY = e.clientY;
    activeMiniGame.progress = Math.min(1, activeMiniGame.progress + 0.14);
    setCarPaint(playerRig, lerpHex(activeMiniGame.fromHex, activeMiniGame.targetHex, activeMiniGame.progress));
    spawnSplatter(e.clientX, e.clientY, activeMiniGame.targetHex, 8);
    audio.playPaintStroke(activeMiniGame.progress);
    hopCar(0.14);
    if (activeMiniGame.progress >= 0.99) completeActiveMiniGame(e.clientX, e.clientY);
    else showMiniGameBar(`🎨 Rub the car! ${Math.round(activeMiniGame.progress * 100)}%`, activeMiniGame.progress, activeMiniGame.targetHex, true);
  } else if (activeMiniGame.type === 'wash') {
    isRubbingCar = true;
    lastRubX = e.clientX;
    lastRubY = e.clientY;
    activeMiniGame.progress = Math.min(1, activeMiniGame.progress + 0.14);
    spawnBubbles(e.clientX, e.clientY, 8);
    audio.playBubblePop(activeMiniGame.progress);
    hopCar(0.12);
    if (activeMiniGame.progress >= 0.99) completeActiveMiniGame(e.clientX, e.clientY);
    else showMiniGameBar(`🧼 Scrub bubbles! ${Math.round(activeMiniGame.progress * 100)}%`, activeMiniGame.progress, 0x4CC9F0, true, 'wash');
  } else if (activeMiniGame.type === 'wheel') {
    activeMiniGame.taps += 1;
    audio.playWrenchClick(activeMiniGame.taps);
    hopCar(0.24);
    spawnSplatter(e.clientX, e.clientY, 0xFFD93D, 9);
    if (activeMiniGame.taps >= 4) {
      completeActiveMiniGame(e.clientX, e.clientY);
    } else {
      showMiniGameBar(`🔧 Bolt 4 wheels! (${activeMiniGame.taps}/4)`, activeMiniGame.taps / 4, 0x4CC764, true, 'wheel');
    }
  } else if (activeMiniGame.type === 'speed') {
    activeMiniGame.pumps += 1;
    audio.playGasRev(0.5 + activeMiniGame.pumps * 0.28);
    hopCar(0.20 + activeMiniGame.pumps * 0.04);
    spawnExhaustPuff(2);
    spawnSplatter(e.clientX, e.clientY, 0xFF9F1C, 9);
    if (activeMiniGame.pumps >= activeMiniGame.tier) {
      completeActiveMiniGame(e.clientX, e.clientY);
    } else {
      showMiniGameBar(`⚡ Pump to charge! (${activeMiniGame.pumps}/${activeMiniGame.tier})`, activeMiniGame.pumps / activeMiniGame.tier, 0xFF9F1C, true, 'speed');
    }
  }
});

window.addEventListener('pointermove', (e) => {
  if (!isRubbingCar || !garageOpen || !activeMiniGame || (activeMiniGame.type !== 'paint' && activeMiniGame.type !== 'wash')) return;
  const dist = Math.hypot(e.clientX - lastRubX, e.clientY - lastRubY);
  if (dist < 14) return;
  lastRubX = e.clientX;
  lastRubY = e.clientY;
  activeMiniGame.progress = Math.min(1, activeMiniGame.progress + Math.min(0.14, dist / 420));
  const now = performance.now();
  if (activeMiniGame.type === 'paint') {
    setCarPaint(playerRig, lerpHex(activeMiniGame.fromHex, activeMiniGame.targetHex, activeMiniGame.progress));
    spawnSplatter(e.clientX, e.clientY, activeMiniGame.targetHex, 5);
    if (now - lastStrokeSfx > 115) { audio.playPaintStroke(activeMiniGame.progress); hopCar(0.10); lastStrokeSfx = now; }
    if (activeMiniGame.progress >= 0.99) { isRubbingCar = false; completeActiveMiniGame(e.clientX, e.clientY); }
    else showMiniGameBar(`🎨 Rub the car! ${Math.round(activeMiniGame.progress * 100)}%`, activeMiniGame.progress, activeMiniGame.targetHex, true, 'paint');
  } else {
    spawnBubbles(e.clientX, e.clientY, 5);
    if (now - lastStrokeSfx > 115) { audio.playBubblePop(activeMiniGame.progress); hopCar(0.10); lastStrokeSfx = now; }
    if (activeMiniGame.progress >= 0.99) { isRubbingCar = false; completeActiveMiniGame(e.clientX, e.clientY); }
    else showMiniGameBar(`🧼 Scrub bubbles! ${Math.round(activeMiniGame.progress * 100)}%`, activeMiniGame.progress, 0x4CC9F0, true, 'wash');
  }
});
window.addEventListener('pointerup', () => { isRubbingCar = false; });
window.addEventListener('pointercancel', () => { isRubbingCar = false; });

// Paint Swatches -> Start Finger-Rub Paint Mini-Game!
function selectPaint(paintKey, colorName, noteHtml, spoken) {
  const hex = PALETTE[paintKey];
  if (hex == null) return;
  document.querySelectorAll('.swatch').forEach((s) => s.classList.toggle('active', s.dataset.paint === paintKey));
  setSteamNote(noteHtml || `Color word: <strong>${colorName}</strong> — rub the car to paint!`, spoken || `${colorName} car!`);
  activeMiniGame = { type: 'paint', fromHex: currentPaintHex, targetHex: hex, colorName, progress: 0.08 };
  setCarPaint(playerRig, lerpHex(currentPaintHex, hex, 0.08));
  audio.playPaintStroke(0.1);
  showMiniGameBar('🎨 Rub the car! 8%', 0.08, hex, true, 'paint');
}
document.getElementById('btn-car-wash')?.addEventListener('click', () => {
  audio.unlock();
  activeMiniGame = { type: 'wash', progress: 0.08 };
  audio.playBubblePop(0.1);
  setSteamNote('Car Wash: <strong>Rub foamy bubbles</strong> across your car to make it shine!', '');
  showMiniGameBar('🧼 Scrub bubbles! 8%', 0.08, 0x4CC9F0, true, 'wash');
});
document.querySelectorAll('.swatch').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    selectPaint(btn.dataset.paint, btn.dataset.name);
  });
});

// Primary Color Mixing (STEAM Art!)
const MIX_RECIPES = {
  orange: { paint: 'playerOrange', name: 'Orange', note: 'Color Mixing: Red + Yellow = <strong>Orange</strong>!', speech: 'Red plus yellow makes orange!' },
  green:  { paint: 'playerGreen',  name: 'Green',  note: 'Color Mixing: Blue + Yellow = <strong>Green</strong>!', speech: 'Blue plus yellow makes green!' },
  purple: { paint: 'playerPurple', name: 'Purple', note: 'Color Mixing: Red + Blue = <strong>Purple</strong>!', speech: 'Red plus blue makes purple!' },
};
document.querySelectorAll('.mix-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    const r = MIX_RECIPES[btn.dataset.mix];
    if (r) { selectPaint(r.paint, r.name, r.note, r.speech); recordSkill(`Color Mixing (${r.name})`); }
  });
});

// Wheel Size (STEAM Physics!)
const WHEEL_NOTES = {
  small:  { note: 'Physics: <strong>Small wheels</strong> turn super nimble and quick!', speech: 'Small wheels! Quick turns!' },
  medium: { note: 'Physics: <strong>Medium wheels</strong> balance smooth speed and turning!', speech: 'Medium wheels! Smooth ride!' },
  big:    { note: 'Physics: <strong>Big monster wheels</strong> lift the car high and roll over bumps!', speech: 'Big wheels roll smoothly over bumps!' },
};
document.querySelectorAll('#wheel-row .choice-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    const sz = btn.dataset.wheel;
    document.querySelectorAll('#wheel-row .choice-btn').forEach((b) => b.classList.toggle('active', b === btn));
    activeMiniGame = { type: 'wheel', wheelSize: sz, taps: 0 };
    audio.playWrenchClick(0);
    showMiniGameBar('🔧 Bolt 4 wheels! (0/4)', 0, 0x4CC764, true, 'wheel');
    const info = WHEEL_NOTES[sz];
    if (info) { setSteamNote(info.note, info.speech); recordSkill(`Wheel Physics (${sz})`); }
  });
});

// Speed Tier 1-2-3 (Counting + Animals!)
const SPEED_NOTES = {
  1: { note: 'Counting 1: <strong>Turtle Speed</strong> — gentle & easy for little drivers!', speech: 'One! Turtle speed, nice and slow!' },
  2: { note: 'Counting 2: <strong>Bunny Speed</strong> — bouncy cruising speed!', speech: 'Two! Bunny speed!' },
  3: { note: 'Counting 3: <strong>Cheetah Speed</strong> — super fast zoom!', speech: 'Three! Cheetah speed, zoom!' },
};
document.querySelectorAll('#speed-row .choice-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    const tier = Number(btn.dataset.speed);
    document.querySelectorAll('#speed-row .choice-btn').forEach((b) => b.classList.toggle('active', b === btn));
    activeMiniGame = { type: 'speed', tier, pumps: 0 };
    audio.playGasRev(0.55);
    showMiniGameBar(`⚡ Pump to charge! (0/${tier})`, 0, 0xFF9F1C, true, 'speed');
    const info = SPEED_NOTES[tier];
    if (info) setSteamNote(info.note, info.speech);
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
    setFirstPersonMode(playerRig, !garageOpen && cameraMode === 'first');
    document.querySelectorAll('#driver-row .choice-btn').forEach((b) => b.classList.toggle('active', b === btn));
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
    hopCar(0.22);
    setFirstPersonMode(playerRig, !garageOpen && cameraMode === 'first');
    document.querySelectorAll('#topper-row .choice-btn').forEach((b) => b.classList.toggle('active', b === btn));
    const name = id === 'none' ? 'No topper' : id.replace('_', ' ');
    setSteamNote(`Roof Topper: <strong>${name}</strong>!`, id === 'none' ? 'Clean roof!' : name);
  });
});

// Phone Modal (keeps main HUD clean)
btnPhone.addEventListener('click', () => phoneModal.classList.add('open'));
document.getElementById('btn-share-link')?.addEventListener('click', async (e) => {
  const shareUrl = location.href.split('?')[0];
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
  audio.playHorn();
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
  if (e.code === 'Space') { audio.unlock(); audio.playHorn(); }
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
  // Request iOS 13+ permissions synchronously inside user-gesture tap
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
    DeviceMotionEvent.requestPermission().catch(() => {});
  }
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    DeviceOrientationEvent.requestPermission().catch(() => {});
  }
  tiltListening = true;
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
    if (isLandscape) {
      // Auto-cancels iOS vs Android gravity sign AND ±90° landscape flip!
      const sideSign = ax >= 0 ? 1 : -1;
      rawDeg = -Math.asin(Math.max(-1, Math.min(1, ay / mag))) * (180 / Math.PI) * sideSign;
    } else {
      const upSign = ay <= 0 ? 1 : -1;
      rawDeg = Math.asin(Math.max(-1, Math.min(1, ax / mag))) * (180 / Math.PI) * upSign;
    }
    smoothedTilt += (rawDeg - smoothedTilt) * 0.45;
    localTiltSteer = mapTiltToSteer(smoothedTilt);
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
    smoothedTilt += (rawAngle - smoothedTilt) * 0.45;
    localTiltSteer = mapTiltToSteer(smoothedTilt);
  });
}

function startGame() {
  audio.unlock();
  enableLocalTilt();
  startOverlay.classList.add('hidden');
  setAutoDrive(true);
}
document.getElementById('btn-play').addEventListener('click', startGame);

// Apply URL params (for deterministic testing & demos)
applyTheme(currentTheme, false);
applyCameraMode(cameraMode, false);
if (initGarage) setGarageOpen(true);
if (autoStart || earlyStarted) { startOverlay.classList.add('hidden'); setAutoDrive(true); }

// WebSocket connection for dual-screen iPhone Steering Wheel (/controller)
// Quietly caps retries so solo play / static hosting never spams console errors.
let ws = null;
let wsFailures = 0;
const isStaticHost = location.hostname.endsWith('github.io');
if (isStaticHost) {
  const qrImg = document.getElementById('phone-qr');
  if (qrImg && qrImg.parentElement) qrImg.parentElement.style.display = 'none';
  if (phoneUrlEl) phoneUrlEl.textContent = location.href.split('?')[0];
  if (phoneStatusEl) phoneStatusEl.textContent = '📱 Tilt your iPhone sideways to steer, or AirPlay to your TV!';
}
function connectWS(force = false) {
  if (isStaticHost) return;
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
        audio.playHorn();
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

// Camera helper vectors
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();
const desiredCam = new THREE.Vector3();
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

  if (garageOpen) {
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
    input.steer = kSteer !== 0 ? kSteer : (localTiltSteer ?? 0);
    input.throttle = (touchBrake || kBrake) ? 0 : Math.max(kThrottle, touchGas, demoMode ? 1 : 0);
    input.brake = Math.max(kBrake, touchBrake);
  }
}

// Load 3D Sparkle Fairy Elf (helper_fairy.glb) for gentle off-road rescues
const fairyRig = { root: new THREE.Group(), wingL: null, wingR: null, wandStar: null, halo: null, visAlpha: 0 };
fairyRig.root.visible = false;
scene.add(fairyRig.root);
new GLTFLoader().load('./art/characters/helper_fairy.glb', (gltf) => {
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

// Lightweight 3D cartoon exhaust puffs when pressing Gas or revving in Garage
const exhaustPuffs = [];
const puffGeo = new THREE.SphereGeometry(0.18, 8, 8);
const puffMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 1, transparent: true, opacity: 0.78 });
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

  if (sim.lastEvent) {
    if (sim.lastEvent.type === 'star_collected') {
      starCountEl.textContent = `${sim.lastEvent.count} / 10`;
      audio.playStarChime(sim.lastEvent.count); recordSkill(`Counting 1-${Math.max(sim.lastEvent.count, 1)}`);
      if (mountedDriver) mountedDriver.cheerTimer = 1.4;
    } else if (sim.lastEvent.type === 'fairy_rescue_start') {
      audio.playFairyChime();
      if (mountedDriver) mountedDriver.cheerTimer = 1.4;
    } else if (sim.lastEvent.type === 'lap_complete') {
      audio.playLapChime();
      if (mountedDriver) mountedDriver.cheerTimer = 1.6;
    }
  }

  // Sync Player Car
  playerRig.root.position.set(sim.player.x, 0, sim.player.z);
  playerRig.root.rotation.y = sim.player.heading;
  carBounceY += carBounceVel * dt * 8;
  carBounceVel -= carBounceY * dt * 28;
  carBounceVel *= Math.exp(-7 * dt);
  if (Math.abs(carBounceY) < 0.002 && Math.abs(carBounceVel) < 0.002) { carBounceY = 0; carBounceVel = 0; }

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

  if (fxCtx && fxCanvas && fxParticles.length > 0) {
    fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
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
    if (fxParticles.length === 0) fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
  }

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
    turnBanner.style.display = 'flex';
    turnBannerImg.src = sim.guide.turnSignal === 'left'
      ? './art/textures/turn_arrow_left.png'
      : './art/textures/turn_arrow_right.png';
  } else {
    turnBanner.style.display = 'none';
    if (sim.guide.turnSignal === 'none') lastSpokenTurn = 'none';
  }
  lastBlinkState = sim.guide.blinkOn;

  // Drift fluffy clouds gently
  world.clouds.rotation.y = sim.time * 0.008;

  // Camera modes: Garage Hero Orbit, 1st-Person Cockpit, or 3rd-Person Chase
  const fx = -Math.sin(sim.player.heading);
  const fz = -Math.cos(sim.player.heading);

  if (garageOpen) {
    // Frame the ENTIRE car dead-center in the visible area clear of the Garage drawer
    const w = window.innerWidth;
    const h = window.innerHeight;
    const rect = garageDrawer.getBoundingClientRect();
    const isPortraitSheet = w <= 680;
    if (isPortraitSheet) {
      const coveredH = Math.max(0, h - rect.top);
      camera.setViewOffset(w, h, 0, coveredH * 0.5, w, h);
    } else {
      const coveredW = Math.max(0, w - rect.left);
      camera.setViewOffset(w, h, coveredW * 0.5, 0, w, h);
    }
    const orbit = sim.player.heading - 0.72 + Math.sin(sim.time * 0.35) * 0.14;
    const camDist = isPortraitSheet ? 8.2 : 7.4;
    desiredCam.set(
      sim.player.x - Math.sin(orbit) * camDist,
      2.55,
      sim.player.z - Math.cos(orbit) * camDist
    );
    desiredLook.set(sim.player.x, 0.85, sim.player.z);
    if (sim.time < 0.05 || camPos.lengthSq() < 0.1) {
      camPos.copy(desiredCam);
      camLook.copy(desiredLook);
    } else {
      camPos.lerp(desiredCam, Math.min(1, dt * 7));
      camLook.lerp(desiredLook, Math.min(1, dt * 9));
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
    // Lift slightly above wheel rim & back 0.22m so steering wheel sits in lower third with clear road view
    worldCockpitPos.y += 0.28;
    worldCockpitPos.x -= fx * 0.22;
    worldCockpitPos.z -= fz * 0.22;
    worldForward.set(fx, -0.09, fz).normalize();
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

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

requestAnimationFrame(animate);
