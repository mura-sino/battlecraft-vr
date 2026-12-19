// 画面下のゲージ：体力（ハート）・食事（パン）・経験値バー。PCとVRで同じ絵を使う
export const HUD_W = 400, HUD_H = 76;

// 16x16の独自ドット絵（1=縁, 2=中, 3=光）
const HEART = [
  '..11....11..',
  '.1221..1221.',
  '123221122221',
  '123222222221',
  '122222222221',
  '.1222222221.',
  '..12222221..',
  '...122221...',
  '....1221....',
  '.....11.....',
];
const BREAD = [
  '....1111....',
  '..11333311..',
  '.1232323231.',
  '122222222221',
  '122222222221',
  '122222222221',
  '.1222222221.',
  '..11111111..',
];
function sprite(ctx, rows, x, y, px, colors, fill = 1) {
  // fill: 1=全部, 0.5=左半分, 0=空
  const w = rows[0].length;
  for (let r = 0; r < rows.length; r++) for (let c = 0; c < w; c++) {
    const ch = rows[r][c];
    if (ch === '.') continue;
    const empty = c >= w * fill;
    ctx.fillStyle = ch === '1' ? colors[0] : empty ? colors[3] : ch === '3' ? colors[2] : colors[1];
    ctx.fillRect(x + c * px, y + r * px, px, px);
  }
}

export function xpForLevel(l) { return 10 + l * 4; }

export function drawHud(ctx, g) {
  ctx.clearRect(0, 0, HUD_W, HUD_H);
  const px = 1.5, step = 19;
  // 体力（左） 10個 × 2
  for (let i = 0; i < 10; i++) {
    const v = Math.max(0, Math.min(2, g.hp - i * 2));
    const shake = g.hp <= 4 && g.hp > 0 ? Math.round(Math.sin(performance.now() / 60 + i) * 1.5) : 0;
    sprite(ctx, HEART, 4 + i * step, 6 + shake, px, ['#2a0a10', '#e8344a', '#ffb0b8', '#4a2228'], v / 2);
  }
  // 食事（右から並ぶ）
  for (let i = 0; i < 10; i++) {
    const v = Math.max(0, Math.min(2, g.hunger - i * 2));
    const x = HUD_W - 4 - (i + 1) * step;
    // 右から減るように：右半分側を空にする
    sprite(ctx, BREAD, x, 8, px, ['#2a1606', '#d8902e', '#f8d088', '#4a3020'], v === 2 ? 1 : v === 1 ? 0.5 : 0);
  }
  // 経験値バー
  const y = 34, h = 10, need = xpForLevel(g.level || 0), f = Math.min(1, (g.xp || 0) / need);
  ctx.fillStyle = '#10201e'; ctx.fillRect(4, y, HUD_W - 8, h);
  ctx.fillStyle = '#2ee0c0'; ctx.fillRect(5, y + 1, (HUD_W - 10) * f, h - 2);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(5, y + 1, (HUD_W - 10) * f, 2);
  ctx.fillStyle = '#10201e';
  for (let i = 1; i < 18; i++) ctx.fillRect(4 + i * (HUD_W - 8) / 18, y, 1, h);
  if (g.level > 0 || g.xp > 0) {
    ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = '#06302a'; ctx.strokeText(g.level, HUD_W / 2, y + 32);
    ctx.fillStyle = '#7affe4'; ctx.fillText(g.level, HUD_W / 2, y + 32);
    ctx.textAlign = 'left';
  }
}

// ボスの体力バー（VR用）
export function drawBossBar(ctx, d, w, h) {
  ctx.clearRect(0, 0, w, h);
  if (!d || d.removed) return;
  ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#e0c8ff';
  ctx.fillText(d.name, w / 2, 24); ctx.textAlign = 'left';
  ctx.fillStyle = '#000'; ctx.fillRect(8, 32, w - 16, 16);
  ctx.fillStyle = '#20102e'; ctx.fillRect(10, 34, w - 20, 12);
  ctx.fillStyle = '#a050f0'; ctx.fillRect(10, 34, (w - 20) * Math.max(0, d.hp / d.maxHp), 12);
}
