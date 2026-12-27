import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { dequantizeGeometry } from './garageWave2.js?v=70';

// === v63 Wave 3A: Garage Star Jar, Mystery Crate & 3-Second Parent Gate ===
// Zero new nav tabs. The star jar floats in the Garage; every finished Checkup station
// drops 1 star; every 3 stars pops the Mystery Crate (3 big taps to burst it open).
// The corner gear needs a 3.0 s press-and-hold before Parent Settings open.

export const WAVE3_KEY = 'sunnyRoad_wave3_v1';
export const STARS_PER_CRATE = 3;
export const PARENT_HOLD_MS = 3000;

export const BONUS_REWARDS = [
  { id: 'goldPaint', icon: '✨', label: 'Golden Sparkle Paint' },
  { id: 'rainbowRims', icon: '🌈', label: 'Rainbow Rims' },
  { id: 'partyHorn', icon: '📯', label: 'Turbo Party Horn' },
  { id: 'starSticker', icon: '🌟', label: 'Super Star Sticker' },
  { id: 'confettiBoost', icon: '🎊', label: 'Rainbow Confetti Boost' },
];

const RAINBOW = [0xFF595E, 0xFF9F1C, 0xFFCA3A, 0x8AC926, 0x3B9AE1, 0x9B6BFF];

function loadState() {
  const s = { stars: 0, cratesOpened: 0, rewards: [], equipped: {}, ageBand: 'explorer', music: true, sfx: true };
  try {
    const raw = localStorage.getItem(WAVE3_KEY);
    const o = raw ? JSON.parse(raw) : null;
    if (o && typeof o === 'object') {
      s.stars = Math.max(0, Math.min(STARS_PER_CRATE, Math.floor(Number(o.stars) || 0)));
      s.cratesOpened = Math.max(0, Math.floor(Number(o.cratesOpened) || 0));
      s.rewards = Array.isArray(o.rewards) ? o.rewards.filter((r) => BONUS_REWARDS.some((b) => b.id === r)) : [];
      s.equipped = o.equipped && typeof o.equipped === 'object' ? { ...o.equipped } : {};
      s.ageBand = o.ageBand === 'builder' ? 'builder' : 'explorer';
      s.music = o.music !== false;
      s.sfx = o.sfx !== false;
    }
  } catch {}
  return s;
}

const CSS = `
  /* v63 Wave 3A */
  #star-jar {
    position: fixed; z-index: 41; display: none; flex-direction: column; align-items: center;
    right: max(12px, env(safe-area-inset-right)); top: calc(env(safe-area-inset-top, 0px) + 116px);
    width: 62px; padding: 0; border: none; background: transparent; cursor: pointer;
    -webkit-tap-highlight-color: transparent; touch-action: manipulation;
  }
  body.garage-open #star-jar { display: flex; }
  body.garage-open:has(#mystery-crate-overlay.open) #star-jar { display: flex; }
  #star-jar .jar-glass {
    position: relative; width: 58px; height: 66px; margin-top: 8px; box-sizing: border-box;
    border-radius: 12px 12px 22px 22px;
    background: linear-gradient(160deg, rgba(255,255,255,0.66) 0%, rgba(214,240,255,0.36) 45%, rgba(255,255,255,0.52) 100%);
    border: 3px solid rgba(255,255,255,0.95);
    box-shadow: 0 8px 18px rgba(15,23,42,0.18), inset 0 -8px 14px rgba(120,190,240,0.22), inset 6px 0 8px rgba(255,255,255,0.55);
    display: flex; flex-direction: column-reverse; align-items: center; justify-content: flex-start;
    padding-bottom: 4px;
  }
  #star-jar .jar-lid {
    position: absolute; top: 0; left: 50%; transform: translateX(-50%); box-sizing: border-box;
    width: 46px; height: 13px; border-radius: 6px;
    background: linear-gradient(180deg, #FF9F6B, #F0763C); border: 3px solid #fff;
    box-shadow: 0 3px 6px rgba(0,0,0,0.15);
  }
  #star-jar .jar-shine {
    position: absolute; left: 7px; top: 16px; width: 6px; height: 28px; border-radius: 4px;
    background: rgba(255,255,255,0.85); pointer-events: none;
  }
  #star-jar .jar-slot { font-size: 16px; line-height: 17px; color: rgba(110,130,150,0.6); }
  #star-jar .jar-slot.full {
    color: #FFC21A;
    filter: drop-shadow(0 0 5px rgba(255,200,40,0.95)) drop-shadow(0 1px 0 #E89B00);
  }
  #star-jar .jar-slot.pop { animation: jarStarPop 0.45s ease-out; }
  @keyframes jarStarPop { 0% { transform: scale(0.2) rotate(-30deg); } 60% { transform: scale(1.5) rotate(8deg); } 100% { transform: scale(1.1) rotate(0); } }
  #star-jar.bounce .jar-glass { animation: jarBounce 0.55s ease-out; }
  @keyframes jarBounce { 0% { transform: scale(1); } 30% { transform: scale(1.18, 0.88) translateY(3px); } 60% { transform: scale(0.94, 1.1) translateY(-6px); } 100% { transform: scale(1); } }
  #star-jar.ready .jar-glass { animation: jarReady 1.1s ease-in-out infinite; border-color: #FFD93D; box-shadow: 0 0 0 4px rgba(255,217,61,0.45), 0 8px 22px rgba(255,190,30,0.55); }
  @keyframes jarReady { 0%, 100% { transform: scale(1) rotate(0); } 25% { transform: scale(1.06) rotate(-3deg); } 75% { transform: scale(1.06) rotate(3deg); } }
  #star-jar .jar-gift { position: absolute; top: -12px; right: -8px; font-size: 22px; display: none; }
  #star-jar.ready .jar-gift { display: block; animation: jarReady 1.1s ease-in-out infinite; }

  .flying-star-v63 {
    position: fixed; z-index: 75; pointer-events: none; font-size: 54px; line-height: 1;
    transform: translate(-50%, -50%);
    filter: drop-shadow(0 0 12px rgba(255,205,40,0.95)) drop-shadow(0 3px 4px rgba(0,0,0,0.2));
    will-change: transform, left, top;
  }

  #btn-parent-gate {
    position: fixed; z-index: 46; display: none; align-items: center; justify-content: center;
    left: max(8px, env(safe-area-inset-left)); top: 58%;
    width: 46px; height: 46px; padding: 0; border-radius: 50%; box-sizing: border-box;
    border: 2px solid rgba(255,255,255,0.55); background: rgba(255,255,255,0.38);
    font-size: 22px; line-height: 1; cursor: pointer;
    -webkit-tap-highlight-color: transparent; touch-action: none; user-select: none; -webkit-user-select: none;
    backdrop-filter: blur(4px);
  }
  body.garage-open #btn-parent-gate, body:has(#start-overlay:not(.hidden)) #btn-parent-gate { display: flex; }
  body:has(#parent-modal.open) #btn-parent-gate, body:has(#mystery-crate-overlay.open) #btn-parent-gate { display: none !important; }
  @media (max-height: 460px) { #btn-parent-gate { top: auto; bottom: max(8px, env(safe-area-inset-bottom)); } }
  #btn-parent-gate .gate-ico { pointer-events: none; opacity: 0.62; filter: grayscale(0.35); }
  #btn-parent-gate.holding .gate-ico { animation: gateSpin 3s linear forwards; }
  @keyframes gateSpin { to { transform: rotate(360deg); } }
  #btn-parent-gate svg { position: absolute; inset: -5px; width: calc(100% + 10px); height: calc(100% + 10px); transform: rotate(-90deg); pointer-events: none; overflow: visible; }
  #btn-parent-gate .gate-ring { fill: none; stroke: #4CC764; stroke-width: 5; stroke-linecap: round; opacity: 0; }
  #btn-parent-gate.holding .gate-ring { opacity: 1; }
  #btn-parent-gate.done { animation: gateDone 0.4s ease-out; }
  @keyframes gateDone { 0% { transform: scale(1); } 50% { transform: scale(1.25); } 100% { transform: scale(1); } }

  #parent-modal, #mystery-crate-overlay {
    position: fixed; inset: 0; z-index: 90; display: none; align-items: center; justify-content: center;
    background: rgba(20, 34, 48, 0.48); backdrop-filter: blur(6px);
  }
  #parent-modal.open, #mystery-crate-overlay.open { display: flex; }
  #parent-modal .parent-card {
    position: relative; width: min(440px, 92vw); max-height: 94vh; box-sizing: border-box;
    background: #FFFDF7; border: 5px solid #fff; border-radius: 30px; padding: 18px 20px 20px;
    box-shadow: 0 24px 60px rgba(0,0,0,0.35); color: #3D342E;
    display: flex; flex-direction: column; gap: 14px;
  }
  #parent-modal .parent-title { display: flex; align-items: center; gap: 10px; font-size: 22px; font-weight: 900; }
  #parent-modal .parent-close {
    position: absolute; top: 10px; right: 10px; width: 46px; height: 46px; border-radius: 50%;
    border: 3px solid #fff; background: #FF6B6B; color: #fff; font-size: 22px; font-weight: 900; cursor: pointer;
    box-shadow: 0 5px 12px rgba(0,0,0,0.2);
  }
  #parent-modal .parent-label { font-size: 14px; font-weight: 800; color: #7A6A5E; margin: 0 0 6px 4px; }
  #parent-modal .age-toggle { display: flex; gap: 10px; }
  #parent-modal .age-btn {
    flex: 1; min-height: 74px; border-radius: 22px; border: 4px solid #EFE7D8; background: #FFF8EA;
    font-size: 18px; font-weight: 900; color: #3D342E; cursor: pointer; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 2px; transition: transform 0.12s;
  }
  #parent-modal .age-btn .age-ico { font-size: 28px; line-height: 1; }
  #parent-modal .age-btn.active { border-color: #FF8C42; background: #FFF0D4; box-shadow: 0 0 0 3px rgba(255,140,66,0.3); transform: scale(1.03); }
  #parent-modal .audio-row { display: flex; gap: 10px; }
  #parent-modal .audio-toggle {
    flex: 1; min-height: 64px; border-radius: 22px; border: 4px solid #B7E4C7; background: #EAF7EE;
    font-size: 30px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 10px;
  }
  #parent-modal .audio-toggle .tog-state { font-size: 16px; font-weight: 900; color: #245C3B; }
  #parent-modal .audio-toggle.off { border-color: #E0D6C8; background: #F1ECE4; opacity: 0.8; }
  #parent-modal .audio-toggle.off .tog-state { color: #8A7B6E; }
  @media (max-height: 460px) {
    #parent-modal .parent-card { flex-direction: row; flex-wrap: wrap; width: min(640px, 94vw); padding: 12px 16px 14px; gap: 8px 16px; align-items: flex-start; }
    #parent-modal .parent-title { width: 100%; font-size: 19px; }
    #parent-modal .parent-sec { flex: 1; min-width: 240px; }
    #parent-modal .age-btn { min-height: 64px; }
    #parent-modal .audio-toggle { min-height: 64px; }
  }

  #mystery-crate-overlay .crate-stage {
    display: flex; flex-direction: column; align-items: center; gap: 22px;
    animation: cratePopIn 0.5s cubic-bezier(0.2, 1.4, 0.4, 1) both;
  }
  @keyframes cratePopIn { 0% { transform: scale(0.2) translateY(60px); opacity: 0; } 100% { transform: scale(1) translateY(0); opacity: 1; } }
  #mystery-crate {
    position: relative; width: 230px; height: 220px; border: none; background: transparent; padding: 0; cursor: pointer;
    -webkit-tap-highlight-color: transparent; touch-action: manipulation;
    filter: drop-shadow(0 18px 22px rgba(0,0,0,0.35));
  }
  #mystery-crate .crate-box {
    position: absolute; left: 20px; right: 20px; bottom: 0; height: 146px; border-radius: 18px 18px 26px 26px;
    background: linear-gradient(160deg, #FF7B7F 0%, #F0444C 55%, #D62839 100%);
    border: 5px solid #fff; box-sizing: border-box;
    box-shadow: inset 0 -12px 0 rgba(0,0,0,0.12), inset 10px 0 0 rgba(255,255,255,0.12);
  }
  #mystery-crate .crate-lid {
    position: absolute; left: 6px; right: 6px; top: 38px; height: 52px; border-radius: 16px;
    background: linear-gradient(180deg, #FF9AA0 0%, #F25C66 100%); border: 5px solid #fff; box-sizing: border-box;
    box-shadow: 0 6px 0 rgba(0,0,0,0.12); transition: transform 0.5s cubic-bezier(0.2, 1.2, 0.4, 1), opacity 0.5s;
    z-index: 3;
  }
  #mystery-crate .crate-ribbon-v {
    position: absolute; left: 50%; transform: translateX(-50%); top: 38px; bottom: 0; width: 34px;
    background: linear-gradient(90deg, #FFD93D, #FFC21A 50%, #F0A800); border-left: 3px solid #fff; border-right: 3px solid #fff;
    z-index: 4; transition: opacity 0.4s;
  }
  #mystery-crate .crate-bow {
    position: absolute; left: 50%; top: 0; transform: translateX(-50%); width: 110px; height: 48px; z-index: 5;
    transition: transform 0.5s, opacity 0.4s;
  }
  #mystery-crate .crate-bow::before, #mystery-crate .crate-bow::after {
    content: ''; position: absolute; top: 4px; width: 50px; height: 38px; border-radius: 50% 50% 40% 50%;
    background: radial-gradient(circle at 40% 40%, #FFE680, #FFC21A 70%); border: 4px solid #fff; box-sizing: border-box;
  }
  #mystery-crate .crate-bow::before { left: 2px; transform: rotate(-18deg); }
  #mystery-crate .crate-bow::after { right: 2px; transform: rotate(18deg) scaleX(-1); }
  #mystery-crate .crate-bow i {
    position: absolute; left: 50%; top: 14px; transform: translateX(-50%); width: 26px; height: 26px; border-radius: 50%;
    background: #FFB703; border: 4px solid #fff; box-sizing: border-box; z-index: 2;
  }
  #mystery-crate .crate-star {
    position: absolute; left: 50%; top: 112px; transform: translateX(-50%); font-size: 46px; z-index: 2;
    filter: drop-shadow(0 2px 0 rgba(0,0,0,0.15));
  }
  #mystery-crate .crate-crack { position: absolute; z-index: 6; font-size: 30px; opacity: 0; pointer-events: none; }
  #mystery-crate .crate-crack.c1 { left: 30px; top: 104px; }
  #mystery-crate .crate-crack.c2 { right: 26px; top: 136px; }
  #mystery-crate.taps-1 .crate-crack.c1, #mystery-crate.taps-2 .crate-crack { opacity: 1; }
  #mystery-crate.taps-1 { animation: crateWobble 0.55s ease-in-out; }
  #mystery-crate.taps-2 { animation: crateShake 0.6s ease-in-out; }
  #mystery-crate.taps-2 .crate-box, #mystery-crate.taps-2 .crate-lid { box-shadow: 0 0 34px 10px rgba(255,214,60,0.85), inset 0 -12px 0 rgba(0,0,0,0.12); }
  @keyframes crateWobble { 0%,100% { transform: rotate(0); } 20% { transform: rotate(-9deg) scale(1.04); } 40% { transform: rotate(8deg); } 60% { transform: rotate(-5deg); } 80% { transform: rotate(3deg); } }
  @keyframes crateShake { 0%,100% { transform: translateX(0) scale(1); } 15% { transform: translateX(-12px) rotate(-6deg) scale(1.06); } 30% { transform: translateX(12px) rotate(6deg) scale(1.06); } 45% { transform: translateX(-10px) rotate(-5deg); } 60% { transform: translateX(10px) rotate(5deg); } 75% { transform: translateX(-5px); } }
  #mystery-crate.burst .crate-lid { transform: translate(-40px, -120px) rotate(-35deg); opacity: 0; }
  #mystery-crate.burst .crate-bow { transform: translateX(-50%) translate(50px, -130px) rotate(40deg); opacity: 0; }
  #mystery-crate.burst .crate-ribbon-v { opacity: 0; }
  #mystery-crate.burst .crate-star { opacity: 0; }
  #mystery-crate.burst .crate-crack { opacity: 0; }
  #mystery-crate.burst .crate-box { transform: scale(1.04, 0.9); }
  #mystery-crate.burst { cursor: default; }
  #mystery-crate .crate-prize {
    position: absolute; left: 50%; top: 30px; transform: translateX(-50%) scale(0); z-index: 7;
    width: 132px; height: 132px; border-radius: 50%; display: grid; place-items: center; font-size: 78px;
    background: radial-gradient(circle, #FFFBE6 0%, #FFE680 60%, #FFC21A 100%); border: 6px solid #fff; box-sizing: border-box;
    box-shadow: 0 0 40px 12px rgba(255,214,60,0.8);
  }
  #mystery-crate.burst .crate-prize { animation: prizeRise 0.7s 0.15s cubic-bezier(0.2, 1.5, 0.4, 1) forwards; }
  @keyframes prizeRise { 0% { transform: translateX(-50%) translateY(60px) scale(0); } 100% { transform: translateX(-50%) translateY(-40px) scale(1); } }
  #crate-pips { display: flex; gap: 16px; height: 26px; align-items: center; }
  #crate-pips .crate-pip {
    width: 22px; height: 22px; border-radius: 50%; border: 4px solid #fff; background: rgba(255,255,255,0.25);
    box-sizing: border-box; transition: transform 0.2s, background 0.2s;
  }
  #crate-pips .crate-pip.on { background: #FFD93D; transform: scale(1.2); box-shadow: 0 0 10px rgba(255,217,61,0.9); }
  #crate-reward-actions { display: none; gap: 22px; align-items: center; justify-content: center; margin-top: 26px; }
  #mystery-crate-overlay.revealed #crate-reward-actions { display: flex; animation: cratePopIn 0.45s 0.3s both; }
  #mystery-crate-overlay.revealed #crate-pips { display: none; }
  #btn-crate-equip, #btn-crate-done {
    width: 92px; height: 92px; border-radius: 50%; border: 5px solid #fff; font-size: 48px; cursor: pointer;
    display: grid; place-items: center; box-shadow: 0 10px 22px rgba(0,0,0,0.28); -webkit-tap-highlight-color: transparent;
  }
  #btn-crate-equip { background: linear-gradient(180deg, #FFE27A, #FFC21A); }
  #btn-crate-equip.equipped { box-shadow: 0 0 0 5px #4CC764, 0 10px 22px rgba(0,0,0,0.28); }
  #btn-crate-done { background: linear-gradient(180deg, #56DB72, #34B752); }
  #btn-crate-equip:active, #btn-crate-done:active { transform: scale(0.92); }
  @media (max-height: 460px) {
    #mystery-crate-overlay .crate-stage { gap: 10px; }
    #mystery-crate { width: 180px; height: 172px; }
    #mystery-crate .crate-box { height: 112px; left: 16px; right: 16px; }
    #mystery-crate .crate-lid, #mystery-crate .crate-ribbon-v { top: 30px; }
    #mystery-crate .crate-star { top: 86px; font-size: 36px; }
    #mystery-crate .crate-prize { width: 104px; height: 104px; font-size: 60px; top: 24px; }
    #crate-reward-actions { margin-top: 14px; }
    #btn-crate-equip, #btn-crate-done { width: 72px; height: 72px; font-size: 38px; }
  }

  /* v64 Wave 3B: real 3D Mystery Crate — transparent overlay, no opaque box */
  #mystery-crate-overlay.crate3d {
    background: radial-gradient(ellipse at 50% 42%, rgba(255,255,255,0.10) 0%, rgba(20,34,48,0.10) 70%, rgba(20,34,48,0.22) 100%);
    backdrop-filter: none; -webkit-backdrop-filter: none;
    align-items: stretch; justify-content: stretch;
  }
  #mystery-crate-overlay.crate3d .crate-stage {
    position: absolute; inset: 0; display: block; animation: none;
  }
  #mystery-crate-overlay.crate3d #mystery-crate {
    position: absolute; left: 50%; top: 46%; transform: translate(-50%, -50%);
    width: min(86vw, 460px); height: min(58vh, 520px); filter: none;
  }
  #mystery-crate-overlay.crate3d #mystery-crate > span { display: none !important; }
  #mystery-crate-overlay.crate3d #crate-pips {
    position: absolute; left: 50%; transform: translateX(-50%);
    top: var(--crate-pip-top, 68%); justify-content: center;
    padding: 6px 14px; border-radius: 999px; background: rgba(255,255,255,0.55);
  }
  #mystery-crate-overlay.crate3d #crate-reward-actions {
    position: absolute; left: 50%; bottom: max(14px, env(safe-area-inset-bottom));
    transform: translateX(-50%); margin-top: 0; gap: 18px;
  }
  #mystery-crate-overlay.crate3d #btn-crate-equip, #mystery-crate-overlay.crate3d #btn-crate-done {
    width: 78px; height: 78px; font-size: 42px;
  }
  #mystery-crate-overlay.crate3d.revealed #crate-pips { display: none; }
  body:has(#mystery-crate-overlay.open) #garage-drawer,
  body:has(#mystery-crate-overlay.open) #garage-top-nav,
  body:has(#mystery-crate-overlay.open) #build-banner,
  body:has(#mystery-crate-overlay.open) #garage-step-dots,
  body:has(#mystery-crate-overlay.open) #btn-paint-rotate { visibility: hidden !important; }
  @media (max-height: 460px) {
    #mystery-crate-overlay.crate3d #mystery-crate { width: min(60vw, 420px); height: 62vh; top: 42%; }
    #mystery-crate-overlay.crate3d #btn-crate-equip, #mystery-crate-overlay.crate3d #btn-crate-done { width: 62px; height: 62px; font-size: 34px; }
    #mystery-crate-overlay.crate3d #crate-reward-actions { bottom: 8px; }
  }
  .party-horn-btn { background: linear-gradient(180deg, #FFD6F5 0%, #FF8FE0 50%, #C77DFF 100%) !important; }
`;

export function createGarageWave3(ctx) {
  const { audio, playerRig, artUrl, scene, camera } = ctx;
  const state = loadState();
  const save = () => { try { localStorage.setItem(WAVE3_KEY, JSON.stringify(state)); } catch {} };

  const style = document.createElement('style');
  style.id = 'wave3-style';
  style.textContent = CSS;
  document.head.appendChild(style);

  // ---------- Star Jar ----------
  const jar = document.createElement('button');
  jar.id = 'star-jar';
  jar.type = 'button';
  jar.setAttribute('aria-label', 'Star jar');
  jar.innerHTML = '<span class="jar-lid"></span><span class="jar-glass"><span class="jar-shine"></span>'
    + '<span class="jar-slot" data-slot="0">☆</span><span class="jar-slot" data-slot="1">☆</span><span class="jar-slot" data-slot="2">☆</span>'
    + '</span><span class="jar-gift">🎁</span>';
  document.body.appendChild(jar);

  // ---------- Parent gate ----------
  const gate = document.createElement('button');
  gate.id = 'btn-parent-gate';
  gate.type = 'button';
  gate.setAttribute('aria-label', 'Parents: press and hold');
  const RING_R = 25;
  const RING_C = 2 * Math.PI * RING_R;
  gate.innerHTML = '<svg viewBox="0 0 56 56" aria-hidden="true"><circle class="gate-ring" cx="28" cy="28" r="' + RING_R + '"/></svg><span class="gate-ico">⚙️</span>';
  document.body.appendChild(gate);
  const ring = gate.querySelector('.gate-ring');
  ring.style.strokeDasharray = String(RING_C);
  ring.style.strokeDashoffset = String(RING_C);

  const parent = document.createElement('div');
  parent.id = 'parent-modal';
  parent.setAttribute('role', 'dialog');
  parent.setAttribute('aria-label', 'Parent Settings');
  parent.innerHTML = '<div class="parent-card">'
    + '<button class="parent-close" id="btn-parent-close" aria-label="Close">✕</button>'
    + '<div class="parent-title"><span>⚙️</span><span>Parents</span></div>'
    + '<div class="parent-sec"><p class="parent-label">Age</p><div class="age-toggle">'
    + '<button class="age-btn" data-age="explorer" id="btn-age-explorer"><span class="age-ico">🧸</span><span>3–4 Explorer</span></button>'
    + '<button class="age-btn" data-age="builder" id="btn-age-builder"><span class="age-ico">🛠️</span><span>5–6 Builder</span></button>'
    + '</div></div>'
    + '<div class="parent-sec"><p class="parent-label">Sound</p><div class="audio-row">'
    + '<button class="audio-toggle" id="btn-toggle-music" aria-label="Music"><span>🎵</span><span class="tog-state">ON</span></button>'
    + '<button class="audio-toggle" id="btn-toggle-sfx" aria-label="Sound effects"><span>🔊</span><span class="tog-state">ON</span></button>'
    + '</div></div>'
    + '</div>';
  document.body.appendChild(parent);

  // ---------- Mystery Crate ----------
  const overlay = document.createElement('div');
  overlay.id = 'mystery-crate-overlay';
  overlay.innerHTML = '<div class="crate-stage">'
    + '<button id="mystery-crate" type="button" aria-label="Mystery crate">'
    + '<span class="crate-box"></span><span class="crate-star">⭐</span><span class="crate-ribbon-v"></span>'
    + '<span class="crate-lid"></span><span class="crate-bow"><i></i></span>'
    + '<span class="crate-crack c1">✨</span><span class="crate-crack c2">✨</span>'
    + '<span class="crate-prize">🎁</span>'
    + '</button>'
    + '<div id="crate-pips" aria-label="Tap progress"><span class="crate-pip"></span><span class="crate-pip"></span><span class="crate-pip"></span></div>'
    + '<div id="crate-reward-actions">'
    + '<button id="btn-crate-equip" type="button" aria-label="Use reward">✨</button>'
    + '<button id="btn-crate-done" type="button" aria-label="Yay">✅</button>'
    + '</div></div>';
  document.body.appendChild(overlay);
  const crate = overlay.querySelector('#mystery-crate');
  const prize = crate.querySelector('.crate-prize');
  const pips = [...overlay.querySelectorAll('.crate-pip')];
  const equipBtn = overlay.querySelector('#btn-crate-equip');

  let crateOpen = false;
  let crateTaps = 0;
  let crateBurst = false;
  let pendingReward = null;
  let flying = 0;

  function renderJar(popSlot = -1) {
    jar.querySelectorAll('.jar-slot').forEach((s, i) => {
      const full = i < state.stars;
      s.classList.toggle('full', full);
      s.textContent = full ? '⭐' : '☆';
      if (i === popSlot) { s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); }
    });
    jar.classList.toggle('ready', state.stars >= STARS_PER_CRATE && !crateOpen);
    jar.dataset.stars = String(state.stars);
  }

  function bounceJar() {
    jar.classList.remove('bounce'); void jar.offsetWidth;
    jar.classList.add('bounce');
    setTimeout(() => jar.classList.remove('bounce'), 600);
  }

  function flyStar(from, onLand) {
    const jr = jar.getBoundingClientRect();
    const end = jr.width ? { x: jr.left + jr.width / 2, y: jr.top + jr.height / 2 } : { x: window.innerWidth - 40, y: 150 };
    const start = from || { x: window.innerWidth * 0.5, y: window.innerHeight * 0.4 };
    const el = document.createElement('div');
    el.className = 'flying-star-v63';
    el.textContent = '⭐';
    el.style.left = start.x + 'px';
    el.style.top = start.y + 'px';
    document.body.appendChild(el);
    const ctrl = { x: (start.x + end.x) / 2, y: Math.min(start.y, end.y) - 150 };
    const dur = 1100;
    const t0 = performance.now();
    flying += 1;
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const x = (1 - e) * (1 - e) * start.x + 2 * (1 - e) * e * ctrl.x + e * e * end.x;
      const y = (1 - e) * (1 - e) * start.y + 2 * (1 - e) * e * ctrl.y + e * e * end.y;
      const sc = t < 0.25 ? 0.4 + t * 3.2 : 1.2 - (t - 0.25) * 0.8;
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.transform = 'translate(-50%, -50%) scale(' + sc.toFixed(3) + ') rotate(' + (t * 360).toFixed(1) + 'deg)';
      if (t < 1) requestAnimationFrame(step);
      else {
        el.remove();
        flying -= 1;
        if (onLand) onLand();
      }
    };
    requestAnimationFrame(step);
  }

  // Award 1 star for finishing a Checkup station.
  function awardStar(station = 'checkup', from = null) {
    if (crateOpen) return false;
    if (state.stars >= STARS_PER_CRATE) {
      // Jar already full and crate waiting: nudge the jar and bring the crate back.
      bounceJar();
      setTimeout(() => openCrate(), 500);
      return false;
    }
    const slot = state.stars;
    state.stars += 1;
    save();
    lastAward = station;
    try { audio.playStarChime(slot + 2); } catch {}
    flyStar(from, () => {
      renderJar(slot);
      bounceJar();
      try { audio.playBubblePop(0.9); } catch {}
      if (state.stars >= STARS_PER_CRATE) setTimeout(() => openCrate(), 650);
    });
    return true;
  }
  let lastAward = null;

  function openCrate() {
    if (crateOpen || state.stars < STARS_PER_CRATE) return;
    crateOpen = true;
    crateTaps = 0;
    crateBurst = false;
    pendingReward = null;
    crate.className = '';
    overlay.classList.remove('revealed');
    pips.forEach((p) => p.classList.remove('on'));
    overlay.classList.add('open');
    renderJar();
    showCrate3D(); // v64: Rig's real 3D crate in front of the car
    try { audio.playPopStamp(1.2); } catch {}
  }

  function burstConfetti(n = 60) {
    if (!ctx.spawnSplatter) return;
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.42;
    const colors = [0xFF595E, 0xFFCA3A, 0x8AC926, 0x1982C4, 0x9B6BFF, 0xFF6FB5];
    const k = Math.max(1, Math.ceil(n / 8));
    for (let i = 0; i < k; i++) ctx.spawnSplatter(cx + (Math.random() - 0.5) * 200, cy + (Math.random() - 0.5) * 120, colors[i % colors.length], 8);
  }

  function nextReward() {
    const locked = BONUS_REWARDS.filter((r) => !state.rewards.includes(r.id));
    if (locked.length) return locked[0];
    return BONUS_REWARDS[state.cratesOpened % BONUS_REWARDS.length];
  }

  function tapCrate() {
    if (!crateOpen || crateBurst) return;
    crateTaps += 1;
    pips.forEach((p, i) => p.classList.toggle('on', i < crateTaps));
    crate.classList.remove('taps-1', 'taps-2');
    void crate.offsetWidth;
    if (crateTaps === 1) {
      crate.classList.add('taps-1');
      if (crate3.shown) { crate3.hopT = 0; crate3.hopAmp = 0.24; crate3.wobT = 0; crate3.wobAmp = 0.13; crateSparkle(3); }
      try { audio.playPopStamp(1.0); } catch {}
      burstConfetti(8);
    } else if (crateTaps === 2) {
      crate.classList.add('taps-2');
      if (crate3.shown) { crate3.hopT = 0; crate3.hopAmp = 0.46; crate3.wobT = 0; crate3.wobAmp = 0.2; crate3.glowTarget = 1; crateSparkle(6); }
      try { audio.playPopStamp(1.25); audio.playStarChime(3); } catch {}
      burstConfetti(14);
    } else {
      crateBurst = true;
      crate.classList.add('burst');
      if (crate3.shown) { crate3.hopT = 0; crate3.hopAmp = 0.18; crate3.glowTarget = 1.4; crateSparkle(8); }
      pendingReward = nextReward();
      if (!state.rewards.includes(pendingReward.id)) state.rewards.push(pendingReward.id);
      state.cratesOpened += 1;
      state.stars = 0;
      save();
      prize.textContent = pendingReward.icon;
      burstConfetti(64);
      try { audio.playLapChime(); audio.playStarChime(6); } catch {}
      if (ctx.hopCar) ctx.hopCar(0.4);
      equipBtn.textContent = pendingReward.icon;
      equipBtn.setAttribute('aria-label', pendingReward.label);
      applyReward(pendingReward.id, { quiet: true });
      equipBtn.classList.add('equipped');
      setTimeout(() => overlay.classList.add('revealed'), 450);
      renderJar();
    }
  }

  function closeCrate() {
    if (!crateBurst) return;
    overlay.classList.remove('open', 'revealed');
    crateOpen = false;
    crateBurst = false;
    hideCrate3D();
    renderJar();
    try { audio.playFairyChime && audio.playFairyChime(); } catch {}
  }

  crate.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { audio.unlock(); } catch {} tapCrate(); });
  overlay.addEventListener('pointerdown', (e) => {
    if (e.target.closest && e.target.closest('#crate-reward-actions')) return;
    if (!crateOpen || crateBurst) return;
    e.preventDefault();
    try { audio.unlock(); } catch {}
    tapCrate();
  });
  overlay.querySelector('#btn-crate-done').addEventListener('click', (e) => { e.stopPropagation(); closeCrate(); });
  equipBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (pendingReward) applyReward(pendingReward.id);
    burstConfetti(24);
  });
  jar.addEventListener('click', (e) => {
    e.stopPropagation();
    try { audio.unlock(); } catch {}
    if (state.stars >= STARS_PER_CRATE) openCrate();
    else { bounceJar(); try { audio.playBubblePop(0.6 + state.stars * 0.15); } catch {} }
  });

  // ---------- Bonus rewards ----------
  let bonusStar = null;
  function ensureBonusStar() {
    if (bonusStar) return bonusStar;
    const tex = new THREE.TextureLoader().load(artUrl('stickers/sticker_star.png?v=70'));
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xFFF1A8, transparent: true, alphaTest: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, side: THREE.DoubleSide });
    bonusStar = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), mat);
    bonusStar.name = 'bonus_super_star_sticker';
    bonusStar.renderOrder = 5;
    bonusStar.rotation.x = -Math.PI / 2;
    bonusStar.position.set(0, 1.0, -0.95);
    playerRig.root.add(bonusStar);
    const hood = playerRig.root.getObjectByName('hood_paint');
    if (hood) {
      playerRig.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(hood);
      if (Number.isFinite(box.max.y) && box.max.y > box.min.y - 1) {
        const c = box.getCenter(new THREE.Vector3());
        bonusStar.position.copy(playerRig.root.worldToLocal(new THREE.Vector3(c.x, box.max.y + 0.025, c.z)));
      }
    }
    bonusStar.visible = false;
    return bonusStar;
  }

  function applyReward(id, { quiet = false } = {}) {
    state.equipped[id] = true;
    save();
    if (id === 'goldPaint') {
      if (ctx.paintAll) ctx.paintAll(0xFFC928);
      sparkleCar(0xFFE680);
    } else if (id === 'rainbowRims') {
      if (ctx.rainbowRims) ctx.rainbowRims(RAINBOW);
      sparkleCar(0xFF9F1C);
    } else if (id === 'partyHorn') {
      if (ctx.equipHorn) ctx.equipHorn('party');
      syncPartyHornButton();
      if (!quiet) { try { audio.playHorn('party'); } catch {} }
    } else if (id === 'starSticker') {
      ensureBonusStar().visible = true;
      sparkleCar(0xFFF1A8);
    } else if (id === 'confettiBoost') {
      if (!quiet) burstConfetti(48);
    }
    if (!quiet) { try { audio.playStarChime(4); } catch {} if (ctx.hopCar) ctx.hopCar(0.3); }
  }

  function sparkleCar(color) {
    if (!ctx.spawnSplatter) return;
    const cx = window.innerWidth * 0.5, cy = window.innerHeight * 0.42;
    for (let i = 0; i < 3; i++) ctx.spawnSplatter(cx + (i - 1) * 70, cy, color, 8);
  }

  function syncPartyHornButton() {
    const unlocked = state.rewards.includes('partyHorn');
    let btn = document.querySelector('.horn-pick-btn[data-horn="party"]');
    if (unlocked && !btn) {
      const row = document.querySelector('.horn-pick-btn[data-horn="yawn"]');
      if (row && row.parentElement) {
        btn = document.createElement('button');
        btn.className = 'horn-pick-btn party-horn-btn';
        btn.dataset.horn = 'party';
        btn.setAttribute('aria-label', 'Turbo Party Horn');
        btn.innerHTML = '<span class="horn-ico">📯</span>';
        row.parentElement.appendChild(btn);
        btn.addEventListener('click', () => { try { audio.unlock(); } catch {} if (ctx.chooseHorn) ctx.chooseHorn('party', btn); });
      }
    }
    if (btn && ctx.getHorn) btn.classList.toggle('active', ctx.getHorn() === 'party');
  }

  function restoreRewards() {
    if (state.equipped.starSticker && state.rewards.includes('starSticker')) ensureBonusStar().visible = true;
    if (state.equipped.rainbowRims && state.rewards.includes('rainbowRims') && ctx.rainbowRims) ctx.rainbowRims(RAINBOW);
    syncPartyHornButton();
  }

  function onHonk() {
    if (state.equipped.confettiBoost && state.rewards.includes('confettiBoost')) burstConfetti(32);
    else if (ctx.getHorn && ctx.getHorn() === 'party') burstConfetti(16);
  }

  // ---------- Parent gate hold ----------
  let holdStart = 0;
  let holdRAF = 0;
  let holdPointer = null;
  let holdTimer = 0;
  function setRing(p) { ring.style.strokeDashoffset = String(RING_C * (1 - Math.max(0, Math.min(1, p)))); }
  function cancelHold() {
    if (holdRAF) cancelAnimationFrame(holdRAF);
    holdRAF = 0;
    if (holdTimer) clearTimeout(holdTimer);
    holdTimer = 0;
    holdStart = 0;
    holdPointer = null;
    gate.classList.remove('holding');
    setRing(0);
  }
  function tickHold(now) {
    if (!holdStart) return;
    const p = (performance.now() - holdStart) / PARENT_HOLD_MS;
    setRing(p);
    if (p >= 1) {
      cancelHold();
      gate.classList.remove('done'); void gate.offsetWidth; gate.classList.add('done');
      openParent();
      return;
    }
    holdRAF = requestAnimationFrame(tickHold);
  }
  gate.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (holdStart) return;
    holdPointer = e.pointerId;
    try { gate.setPointerCapture(e.pointerId); } catch {}
    try { audio.unlock(); } catch {}
    holdStart = performance.now();
    holdTimer = setTimeout(() => { if (holdStart && performance.now() - holdStart >= PARENT_HOLD_MS - 5) { cancelHold(); gate.classList.remove('done'); void gate.offsetWidth; gate.classList.add('done'); openParent(); } }, PARENT_HOLD_MS);
    gate.classList.add('holding');
    holdRAF = requestAnimationFrame(tickHold);
  });
  const release = (e) => {
    if (holdPointer != null && e && e.pointerId !== holdPointer) return;
    cancelHold();
  };
  gate.addEventListener('pointerup', release);
  gate.addEventListener('pointercancel', release);
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
  window.addEventListener('blur', () => cancelHold());
  gate.addEventListener('contextmenu', (e) => e.preventDefault());
  gate.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });

  function syncParentUI() {
    parent.querySelectorAll('.age-btn').forEach((b) => b.classList.toggle('active', b.dataset.age === state.ageBand));
    const m = parent.querySelector('#btn-toggle-music');
    const s = parent.querySelector('#btn-toggle-sfx');
    m.classList.toggle('off', !state.music);
    s.classList.toggle('off', !state.sfx);
    m.querySelector('.tog-state').textContent = state.music ? 'ON' : 'OFF';
    s.querySelector('.tog-state').textContent = state.sfx ? 'ON' : 'OFF';
    s.querySelector('span').textContent = state.sfx ? '🔊' : '🔇';
  }
  function applyAudioPrefs() {
    try { if (audio.setMusicEnabled) audio.setMusicEnabled(state.music); } catch {}
    try { if (audio.setSfxEnabled) audio.setSfxEnabled(state.sfx); } catch {}
  }
  function applyAgeBand() {
    window.__ageBand = state.ageBand;
    if (ctx.onAgeBand) ctx.onAgeBand(state.ageBand);
  }
  function openParent() {
    syncParentUI();
    parent.classList.add('open');
    try { audio.playPopStamp(1.1); } catch {}
  }
  function closeParent() { parent.classList.remove('open'); }
  parent.querySelector('#btn-parent-close').addEventListener('click', closeParent);
  parent.addEventListener('pointerdown', (e) => { if (e.target === parent) closeParent(); });
  parent.querySelectorAll('.age-btn').forEach((b) => b.addEventListener('click', () => {
    state.ageBand = b.dataset.age === 'builder' ? 'builder' : 'explorer';
    save(); applyAgeBand(); syncParentUI();
    try { audio.playPopStamp(1.0); } catch {}
  }));
  parent.querySelector('#btn-toggle-music').addEventListener('click', () => {
    state.music = !state.music; save(); applyAudioPrefs(); syncParentUI();
    try { audio.playPopStamp(1.0); } catch {}
  });
  parent.querySelector('#btn-toggle-sfx').addEventListener('click', () => {
    state.sfx = !state.sfx; save(); applyAudioPrefs(); syncParentUI();
    if (state.sfx) { try { audio.playPopStamp(1.0); } catch {} }
  });

  // ======================================================================
  // v64 Wave 3B: 3D Mystery Crate (prop_mystery_crate.glb)
  // ======================================================================
  const w3loader = new GLTFLoader();
  function loadProp3(name) {
    return new Promise((resolve) => {
      w3loader.load(artUrl('props/' + name + '.glb?v=70'), (gltf) => {
        const m = gltf.scene;
        m.traverse((o) => {
          if (o.isMesh) {
            o.geometry = dequantizeGeometry(o.geometry);
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        resolve(m);
      }, undefined, (err) => { console.warn('[Wave3B] load failed', name, err); resolve(null); });
    });
  }

  const crate3 = {
    root: null, model: null, lid: null, star: null, ready: false,
    hopT: -1, hopAmp: 0.22, wobT: -1, wobAmp: 0.12, glow: 0, glowTarget: 0,
    lidT: 0, starT: 0, spin: 0, light: null, shown: false,
  };
  crate3.root = new THREE.Group();
  crate3.root.name = 'wave3b_mystery_crate';
  crate3.root.visible = false;
  scene.add(crate3.root);
  crate3.light = new THREE.PointLight(0xFFD54A, 0, 6, 1.6);
  crate3.light.position.set(0, 1.4, 0.6);
  crate3.root.add(crate3.light);
  const crateBase = new THREE.Vector3();
  const _cv = new THREE.Vector3();

  loadProp3('prop_mystery_crate').then((m) => {
    if (!m) return;
    crate3.model = m;
    crate3.lid = m.getObjectByName('crate_lid');
    crate3.star = m.getObjectByName('crate_star');
    // Rig: crate faces +Z; the Garage camera looks from the front (-Z), so turn it around.
    m.rotation.y = Math.PI;
    crate3.root.add(m);
    crate3.ready = true;
    overlay.classList.add('crate3d');
    if (crateOpen) showCrate3D();
  });

  function placeCrate3D() {
    playerRig.root.updateMatrixWorld(true);
    // On the road pad in front of the car (car front = local -Z), centred.
    _cv.set(0, 0.045, -3.35);
    playerRig.root.localToWorld(_cv);
    crate3.root.position.copy(_cv);
    const q = new THREE.Quaternion();
    playerRig.root.getWorldQuaternion(q);
    crate3.root.quaternion.copy(q);
    crateBase.copy(crate3.root.position);
  }

  function resetCrate3D() {
    crate3.hopT = -1; crate3.wobT = -1; crate3.glow = 0; crate3.glowTarget = 0;
    crate3.lidT = 0; crate3.starT = 0; crate3.spin = 0;
    if (crate3.lid) crate3.lid.rotation.x = 0;
    if (crate3.star) { crate3.star.position.y = 0.53; crate3.star.rotation.y = 0; }
    if (crate3.model) { crate3.model.position.y = 0; crate3.model.rotation.z = 0; crate3.model.scale.setScalar(0.01); }
    crate3.popT = 0;
  }
  crate3.popT = -1;

  function showCrate3D() {
    if (!crate3.ready) return;
    placeCrate3D();
    resetCrate3D();
    crate3.root.visible = true;
    crate3.shown = true;
    overlay.classList.add('crate3d');
  }
  function hideCrate3D() {
    crate3.root.visible = false;
    crate3.shown = false;
  }

  function crateSparkle(n = 3) {
    if (!ctx.spawnFairySparkle || !crate3.shown) return;
    const p = crate3.root.getWorldPosition(new THREE.Vector3());
    for (let i = 0; i < n; i++) ctx.spawnFairySparkle(new THREE.Vector3(p.x + (Math.random() - 0.5) * 1.4, p.y + 0.9 + Math.random() * 0.8, p.z + (Math.random() - 0.5) * 1.0));
  }

  function updateCrate3D(dt, time) {
    if (!crate3.shown || !crate3.model) return;
    // Wall-clock step so hops / lid / star finish on time even when frames are slow (dt is capped at 50 ms).
    const nowMs = performance.now();
    dt = crate3.lastMs ? Math.min(0.25, (nowMs - crate3.lastMs) / 1000) : dt;
    crate3.lastMs = nowMs;
    const m = crate3.model;
    // pop-in
    if (crate3.popT >= 0 && crate3.popT < 1) {
      crate3.popT = Math.min(1, crate3.popT + dt / 0.45);
      const t = crate3.popT;
      const s = t < 1 ? 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2) : 1; // easeOutBack-ish
      m.scale.setScalar(Math.max(0.01, s));
    }
    let y = 0, rz = 0, sq = 1;
    if (crate3.hopT >= 0) {
      crate3.hopT += dt;
      const t = crate3.hopT / 0.5;
      if (t >= 1) crate3.hopT = -1;
      else { y = Math.sin(t * Math.PI) * crate3.hopAmp; sq = 1 + Math.sin(t * Math.PI) * 0.06; }
    }
    if (crate3.wobT >= 0) {
      crate3.wobT += dt;
      const t = crate3.wobT / 0.6;
      if (t >= 1) crate3.wobT = -1;
      else rz = Math.sin(t * Math.PI * 4) * crate3.wobAmp * (1 - t);
    }
    m.position.y = y;
    m.rotation.z = rz;
    m.scale.y = (crate3.popT >= 0 && crate3.popT < 1 ? m.scale.x : 1) * (2 - sq);
    // glow
    crate3.glow += (crate3.glowTarget - crate3.glow) * Math.min(1, dt * 6);
    crate3.light.intensity = crate3.glow * (2.2 + Math.sin(time * 6) * 0.4);
    // lid + star
    if (crateBurst) {
      crate3.lidT = Math.min(1, crate3.lidT + dt / 0.7);
      const le = 1 - Math.pow(1 - crate3.lidT, 3);
      if (crate3.lid) crate3.lid.rotation.x = -1.75 * le;
      if (crate3.lidT > 0.35) crate3.starT = Math.min(1, crate3.starT + dt / 0.9);
      const se = crate3.starT < 1 ? 1 + 1.6 * Math.pow(crate3.starT - 1, 3) + 0.6 * Math.pow(crate3.starT - 1, 2) : 1;
      if (crate3.star) {
        crate3.star.position.y = 0.53 + (1.83 - 0.53) * se + (crate3.starT >= 1 ? Math.sin(time * 3) * 0.05 : 0);
        crate3.spin += dt * (crate3.starT < 1 ? 7 : 1.6);
        crate3.star.rotation.y = crate3.spin;
      }
    }
    placePips();
  }

  // Put the tap pips just under the projected crate.
  let lastPipTop = -1;
  function placePips() {
    if (!crate3.shown || crateBurst) return;
    const p = crate3.root.localToWorld(new THREE.Vector3(0, 0, 0.95));
    p.project(camera);
    const sy = (1 - p.y) * 0.5 * window.innerHeight + 14;
    const top = Math.max(window.innerHeight * 0.5, Math.min(window.innerHeight - 70, sy));
    if (Math.abs(top - lastPipTop) > 1) { lastPipTop = top; overlay.style.setProperty('--crate-pip-top', top.toFixed(0) + 'px'); }
  }

  function crateCamera(desiredCam, desiredLook, { w, h, isLandMobile }) {
    playerRig.root.updateMatrixWorld(true);
    const portrait = w <= 680 && !isLandMobile;
    const c = crate3.root.getWorldPosition(new THREE.Vector3());
    // view from the car's front side, slightly off-centre 3/4
    const dir = new THREE.Vector3(0.28, 0, -0.96).transformDirection(playerRig.root.matrixWorld).normalize();
    const dist = isLandMobile ? 5.2 : (portrait ? 6.4 : 5.8);
    desiredCam.copy(c).addScaledVector(dir, dist);
    desiredCam.y = isLandMobile ? 2.6 : 3.0;
    desiredLook.copy(c);
    desiredLook.y = isLandMobile ? 1.15 : 1.25;
  }

  // ======================================================================
  // v64 Wave 3B: Cargo Load-Up (Checkup > 📦)
  // Rear 3-bay rack on the rear deck; tap any piece -> flies into its matching
  // colour+shape bay with a spoken count. Loaded cargo rides along on Sunny Road.
  // ======================================================================
  const CARGO_PIECES = [
    { id: 'apple', bay: 'bay_apple', prop: 'prop_cargo_apple' },
    { id: 'gift', bay: 'bay_gift', prop: 'prop_cargo_gift' },
    { id: 'cone', bay: 'bay_cone', prop: 'prop_cargo_cone' },
  ];
  const COUNT_WORDS = ['One!', 'Two!', 'Three!'];
  const cargo = {
    ready: false, active: false, queue: [], rack: null, bays: {}, pieces: {}, rings: {},
    loaded: new Set(), fly: null, awarded: false, pulseT: 0, bounce: {},
  };
  try {
    const saved = ctx.getSavedCargo ? ctx.getSavedCargo() : null;
    if (Array.isArray(saved)) saved.forEach((id) => { if (CARGO_PIECES.some((c) => c.id === id)) cargo.loaded.add(id); });
  } catch {}
  cargo.awarded = cargo.loaded.size === 3;

  const cargoPanel = document.createElement('div');
  cargoPanel.className = 'garage-subtray';
  cargoPanel.dataset.panel = 'cargo';
  cargoPanel.setAttribute('role', 'group');
  cargoPanel.setAttribute('aria-label', 'Cargo Load-Up');
  const APPLE_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="rgba(255,255,255,0.28)"/><path d="M32 20c-5-6-16-5-18 4-2 9 4 24 11 25 3 0 5-2 7-2s4 2 7 2c7-1 13-16 11-25-2-9-13-10-18-4z" fill="#E5262B" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><path d="M32 20c0-5 2-8 5-10" fill="none" stroke="#6B3E1E" stroke-width="3.5" stroke-linecap="round"/><path d="M35 13c4-4 9-3 11-1-2 4-7 5-11 1z" fill="#4CC764" stroke="#fff" stroke-width="1.5"/><ellipse cx="24" cy="30" rx="3" ry="5" fill="rgba(255,255,255,0.55)" transform="rotate(20 24 30)"/></svg>';
  const GIFT_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="4" y="4" width="56" height="56" rx="9" fill="rgba(255,255,255,0.30)"/><rect x="12" y="26" width="40" height="26" rx="4" fill="#7FE0C3" stroke="#fff" stroke-width="2.5"/><rect x="9" y="19" width="46" height="10" rx="3" fill="#FF9ECF" stroke="#fff" stroke-width="2.5"/><rect x="28" y="19" width="8" height="33" fill="#FF7DBF" stroke="#fff" stroke-width="2"/><path d="M32 19c-3-9-14-9-12-2 1 3 7 3 12 2zm0 0c3-9 14-9 12-2-1 3-7 3-12 2z" fill="#FF9ECF" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><rect x="15" y="30" width="5" height="16" rx="2" fill="rgba(255,255,255,0.5)"/></svg>';
  const CONE_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 5 50 50H14z" fill="#FF8A1F" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><path d="M25.6 21h12.8l2.3 6H23.3z" fill="#fff"/><path d="M20.6 34h22.8l2.3 6H18.3z" fill="#fff"/><rect x="7" y="49" width="50" height="9" rx="3" fill="#FF7A12" stroke="#fff" stroke-width="2.5"/><path d="M30 14 24 44" stroke="rgba(255,255,255,0.45)" stroke-width="3" stroke-linecap="round"/></svg>';
  cargoPanel.innerHTML = '<div class="cargo-pick-row" id="cargo-pick-row">'
    + '<button class="cargo-piece-btn cargo-apple" data-cargo="apple" type="button" aria-label="Red apple">' + APPLE_SVG + '</button>'
    + '<button class="cargo-piece-btn cargo-gift" data-cargo="gift" type="button" aria-label="Mint gift box">' + GIFT_SVG + '</button>'
    + '<button class="cargo-piece-btn cargo-cone" data-cargo="cone" type="button" aria-label="Orange traffic cone">' + CONE_SVG + '</button>'
    + '</div>'
    + '<div class="cargo-done-row" id="cargo-done-row" style="display:none">'
    + '<button id="btn-cargo-again" class="cargo-again-btn" type="button" aria-label="Unload and play again">🔁</button>'
    + '<button id="btn-cargo-drive" class="next-step-pill next-go-pill" type="button" aria-label="Drive"><span class="next-go-icon">🚗</span><span class="next-go-arrow">➔</span></button>'
    + '</div>';
  const drawerEl = document.getElementById('garage-drawer');
  const fuelPanel = drawerEl ? drawerEl.querySelector('.garage-subtray[data-panel="fuel"]') : null;
  if (fuelPanel) fuelPanel.after(cargoPanel); else if (drawerEl) drawerEl.appendChild(cargoPanel);

  const cargoStyle = document.createElement('style');
  cargoStyle.id = 'wave3b-cargo-style';
  cargoStyle.textContent = `
    .cargo-pick-row, .cargo-done-row { display: flex; align-items: center; justify-content: center; gap: 16px; }
    .cargo-piece-btn {
      width: 86px; height: 86px; border-radius: 26px; border: 4px solid #fff; padding: 5px;
      display: grid; place-items: center; cursor: pointer; position: relative;
      box-shadow: 0 7px 0 rgba(15,23,42,0.16), 0 12px 22px rgba(15,23,42,0.18);
      transition: transform 0.12s ease, opacity 0.25s ease; -webkit-tap-highlight-color: transparent;
    }
    .cargo-piece-btn svg { width: 64px; height: 64px; pointer-events: none; filter: drop-shadow(0 3px 0 rgba(0,0,0,0.12)); }
    .cargo-piece-btn.cargo-apple { background: linear-gradient(180deg, #FF8A80 0%, #FF5252 60%, #E53935 100%); border-radius: 50%; }
    .cargo-piece-btn.cargo-gift { background: linear-gradient(180deg, #B8F3E0 0%, #7FE0C3 55%, #FFB3DA 100%); border-radius: 20px; }
    .cargo-piece-btn.cargo-cone { background: linear-gradient(180deg, #FFD08A 0%, #FFA23A 55%, #FF8A1F 100%); border-radius: 30px; }
    .cargo-piece-btn:active { transform: scale(0.92) translateY(3px); }
    .cargo-piece-btn.placed { box-shadow: 0 7px 0 rgba(15,23,42,0.16), 0 0 0 5px rgba(255,255,255,0.95); }
    .cargo-piece-btn.next-hint:not(.placed) { animation: cargoHint 1.2s infinite ease-in-out; }
    @keyframes cargoHint { 0%, 100% { box-shadow: 0 7px 0 rgba(15,23,42,0.16), 0 0 0 0 rgba(255,217,61,0.0); } 50% { box-shadow: 0 7px 0 rgba(15,23,42,0.16), 0 0 0 7px rgba(255,217,61,0.75); } }
    .cargo-again-btn {
      width: 84px; height: 76px; border-radius: 26px; border: 4px solid #fff; cursor: pointer; font-size: 42px;
      background: linear-gradient(180deg, #FFE082, #FFCA28); box-shadow: 0 6px 0 #F9A825, 0 10px 18px rgba(15,23,42,0.18);
    }
    .cargo-again-btn:active { transform: scale(0.92); }
    @media (max-width: 480px) {
      .cargo-piece-btn { width: 80px; height: 80px; }
      .cargo-piece-btn svg { width: 58px; height: 58px; }
      .cargo-pick-row { gap: 14px; }
      body.garage-mode-checkup .step-pill-btn { padding: 5px 6px; font-size: 12px; }
      .checkup-step-row { gap: 4px; flex-wrap: nowrap; }
    }
    @media (max-height: 460px) {
      .cargo-piece-btn { width: 64px; height: 64px; border-radius: 20px; }
      .cargo-piece-btn.cargo-apple { border-radius: 50%; }
      .cargo-piece-btn svg { width: 48px; height: 48px; }
      .cargo-again-btn { width: 66px; height: 58px; font-size: 32px; }
      body.garage-mode-checkup .step-pill-btn { padding: 4px 8px; }
    }
    #step-pill-cargo { font-size: 18px; line-height: 1; }
  `;
  document.head.appendChild(cargoStyle);

  const pickRow = cargoPanel.querySelector('#cargo-pick-row');
  const doneRow = cargoPanel.querySelector('#cargo-done-row');
  const pieceBtns = [...cargoPanel.querySelectorAll('.cargo-piece-btn')];

  function saveCargo() {
    if (ctx.saveCarBuild) ctx.saveCarBuild({ cargoLoaded: [...cargo.loaded] });
  }

  function syncCargoUI() {
    // v70: buttons stay big and tappable, including a loaded item (tap again to take it off)
    pieceBtns.forEach((b) => b.classList.toggle('placed', cargo.loaded.has(b.dataset.cargo)));
    pickRow.style.display = 'flex';
    doneRow.style.display = 'none';
    const all = cargo.loaded.size === 3;
    const pill = document.getElementById('step-pill-cargo');
    if (pill) pill.classList.toggle('done', all);
    // gentle hint on the next unplaced piece (left to right)
    const next = CARGO_PIECES.find((c) => !cargo.loaded.has(c.id));
    pieceBtns.forEach((b) => b.classList.toggle('next-hint', !!next && b.dataset.cargo === next.id && cargo.active));
  }

  function syncRackVisibility() {
    if (!cargo.rack) return;
    cargo.rack.visible = cargo.active || cargo.loaded.size > 0;
    for (const c of CARGO_PIECES) {
      const ring = cargo.rings[c.id];
      if (ring) ring.visible = cargo.active && !cargo.loaded.has(c.id) && !(cargo.fly && cargo.fly.id === c.id);
    }
  }

  function seatPiece(id) {
    const piece = cargo.pieces[id];
    const bay = cargo.bays[id];
    if (!piece || !bay) return;
    bay.add(piece);
    piece.position.set(0, 0, 0);
    piece.rotation.set(0, 0, 0);
    piece.scale.setScalar(1);
    piece.visible = true;
  }

  function makeRing(color) {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.028, 10, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false })
    );
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    g.position.y = 0.03;
    return g;
  }

  Promise.all([
    loadProp3('prop_cargo_rack'), loadProp3('prop_cargo_apple'), loadProp3('prop_cargo_gift'), loadProp3('prop_cargo_cone'),
  ]).then(([rack, apple, gift, cone]) => {
    if (!rack) return;
    cargo.rack = rack;
    rack.name = 'cargo_rack_mounted';
    rack.position.set(0, 1.010, 1.085);
    playerRig.root.add(rack);
    const models = { apple, gift, cone };
    const ringColors = { apple: 0xFF5252, gift: 0x7FE0C3, cone: 0xFF8A1F };
    for (const c of CARGO_PIECES) {
      const bay = rack.getObjectByName(c.bay);
      cargo.bays[c.id] = bay;
      const piece = models[c.id];
      if (piece) { piece.name = 'cargo_piece_' + c.id; cargo.pieces[c.id] = piece; }
      if (bay) {
        const ring = makeRing(ringColors[c.id]);
        bay.add(ring);
        cargo.rings[c.id] = ring;
        if (piece && cargo.loaded.has(c.id)) seatPiece(c.id);
      }
    }
    cargo.ready = true;
    syncRackVisibility();
    syncCargoUI();
  });

  function cargoSparkle(id) {
    const bay = cargo.bays[id];
    if (!bay) return;
    const p = bay.getWorldPosition(new THREE.Vector3());
    if (ctx.spawnFairySparkle) for (let i = 0; i < 4; i++) ctx.spawnFairySparkle(new THREE.Vector3(p.x, p.y + 0.3, p.z));
    if (ctx.spawnSplatter) {
      _cv.copy(p).project(camera);
      const sx = (_cv.x + 1) * 0.5 * window.innerWidth, sy = (1 - _cv.y) * 0.5 * window.innerHeight;
      ctx.spawnSplatter(sx, sy, { apple: 0xFF5252, gift: 0xFF9ECF, cone: 0xFF8A1F }[id], 10);
    }
  }

  function finishFlight() {
    const f = cargo.fly;
    if (!f) return;
    cargo.fly = null;
    seatPiece(f.id);
    cargo.bounce[f.id] = 0;
    cargoSparkle(f.id);
    try { audio.playBubblePop(0.9); } catch {}
    const n = cargo.loaded.size;
    if (ctx.kidSay) ctx.kidSay(COUNT_WORDS[Math.min(3, n) - 1]);
    if (n === 3 && !cargo.awarded) {
      cargo.awarded = true;
      try { audio.playLapChime(); audio.playStarChime(6); } catch {}
      if (ctx.hopCar) ctx.hopCar(0.35);
      if (ctx.onStationComplete) ctx.onStationComplete('cargo');
    }
    saveCargo();
    syncCargoUI();
    syncRackVisibility();
    if (!cargo.fly && cargo.queue.length && cargo.active) {
      const next = cargo.queue.shift();
      loadCargoPiece(next);
    }
  }

  function loadCargoPiece(id) {
    if (!cargo.ready || !cargo.active) return false;
    if (cargo.fly) {
      // toddler tapped the next piece mid-flight: queue it instead of dropping the tap
      if (!cargo.loaded.has(id) && cargo.pieces[id] && !cargo.queue.includes(id)) cargo.queue.push(id);
      return false;
    }
    if (cargo.loaded.has(id) || !cargo.pieces[id] || !cargo.bays[id]) return false;
    cargo.loaded.add(id);
    const piece = cargo.pieces[id];
    const bay = cargo.bays[id];
    // start: just above the tapped button, projected into the world in front of the camera
    const btn = pieceBtns.find((b) => b.dataset.cargo === id);
    const r = btn ? btn.getBoundingClientRect() : null;
    const sx = r ? r.left + r.width / 2 : window.innerWidth / 2;
    const sy = r ? r.top : window.innerHeight * 0.85;
    const ndc = new THREE.Vector3((sx / window.innerWidth) * 2 - 1, -(sy / window.innerHeight) * 2 + 1, 0.5);
    ndc.unproject(camera);
    const dir = ndc.sub(camera.position).normalize();
    const start = camera.position.clone().addScaledVector(dir, 3.2);
    scene.add(piece);
    piece.visible = true;
    piece.position.copy(start);
    piece.scale.setScalar(1.25);
    const end = bay.getWorldPosition(new THREE.Vector3());
    cargo.fly = { id, t: 0, dur: 0.85, start, piece };
    syncCargoUI();
    syncRackVisibility();
    try { audio.playPopStamp(1.1); } catch {}
    return true;
  }

  function cancelCargoMotion() {
    cargo.queue.length = 0;
    if (cargo.fly) finishFlight();
    for (const id of cargo.loaded) {
      const p = cargo.pieces[id];
      if (p && cargo.bays[id] && p.parent !== cargo.bays[id]) seatPiece(id);
    }
    syncCargoUI();
  }

  function unloadCargo() {
    cargo.queue.length = 0;
    cancelCargoMotion();
    for (const c of CARGO_PIECES) {
      const piece = cargo.pieces[c.id];
      if (piece && piece.parent) piece.parent.remove(piece);
    }
    cargo.loaded.clear();
    cargo.awarded = false;
    cargo.bounce = {};
    saveCargo();
    syncCargoUI();
    syncRackVisibility();
    try { audio.playPopStamp(0.9); } catch {}
  }

  function clearCargoRack() {
    cargo.queue.length = 0;
    cargo.fly = null;
    for (const c of CARGO_PIECES) {
      const piece = cargo.pieces[c.id];
      if (piece && piece.parent) piece.parent.remove(piece);
      if (piece) piece.visible = false;
    }
    cargo.loaded.clear();
    cargo.awarded = false;
    cargo.bounce = {};
    saveCargo();
  }

  function unloadOneCargo(id) {
    if (!cargo.ready || !cargo.active || !cargo.loaded.has(id)) return false;
    if (cargo.fly && cargo.fly.id === id) {
      cargo.fly = null;
    }
    cargo.queue = cargo.queue.filter((q) => q !== id);
    cargo.loaded.delete(id);
    const piece = cargo.pieces[id];
    if (piece && piece.parent) piece.parent.remove(piece);
    if (piece) { piece.visible = false; piece.scale.setScalar(1); }
    delete cargo.bounce[id];
    cargo.awarded = false;
    saveCargo();
    syncCargoUI();
    syncRackVisibility();
    try { audio.playBubblePop(0.75); } catch {}
    return true;
  }

  function onCargoTab(tab, open = true) {
    const nowActive = Boolean(open && tab === 'cargo');
    if (cargo.active && !nowActive) cancelCargoMotion();
    // v70: the cargo step always starts with an empty rack
    if (nowActive && !cargo.active) clearCargoRack();
    cargo.active = nowActive;
    syncRackVisibility();
    syncCargoUI();
  }

  function updateCargo(dt, time) {
    if (!cargo.ready) return;
    const nowMs = performance.now();
    dt = cargo.lastMs ? Math.min(0.25, (nowMs - cargo.lastMs) / 1000) : dt;
    cargo.lastMs = nowMs;
    const f = cargo.fly;
    if (f) {
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const end = cargo.bays[f.id].getWorldPosition(new THREE.Vector3());
      const p = f.start.clone().lerp(end, e);
      p.y += Math.sin(k * Math.PI) * 1.6;
      f.piece.position.copy(p);
      f.piece.rotation.y = k * Math.PI * 2;
      f.piece.scale.setScalar(1.25 - 0.25 * e);
      if (k >= 1) finishFlight();
    }
    for (const id of Object.keys(cargo.bounce)) {
      cargo.bounce[id] += dt;
      const t = cargo.bounce[id] / 0.45;
      const piece = cargo.pieces[id];
      if (!piece) continue;
      if (t >= 1) { piece.scale.setScalar(1); delete cargo.bounce[id]; continue; }
      const s = Math.sin(t * Math.PI) * (1 - t);
      piece.scale.set(1 + s * 0.25, 1 - s * 0.22, 1 + s * 0.25);
    }
    cargo.pulseT += dt;
    for (const c of CARGO_PIECES) {
      const ring = cargo.rings[c.id];
      if (ring && ring.visible) {
        const s = 1 + Math.sin(cargo.pulseT * 4.2) * 0.12;
        ring.scale.setScalar(s);
      }
    }
  }

  function cargoCamera(desiredCam, desiredLook, { w, h, isLandMobile }) {
    playerRig.root.updateMatrixWorld(true);
    const portrait = w <= 680 && !isLandMobile;
    const target = cargo.rack ? cargo.rack.getWorldPosition(new THREE.Vector3()) : playerRig.root.localToWorld(new THREE.Vector3(0, 1.0, 1.085));
    target.y += 0.25;
    // rear 3/4 view: behind the car (+Z local), slightly to one side
    const dir = new THREE.Vector3(0.42, 0, 0.91).transformDirection(playerRig.root.matrixWorld).normalize();
    const dist = isLandMobile ? 4.6 : (portrait ? 6.2 : 5.4);
    desiredCam.copy(target).addScaledVector(dir, dist);
    desiredCam.y = isLandMobile ? 3.0 : 3.4;
    desiredLook.copy(target);
    desiredLook.y -= isLandMobile ? 0.1 : 0.05;
  }

  pieceBtns.forEach((b) => b.addEventListener('click', () => {
    try { audio.unlock(); } catch {}
    const id = b.dataset.cargo;
    if (cargo.loaded.has(id)) unloadOneCargo(id);
    else loadCargoPiece(id);
  }));
  cargoPanel.querySelector('#btn-cargo-again').addEventListener('click', () => { try { audio.unlock(); } catch {} unloadCargo(); });
  cargoPanel.querySelector('#btn-cargo-drive').addEventListener('click', () => {
    try { audio.unlock(); audio.playPopStamp(1.15); } catch {}
    if (ctx.drive) ctx.drive();
  });
  syncCargoUI();

  applyAudioPrefs();
  applyAgeBand();
  renderJar();

  return {
    awardStar,
    openCrate,
    update: (dt, time) => { updateCrate3D(dt, time); updateCargo(dt, time); },
    crateCamera,
    crateActive: () => crateOpen && crate3.shown,
    cargoCamera,
    onTab: (tab, open = true) => onCargoTab(tab, open),
    cancelMotion: () => cancelCargoMotion(),
    onHonk,
    restoreRewards,
    syncPartyHornButton,
    getAgeBand: () => state.ageBand,
    state: () => ({
      stars: state.stars, cratesOpened: state.cratesOpened, rewards: [...state.rewards], equipped: { ...state.equipped },
      ageBand: state.ageBand, music: state.music, sfx: state.sfx, lastAward,
      crateOpen, crateTaps, crateBurst, pendingReward: pendingReward ? pendingReward.id : null, flying,
      jarVisible: getComputedStyle(jar).display !== 'none', gateVisible: getComputedStyle(gate).display !== 'none',
      parentOpen: parent.classList.contains('open'), holding: !!holdStart,
      ringOffset: ring.style.strokeDashoffset,
      musicOn: audio.getMusicEnabled ? audio.getMusicEnabled() : null, sfxOn: audio.getSfxEnabled ? audio.getSfxEnabled() : null,
      bonusStar: !!(bonusStar && bonusStar.visible),
      crate3d: crate3.shown, crateReady: crate3.ready,
      lidX: crate3.lid ? +crate3.lid.rotation.x.toFixed(3) : null,
      starY: crate3.star ? +crate3.star.position.y.toFixed(3) : null,
      cargoReady: cargo.ready, cargoActive: cargo.active, cargoLoaded: [...cargo.loaded], cargoFlying: cargo.fly ? cargo.fly.id : null,
      rackVisible: !!(cargo.rack && cargo.rack.visible),
      rackPos: cargo.rack ? cargo.rack.position.toArray() : null,
      pieces: Object.fromEntries(CARGO_PIECES.map((c) => { const p = cargo.pieces[c.id]; return [c.id, p ? { parent: p.parent ? p.parent.name : null, visible: p.visible, pos: p.position.toArray().map((v) => +v.toFixed(3)) } : null]; })),
      bays: Object.fromEntries(CARGO_PIECES.map((c) => [c.id, cargo.bays[c.id] ? cargo.bays[c.id].position.toArray().map((v) => +v.toFixed(3)) : null])),
    }),
  };
}
