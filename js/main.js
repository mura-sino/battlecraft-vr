// 起動：レンダラー・メニュー・VRセッション・メインループ
import * as THREE from 'three';
import { Game } from './game.js';
import { VRControls } from './vr.js';
import { DesktopControls } from './desktop.js';
import { initSound, setVolume, setMusicVolume } from './sound.js';
import { ITEMS } from './registry.js';
import { EQUIP_NAME } from './inventory.js';
import { drawHud as drawBars } from './hud.js';
import { SKILLS } from './skills.js';
import { BIOME_NAME } from './world.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation(1);
document.body.appendChild(renderer.domElement);

const game = new Game(renderer);
window.game = game; // デバッグ用
const vr = new VRControls(game);
window.vrc = vr; // デバッグ用
const desk = new DesktopControls(game, renderer.domElement);
window.desk = desk;

const $ = id => document.getElementById(id);
const menu = $('menu'), hud = $('hud');
let started = false;

function begin(fresh) {
  initSound();
  if (!started || fresh) game.start(fresh);
  started = true;
  menu.style.display = 'none';
}
$('newBtn').onclick = () => {
  if (Game.hasSave() && !confirm('今のセーブデータを消して新しいワールドを作ります。よろしいですか？')) return;
  begin(true); enterDesktop();
};
// ゲームスタート：セーブがあれば続きから、なければ新しいワールド
$('startBtn').onclick = () => { begin(!Game.hasSave() && !started); enterDesktop(); };
const refreshStart = () => { $('startBtn').textContent = Game.hasSave() || started ? 'ゲームスタート（つづきから）' : 'ゲームスタート'; };
refreshStart();

// ---- 設定（このブラウザに保存） ----
const SET_KEY = 'battlecraft-settings';
const settings = Object.assign({ volume: 80, bgm: 60, mouse: 100, swing: 1.6, turn: '45', dashFx: 1, vrScale: 2, autoJump: 1, vignette: 0.7, vrDash: 0 }, JSON.parse(localStorage.getItem(SET_KEY) || '{}'));
function applySettings() {
  setVolume(settings.volume / 100); setMusicVolume(settings.bgm / 100);
  $('setBgm').value = settings.bgm; $('setBgmV').textContent = settings.bgm;
  desk.sens = settings.mouse / 100;
  game.settings = { swingMin: +settings.swing, turn: settings.turn === 'smooth' ? 'smooth' : +settings.turn, dashFx: !!+settings.dashFx,
    vrScale: +settings.vrScale, autoJump: !!+settings.autoJump, vignette: +settings.vignette, vrDash: !!+settings.vrDash };
  if (game.vr) game.setWorldScale(+settings.vrScale);
  $('setVolume').value = settings.volume; $('setVolumeV').textContent = settings.volume;
  $('setMouse').value = settings.mouse; $('setMouseV').textContent = (settings.mouse / 100).toFixed(1);
  $('setSwing').value = String(settings.swing); $('setTurn').value = String(settings.turn); $('setDashFx').value = String(settings.dashFx);
  for (const [id, key] of [['setScale', 'vrScale'], ['setAutoJump', 'autoJump'], ['setVignette', 'vignette'], ['setVrDash', 'vrDash']]) $(id).value = String(settings[key]);
  localStorage.setItem(SET_KEY, JSON.stringify(settings));
}
for (const [id, key] of [['setVolume', 'volume'], ['setBgm', 'bgm'], ['setMouse', 'mouse'], ['setSwing', 'swing'], ['setTurn', 'turn'], ['setDashFx', 'dashFx'], ['setScale', 'vrScale'], ['setAutoJump', 'autoJump'], ['setVignette', 'vignette'], ['setVrDash', 'vrDash']]) {
  $(id).addEventListener('input', e => { settings[key] = key === 'turn' ? e.target.value : +e.target.value; applySettings(); });
}
applySettings();
$('settingsBtn').onclick = () => { $('settingsPanel').style.display = 'flex'; };
$('helpBtn').onclick = () => { $('helpPanel').style.display = 'flex'; };
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { b.closest('.panel').style.display = 'none'; });
// 火の粉の演出
for (let i = 0; i < 26; i++) {
  const e = document.createElement('div'); e.className = 'ember';
  e.style.left = Math.random() * 100 + '%'; e.style.animationDuration = 6 + Math.random() * 8 + 's'; e.style.animationDelay = -Math.random() * 12 + 's';
  menu.appendChild(e);
}
function enterDesktop() {
  desk.enabled = true; hud.style.display = 'block';
  renderer.domElement.requestPointerLock?.();
}

// VR
const vrBtn = $('vrBtn');
if (navigator.xr) {
  navigator.xr.isSessionSupported('immersive-vr').then(ok => {
    if (!ok) { vrBtn.textContent = 'VR：この端末では使えません'; vrBtn.disabled = true; return; }
    vrBtn.disabled = false;
    vrBtn.onclick = async () => {
      begin(!Game.hasSave() && !started);
      const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
      await renderer.xr.setSession(session);
      game.vr = true; desk.enabled = false; hud.style.display = 'none';
      game.camera.position.set(0, 0, 0); desk.shoulder.visible = false;
      game.setWorldScale(game.settings.vrScale || 1);
      session.addEventListener('end', () => {
        game.vr = false; game.setWorldScale(1); game.save();
        desk.attachHands(); desk.shoulder.visible = true;
        vr.body.visible = false; vr.bars.visible = false; vr.bossBar.visible = false;
        menu.style.display = 'flex'; refreshStart();
      });
    };
  });
} else { vrBtn.textContent = 'VR：このブラウザでは使えません（HTTPSが必要）'; vrBtn.disabled = true; }

document.addEventListener('pointerlockchange', () => {
  if (!started || game.vr) return;
  if (!document.pointerLockElement && !game.panel) $('pauseHint').style.display = 'block';
  else $('pauseHint').style.display = 'none';
});
addEventListener('keydown', e => {
  if (e.code === 'Escape' && started && !game.vr && game.panel) game.closePanels();
  if (e.code === 'KeyM' && started && !game.vr) { game.save(); desk.enabled = false; document.exitPointerLock(); menu.style.display = 'flex'; refreshStart(); }
});
addEventListener('resize', () => {
  game.camera.aspect = innerWidth / innerHeight; game.camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
addEventListener('pagehide', () => started && game.save());

// PC用HUD
let hudTimer = 0;
function drawHud() {
  const inv = game.inv, name = s => s ? `${ITEMS[s.id].name}${s.count > 1 ? '×' + s.count : ''}` : '－';
  const h = Math.floor((game.time * 24 + 6) % 24);
  const bp = game.rig.position;
  $('stat').textContent = `${game.isNight() ? '🌙夜' : '☀昼'} ${h}時　${game.inArena ? '竜の浮島' : BIOME_NAME[game.world.biomeAt(Math.floor(bp.x), Math.floor(bp.z))]}`;
  drawBars($('bars').getContext('2d'), game);
  const d = game.boss.dragon;
  $('bossbar').style.display = d && !d.removed ? 'block' : 'none';
  if (d) $('bossfg').style.width = `${Math.max(0, d.hp / d.maxHp * 100)}%`;
  $('equip').textContent = `右手:${name(inv.hands.right)}　左手:${name(inv.hands.left)}　[1]${EQUIP_NAME.leftHip}:${name(inv.equip.leftHip)}　[2]${EQUIP_NAME.rightHip}:${name(inv.equip.rightHip)}　[3]${EQUIP_NAME.back}:${name(inv.equip.back)}`;
  const sk = game.skills.set.map(id => { const c = game.skills.cd[id] || 0; return `${SKILLS[id].name}${c > 0 ? `(${Math.ceil(c)})` : ''}`; });
  $('skillset').textContent = sk.length ? 'ワザ：' + sk.join('　') : 'ワザ：なし（修練場の石碑で覚える）';
  $('toast').textContent = game.toasts.map(t => t.msg).join('\n');
  $('hurt').style.opacity = Math.min(1, (game.hurtFlash || 0) * 2.5);
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (started) {
    if (game.vr) vr.update(dt); else if (desk.enabled) desk.update(dt);
    if (game.vr || desk.enabled) game.update(dt);
    if (!game.vr) $('hurt').style.opacity = Math.min(1, (game.hurtFlash || 0) * 2.5);
    if ((hudTimer -= dt) <= 0 && !game.vr) { hudTimer = 0.1; drawHud(); }
  }
  renderer.render(game.scene, game.camera);
});
