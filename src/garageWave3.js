import * as THREE from 'three';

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
  .party-horn-btn { background: linear-gradient(180deg, #FFD6F5 0%, #FF8FE0 50%, #C77DFF 100%) !important; }
`;

export function createGarageWave3(ctx) {
  const { audio, playerRig, artUrl } = ctx;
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
      try { audio.playPopStamp(1.0); } catch {}
      burstConfetti(8);
    } else if (crateTaps === 2) {
      crate.classList.add('taps-2');
      try { audio.playPopStamp(1.25); } catch {}
      burstConfetti(14);
    } else {
      crateBurst = true;
      crate.classList.add('burst');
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
    renderJar();
    try { audio.playFairyChime && audio.playFairyChime(); } catch {}
  }

  crate.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { audio.unlock(); } catch {} tapCrate(); });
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
    const tex = new THREE.TextureLoader().load(artUrl('stickers/sticker_star.png?v=63'));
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

  applyAudioPrefs();
  applyAgeBand();
  renderJar();

  return {
    awardStar,
    openCrate,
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
    }),
  };
}
