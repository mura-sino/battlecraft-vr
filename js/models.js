// アイテムの3Dモデル（手持ち・腰・ドロップ共通）
import * as THREE from 'three';
import { ITEMS, BLOCKS, TIER_COLOR } from './registry.js';
import { tileUV } from './textures.js';

let atlasMat = null;
const colorMats = new Map();
const blockGeos = new Map();
export function initModels(atlasTexture) {
  atlasMat = new THREE.MeshLambertMaterial({ map: atlasTexture, alphaTest: 0.5, transparent: false });
}
function cmat(color) {
  if (!colorMats.has(color)) colorMats.set(color, new THREE.MeshLambertMaterial({ color }));
  return colorMats.get(color);
}
// ブロックのテクスチャを貼った立方体
export function blockGeometry(blockId) {
  if (blockGeos.has(blockId)) return blockGeos.get(blockId);
  const g = new THREE.BoxGeometry(1, 1, 1);
  const b = BLOCKS[blockId];
  // BoxGeometryの面順: +x,-x,+y,-y,+z,-z
  const order = [b.tex.side, b.tex.side, b.tex.top, b.tex.bottom, b.tex.front ?? b.tex.side, b.tex.side];
  const uv = g.attributes.uv;
  for (let f = 0; f < 6; f++) {
    const [u0, v0, u1, v1] = tileUV(order[f]);
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0);
    }
  }
  blockGeos.set(blockId, g);
  return g;
}
const box = (w, h, d, color, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cmat(color));
  m.position.set(x, y, z); return m;
};

// 手で握る位置が原点、道具は -Z 方向に伸びる
export function createItemModel(id) {
  const g = new THREE.Group();
  const it = ITEMS[id];
  if (!it) return g;
  if (it.kind === 'block') {
    const m = new THREE.Mesh(blockGeometry(it.block), atlasMat);
    m.scale.setScalar(0.14); m.position.z = -0.08;
    g.add(m);
  } else if (it.kind === 'tool') {
    const head = TIER_COLOR[it.tier] || '#cccccc', stick = '#6b4a22';
    const t = it.tool.type;
    if (t === 'sword') {
      g.add(box(0.035, 0.035, 0.16, stick, 0, 0, 0.02));
      g.add(box(0.16, 0.03, 0.03, '#444444', 0, 0, -0.07));
      g.add(box(0.06, 0.015, 0.6, head, 0, 0, -0.38));
    } else if (t === 'shield') {
      g.add(box(0.4, 0.5, 0.04, '#8a5a2a', 0, 0.05, -0.05));
      g.add(box(0.06, 0.5, 0.05, '#cccccc', 0, 0.05, -0.05));
      g.rotation.x = -Math.PI / 2;
    } else if (t === 'shears') {
      g.add(box(0.03, 0.01, 0.16, '#dddddd', -0.015, 0, -0.08));
      g.add(box(0.03, 0.01, 0.16, '#dddddd', 0.015, 0.012, -0.08));
      g.add(box(0.06, 0.03, 0.05, '#cc3333', 0, 0, 0.02));
    } else if (t === 'rod') {
      g.add(box(0.025, 0.025, 0.9, stick, 0, 0, -0.4));
      g.userData.tip = new THREE.Vector3(0, 0, -0.85);
    } else {
      g.add(box(0.035, 0.035, 0.55, stick, 0, 0, -0.2));
      if (t === 'hoe') g.add(box(0.04, 0.03, 0.14, head, 0, 0.0, -0.5).translateY(0.05));
      if (t === 'pickaxe') g.add(box(0.05, 0.36, 0.06, head, 0, 0, -0.45));
      if (t === 'axe') g.add(box(0.03, 0.16, 0.12, head, 0, 0.07, -0.42));
      if (t === 'shovel') g.add(box(0.12, 0.02, 0.14, head, 0, 0, -0.52));
    }
  } else {
    const s = it.kind === 'food' ? 0.08 : 0.06;
    g.add(box(s, s, s, it.color || '#888888', 0, 0, -0.06));
    if (id === 'stick') { g.clear(); g.add(box(0.025, 0.025, 0.3, it.color, 0, 0, -0.12)); }
  }
  return g;
}
