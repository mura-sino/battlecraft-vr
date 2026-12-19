// 手続き生成のテクスチャ（外部画像なし）
import * as THREE from 'three';
import { T, ITEMS, BLOCKS, TIER_COLOR } from './registry.js';
import { makeRng } from './noise.js';

const TS = 16, COLS = 16;

function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(hex, f, a = 1) {
  const [r, g, b] = hexToRgb(hex);
  const c = v => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgba(${c(r)},${c(g)},${c(b)},${a})`;
}

function tileFns() {
  const fill = (ctx, base, v, rng, a = 1) => {
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      ctx.fillStyle = shade(base, 1 - v + rng() * v * 2, a); ctx.fillRect(x, y, 1, 1);
    }
  };
  const spots = (ctx, color, n, rng) => {
    for (let i = 0; i < n; i++) {
      const x = Math.floor(rng() * 14), y = Math.floor(rng() * 14);
      ctx.fillStyle = color; ctx.fillRect(x, y, 2, 2);
      if (rng() < 0.5) ctx.fillRect(x + 1, y + 1, 1, 1);
    }
  };
  const planks = (ctx, rng) => {
    fill(ctx, '#b8894a', 0.08, rng);
    ctx.fillStyle = shade('#b8894a', 0.65);
    for (let y = 3; y < TS; y += 4) ctx.fillRect(0, y, TS, 1);
    for (let r = 0; r < 4; r++) ctx.fillRect(Math.floor(rng() * 16), r * 4, 1, 3);
  };
  const cobble = (ctx, rng) => {
    fill(ctx, '#777777', 0.1, rng);
    for (let i = 0; i < 7; i++) {
      const x = Math.floor(rng() * 12), y = Math.floor(rng() * 12), w = 3 + Math.floor(rng() * 4), h = 3 + Math.floor(rng() * 3);
      ctx.fillStyle = shade('#8a8a8a', 0.9 + rng() * 0.3); ctx.fillRect(x, y, w, h);
      ctx.fillStyle = shade('#555555', 1); ctx.fillRect(x, y + h, w, 1); ctx.fillRect(x + w, y, 1, h);
    }
  };
  const crop = (ctx, rng, h, color, head) => {
    for (let x = 1; x < TS; x += 2) {
      const hh = Math.max(2, h - Math.floor(rng() * 4));
      for (let y = TS - hh; y < TS; y++) { ctx.fillStyle = shade(color, 0.8 + rng() * 0.4); ctx.fillRect(x + (y % 3 === 0 ? 1 : 0), y, 1, 1); }
      if (head) { ctx.fillStyle = head; ctx.fillRect(x, TS - hh, 2, 3); }
    }
  };
  return {
    [T.GRASS_TOP]: (c, r) => fill(c, '#58b048', 0.12, r),
    [T.DIRT]: (c, r) => fill(c, '#8b5a2b', 0.15, r),
    [T.GRASS_SIDE]: (c, r) => {
      fill(c, '#8b5a2b', 0.15, r);
      for (let x = 0; x < TS; x++) {
        const h = 3 + Math.floor(r() * 3);
        for (let y = 0; y < h; y++) { c.fillStyle = shade('#5fa83a', 0.85 + r() * 0.3); c.fillRect(x, y, 1, 1); }
      }
    },
    [T.STONE]: (c, r) => fill(c, '#7d7d7d', 0.12, r),
    [T.COBBLE]: cobble,
    [T.LOG_SIDE]: (c, r) => {
      fill(c, '#6b4a22', 0.1, r);
      c.fillStyle = shade('#4a3216', 1);
      for (let x = 1; x < TS; x += 3 + Math.floor(r() * 2)) c.fillRect(x, 0, 1, TS);
    },
    [T.LOG_TOP]: (c, r) => {
      fill(c, '#b08850', 0.06, r);
      c.strokeStyle = shade('#8a6434', 1); c.lineWidth = 1;
      for (let i = 2; i < 8; i += 2) c.strokeRect(i + 0.5, i + 0.5, TS - i * 2 - 1, TS - i * 2 - 1);
      c.strokeStyle = shade('#6b4a22', 1); c.strokeRect(0.5, 0.5, TS - 1, TS - 1);
    },
    [T.LEAVES]: (c, r) => {
      for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
        if (r() < 0.12) continue;
        c.fillStyle = shade('#3d8a2a', 0.75 + r() * 0.5); c.fillRect(x, y, 1, 1);
      }
    },
    [T.PLANKS]: planks,
    [T.SAND]: (c, r) => fill(c, '#e0d38f', 0.08, r),
    [T.WATER]: (c, r) => fill(c, '#3a6fd8', 0.08, r, 0.8),
    [T.COAL_ORE]: (c, r) => { fill(c, '#7d7d7d', 0.12, r); spots(c, '#1e1e1e', 6, r); },
    [T.IRON_ORE]: (c, r) => { fill(c, '#7d7d7d', 0.12, r); spots(c, '#d8a070', 6, r); },
    [T.DIAMOND_ORE]: (c, r) => { fill(c, '#7d7d7d', 0.12, r); spots(c, '#5ff0e8', 5, r); },
    [T.BEDROCK]: (c, r) => fill(c, '#3a3a3a', 0.45, r),
    [T.TABLE_TOP]: (c, r) => {
      planks(c, r); c.strokeStyle = '#5a3a1a'; c.strokeRect(0.5, 0.5, 15, 15);
      c.fillStyle = '#5a3a1a'; c.fillRect(5, 0, 1, 16); c.fillRect(10, 0, 1, 16); c.fillRect(0, 5, 16, 1); c.fillRect(0, 10, 16, 1);
    },
    [T.TABLE_SIDE]: (c, r) => {
      planks(c, r); c.fillStyle = '#5a3a1a'; c.fillRect(0, 0, 16, 3);
      c.fillStyle = '#888'; c.fillRect(3, 5, 4, 2); c.fillStyle = '#6b4a22'; c.fillRect(4, 7, 1, 6);
      c.fillStyle = '#aaa'; c.fillRect(10, 5, 2, 6); c.fillStyle = '#6b4a22'; c.fillRect(10, 11, 2, 2);
    },
    [T.FURNACE_SIDE]: cobble,
    [T.FURNACE_TOP]: (c, r) => fill(c, '#6a6a6a', 0.1, r),
    [T.FURNACE_FRONT]: (c, r) => {
      cobble(c, r); c.fillStyle = '#1a1a1a'; c.fillRect(4, 8, 8, 6);
      c.fillStyle = '#ff8a20'; c.fillRect(5, 12, 6, 2);
    },
    [T.FARMLAND]: (c, r) => {
      fill(c, '#5a3a1a', 0.12, r); c.fillStyle = '#3e2810';
      for (let y = 1; y < TS; y += 4) c.fillRect(0, y, TS, 1);
    },
    [T.WHEAT0]: (c, r) => crop(c, r, 4, '#6ac040', null),
    [T.WHEAT1]: (c, r) => crop(c, r, 8, '#7ac040', null),
    [T.WHEAT2]: (c, r) => crop(c, r, 12, '#a0b840', null),
    [T.WHEAT3]: (c, r) => crop(c, r, 15, '#c8a838', '#e8c860'),
    [T.TALL_GRASS]: (c, r) => crop(c, r, 11, '#5ab04a', null),
    [T.WOOL]: (c, r) => {
      fill(c, '#f2f2ee', 0.06, r); c.fillStyle = 'rgba(0,0,0,0.07)';
      for (let i = 0; i < 10; i++) c.fillRect(Math.floor(r() * 15), Math.floor(r() * 15), 2, 1);
    },
    [T.SNOW_TOP]: (c, r) => fill(c, '#f2f6ff', 0.04, r),
    [T.SNOW_SIDE]: (c, r) => {
      fill(c, '#8b5a2b', 0.15, r);
      for (let x = 0; x < TS; x++) { const h = 3 + Math.floor(r() * 3); for (let y = 0; y < h; y++) { c.fillStyle = shade('#f2f6ff', 0.95 + r() * 0.05); c.fillRect(x, y, 1, 1); } }
    },
    [T.ICE]: (c, r) => { fill(c, '#a8d4ff', 0.06, r, 0.75); c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(3, 4, 5, 1); c.fillRect(9, 10, 4, 1); },
    [T.CACTUS_SIDE]: (c, r) => {
      fill(c, '#3a8a3a', 0.1, r); c.fillStyle = '#2a6a2a';
      for (let x = 2; x < TS; x += 5) c.fillRect(x, 0, 1, TS);
      c.fillStyle = '#e8e8c0'; for (let i = 0; i < 8; i++) c.fillRect(Math.floor(r() * 16), Math.floor(r() * 16), 1, 1);
    },
    [T.CACTUS_TOP]: (c, r) => { fill(c, '#4a9a4a', 0.08, r); c.strokeStyle = '#2a6a2a'; c.strokeRect(2.5, 2.5, 11, 11); },
    [T.SANDSTONE]: (c, r) => { fill(c, '#d8c890', 0.06, r); c.fillStyle = '#c0b078'; c.fillRect(0, 5, 16, 1); c.fillRect(0, 11, 16, 1); },
    [T.SANDSTONE_TOP]: (c, r) => fill(c, '#e0d098', 0.05, r),
    [T.BIRCH_SIDE]: (c, r) => {
      fill(c, '#e8e8e0', 0.05, r); c.fillStyle = '#303030';
      for (let i = 0; i < 7; i++) c.fillRect(Math.floor(r() * 13), Math.floor(r() * 16), 2 + Math.floor(r() * 3), 1);
    },
    [T.BIRCH_TOP]: (c, r) => { fill(c, '#d8c8a0', 0.06, r); c.strokeStyle = '#e8e8e0'; c.strokeRect(0.5, 0.5, 15, 15); },
    [T.SPRUCE_LEAVES]: (c, r) => {
      for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { if (r() < 0.12) continue; c.fillStyle = shade('#2a5a3a', 0.75 + r() * 0.5); c.fillRect(x, y, 1, 1); }
    },
    [T.FLOWER_RED]: (c, r) => { c.fillStyle = '#3a8a2a'; c.fillRect(7, 7, 2, 9); c.fillRect(5, 11, 2, 1); c.fillStyle = '#e03030'; c.fillRect(5, 3, 6, 4); c.fillRect(6, 2, 4, 6); c.fillStyle = '#ffd040'; c.fillRect(7, 4, 2, 2); },
    [T.FLOWER_YELLOW]: (c, r) => { c.fillStyle = '#3a8a2a'; c.fillRect(7, 8, 2, 8); c.fillRect(9, 12, 2, 1); c.fillStyle = '#f0d020'; c.fillRect(5, 4, 6, 4); c.fillRect(6, 3, 4, 6); c.fillStyle = '#f08020'; c.fillRect(7, 5, 2, 2); },
    [T.FARMLAND_WET]: (c, r) => { fill(c, '#3a2410', 0.12, r); c.fillStyle = '#24160a'; for (let y = 1; y < TS; y += 4) c.fillRect(0, y, TS, 1); },
    [T.CARROT0]: (c, r) => crop(c, r, 4, '#5ab040', null),
    [T.CARROT1]: (c, r) => crop(c, r, 7, '#5ab040', null),
    [T.CARROT2]: (c, r) => crop(c, r, 10, '#4aa040', null),
    [T.CARROT3]: (c, r) => { crop(c, r, 11, '#4aa040', null); c.fillStyle = '#f08020'; for (let x = 2; x < 15; x += 4) c.fillRect(x, 13, 2, 3); },
    [T.POTATO0]: (c, r) => crop(c, r, 4, '#6ab050', null),
    [T.POTATO1]: (c, r) => crop(c, r, 7, '#6ab050', null),
    [T.POTATO2]: (c, r) => crop(c, r, 9, '#5aa050', null),
    [T.POTATO3]: (c, r) => { crop(c, r, 9, '#5aa050', '#f0f0ff'); c.fillStyle = '#c8a050'; for (let x = 3; x < 15; x += 5) c.fillRect(x, 13, 3, 3); },
    [T.TRAINING]: (c, r) => {
      fill(c, '#4a4a6a', 0.12, r); c.fillStyle = '#80f0ff';
      c.fillRect(7, 2, 2, 12); c.fillRect(3, 6, 10, 2); c.fillRect(4, 11, 3, 1); c.fillRect(9, 11, 3, 1);
    },
    [T.OBSIDIAN]: (c, r) => {
      fill(c, '#1a1028', 0.25, r);
      for (let i = 0; i < 6; i++) { c.fillStyle = shade('#5a3a8a', 0.8 + r() * 0.4); c.fillRect(Math.floor(r() * 14), Math.floor(r() * 14), 2, 1); }
    },
    [T.GLASS]: (c, r) => {
      c.fillStyle = 'rgba(220,240,255,0.25)'; c.fillRect(0, 0, 16, 16);
      c.strokeStyle = '#e8f8ff'; c.strokeRect(0.5, 0.5, 15, 15);
      c.fillStyle = '#ffffff'; c.fillRect(3, 3, 1, 3); c.fillRect(4, 3, 1, 1);
    },
  };
}

const NO_BEVEL = [T.LEAVES, T.WATER, T.GLASS, T.WHEAT0, T.WHEAT1, T.WHEAT2, T.WHEAT3, T.TALL_GRASS, T.GRASS_SIDE, T.SPRUCE_LEAVES, T.ICE, T.FLOWER_RED, T.FLOWER_YELLOW, T.CARROT0, T.CARROT1, T.CARROT2, T.CARROT3, T.POTATO0, T.POTATO1, T.POTATO2, T.POTATO3, T.SNOW_SIDE];
export function createAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TS * COLS;
  const ctx = canvas.getContext('2d');
  const fns = tileFns();
  for (const k of Object.keys(fns)) {
    const t = +k;
    const tc = document.createElement('canvas'); tc.width = tc.height = TS;
    const tctx = tc.getContext('2d');
    fns[t](tctx, makeRng(1000 + t * 77));
    if (!NO_BEVEL.includes(t)) { // 縁取り（独自の「おもちゃっぽい」見た目）
      tctx.fillStyle = 'rgba(255,255,255,0.18)'; tctx.fillRect(0, 0, TS, 1); tctx.fillRect(0, 0, 1, TS);
      tctx.fillStyle = 'rgba(0,0,0,0.22)'; tctx.fillRect(0, TS - 1, TS, 1); tctx.fillRect(TS - 1, 0, 1, TS);
    }
    ctx.drawImage(tc, (t % COLS) * TS, Math.floor(t / COLS) * TS);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, texture: tex };
}

export function tileUV(t) {
  const e = 0.0005;
  const u0 = (t % COLS) / COLS, v1 = 1 - Math.floor(t / COLS) / COLS;
  return [u0 + e, v1 - 1 / COLS + e, u0 + 1 / COLS - e, v1 - e]; // u0,v0,u1,v1
}

// ---- アイテムアイコン(16x16) ----
function line(ctx, x0, y0, x1, y1, color, w = 1) {
  ctx.fillStyle = color;
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
    ctx.fillRect(x, y, w, w);
  }
}
function drawToolIcon(ctx, type, color) {
  const stick = '#6b4a22';
  if (type === 'sword') {
    line(ctx, 2, 13, 4, 11, stick, 2);
    line(ctx, 3, 9, 7, 13, '#444', 1);
    line(ctx, 5, 10, 13, 2, color, 2);
  } else if (type === 'shield') {
    ctx.fillStyle = '#8a5a2a'; ctx.fillRect(3, 2, 10, 10); ctx.fillRect(4, 12, 8, 1); ctx.fillRect(6, 13, 4, 1);
    ctx.fillStyle = '#ccc'; ctx.fillRect(7, 2, 2, 11);
  } else if (type === 'shears') {
    ctx.fillStyle = '#ddd'; line(ctx, 3, 3, 10, 10, '#ddd', 2); line(ctx, 10, 3, 3, 10, '#ddd', 2);
    ctx.fillStyle = '#c33'; ctx.fillRect(9, 9, 4, 4); ctx.fillRect(2, 9, 3, 4);
  } else if (type === 'rod') {
    line(ctx, 2, 14, 13, 2, stick, 1); line(ctx, 13, 2, 13, 12, '#eee', 1); ctx.fillStyle = '#c33'; ctx.fillRect(12, 12, 3, 2);
  } else {
    line(ctx, 3, 13, 10, 6, stick, 2);
    if (type === 'hoe') { ctx.fillStyle = color; ctx.fillRect(8, 3, 6, 2); ctx.fillRect(12, 3, 2, 4); }
    if (type === 'pickaxe') { line(ctx, 5, 2, 13, 10, color, 2); }
    if (type === 'axe') { ctx.fillStyle = color; ctx.fillRect(9, 2, 4, 5); ctx.fillRect(12, 3, 2, 6); }
    if (type === 'shovel') { ctx.fillStyle = color; ctx.fillRect(10, 2, 4, 4); ctx.fillRect(11, 1, 2, 6); }
  }
}
function drawMatIcon(ctx, id, color) {
  const c = ctx;
  if (id === 'stick') return line(c, 3, 13, 12, 3, color, 2);
  if (id === 'iron_ingot') { c.fillStyle = color; c.fillRect(2, 6, 12, 5); c.fillStyle = '#aaa'; c.fillRect(2, 10, 12, 1); return; }
  if (id === 'diamond') { c.fillStyle = color; for (let i = 0; i < 6; i++) c.fillRect(8 - i, 3 + i, i * 2 + 1, 1); for (let i = 0; i < 5; i++) c.fillRect(4 + i, 9 + i, 9 - i * 2, 1); return; }
  if (id === 'string') return line(c, 2, 12, 13, 3, color, 1);
  if (id === 'arrow') { line(c, 3, 13, 12, 4, color, 1); c.fillStyle = '#ccc'; c.fillRect(11, 3, 3, 3); c.fillStyle = '#fff'; c.fillRect(2, 12, 3, 2); return; }
  if (id === 'bone') { line(c, 4, 12, 12, 4, color, 2); c.fillStyle = color; c.fillRect(2, 11, 3, 3); c.fillRect(11, 2, 3, 3); return; }
  if (id === 'wheat_seeds') { c.fillStyle = color; for (const [x, y] of [[4, 6], [8, 4], [10, 9], [6, 10], [11, 5]]) c.fillRect(x, y, 2, 2); return; }
  if (id === 'wheat') { line(c, 4, 13, 11, 3, '#b09030', 1); line(c, 6, 13, 12, 5, color, 2); line(c, 3, 11, 9, 2, color, 2); return; }
  if (id === 'bread') { c.fillStyle = color; c.fillRect(2, 6, 12, 6); c.fillRect(3, 5, 10, 8); c.fillStyle = '#e8b860'; c.fillRect(4, 6, 2, 1); c.fillRect(8, 6, 2, 1); return; }
  if (id.includes('fish')) { c.fillStyle = color; c.fillRect(3, 6, 8, 5); c.fillRect(11, 5, 3, 7); c.fillStyle = '#000'; c.fillRect(4, 7, 1, 1); return; }
  if (id === 'dragon_eye') { c.fillStyle = '#ffd0e0'; c.fillRect(3, 5, 10, 6); c.fillRect(5, 4, 6, 8); c.fillStyle = color; c.fillRect(6, 5, 4, 6); c.fillStyle = '#000'; c.fillRect(7, 5, 2, 6); return; }
  if (id === 'dragon_key') { c.fillStyle = color; c.fillRect(2, 3, 6, 6); c.fillStyle = '#000'; c.fillRect(4, 5, 2, 2); c.fillStyle = color; c.fillRect(7, 5, 7, 2); c.fillRect(11, 7, 2, 3); c.fillRect(13, 7, 1, 2); return; }
  if (id === 'dragon_scale') { c.fillStyle = color; for (let i = 0; i < 4; i++) c.fillRect(4 + i, 3 + i * 2, 8 - i * 2, 2); c.fillStyle = '#b090f0'; c.fillRect(6, 4, 2, 1); return; }
  if (id === 'bone_meal') { c.fillStyle = color; c.fillRect(4, 6, 8, 6); c.fillRect(5, 5, 6, 8); c.fillStyle = '#ccc'; c.fillRect(6, 7, 2, 2); return; }
  if (id === 'bucket' || id === 'water_bucket') { c.fillStyle = '#ccc'; c.fillRect(3, 5, 10, 2); c.fillRect(4, 7, 8, 6); c.fillStyle = '#888'; c.fillRect(4, 3, 8, 1); if (id === 'water_bucket') { c.fillStyle = color; c.fillRect(4, 5, 8, 2); } return; }
  if (id === 'carrot') { c.fillStyle = color; for (let i = 0; i < 7; i++) c.fillRect(4 + i, 12 - i, 3, 2); c.fillStyle = '#4a2'; c.fillRect(11, 2, 2, 4); c.fillRect(12, 3, 3, 1); return; }
  if (id === 'potato' || id === 'baked_potato') { c.fillStyle = color; c.fillRect(4, 5, 8, 7); c.fillRect(3, 6, 10, 5); c.fillStyle = '#7a5020'; c.fillRect(6, 7, 1, 1); c.fillRect(9, 9, 1, 1); return; }
  if (id.startsWith('flower')) { c.fillStyle = '#3a8a2a'; c.fillRect(7, 7, 2, 8); c.fillStyle = color; c.fillRect(5, 3, 6, 4); c.fillRect(6, 2, 4, 6); return; }
  if (id === 'apple') { c.fillStyle = color; c.fillRect(4, 5, 8, 8); c.fillRect(5, 4, 6, 10); c.fillStyle = '#4a2'; c.fillRect(8, 2, 2, 3); return; }
  if (/meat|beef|steak|mutton/.test(id)) { c.fillStyle = color; c.fillRect(3, 5, 9, 7); c.fillRect(4, 4, 7, 9); c.fillStyle = '#eee'; c.fillRect(11, 7, 3, 2); return; }
  c.fillStyle = color; c.fillRect(4, 4, 8, 8); c.fillRect(3, 6, 10, 4); // 石炭・原石など
  c.fillStyle = shade(color.length === 7 ? color : '#888888', 1.4); c.fillRect(5, 5, 2, 2);
}

export function createIcons(atlasCanvas) {
  const icons = {};
  for (const id of Object.keys(ITEMS)) {
    const it = ITEMS[id];
    const cv = document.createElement('canvas'); cv.width = cv.height = TS;
    const ctx = cv.getContext('2d');
    if (it.kind === 'block') {
      const t = BLOCKS[it.block].tex.side;
      ctx.drawImage(atlasCanvas, (t % COLS) * TS, Math.floor(t / COLS) * TS, TS, TS, 0, 0, TS, TS);
    } else if (it.kind === 'tool') {
      drawToolIcon(ctx, it.tool.type, TIER_COLOR[it.tier] || '#ccc');
    } else {
      drawMatIcon(ctx, id, it.color);
    }
    icons[id] = cv;
  }
  return icons;
}
