// ワールド：チャンク管理・地形生成・メッシュ化・レイキャスト
import * as THREE from 'three';
import { B, BLOCKS, CROP_STAGES, RIPE, isFarmland } from './registry.js';
import { fbm2, hash2, hash3, noise3 } from './noise.js';
import { tileUV } from './textures.js';

export const BIOME_NAME = { plains: '草原', forest: '森', desert: '砂漠', snow: '雪原', mountain: '山', swamp: '沼' };
export const CS = 16, CH = 64, SEA = 24;
// 竜の浮島のまわりは地形を作らない（本当に宙に浮かせる）。dragon.js の ARENA と同じ位置
const SKY_ZONE = { x: 6000, z: 6000, r: 48 };
const key = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);

// 各面: 法線, 頂点(左下,右下,右上,左上), 明るさ
const FACES = [
  { d: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], s: 0.8, side: 'side' },
  { d: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], s: 0.8, side: 'side' },
  { d: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], s: 1.0, side: 'top' },
  { d: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], s: 0.5, side: 'bottom' },
  { d: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], s: 0.65, side: 'side', front: true },
  { d: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], s: 0.65, side: 'side' },
];
const isOpaque = b => b.solid && !b.transparent;

class Chunk {
  constructor(cx, cz) {
    this.cx = cx; this.cz = cz;
    this.data = new Uint8Array(CS * CS * CH);
    this.mesh = null; this.waterMesh = null; this.dirty = true;
  }
}
const idx = (x, y, z) => (y * CS + z) * CS + x;

export class World {
  constructor(scene, seed, atlasTexture, mods = {}) {
    this.scene = scene; this.seed = seed;
    this.chunks = new Map();
    this.crops = new Set(); // 成長中の作物の位置
    this.farms = new Set(); // 畑の位置（湿り具合の更新用）
    this.mods = mods; // { "cx,cz": { index: blockId } } プレイヤーの変更（セーブ対象）
    this.mat = new THREE.MeshLambertMaterial({ map: atlasTexture, vertexColors: true, alphaTest: 0.5 });
    this.waterMat = new THREE.MeshLambertMaterial({ map: atlasTexture, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false });
    this.group = new THREE.Group();
    scene.add(this.group);
  }

  getChunk(cx, cz) { return this.chunks.get(key(cx, cz)); }
  getBlock(x, y, z) {
    if (y < 0 || y >= CH) return B.AIR;
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS);
    const ch = this.chunks.get(key(cx, cz));
    if (!ch) return B.AIR;
    return ch.data[idx(x - cx * CS, y, z - cz * CS)];
  }
  isSolid(x, y, z) {
    if (y < 0) return true;
    return BLOCKS[this.getBlock(Math.floor(x), Math.floor(y), Math.floor(z))].solid;
  }
  setBlock(x, y, z, id) {
    if (y < 0 || y >= CH) return false;
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS);
    const ch = this.chunks.get(key(cx, cz));
    if (!ch) return false;
    const lx = x - cx * CS, lz = z - cz * CS, i = idx(lx, y, lz);
    ch.data[i] = id;
    const ck = `${x},${y},${z}`;
    if (CROP_STAGES.includes(id) && !RIPE.has(id)) this.crops.add(ck); else this.crops.delete(ck);
    if (isFarmland(id)) this.farms.add(ck); else this.farms.delete(ck);
    const mk = `${cx},${cz}`;
    (this.mods[mk] ||= {})[i] = id;
    ch.dirty = true;
    if (lx === 0) this.markDirty(cx - 1, cz);
    if (lx === CS - 1) this.markDirty(cx + 1, cz);
    if (lz === 0) this.markDirty(cx, cz - 1);
    if (lz === CS - 1) this.markDirty(cx, cz + 1);
    return true;
  }
  markDirty(cx, cz) { const c = this.getChunk(cx, cz); if (c) c.dirty = true; }

  // バイオーム：気温と湿度のノイズで決める
  biomeAt(x, z) {
    const s = this.seed;
    const t = fbm2(s + 201, x * 0.0025, z * 0.0025, 3), w = fbm2(s + 307, x * 0.0025, z * 0.0025, 3);
    const m = fbm2(s + 13, x * 0.004, z * 0.004, 3);
    if (m > 0.32) return 'mountain';
    if (t > 0.18 && w < 0.05) return 'desert';
    if (t < -0.2) return 'snow';
    if (w > 0.22 && t > -0.05) return 'swamp';
    if (w > 0.02) return 'forest';
    return 'plains';
  }
  isCave(x, y, z, k = 1) {
    const s = this.seed;
    const a = noise3(s + 301, x / 16, y / 10, z / 16), b = noise3(s + 302, x / 16, y / 10, z / 16);
    const w = (y < 16 ? 0.06 : 0.045) * k; // 深いほど少し太い
    return Math.abs(a - 0.5) < w && Math.abs(b - 0.5) < w * 1.3;
  }
  heightAt(x, z) {
    const s = this.seed;
    const base = fbm2(s, x * 0.008, z * 0.008, 4);
    const detail = fbm2(s + 7, x * 0.04, z * 0.04, 3);
    const mountain = Math.max(0, fbm2(s + 13, x * 0.004, z * 0.004, 3) - 0.1) * 55;
    let h = SEA + 2 + base * 12 + detail * 3 + mountain;
    const b = this.biomeAt(x, z);
    if (b === 'swamp') h = SEA + (h - SEA) * 0.15;
    else if (b === 'desert') h = SEA + 2 + (h - SEA - 2) * 0.5;
    return Math.max(4, Math.min(CH - 6, Math.floor(h)));
  }
  generate(cx, cz) {
    const ch = new Chunk(cx, cz), d = ch.data, s = this.seed;
    const heights = new Int16Array(CS * CS);
    const biomes = [];
    const sky = Math.hypot(cx * CS + 8 - SKY_ZONE.x, cz * CS + 8 - SKY_ZONE.z) < SKY_ZONE.r;
    for (let z = 0; z < CS && !sky; z++) for (let x = 0; x < CS; x++) {
      const wx = cx * CS + x, wz = cz * CS + z;
      const h = this.heightAt(wx, wz), bio = this.biomeAt(wx, wz);
      heights[z * CS + x] = h; biomes[z * CS + x] = bio;
      const beach = h <= SEA + 1 && bio !== 'swamp';
      const desert = bio === 'desert', snow = bio === 'snow' || (bio === 'mountain' && h > SEA + 26);
      const rocky = bio === 'mountain' && h > SEA + 14;
      let opened = false;
      for (let y = 0; y < CH; y++) {
        let id = B.AIR;
        if (y === 0) id = B.BEDROCK;
        else if (y < h - 3) {
          id = desert && y >= h - 6 ? B.SANDSTONE : B.STONE;
          // 鉱石は2×2×2のかたまり（鉱脈）で出る
          const r = hash3(s + 7, wx >> 1, y >> 1, wz >> 1), fill = hash3(s, wx, y, wz) < 0.55;
          if (fill) {
            if (y < 14 && r < 0.004) id = B.DIAMOND_ORE;
            else if (y < 10 && r < 0.012) id = B.OBSIDIAN;
            else if (y < 40 && r < 0.024) id = B.IRON_ORE;
            else if (r < 0.05) id = B.COAL_ORE;
          }
        } else if (y < h) id = beach || desert ? B.SAND : rocky ? B.STONE : B.DIRT;
        else if (y === h) id = beach || desert ? B.SAND : rocky && !snow ? B.STONE : snow ? B.SNOW_GRASS : B.GRASS;
        else if (y <= SEA) id = (y === SEA && bio === 'snow') ? B.ICE : B.WATER;
        else if (y === h + 1 && !beach) {
          const r = hash2(s + 51, wx, wz);
          if (desert) { if (r < 0.006) id = B.CACTUS; }
          else if (!rocky && !snow) {
            if (r < (bio === 'plains' ? 0.06 : 0.04)) id = B.TALL_GRASS;
            else if (r < (bio === 'plains' ? 0.075 : 0.045)) id = (Math.floor(r * 10000) % 2) ? B.FLOWER_RED : B.FLOWER_YELLOW;
          }
        }
        // 洞くつ：2つのノイズの境目が交わる所をくりぬく（トンネル状）。陸地では地表に入口もできる
        if (id !== B.AIR && id !== B.BEDROCK && id !== B.WATER && y >= 3 && (y < h - 1 || (y <= h && h > SEA + 4 && !beach)) && this.isCave(wx, y, wz, y >= h - 1 ? 0.75 : 1)) {
          id = B.AIR; if (y === h) opened = true;
        }
        if (opened && y === h + 1) id = B.AIR;
        d[idx(x, y, z)] = id;
      }
      // サボテンは2〜3段
      if (h + 3 < CH && d[idx(x, h + 1, z)] === B.CACTUS) { d[idx(x, h + 2, z)] = B.CACTUS; if (hash2(s + 5, wx, wz) < 0.5) d[idx(x, h + 3, z)] = B.CACTUS; }
    }
    // 木（チャンク内に収まる位置だけ）。バイオームで種類と密度が変わる
    const DENS = { plains: 0.004, forest: 0.05, swamp: 0.02, snow: 0.02, mountain: 0.006, desert: 0 };
    for (let z = 2; z < CS - 2; z++) for (let x = 2; x < CS - 2; x++) {
      const wx = cx * CS + x, wz = cz * CS + z, h = heights[z * CS + x], bio = biomes[z * CS + x];
      const ground = d[idx(x, h, z)];
      if ((ground !== B.GRASS && ground !== B.SNOW_GRASS) || hash2(s + 99, wx, wz) > DENS[bio] || h > CH - 10) continue;
      const spruce = bio === 'snow' || bio === 'mountain';
      const birch = bio === 'forest' && hash2(s + 17, wx, wz) < 0.35;
      const log = birch ? B.BIRCH_LOG : B.LOG, leaf = spruce ? B.SPRUCE_LEAVES : B.LEAVES;
      const th = (spruce ? 6 : 4) + Math.floor(hash2(s + 3, wx, wz) * 2);
      if (spruce) {
        for (let ly = h + 2; ly <= h + th + 1; ly++) {
          const k = h + th + 1 - ly, r = k === 0 ? 0 : (k % 2 === 1 ? 1 : 2);
          for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
            if (r === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
            const i = idx(x + dx, ly, z + dz); if (d[i] === B.AIR) d[i] = leaf;
          }
        }
      } else {
        for (let ly = h + th - 2; ly <= h + th + 1; ly++) {
          const r = ly >= h + th ? 1 : 2;
          for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) === r && Math.abs(dz) === r && r === 2 && hash3(s, wx + dx, ly, wz + dz) < 0.5) continue;
            const i = idx(x + dx, ly, z + dz);
            if (d[i] === B.AIR || BLOCKS[d[i]].cross) d[i] = leaf;
          }
        }
      }
      for (let y = 1; y <= th; y++) d[idx(x, h + y, z)] = log;
      d[idx(x, h, z)] = B.DIRT;
    }
    const mods = this.mods[`${cx},${cz}`];
    if (mods) for (const i in mods) {
      d[i] = mods[i];
      const id = mods[i];
      if ((CROP_STAGES.includes(id) && !RIPE.has(id)) || isFarmland(id)) {
        const n = +i, lx = n % CS, lz = Math.floor(n / CS) % CS, ly = Math.floor(n / (CS * CS));
        const ck = `${cx * CS + lx},${ly},${cz * CS + lz}`;
        if (isFarmland(id)) this.farms.add(ck); else this.crops.add(ck);
      }
    }
    this.chunks.set(key(cx, cz), ch);
    for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.markDirty(cx + ox, cz + oz);
    return ch;
  }

  // プレイヤー周囲のチャンクを生成・破棄・再メッシュ（1フレームの処理量を制限）
  update(px, pz, radius, genBudget = 1, meshBudget = 2) {
    const pcx = Math.floor(px / CS), pcz = Math.floor(pz / CS);
    let gen = 0;
    for (let r = 0; r <= radius && gen < genBudget; r++) {
      for (let dz = -r; dz <= r && gen < genBudget; dz++) for (let dx = -r; dx <= r && gen < genBudget; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        if (!this.getChunk(pcx + dx, pcz + dz)) { this.generate(pcx + dx, pcz + dz); gen++; }
      }
    }
    // 遠いチャンクを破棄（変更はmodsに残る）
    for (const [k, ch] of this.chunks) {
      if (Math.max(Math.abs(ch.cx - pcx), Math.abs(ch.cz - pcz)) > radius + 2) {
        this.disposeMesh(ch); this.chunks.delete(k);
      }
    }
    // 近い順に再メッシュ
    const dirty = [];
    for (const ch of this.chunks.values()) if (ch.dirty) dirty.push(ch);
    dirty.sort((a, b) => (Math.abs(a.cx - pcx) + Math.abs(a.cz - pcz)) - (Math.abs(b.cx - pcx) + Math.abs(b.cz - pcz)));
    for (let i = 0; i < Math.min(meshBudget, dirty.length); i++) this.buildMesh(dirty[i]);
  }

  disposeMesh(ch) {
    for (const m of [ch.mesh, ch.waterMesh]) if (m) { this.group.remove(m); m.geometry.dispose(); }
    ch.mesh = ch.waterMesh = null;
  }

  buildMesh(ch) {
    ch.dirty = false;
    const A = { p: [], n: [], u: [], c: [], i: [] }, W = { p: [], n: [], u: [], c: [], i: [] };
    const d = ch.data, ox = ch.cx * CS, oz = ch.cz * CS;
    for (let y = 0; y < CH; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const id = d[idx(x, y, z)];
      if (!id) continue;
      const b = BLOCKS[id], out = b.liquid ? W : A;
      if (b.cross) { this.pushCross(out, b, ox + x, y, oz + z); continue; }
      const top = b.liquid && !(y + 1 < CH && BLOCKS[d[idx(x, y + 1, z)]].liquid) ? 0.88 : b.height;
      for (const f of FACES) {
        const nx = x + f.d[0], ny = y + f.d[1], nz = z + f.d[2];
        let nid;
        if (ny < 0 || ny >= CH) nid = B.AIR;
        else if (nx >= 0 && nx < CS && nz >= 0 && nz < CS) nid = d[idx(nx, ny, nz)];
        else nid = this.getBlock(ox + nx, ny, oz + nz);
        const nb = BLOCKS[nid];
        if (isOpaque(nb) && !(f.d[1] === 1 && b.height < 1)) continue;
        if (nid === id && b.transparent) continue;
        if (b.liquid && nb.solid) continue;
        const t = f.front && b.tex.front != null ? b.tex.front : b.tex[f.side];
        const [u0, v0, u1, v1] = tileUV(t);
        const base = out.p.length / 3;
        for (const c of f.c) {
          out.p.push(ox + x + c[0], y + (c[1] ? top : 0), oz + z + c[2]);
          out.n.push(f.d[0], f.d[1], f.d[2]);
          out.c.push(f.s, f.s, f.s);
        }
        out.u.push(u0, v0, u1, v0, u1, v1, u0, v1);
        out.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    this.disposeMesh(ch);
    const make = (D, mat) => {
      if (!D.i.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(D.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(D.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(D.u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(D.c, 3));
      g.setIndex(D.i);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.matrixAutoUpdate = false;
      this.group.add(m);
      return m;
    };
    ch.mesh = make(A, this.mat);
    ch.waterMesh = make(W, this.waterMat);
    if (ch.waterMesh) ch.waterMesh.renderOrder = 1;
  }

  // 植物などの交差した板
  pushCross(out, b, x, y, z) {
    const [u0, v0, u1, v1] = tileUV(b.tex.side);
    const quads = [[[0.15, 0.15], [0.85, 0.85]], [[0.85, 0.85], [0.15, 0.15]], [[0.15, 0.85], [0.85, 0.15]], [[0.85, 0.15], [0.15, 0.85]]];
    for (const [a, c] of quads) {
      const base = out.p.length / 3;
      out.p.push(x + a[0], y, z + a[1], x + c[0], y, z + c[1], x + c[0], y + 0.9, z + c[1], x + a[0], y + 0.9, z + a[1]);
      for (let k = 0; k < 4; k++) { out.n.push(0, 1, 0); out.c.push(0.9, 0.9, 0.9); }
      out.u.push(u0, v0, u1, v0, u1, v1, u0, v1);
      out.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  // DDAレイキャスト：最初に当たった固体ブロックと面の法線
  raycast(origin, dir, maxDist = 5, opts = { plants: true }) {
    let x = Math.floor(origin.x), y = Math.floor(origin.y), z = Math.floor(origin.z);
    const sx = Math.sign(dir.x), sy = Math.sign(dir.y), sz = Math.sign(dir.z);
    const tdx = sx ? Math.abs(1 / dir.x) : Infinity, tdy = sy ? Math.abs(1 / dir.y) : Infinity, tdz = sz ? Math.abs(1 / dir.z) : Infinity;
    let tmx = sx ? (sx > 0 ? x + 1 - origin.x : origin.x - x) * tdx : Infinity;
    let tmy = sy ? (sy > 0 ? y + 1 - origin.y : origin.y - y) * tdy : Infinity;
    let tmz = sz ? (sz > 0 ? z + 1 - origin.z : origin.z - z) * tdz : Infinity;
    let n = [0, 0, 0], t = 0;
    while (t <= maxDist) {
      const id = this.getBlock(x, y, z);
      if (id && !BLOCKS[id].liquid && (BLOCKS[id].solid || opts.plants)) return { x, y, z, id, n, dist: t };
      if (tmx < tmy && tmx < tmz) { x += sx; t = tmx; tmx += tdx; n = [-sx, 0, 0]; }
      else if (tmy < tmz) { y += sy; t = tmy; tmy += tdy; n = [0, -sy, 0]; }
      else { z += sz; t = tmz; tmz += tdz; n = [0, 0, -sz]; }
    }
    return null;
  }

  // 地表の高さ（スポーン用）
  surfaceY(x, z) {
    for (let y = CH - 1; y > 0; y--) {
      const b = BLOCKS[this.getBlock(x, y, z)];
      if (b.solid || b.liquid) return { y, id: this.getBlock(x, y, z) };
    }
    return { y: 0, id: B.AIR };
  }
}
