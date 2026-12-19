// ブロックを叩いている途中のひび割れ表示（10段階、だんだん広がる）
import * as THREE from 'three';
import { makeRng } from './noise.js';

const STAGES = 10, SIZE = 32;

function makeStageTextures() {
  // 同じひびの線を、段階ごとに多く描いて「広がっていく」ように見せる
  const rng = makeRng(4242), segs = [];
  for (let b = 0; b < 14; b++) {
    let x = SIZE / 2 + (rng() - 0.5) * 6, y = SIZE / 2 + (rng() - 0.5) * 6;
    let a = rng() * Math.PI * 2;
    const len = 4 + Math.floor(rng() * 6);
    for (let i = 0; i < len; i++) {
      a += (rng() - 0.5) * 1.2;
      const nx = x + Math.cos(a) * 2.5, ny = y + Math.sin(a) * 2.5;
      segs.push({ x, y, nx, ny, order: b + i * 0.6 });
      x = nx; y = ny;
    }
  }
  segs.sort((s, t) => s.order - t.order);
  const tex = [];
  for (let s = 0; s < STAGES; s++) {
    const c = document.createElement('canvas'); c.width = c.height = SIZE;
    const ctx = c.getContext('2d');
    ctx.strokeStyle = 'rgba(0,0,0,0.95)'; ctx.lineWidth = 1.8; ctx.lineCap = 'square';
    const n = Math.ceil(segs.length * (s + 1) / STAGES);
    ctx.beginPath();
    for (let i = 0; i < n; i++) { const g = segs[i]; ctx.moveTo(g.x, g.y); ctx.lineTo(g.nx, g.ny); }
    ctx.stroke();
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    tex.push(t);
  }
  return tex;
}

export class Cracks {
  constructor(scene) {
    this.scene = scene;
    this.mats = makeStageTextures().map(map => new THREE.MeshBasicMaterial({
      map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    this.geo = new THREE.BoxGeometry(1.004, 1.004, 1.004);
    this.pool = [];
  }
  // damage: Map("x,y,z" -> {dmg, hardness})
  update(damage) {
    let i = 0;
    for (const [k, st] of damage) {
      if (i >= 8) break;
      const stage = Math.min(STAGES - 1, Math.floor(st.dmg / st.hardness * STAGES));
      let m = this.pool[i];
      if (!m) { m = new THREE.Mesh(this.geo, this.mats[0]); m.renderOrder = 2; this.scene.add(m); this.pool.push(m); }
      const [x, y, z] = k.split(',').map(Number);
      m.position.set(x + 0.5, y + 0.5, z + 0.5);
      m.material = this.mats[stage];
      m.visible = true; i++;
    }
    for (; i < this.pool.length; i++) this.pool[i].visible = false;
  }
}
