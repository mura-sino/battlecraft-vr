// 効果音（WebAudioで合成。音声ファイル不要）
let ctx = null, noiseBuf = null, master = null, volume = 0.8;
export function setVolume(v) { volume = v; if (master) master.gain.value = v; }
export function initSound() {
  if (ctx) { ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function noise(dur, freq, vol) {
  if (!ctx) return;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  s.connect(f).connect(g).connect(master); s.start(); s.stop(ctx.currentTime + dur);
}
function tone(freq, dur, vol, type = 'square', slide = 0) {
  if (!ctx) return;
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, ctx.currentTime + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g).connect(master); o.start(); o.stop(ctx.currentTime + dur);
}
export const sfx = {
  hit: () => noise(0.08, 1200, 0.3),
  break: () => noise(0.25, 700, 0.5),
  place: () => noise(0.1, 500, 0.4),
  mobHit: () => tone(220, 0.15, 0.2, 'sawtooth', 0.5),
  hurt: () => tone(160, 0.25, 0.3, 'square', 0.6),
  pickup: () => tone(900, 0.08, 0.12, 'sine', 1.5),
  craft: () => tone(600, 0.12, 0.15, 'triangle', 1.4),
  eat: () => noise(0.18, 2000, 0.25),
  click: () => tone(1200, 0.03, 0.08, 'sine'),
};

// ---- 道具ごとの効果音（すべてその場で合成：著作権のある音源は使わない） ----
function whoosh(f0, f1, dur, vol, q = 2) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.45); f.frequency.exponentialRampToValueAtTime(f0 * 0.7, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.02);
}
function ring(freq, dur, vol, t0 = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + t0;
  for (const [m, v] of [[1, 1], [2.76, 0.5], [5.4, 0.25]]) { // 金属っぽい倍音
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq * m;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur / m);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur);
  }
}
// 素振り：type=sword/axe/pickaxe/shovel/hoe/shield/hand、speed=振りの速さ
sfx.swing = (type, speed = 3) => {
  const k = Math.min(1.5, speed / 3.5);
  if (type === 'sword') { whoosh(1400, 4200, 0.22, 0.35 * k, 3); ring(2300, 0.25, 0.025 * k, 0.05); }
  else if (type === 'axe' || type === 'pickaxe') whoosh(380, 1100, 0.3, 0.45 * k, 1.6);
  else if (type === 'shield') whoosh(220, 520, 0.3, 0.4 * k, 1.2);
  else if (type === 'hand') whoosh(700, 1500, 0.16, 0.22 * k, 2);
  else whoosh(600, 1700, 0.24, 0.32 * k, 2);
};
// 当たった音
sfx.slash = () => { noise(0.12, 5000, 0.35); tone(320, 0.12, 0.12, 'sawtooth', 0.4); };
sfx.clink = () => { ring(1650 + Math.random() * 200, 0.22, 0.12); noise(0.06, 3000, 0.25); };
sfx.chop = () => { noise(0.1, 900, 0.45); tone(140, 0.08, 0.2, 'triangle', 0.7); };
sfx.thud = () => { noise(0.12, 400, 0.4); };

// ---- BGM：昼・夜・バトルドラゴン戦（オリジナルの曲をコードで演奏） ----
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const _ = null;
const TRACKS = {
  // 昼：ハ長調、のんびり
  day: { bpm: 96, vol: 0.5,
    chords: [[48, 60, 64, 67], [45, 57, 60, 64], [41, 57, 60, 65], [43, 55, 59, 62]],
    lead: [72, _, 76, 79, 77, 76, 74, _, 72, _, 69, 72, 76, _, 74, 72, 69, _, 72, 77, 76, 74, 72, _, 74, _, 71, 74, 79, _, _, _],
    lead2: [79, _, 77, 76, 74, _, 72, _, 76, _, 72, 69, 72, _, _, _, 77, _, 76, 74, 72, _, 69, 72, 71, _, 74, _, 72, _, _, _],
    leadType: 'triangle', arp: 'sine', drums: false },
  // 夜：イ短調、静かで少し不穏
  night: { bpm: 70, vol: 0.45,
    chords: [[45, 57, 60, 64], [41, 57, 60, 65], [38, 57, 62, 65], [40, 56, 59, 64]],
    lead: [76, _, _, 72, _, _, 71, 72, 69, _, _, _, 72, _, 77, _, 74, _, _, 77, 76, _, 74, _, 71, _, _, 68, _, _, _, _],
    lead2: [_, _, _, _, 81, _, 79, _, 77, _, _, _, 76, _, _, _, 74, _, 77, _, 81, _, 79, _, 76, _, _, _, _, _, _, _],
    leadType: 'sine', arp: 'sine', drums: false, drone: true },
  // ボス：ニ短調、速くて激しい
  boss: { bpm: 152, vol: 0.55,
    chords: [[38, 62, 65, 69], [34, 62, 65, 70], [36, 60, 64, 67], [33, 61, 64, 69]],
    lead: [74, _, 77, _, 81, 79, 77, 76, 74, _, 70, _, 74, 77, 74, _, 72, _, 76, _, 79, 77, 76, 72, 73, _, 76, _, 81, _, 79, _],
    lead2: [86, 84, 82, 81, 79, _, 77, _, 82, 81, 79, 77, 74, _, _, _, 84, 82, 81, 79, 76, _, 79, _, 81, _, 76, _, 73, _, 76, _],
    leadType: 'square', arp: 'sawtooth', drums: true, bassDrive: true },
};
let musicBus = null, cur = null, timer = null, musicVol = 0.6;
export function setMusicVolume(v) { musicVol = v; if (musicBus) musicBus.gain.value = v; }
function note(dest, t, m, dur, type, vol, atk = 0.01) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = mtof(m);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.02);
}
function drum(dest, t, kind) {
  if (kind === 'kick') {
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g).connect(dest); o.start(t); o.stop(t + 0.2); return;
  }
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = kind === 'hat' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'hat' ? 7000 : 1800;
  const g = ctx.createGain(); const d = kind === 'hat' ? 0.03 : 0.12;
  g.gain.setValueAtTime(kind === 'hat' ? 0.12 : 0.45, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(f).connect(g).connect(dest); s.start(t); s.stop(t + d + 0.01);
}
function schedule() {
  if (!cur || !ctx) return;
  const tr = TRACKS[cur.name], step = 60 / tr.bpm / 2; // 8分音符
  while (cur.next < ctx.currentTime + 0.2) {
    const t = cur.next, i = cur.step % 32, bar = Math.floor(i / 8), beat = i % 8, loop = Math.floor(cur.step / 32);
    const ch = tr.chords[bar], out = cur.gain;
    const mel = loop % 2 ? tr.lead2 : tr.lead;
    if (mel[i] != null) {
      let len = 1; while (len < 4 && mel[(i + len) % 32] == null) len++;
      note(out, t, mel[i], step * len * 0.95, tr.leadType, tr.leadType === 'square' ? 0.07 : 0.16, 0.015);
    }
    // ベース
    if (tr.bassDrive) note(out, t, ch[0] + (beat % 4 === 2 ? 12 : 0), step * 0.9, 'sawtooth', 0.09);
    else if (beat === 0 || beat === 4) note(out, t, ch[0], step * 3.6, 'triangle', 0.22, 0.02);
    // 和音の分散
    const a = ch[1 + (beat % 3)];
    note(out, t, a + (tr.drums ? 12 : 0), step * (tr.drone ? 3 : 1.6), tr.arp, tr.drums ? 0.025 : 0.05, 0.02);
    if (tr.drone && beat === 0) note(out, t, ch[0] + 12, step * 8, 'sine', 0.08, 0.6);
    if (tr.drums) {
      if (beat === 0 || beat === 4 || (beat === 7 && bar === 3)) drum(out, t, 'kick');
      if (beat === 2 || beat === 6) drum(out, t, 'snare');
      drum(out, t, 'hat');
    }
    cur.next += step; cur.step++;
  }
}
// name: 'day' | 'night' | 'boss' | null（止める）
export function setMusic(name) {
  if (!ctx || (cur && cur.name === name) || (!cur && !name)) return;
  if (!musicBus) { musicBus = ctx.createGain(); musicBus.gain.value = musicVol; musicBus.connect(master); }
  const t = ctx.currentTime;
  if (cur) { const g = cur.gain; g.gain.setTargetAtTime(0.0001, t, 0.6); setTimeout(() => g.disconnect(), 4000); }
  cur = null;
  if (!name) return;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.setTargetAtTime(TRACKS[name].vol, t + 0.3, 0.8); g.connect(musicBus);
  cur = { name, gain: g, next: t + 0.35, step: 0 };
  if (!timer) timer = setInterval(schedule, 50);
}
export function currentMusic() { return cur?.name || null; }
