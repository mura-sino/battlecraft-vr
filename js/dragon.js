// ボス「バトルドラゴン」と火の玉、浮島のボス戦場
import * as THREE from 'three';
import { B } from './registry.js';
import { CS } from './world.js';
import { sfx } from './sound.js';

export const ARENA = { x: 6000, y: 50, z: 6000, r: 14 }; // 浮島の中心と半径
const MAX_HP = 300;

const mats = {};
const mat = (c, emissive) => (mats[c + (emissive || '')] ||= emissive
  ? new THREE.MeshBasicMaterial({ color: c })
  : new THREE.MeshLambertMaterial({ color: c }));
function box(parent, w, h, d, c, x, y, z, em) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, em));
  m.position.set(x, y, z); parent.add(m); return m;
}

// ---- 火の玉 ----
const fireGeo = new THREE.IcosahedronGeometry(0.32, 0);
export class Fireball {
  constructor(game, pos, vel, owner) {
    this.game = game; this.pos = pos.clone(); this.vel = vel.clone(); this.owner = owner; this.life = 8;
    this.mesh = new THREE.Group();
    this.mesh.add(new THREE.Mesh(fireGeo, mat('#ff7a1a', true)));
    const core = new THREE.Mesh(fireGeo, mat('#fff0a0', true)); core.scale.setScalar(0.55); this.mesh.add(core);
    game.scene.add(this.mesh);
  }
  // 剣などで打ち返す
  reflect(target) {
    const dir = target.clone().sub(this.pos).normalize();
    this.vel.copy(dir.multiplyScalar(16)); this.owner = 'player'; this.life = 6;
    sfx.hit(); this.game.particles.burst(this.pos.clone(), '#ffe060', 8);
  }
}

// ---- ドラゴン ----
export class Dragon {
  constructor(game, pos) {
    this.game = game; this.isBoss = true; this.type = 'dragon'; this.name = 'バトルドラゴン';
    this.hp = MAX_HP; this.maxHp = MAX_HP; this.dead = false; this.invuln = 0; this.flash = 0;
    this.pos = pos.clone(); this.vel = new THREE.Vector3(); this.yaw = 0;
    this.hw = 1.6; this.h = 2; // 遠距離の大まかな判定用
    this.state = 'circle'; this.stateT = 0; this.angle = 0; this.fireT = 3; this.biteT = 0; this.diveT = 12;
    this.mesh = new THREE.Group(); this.build();
    game.scene.add(this.mesh);
  }
  build() {
    const g = this.mesh, body = '#3a2a5a', belly = '#c8a040', wingC = '#5a3a8a';
    this.body = box(g, 1.6, 1.3, 3.2, body, 0, 0, 0);
    box(g, 1.2, 0.3, 2.6, belly, 0, -0.7, 0);
    for (let i = 0; i < 5; i++) box(g, 0.2, 0.4, 0.3, '#e0c060', 0, 0.8, -1.2 + i * 0.6); // 背中のトゲ
    this.neck = new THREE.Group(); this.neck.position.set(0, 0.3, -1.6); g.add(this.neck);
    box(this.neck, 0.7, 0.7, 1.6, body, 0, 0.3, -0.7);
    this.head = new THREE.Group(); this.head.position.set(0, 0.5, -1.6); this.neck.add(this.head);
    box(this.head, 1.0, 0.8, 1.2, body, 0, 0, -0.4);
    box(this.head, 0.8, 0.3, 0.8, '#2a1a4a', 0, -0.35, -1.0);
    box(this.head, 0.15, 0.15, 0.05, '#ff2020', -0.35, 0.15, -1.0, true);
    box(this.head, 0.15, 0.15, 0.05, '#ff2020', 0.35, 0.15, -1.0, true);
    box(this.head, 0.12, 0.5, 0.12, '#e0c060', -0.3, 0.6, 0.1); box(this.head, 0.12, 0.5, 0.12, '#e0c060', 0.3, 0.6, 0.1);
    // 弱点のクリスタル（胸）
    this.crystal = box(g, 0.5, 0.5, 0.5, '#40fff0', 0, -0.55, -1.2, true);
    this.crystal.rotation.set(0.6, 0.6, 0);
    this.wings = [-1, 1].map(s => {
      const w = new THREE.Group(); w.position.set(s * 0.8, 0.4, -0.3); g.add(w);
      box(w, 3.2, 0.12, 1.8, wingC, s * 1.6, 0, 0);
      box(w, 3.2, 0.2, 0.2, body, s * 1.6, 0.05, -0.9);
      return w;
    });
    this.tail = new THREE.Group(); this.tail.position.set(0, 0.1, 1.6); g.add(this.tail);
    box(this.tail, 0.6, 0.5, 1.6, body, 0, 0, 0.8); box(this.tail, 0.35, 0.3, 1.4, body, 0, 0, 2.2);
    box(this.tail, 0.8, 0.1, 0.5, '#e0c060', 0, 0, 3.0);
    this.mesh.traverse(o => { if (o.isMesh) o.userData.base = o.material; });
  }
  headWorld() { return this.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, 0)); }
  crystalWorld() { return this.crystal.getWorldPosition(new THREE.Vector3()); }
  // 点が体のどこかに入っているか
  contains(p, pad = 0.1) {
    if (this.headWorld().distanceTo(p) < 0.9 + pad) return true;
    const local = this.mesh.worldToLocal(p.clone());
    return Math.abs(local.x) < 0.9 + pad && Math.abs(local.y) < 0.8 + pad && local.z > -1.8 - pad && local.z < 1.8 + pad;
  }
  // 当たった場所で倍率：クリスタル2倍、頭1.5倍
  takeHit(dmg, dir, at) {
    if (this.dead || this.invuln > 0) return false;
    let mul = 1, where = '';
    if (at && this.crystal.visible && this.crystalWorld().distanceTo(at) < 0.7) { mul = 2; where = '弱点！'; }
    else if (at && this.headWorld().distanceTo(at) < 1.0) mul = 1.5;
    this.hp -= dmg * mul; this.invuln = 0.5; this.flash = 0.2;
    sfx.mobHit();
    this.game.particles.burst(at || this.pos.clone(), mul > 1.5 ? '#40fff0' : '#a080ff', mul > 1.5 ? 14 : 6);
    if (where) this.game.toast(where);
    if (this.state === 'land' && mul > 1.5) this.stateT = Math.min(this.stateT, 1); // 弱点を突くと飛び立つ
    if (this.hp <= 0) this.die();
    return true;
  }
  die() {
    this.dead = true; this.state = 'dying'; this.stateT = 4;
    this.game.onBossDefeated?.(this);
  }
  shoot(target) {
    const from = this.headWorld();
    const dir = target.clone().sub(from).normalize();
    this.game.boss.fireballs.push(new Fireball(this.game, from, dir.multiplyScalar(this.hp < MAX_HP / 2 ? 11 : 9), 'dragon'));
    sfx.hurt();
  }

  update(dt) {
    const g = this.game, P = g.playerHeadPos(), C = new THREE.Vector3(ARENA.x + 0.5, ARENA.y + 1, ARENA.z + 0.5);
    this.invuln -= dt; this.flash -= dt; this.stateT -= dt;
    const t = performance.now() / 1000;
    const angry = this.hp < MAX_HP / 2;
    let target = null, speed = 9;
    if (this.state === 'dying') {
      this.mesh.rotation.z += dt * 2; this.pos.y -= dt * 2;
      if (Math.random() < 0.5) g.particles.burst(this.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 2, (Math.random() - 0.5) * 4)), Math.random() < 0.5 ? '#ffe060' : '#a080ff', 6);
      if (this.stateT <= 0) { g.scene.remove(this.mesh); this.removed = true; }
      this.mesh.position.copy(this.pos);
      return;
    }
    if (this.state === 'circle') {
      this.angle += dt * (angry ? 0.45 : 0.32);
      target = C.clone().add(new THREE.Vector3(Math.cos(this.angle) * 18, 11 + Math.sin(t * 0.7) * 2, Math.sin(this.angle) * 18));
      this.fireT -= dt;
      if (this.fireT <= 0) { this.fireT = angry ? 2.2 : 3.5; this.shoot(P); if (angry) setTimeout(() => !this.dead && this.shoot(g.playerHeadPos()), 400); }
      this.diveT -= dt;
      if (this.diveT <= 0) {
        if (Math.random() < (angry ? 0.5 : 0.3)) { this.state = 'land'; this.stateT = 8; g.toast('ドラゴンが降りてきた！胸のクリスタルをねらえ！'); }
        else { this.state = 'dive'; this.stateT = 4; this.diveTarget = P.clone().add(new THREE.Vector3(0, -0.5, 0)); g.toast('ドラゴンが急降下してくる！'); }
        this.diveT = angry ? 10 : 14;
      }
    } else if (this.state === 'dive') {
      target = this.diveTarget; speed = 15;
      if (this.pos.distanceTo(this.diveTarget) < 1.5 || this.stateT <= 0) { this.state = 'climb'; this.stateT = 3; }
    } else if (this.state === 'climb') {
      target = C.clone().add(new THREE.Vector3(Math.cos(this.angle) * 18, 12, Math.sin(this.angle) * 18)); speed = 10;
      if (this.stateT <= 0) this.state = 'circle';
    } else if (this.state === 'land') {
      // 着地して弱点（胸のクリスタル）が見える。近くにいると噛みつく
      target = C.clone().add(new THREE.Vector3(0, 1.2, 0)); speed = 7;
      this.biteT -= dt;
      if (this.pos.distanceTo(target) < 1) {
        this.vel.multiplyScalar(0.8);
        const toP = P.clone().sub(this.pos); this.yaw = Math.atan2(-toP.x, -toP.z);
        if (this.headWorld().distanceTo(P) < 2.6 && this.biteT <= 0) { this.biteT = 1.6; g.damagePlayer(5, this.headWorld(), 9); }
        if (this.stateT < 4 && this.stateT > 3.9) this.shoot(P);
      }
      if (this.stateT <= 0) { this.state = 'climb'; this.stateT = 3; }
    }
    if (target) {
      const want = target.clone().sub(this.pos);
      const d = want.length();
      if (d > 0.01) want.multiplyScalar(Math.min(speed, d * 2) / d);
      this.vel.lerp(want, Math.min(1, dt * 2));
    }
    this.pos.addScaledVector(this.vel, dt);
    if (this.vel.lengthSq() > 1 && this.state !== 'land') this.yaw = Math.atan2(-this.vel.x, -this.vel.z);
    // 体当たり
    if (this.state === 'dive' && this.contains(P, 0.6) && !g.dead) g.damagePlayer(7, this.pos, 12);
    // 見た目
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.set(this.state === 'dive' ? 0.35 : 0, this.yaw, 0, 'YXZ');
    const flap = this.state === 'land' ? 0.15 : Math.sin(t * (this.state === 'dive' ? 3 : 6)) * 0.6;
    this.wings[0].rotation.z = flap; this.wings[1].rotation.z = -flap;
    this.tail.rotation.y = Math.sin(t * 2) * 0.3;
    this.neck.rotation.x = this.state === 'land' ? 0.5 : 0;
    this.crystal.visible = this.state === 'land' || this.state === 'dive';
    this.crystal.rotation.y += dt * 2;
    const red = this.flash > 0;
    this.mesh.traverse(o => { if (o.isMesh) o.material = red ? mat('#ff4040') : o.userData.base; });
  }
}

// ---- ボス戦全体の管理 ----
export class BossManager {
  constructor(game) { this.game = game; this.dragon = null; this.fireballs = []; }
  get active() { return !!this.dragon && !this.dragon.removed; }

  // 浮島をつくる（すでにあれば作らない）
  buildArena() {
    const g = this.game, w = g.world, { x, y, z, r } = ARENA;
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS), rc = Math.ceil((r + 10) / CS);
    for (let dz = -rc; dz <= rc; dz++) for (let dx = -rc; dx <= rc; dx++) if (!w.getChunk(cx + dx, cz + dz)) w.generate(cx + dx, cz + dz);
    if (w.getBlock(x, y, z) === B.OBSIDIAN) return;
    for (let dz = -r - 6; dz <= r + 6; dz++) for (let dx = -r - 6; dx <= r + 6; dx++) {
      const d = Math.hypot(dx, dz);
      for (let yy = y - 8; yy < 64; yy++) {
        let id = B.AIR;
        if (d <= r) {
          const depth = Math.floor((r - d) * 0.6) + 1; // 下にとがった浮島
          if (yy === y) id = (dx === 0 && dz === 0) ? B.OBSIDIAN : (d > r - 1 ? B.OBSIDIAN : B.COBBLE);
          else if (yy < y && yy >= y - depth) id = B.STONE;
        }
        // 柱
        const pillar = [0, 1, 2, 3, 4, 5].some(i => { const a = i * Math.PI / 3; return Math.abs(dx - Math.round(Math.cos(a) * (r - 3))) <= 0 && Math.abs(dz - Math.round(Math.sin(a) * (r - 3))) <= 0; });
        if (pillar && yy > y && yy <= y + 5) id = B.OBSIDIAN;
        w.setBlock(x + dx, yy, z + dz, id);
      }
    }
  }
  enterArena() {
    const g = this.game;
    this.buildArena();
    g.returnPoint = g.rig.position.toArray();
    g.rig.position.set(ARENA.x + 0.5, ARENA.y + 1, ARENA.z + 6.5); g.player.vel.set(0, 0, 0);
    g.inArena = true;
    if (!g.dragonDefeated) this.spawnDragon();
    g.toast('竜の浮島にやってきた！');
  }
  leaveArena() {
    const g = this.game;
    this.clear();
    g.inArena = false;
    const p = g.returnPoint || g.spawnPoint;
    g.rig.position.set(p[0], p[1] + 0.5, p[2]); g.player.vel.set(0, 0, 0);
    g.toast('もとの世界にもどった');
  }
  spawnDragon() {
    this.clear();
    this.dragon = new Dragon(this.game, new THREE.Vector3(ARENA.x + 18, ARENA.y + 12, ARENA.z));
    this.game.toast('バトルドラゴンがあらわれた！');
  }
  clear() {
    if (this.dragon && !this.dragon.removed) this.game.scene.remove(this.dragon.mesh);
    this.dragon = null;
    for (const f of this.fireballs) this.game.scene.remove(f.mesh);
    this.fireballs = [];
  }

  update(dt) {
    const g = this.game;
    if (this.dragon && !this.dragon.removed) this.dragon.update(dt);
    const P = g.playerHeadPos(), feet = g.playerBodyPos();
    for (const f of [...this.fireballs]) {
      f.life -= dt;
      f.pos.addScaledVector(f.vel, dt);
      f.mesh.position.copy(f.pos); f.mesh.rotation.x += dt * 5; f.mesh.rotation.y += dt * 4;
      if (Math.random() < 0.4) g.particles.burst(f.pos.clone(), '#ff9a30', 1);
      let boom = false;
      if (f.owner === 'dragon') {
        // 盾で受け止める（VRは盾の位置、PCは向き）
        const sh = g.shieldBlockPoint();
        if (sh && sh.distanceTo(f.pos) < 0.7) {
          g.particles.burst(f.pos.clone(), '#ffe060', 10); sfx.hit(); g.wearShield();
          g.haptic(g.shieldSide(), 1, 120); this.removeFire(f); continue;
        }
        const nearHead = f.pos.distanceTo(P) < 0.7 || (Math.hypot(f.pos.x - P.x, f.pos.z - P.z) < 0.5 && f.pos.y < P.y && f.pos.y > feet.y);
        if (nearHead) boom = true;
      } else if (this.dragon && !this.dragon.dead && this.dragon.contains(f.pos, 0.4)) {
        this.dragon.takeHit(20, f.vel, f.pos.clone()); boom = true;
      }
      if (!boom && (f.life <= 0 || g.world.isSolid(f.pos.x, f.pos.y, f.pos.z))) boom = true;
      if (boom) {
        g.particles.burst(f.pos.clone(), '#ff6020', 16); sfx.break();
        if (f.owner === 'dragon' && f.pos.distanceTo(P) < 2.5) g.damagePlayer(5, f.pos.clone(), 8);
        this.removeFire(f);
      }
    }
  }
  removeFire(f) { this.game.scene.remove(f.mesh); const i = this.fireballs.indexOf(f); if (i >= 0) this.fireballs.splice(i, 1); }
}
