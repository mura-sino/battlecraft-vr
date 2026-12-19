// モブ：ブタ・うし・ひつじ・犬・ゾンビ・スケルトン。MOB_TYPESに足せば種類を増やせる
import * as THREE from 'three';
import { moveBody } from './physics.js';
import { B } from './registry.js';
import { sfx } from './sound.js';

const mats = {};
const mat = c => (mats[c] ||= new THREE.MeshLambertMaterial({ color: c }));
const part = (g, w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); g.add(m); return m; };
const legs = (g, c, w, h, x, z) => { for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) part(g, w, h, w, c, sx * x, h / 2, sz * z); };
const rnd = n => Math.floor(Math.random() * (n + 1));
const FOOD_BREED = { pig: 'wheat', cow: 'wheat', sheep: 'wheat', dog: 'raw_meat' };

export const MOB_TYPES = {
  pig: {
    name: 'ブタ', hp: 10, xp: 2, speed: 1.3, hw: 0.45, h: 0.9, animal: true,
    drops: () => [['raw_meat', 1 + rnd(1)]],
    build(g) {
      part(g, 0.85, 0.55, 1.15, '#f2a6a6', 0, 0.58, 0);
      part(g, 0.55, 0.5, 0.5, '#f6b6b0', 0, 0.72, -0.75);
      part(g, 0.3, 0.2, 0.08, '#d87878', 0, 0.64, -1.02);
      legs(g, '#e09090', 0.22, 0.32, 0.28, 0.4);
    },
  },
  cow: {
    name: 'うし', hp: 12, xp: 2, speed: 1.1, hw: 0.45, h: 1.4, animal: true,
    drops: () => [['raw_beef', 1 + rnd(1)], ...(Math.random() < 0.6 ? [['leather', 1]] : [])],
    build(g) {
      part(g, 0.9, 0.75, 1.3, '#4a3a30', 0, 0.95, 0);
      part(g, 0.5, 0.45, 0.3, '#f0ece0', 0.2, 1.05, 0.1);
      part(g, 0.6, 0.55, 0.5, '#4a3a30', 0, 1.15, -0.85);
      part(g, 0.4, 0.25, 0.1, '#e8b0a0', 0, 1.0, -1.12);
      part(g, 0.1, 0.15, 0.1, '#ddd', -0.3, 1.45, -0.85); part(g, 0.1, 0.15, 0.1, '#ddd', 0.3, 1.45, -0.85);
      legs(g, '#3a2a20', 0.24, 0.6, 0.3, 0.45);
    },
  },
  sheep: {
    name: 'ひつじ', hp: 8, xp: 2, speed: 1.2, hw: 0.45, h: 1.2, animal: true,
    drops: m => [['raw_mutton', 1 + rnd(1)], ...(m.sheared ? [] : [['wool', 1]])],
    build(g, m) {
      m.parts.wool = part(g, 0.95, 0.75, 1.25, '#f4f4f0', 0, 0.85, 0);
      m.parts.skin = part(g, 0.7, 0.55, 1.05, '#e0c8b8', 0, 0.85, 0);
      part(g, 0.45, 0.45, 0.5, '#e0c8b8', 0, 1.05, -0.75);
      part(g, 0.5, 0.2, 0.4, '#f4f4f0', 0, 1.3, -0.7);
      legs(g, '#d8c0b0', 0.2, 0.5, 0.28, 0.4);
    },
  },
  dog: {
    name: '犬', hp: 12, xp: 1, speed: 3.2, hw: 0.3, h: 0.85, animal: true,
    drops: () => [],
    build(g, m) {
      part(g, 0.45, 0.45, 0.9, '#c8b8a0', 0, 0.55, 0);
      part(g, 0.4, 0.4, 0.4, '#d4c4ac', 0, 0.75, -0.55);
      part(g, 0.2, 0.15, 0.2, '#a89880', 0, 0.68, -0.8);
      part(g, 0.1, 0.15, 0.08, '#a89880', -0.13, 1.0, -0.5); part(g, 0.1, 0.15, 0.08, '#a89880', 0.13, 1.0, -0.5);
      part(g, 0.1, 0.1, 0.4, '#c8b8a0', 0, 0.7, 0.6).rotation.x = 0.6;
      m.parts.collar = part(g, 0.44, 0.08, 0.1, '#d02020', 0, 0.62, -0.38); m.parts.collar.visible = false;
      legs(g, '#b8a890', 0.14, 0.35, 0.15, 0.3);
    },
  },
  dummy: {
    name: 'かかし', hp: 99999, xp: 0, speed: 0, hw: 0.35, h: 1.8, static: true,
    drops: () => [],
    build(g) {
      part(g, 0.12, 1.8, 0.12, '#6b4a22', 0, 0.9, 0);
      part(g, 1.2, 0.12, 0.12, '#6b4a22', 0, 1.35, 0);
      part(g, 0.6, 0.7, 0.35, '#d8c070', 0, 1.15, 0);
      part(g, 0.45, 0.45, 0.45, '#e8d8a0', 0, 1.75, 0);
      part(g, 0.3, 0.06, 0.02, '#c03030', 0, 1.65, -0.23);
    },
  },
  zombie: {
    name: 'ゾンビ', hp: 20, xp: 5, speed: 2.1, hostile: true, damage: 3, hw: 0.3, h: 1.8, burns: true,
    drops: () => [...(Math.random() < 0.4 ? [['coal', 1]] : []), ...(Math.random() < 0.06 ? [['dragon_eye', 1]] : []), ...(Math.random() < 0.08 ? [[Math.random() < 0.5 ? 'carrot' : 'potato', 1]] : [])],
    build(g) {
      part(g, 0.5, 0.5, 0.5, '#6aa05a', 0, 1.55, 0);
      part(g, 0.5, 0.7, 0.3, '#3a7aa0', 0, 0.95, 0);
      part(g, 0.2, 0.2, 0.7, '#6aa05a', -0.35, 1.2, -0.3);
      part(g, 0.2, 0.2, 0.7, '#6aa05a', 0.35, 1.2, -0.3);
      part(g, 0.22, 0.6, 0.25, '#4a3a8a', -0.13, 0.3, 0);
      part(g, 0.22, 0.6, 0.25, '#4a3a8a', 0.13, 0.3, 0);
      part(g, 0.1, 0.08, 0.02, '#200', -0.12, 1.6, -0.26); part(g, 0.1, 0.08, 0.02, '#200', 0.12, 1.6, -0.26);
    },
  },
  skeleton: {
    name: 'スケルトン', hp: 16, xp: 6, speed: 1.8, hostile: true, ranged: true, damage: 3, hw: 0.3, h: 1.8, burns: true,
    drops: () => [['bone', rnd(2)], ['arrow', rnd(2)], ['dragon_eye', Math.random() < 0.1 ? 1 : 0]].filter(d => d[1] > 0),
    build(g) {
      const c = '#dcdcd0';
      part(g, 0.48, 0.48, 0.48, c, 0, 1.56, 0);
      part(g, 0.1, 0.1, 0.02, '#222', -0.11, 1.6, -0.25); part(g, 0.1, 0.1, 0.02, '#222', 0.11, 1.6, -0.25);
      part(g, 0.4, 0.65, 0.15, c, 0, 0.98, 0);
      part(g, 0.1, 0.1, 0.65, c, -0.27, 1.22, -0.28); part(g, 0.1, 0.1, 0.65, c, 0.27, 1.22, -0.28);
      part(g, 0.04, 0.6, 0.04, '#6b4a22', 0.27, 1.22, -0.62);
      part(g, 0.1, 0.65, 0.1, c, -0.1, 0.33, 0); part(g, 0.1, 0.65, 0.1, c, 0.1, 0.33, 0);
    },
  },
};

export class Mob {
  constructor(type, pos, baby = false) {
    const t = MOB_TYPES[type];
    this.type = type; this.def = t; this.hp = t.hp; this.parts = {};
    this.pos = pos.clone(); this.vel = new THREE.Vector3();
    this.scale = baby ? 0.5 : 1; this.growTimer = baby ? 120 : 0;
    this.hw = t.hw * this.scale; this.h = t.h * this.scale; this.onGround = false; this.inWater = false;
    this.yaw = Math.random() * Math.PI * 2; this.wander = 0; this.attackCd = 0; this.flash = 0; this.dead = false;
    this.flee = 0; this.love = 0; this.breedCd = 0; this.sheared = false; this.tamed = false; this.target = null;
    this.mesh = new THREE.Group(); t.build(this.mesh, this);
    this.mesh.traverse(o => { if (o.isMesh) o.userData.base = o.material; });
    this.mesh.scale.setScalar(this.scale);
    this.refresh();
  }
  refresh() {
    if (this.parts.wool) { this.parts.wool.visible = !this.sheared; }
    if (this.parts.collar) this.parts.collar.visible = this.tamed;
  }
  contains(p, pad = 0.1) {
    return Math.abs(p.x - this.pos.x) < this.hw + pad && Math.abs(p.z - this.pos.z) < this.hw + pad && p.y > this.pos.y - pad && p.y < this.pos.y + this.h + pad;
  }
  toJSON() { return { type: this.type, pos: this.pos.toArray(), hp: this.hp, tamed: this.tamed, sheared: this.sheared, baby: this.scale < 1 }; }
}

const arrowGeo = new THREE.BoxGeometry(0.03, 0.03, 0.5);
export class MobManager {
  constructor(game) { this.game = game; this.list = []; this.arrows = []; this.spawnTimer = 0; }
  spawn(type, pos, baby = false) { const m = new Mob(type, pos, baby); this.list.push(m); this.game.scene.add(m.mesh); return m; }
  remove(m) { this.game.scene.remove(m.mesh); const i = this.list.indexOf(m); if (i >= 0) this.list.splice(i, 1); }
  load(arr) { for (const d of arr || []) { const m = this.spawn(d.type, new THREE.Vector3().fromArray(d.pos), d.baby); Object.assign(m, { hp: d.hp, tamed: d.tamed, sheared: d.sheared }); m.refresh(); } }
  saveList() { return this.list.filter(m => m.tamed).map(m => m.toJSON()); }

  findAt(p, pad = 0.1) {
    const d = this.game.boss?.dragon;
    if (d && !d.dead && d.contains(p, pad)) return d;
    return this.list.find(m => m.contains(p, pad));
  }
  raycast(origin, dir, maxDist) {
    let best = null, bd = maxDist;
    const box = new THREE.Box3(), ray = new THREE.Ray(origin, dir), hit = new THREE.Vector3();
    for (const m of this.list) {
      box.min.set(m.pos.x - m.hw, m.pos.y, m.pos.z - m.hw); box.max.set(m.pos.x + m.hw, m.pos.y + m.h, m.pos.z + m.hw);
      if (ray.intersectBox(box, hit)) { const d = hit.distanceTo(origin); if (d < bd) { bd = d; best = m; } }
    }
    return best ? { mob: best, dist: bd } : null;
  }

  // knock: ノックバックの強さ（武器ごとに違う）。受けたあと0.5秒は無敵
  hit(m, dmg, dir, attacker = 'player', knock = 5, at = null) {
    if (m.isBoss) return m.takeHit(dmg, dir, at);
    if (m.dead || m.invuln > 0) return false;
    m.invuln = 0.5;
    m.hp -= dmg; m.flash = 0.25;
    if (m.def.static) { // かかし：ダメージを表示するだけ
      m.hp = m.def.hp; this.game.toast(`かかしに ${Math.round(dmg * 10) / 10} ダメージ`); sfx.mobHit(); return true;
    }
    const len = Math.hypot(dir.x, dir.z) || 1;
    const kb = knock / Math.sqrt(m.scale < 1 ? 0.5 : (m.def.h > 1.3 ? 1.2 : 1));
    m.vel.x = dir.x / len * kb; m.vel.z = dir.z / len * kb; m.vel.y = knock > 0 ? 3 + knock * 0.3 : 0;
    m.knockT = 0.3;
    sfx.mobHit();
    if (m.def.animal && !m.tamed) m.flee = 4;
    if (m.type === 'dog' && !m.tamed && attacker === 'player') m.angry = 15; // 野良犬は反撃
    if (m.hp <= 0) {
      m.dead = true;
      if (attacker === 'player' || attacker === 'dog') this.game.addXp(m.scale < 1 ? 0 : m.def.xp, m.pos.clone().add(new THREE.Vector3(0, 1, 0)));
      for (const [id, n] of m.def.drops(m)) this.game.drops.spawn(id, n, m.pos.clone().add(new THREE.Vector3(0, 0.5, 0)));
      this.game.particles.burst(m.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), '#dddddd', 12);
      this.remove(m);
    }
    return true;
  }

  // 手に持った物をモブに使う（エサ・骨・ハサミ）。使ったら true
  use(m, stack, side) {
    const g = this.game, id = stack?.id;
    if (!id) return false;
    if (m.type === 'sheep' && id === 'shears' && !m.sheared && m.scale === 1) {
      m.sheared = true; m.refresh(); g.drops.spawn('wool', 1 + rnd(2), m.pos.clone().add(new THREE.Vector3(0, 1, 0)));
      g.wearTool(side); sfx.hit(); return true;
    }
    if (m.type === 'dog' && !m.tamed && id === 'bone') {
      g.inv.consumeHand(side);
      if (Math.random() < 0.4) { m.tamed = true; m.angry = 0; m.refresh(); g.particles.burst(m.pos.clone().add(new THREE.Vector3(0, 1, 0)), '#ff6080', 10); sfx.craft(); g.toast('犬がなかまになった！'); }
      else g.particles.burst(m.pos.clone().add(new THREE.Vector3(0, 1, 0)), '#888888', 5);
      return true;
    }
    if (FOOD_BREED[m.type] === id && m.scale === 1 && m.breedCd <= 0 && (m.type !== 'dog' || m.tamed)) {
      g.inv.consumeHand(side); m.love = 15; m.hp = m.def.hp;
      g.particles.burst(m.pos.clone().add(new THREE.Vector3(0, 1, 0)), '#ff6080', 6); sfx.eat(); return true;
    }
    return false;
  }

  shootArrow(from, target, shooter = null) {
    const dir = target.clone().sub(from);
    const d = dir.length(); dir.normalize();
    const vel = dir.multiplyScalar(18); vel.y += d * 0.6; // 放物線ぶん上向きに
    const mesh = new THREE.Mesh(arrowGeo, mat('#9a7a50'));
    mesh.position.copy(from); this.game.scene.add(mesh);
    this.arrows.push({ mesh, pos: from.clone(), vel, life: 4, shooter });
  }

  update(dt) {
    const g = this.game, P = g.playerHeadPos(), feet = g.playerBodyPos();
    const night = g.isNight();
    // 出現
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && !g.inArena) {
      this.spawnTimer = 2.5;
      const count = t => this.list.filter(m => m.type === t && !m.tamed).length;
      let type;
      if (night) type = Math.random() < 0.55 ? (count('zombie') < 5 ? 'zombie' : null) : (count('skeleton') < 4 ? 'skeleton' : null);
      else {
        const pick = ['pig', 'cow', 'sheep', 'sheep', 'cow', 'pig', 'dog'][Math.floor(Math.random() * 7)];
        type = count(pick) < (pick === 'dog' ? 2 : 4) ? pick : null;
      }
      if (type) {
        const a = Math.random() * Math.PI * 2, r = 18 + Math.random() * 14;
        const x = Math.floor(P.x + Math.cos(a) * r), z = Math.floor(P.z + Math.sin(a) * r);
        const s = g.world.surfaceY(x, z);
        if (s.id === B.GRASS || (s.id === B.SNOW_GRASS && type !== 'pig') || (!type.match(/pig|cow|sheep|dog/) && s.id !== B.WATER && s.y > 0)) {
          const herd = type.match(/pig|cow|sheep/) ? 2 : 1;
          for (let i = 0; i < herd; i++) this.spawn(type, new THREE.Vector3(x + 0.5 + i * 0.8, s.y + 1.2, z + 0.5));
        }
      }
    }
    for (const m of [...this.list]) {
      if (m.dead) continue;
      const dx = feet.x - m.pos.x, dz = feet.z - m.pos.z, dist = Math.hypot(dx, dz) || 0.001;
      if (dist > 80 && !m.tamed && !m.def.static) { this.remove(m); continue; }
      if (m.def.static) { moveBody(g.world, m, dt); m.vel.x = m.vel.z = 0; m.mesh.position.copy(m.pos); m.flash -= dt; m.mesh.rotation.z = m.flash > 0 ? Math.sin(m.flash * 40) * 0.1 : 0; continue; }
      let mx = 0, mz = 0, speed = m.def.speed;
      m.attackCd -= dt; m.invuln = (m.invuln || 0) - dt; m.knockT = (m.knockT || 0) - dt; m.flee -= dt; m.love -= dt; m.breedCd -= dt; m.angry = (m.angry || 0) - dt;
      const chase = (tx, tz, d) => { m.yaw = Math.atan2(-(tx - m.pos.x), -(tz - m.pos.z)); mx = (tx - m.pos.x) / d; mz = (tz - m.pos.z) / d; };

      if (m.def.hostile && !g.dead && dist < 24) {
        if (m.def.ranged) {
          // スケルトン：距離をとって矢を撃つ
          m.yaw = Math.atan2(-dx, -dz);
          if (dist > 12) chase(feet.x, feet.z, dist);
          else if (dist < 6) { mx = -dx / dist; mz = -dz / dist; }
          if (dist < 16 && m.attackCd <= 0) {
            m.attackCd = 2.2;
            this.shootArrow(m.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), P.clone().add(new THREE.Vector3(0, -0.3, 0)), m);
          }
        } else {
          chase(feet.x, feet.z, dist);
          if (dist < 1.1 && Math.abs(P.y - (m.pos.y + 1.5)) < 1.8 && m.attackCd <= 0) { m.attackCd = 1; g.damagePlayer(m.def.damage, m.pos); }
        }
      } else if (m.type === 'dog' && m.tamed) {
        // なかまの犬：敵を攻撃、プレイヤーについてくる
        if (!m.target || m.target.dead || m.target.pos.distanceTo(m.pos) > 16) m.target = this.list.find(o => o.def.hostile && o.pos.distanceTo(m.pos) < 10) || null;
        if (m.target) {
          const td = Math.hypot(m.target.pos.x - m.pos.x, m.target.pos.z - m.pos.z) || 0.001;
          chase(m.target.pos.x, m.target.pos.z, td); speed *= 1.3;
          if (td < 1.2 && m.attackCd <= 0) { m.attackCd = 0.8; this.hit(m.target, 4, { x: (m.target.pos.x - m.pos.x) / td, z: (m.target.pos.z - m.pos.z) / td }, 'dog', 4); }
        } else if (dist > 24) { m.pos.set(feet.x + 1, feet.y + 0.5, feet.z + 1); m.vel.set(0, 0, 0); }
        else if (dist > 3) chase(feet.x, feet.z, dist);
      } else if (m.type === 'dog' && m.angry > 0 && !g.dead) {
        chase(feet.x, feet.z, dist);
        if (dist < 1.1 && m.attackCd <= 0) { m.attackCd = 1; g.damagePlayer(2, m.pos); }
      } else if (m.flee > 0) {
        mx = -dx / dist; mz = -dz / dist; m.yaw = Math.atan2(-mx, -mz); speed *= 1.8;
      } else if (m.love > 0) {
        const mate = this.list.find(o => o !== m && o.type === m.type && o.love > 0 && o.scale === 1);
        if (mate) {
          const md = m.pos.distanceTo(mate.pos);
          if (md < 1.5) {
            m.love = mate.love = 0; m.breedCd = mate.breedCd = 60;
            this.spawn(m.type, m.pos.clone().lerp(mate.pos, 0.5).add(new THREE.Vector3(0, 0.3, 0)), true).tamed = m.tamed && mate.tamed;
            g.particles.burst(m.pos.clone().add(new THREE.Vector3(0, 1, 0)), '#ff6080', 12); g.addXp(2);
          } else chase(mate.pos.x, mate.pos.z, md);
        }
      } else if (m.def.animal && dist < 8 && FOOD_BREED[m.type] && [g.inv.hands.left, g.inv.hands.right].some(s => s?.id === FOOD_BREED[m.type])) {
        if (dist > 2) chase(feet.x, feet.z, dist); // エサを持っているとついてくる
      } else {
        m.wander -= dt;
        if (m.wander <= 0) { m.wander = 2 + Math.random() * 4; m.walking = Math.random() < 0.55; m.yaw += (Math.random() - 0.5) * 3; }
        if (m.walking) { mx = -Math.sin(m.yaw); mz = -Math.cos(m.yaw); }
        // ひつじは草を食べて毛が戻る
        if (m.sheared && Math.random() < dt * 0.02 && g.world.getBlock(Math.floor(m.pos.x), Math.floor(m.pos.y - 0.5), Math.floor(m.pos.z)) === B.GRASS) {
          m.sheared = false; m.refresh(); g.world.setBlock(Math.floor(m.pos.x), Math.floor(m.pos.y - 0.5), Math.floor(m.pos.z), B.DIRT);
        }
      }
      if (m.def.burns && !night && m.pos.y > 20) {
        m.burn = (m.burn || 0) + dt;
        if (m.burn > 1) { m.burn = 0; this.hit(m, 2, { x: 0, z: 0 }, 'sun', 0); if (m.dead) continue; }
      }
      if (m.growTimer > 0 && (m.growTimer -= dt) <= 0) { m.scale = 1; m.hw = m.def.hw; m.h = m.def.h; m.mesh.scale.setScalar(1); }

      const sp = speed * (m.flash > 0 ? 0.3 : 1);
      const k = m.knockT > 0 ? 0 : (m.onGround ? 10 : 2);
      m.vel.x += (mx * sp - m.vel.x) * Math.min(1, k * dt);
      m.vel.z += (mz * sp - m.vel.z) * Math.min(1, k * dt);
      const { hitWall } = moveBody(g.world, m, dt);
      if (hitWall && m.onGround) m.vel.y = 8;
      if (m.inWater) m.vel.y = Math.max(m.vel.y, 1.5);
      if (m.pos.y < -10) { this.remove(m); continue; }
      m.flash -= dt;
      m.mesh.position.copy(m.pos);
      m.mesh.rotation.y = m.yaw;
      const red = m.flash > 0;
      m.mesh.traverse(o => { if (o.isMesh) o.material = red ? mat('#ff4040') : o.userData.base; });
    }
    // 矢
    for (const a of [...this.arrows]) {
      a.life -= dt;
      if (a.stuck) { if (a.life <= 0) { g.scene.remove(a.mesh); this.arrows.splice(this.arrows.indexOf(a), 1); } continue; }
      a.vel.y -= 9.8 * dt * (a.owner === 'player' ? 0.15 : 0.6);
      a.pos.addScaledVector(a.vel, dt);
      a.mesh.position.copy(a.pos);
      a.mesh.lookAt(a.pos.clone().add(a.vel));
      // 盾で受け止める
      const sh = a.owner !== 'player' && g.shieldBlockPoint();
      if (sh && sh.distanceTo(a.pos) < 0.5) {
        g.particles.burst(a.pos.clone(), '#dddddd', 6); sfx.hit(); g.wearShield();
        g.scene.remove(a.mesh); this.arrows.splice(this.arrows.indexOf(a), 1); continue;
      }
      // 打ち払った矢は敵に当たる
      if (a.owner === 'player') {
        const m = this.findAt(a.pos, 0.1);
        if (m && !m.tamed) {
          this.hit(m, 4, { x: a.vel.x, z: a.vel.z }, 'player', 4, a.pos.clone());
          g.scene.remove(a.mesh); this.arrows.splice(this.arrows.indexOf(a), 1); continue;
        }
      }
      const hitPlayer = a.owner !== 'player' && !g.dead && Math.hypot(a.pos.x - P.x, a.pos.z - P.z) < 0.45 && a.pos.y < P.y + 0.2 && a.pos.y > feet.y;
      if (hitPlayer) g.damagePlayer(3, a.pos.clone().sub(a.vel));
      if (hitPlayer || a.life <= 0 || g.world.isSolid(a.pos.x, a.pos.y, a.pos.z)) {
        if (!hitPlayer && a.life > 0) { a.life = Math.min(a.life, 1.5); a.stuck = true; continue; }
        g.scene.remove(a.mesh); this.arrows.splice(this.arrows.indexOf(a), 1);
      }
    }
  }
}
