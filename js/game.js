// ゲーム本体：状態・アクション（採掘/攻撃/使う/設置/食べる）・ループ
import * as THREE from 'three';
import { B, BLOCKS, ITEMS, CROP_STAGES, RIPE, isFarmland, nextStage, TIER_RATE, TIER_LABEL, toolOf, blockDrops, makeStack } from './registry.js';
import { createAtlas, createIcons } from './textures.js';
import { initModels } from './models.js';
import { World, CS, SEA } from './world.js';
import { Inventory } from './inventory.js';
import { InventoryUI } from './ui.js';
import { MobManager } from './mobs.js';
import { Drops, Particles } from './effects.js';
import { Hand } from './hands.js';
import { Fishing } from './fishing.js';
import { Cracks } from './cracks.js';
import { SpeedFX } from './speedfx.js';
import { xpForLevel } from './hud.js';
import { BossManager, ARENA } from './dragon.js';
import { SkillSystem } from './skills.js';
import { moveBody } from './physics.js';
import { sfx, setMusic } from './sound.js';

const SAVE_KEY = 'battlecraft-save-v1';
const DAY_LEN = 720; // 1日 = 12分
const ORE_XP = { coal_ore: 1, iron_ore: 2, diamond_ore: 6, obsidian: 3 };
export const SWING_DISP = 0.2; // 0.15秒で先端が20cm以上動いたら「振った」
export const WALK_SPEED = 4.3, DASH_SPEED = 7.5, DASH_DELAY = 1.0;
export const SWING_MIN = 1.6; // これより速く振ると攻撃になる(m/秒)

export class Game {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 300);
    // rig(位置・左右向き) → pitch(上下視点) → offset → カメラ/コントローラー
    this.rig = new THREE.Group();
    this.pitch = new THREE.Group(); this.pitch.position.y = 1.6;
    this.offset = new THREE.Group(); this.offset.position.y = -1.6;
    this.rig.add(this.pitch); this.pitch.add(this.offset); this.offset.add(this.camera);
    this.scene.add(this.rig);

    const atlas = createAtlas();
    this.atlas = atlas; initModels(atlas.texture);
    this.icons = createIcons(atlas.canvas);

    this.hemi = new THREE.HemisphereLight('#ffffff', '#556070', 1.2);
    this.sun = new THREE.DirectionalLight('#fff6e0', 1.2);
    this.sun.position.set(30, 80, 20);
    this.scene.add(this.hemi, this.sun);
    this.scene.fog = new THREE.Fog('#9fd4ff', 30, 60);
    this.makeClouds();

    this.hands = { left: new Hand('left'), right: new Hand('right') };
    this.mobs = new MobManager(this);
    this.boss = new BossManager(this);
    this.skills = new SkillSystem(this);
    this.scene.add(this.skills.ui.mesh);
    this.drops = new Drops(this);
    this.particles = new Particles(this.scene);
    this.fishing = new Fishing(this);
    this.ui = new InventoryUI(this);
    this.blockDamage = new Map();
    this.cracks = new Cracks(this.scene);
    this.speedFx = new SpeedFX(this.camera);
    this.moveTime = 0; this.dashing = false;
    this.highlight = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)), new THREE.LineBasicMaterial({ color: '#000000', transparent: true, opacity: 0.6 }));
    this.highlight.visible = false; this.scene.add(this.highlight);
    this.toasts = [];
    this.vr = false;
    this.player = { pos: this.rig.position, vel: new THREE.Vector3(), hw: 0.3, h: 1.7, onGround: false, inWater: false, autoStep: false };
    this.worldScale = 1;
  }

  // ---- 開始・セーブ ----
  start(fresh) {
    let save = null;
    if (!fresh) try { save = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { save = null; }
    this.seed = save?.seed ?? Math.floor(Math.random() * 1e9);
    if (this.world) { this.scene.remove(this.world.group); }
    for (const m of [...this.mobs.list]) this.mobs.remove(m);
    this.world = new World(this.scene, this.seed, this.atlas.texture, save?.mods || {});
    this.inv = new Inventory(save?.inv);
    this.hp = save?.hp ?? 20; this.hunger = save?.hunger ?? 20; this.time = save?.time ?? 0.02;
    this.xp = save?.xp ?? 0; this.level = save?.level ?? 0;
    this.dragonDefeated = save?.dragonDefeated ?? false; this.inArena = false; this.returnPoint = save?.returnPoint || null;
    this.boss.clear();
    this.skills.load(save?.skills);
    this.dead = false; this.hungerTimer = 0; this.regenTimer = 0; this.cropTimer = 0; this.saveTimer = 0;
    // スポーン地点：陸地を探す
    // スポーン地点：陸地をうずまき状にさがす（海だらけの世界でも必ず見つける）
    this.spawnPoint = save?.spawn || null;
    for (let r = 0; r < 2000 && !this.spawnPoint; r += 4) {
      for (let a = 0; a < 8; a++) {
        const x = Math.round(Math.cos(a * Math.PI / 4 + r * 0.01) * r), z = Math.round(Math.sin(a * Math.PI / 4 + r * 0.01) * r);
        if (this.world.heightAt(x, z) > SEA + 1) { this.spawnPoint = [x + 0.5, this.world.heightAt(x, z) + 1, z + 0.5]; break; }
        if (r === 0) break;
      }
    }
    if (!this.spawnPoint) this.spawnPoint = [0.5, SEA + 2, 0.5];
    const p = save?.pos || this.spawnPoint;
    this.rig.position.set(p[0], p[1], p[2]);
    this.rig.rotation.y = save?.yaw ?? 0;
    // 周囲を先に生成
    const rad = 2;
    const cx = Math.floor(p[0] / CS), cz = Math.floor(p[2] / CS);
    for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) if (!this.world.getChunk(cx + dx, cz + dz)) this.world.generate(cx + dx, cz + dz);
    for (const ch of this.world.chunks.values()) this.world.buildMesh(ch);
    const surf = this.world.surfaceY(Math.floor(p[0]), Math.floor(p[2]));
    if (!save?.pos || this.world.isSolid(p[0], p[1] + 0.5, p[2])) this.rig.position.y = surf.y + 1;
    this.mobs.load(save?.pets);
    this.buildTraining();
    if (save?.inArena) this.boss.enterArena();
    this.player.vel.set(0, 0, 0);
  }
  save() {
    if (!this.world) return;
    const data = {
      seed: this.seed, mods: this.world.mods, inv: this.inv.toJSON(), hp: this.hp, hunger: this.hunger, time: this.time, xp: this.xp, level: this.level, dragonDefeated: this.dragonDefeated, skills: this.skills.toJSON(), inArena: this.inArena, returnPoint: this.returnPoint,
      pos: this.rig.position.toArray(), yaw: this.rig.rotation.y, spawn: this.spawnPoint, pets: this.mobs.saveList(),
    };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { console.warn('save failed', e); }
  }
  static hasSave() { return !!localStorage.getItem(SAVE_KEY); }

  // ---- 位置 ----
  playerHeadPos(out = new THREE.Vector3()) { return this.camera.getWorldPosition(out); }
  playerBodyPos() { return this.rig.position; }
  handPositions() { return this.vr ? [this.hands.left.worldPos(), this.hands.right.worldPos()] : []; }
  headYaw() {
    const d = new THREE.Vector3(); this.camera.getWorldDirection(d);
    return Math.atan2(-d.x, -d.z);
  }
  isNight() { return Math.sin(this.time * Math.PI * 2) < -0.08; }

  // ---- 体力 ----
  // 敵の攻撃など。受けたあと0.5秒は無敵、攻撃してきた方向から押し戻される
  damagePlayer(n, fromPos, knock = 6) {
    if (this.dead || this.invuln > 0) return;
    this.invuln = 0.5;
    const shieldSide = ['left', 'right'].find(s => this.inv.hands[s]?.id === 'shield');
    if (shieldSide && fromPos) {
      const head = this.playerHeadPos(), dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
      const to = fromPos.clone().sub(head); to.y = 0; to.normalize(); dir.y = 0; dir.normalize();
      if (dir.dot(to) > 0.3) { n = Math.ceil(n * 0.25); this.wearTool(shieldSide); sfx.hit(); }
    }
    this.hp -= n; sfx.hurt();
    this.hurtFlash = 0.4;
    this.haptic('left', 0.6, 120); this.haptic('right', 0.6, 120);
    if (fromPos) {
      const k = this.rig.position.clone().sub(fromPos); k.y = 0; k.normalize();
      // VRでは視点が強く振られると酔うので、ノックバックは弱く・浮かせない
      const kk = this.vr ? 0.35 : 1;
      this.player.vel.x = k.x * knock * kk; this.player.vel.z = k.z * knock * kk; if (!this.vr) this.player.vel.y = 4.5;
      this.knockT = 0.35;
    }
    if (this.hp <= 0) this.die();
  }
  die() {
    this.hp = 0; this.dead = true; this.deadTimer = 3;
    this.closePanels();
    this.toast('やられてしまった… 3秒後にリスポーン');
  }
  respawn() {
    this.dead = false; this.hp = 20; this.hunger = 20;
    if (this.inArena) {
      this.boss.clear(); this.inArena = false;
      // 竜の瞳を集め直さなくていいよう、負けたら鍵は手元にもどる
      if (!this.dragonDefeated) { this.inv.add('dragon_key', 1); this.toast('竜の浮島から追い出された…（竜の鍵はもどってきた）'); }
      else this.toast('竜の浮島から追い出された…');
    }
    const s = this.spawnPoint;
    this.rig.position.set(s[0], s[1] + 1, s[2]); this.player.vel.set(0, 0, 0);
  }
  // 経験値（モブ討伐・鉱石・釣り・繁殖）
  addXp(n, at) {
    if (!n) return;
    this.xp += n;
    let up = false;
    while (this.xp >= xpForLevel(this.level)) { this.xp -= xpForLevel(this.level); this.level++; up = true; }
    if (at) this.particles.burst(at, '#2ee0c0', 5);
    if (up) { sfx.craft(); this.toast(`レベル ${this.level} になった！`); } else sfx.pickup();
  }
  // 修練場：スポーン地点の近くに石碑とかかし
  buildTraining() {
    const w = this.world, sx = Math.floor(this.spawnPoint[0]) + 7, sz = Math.floor(this.spawnPoint[2]);
    let y0 = w.surfaceY(sx, sz).y;
    let found = null;
    for (let dy = -6; dy <= 6 && !found; dy++) if (w.getBlock(sx, y0 + dy, sz) === B.TRAINING) found = y0 + dy - 1;
    if (found == null) {
      y0 = Math.max(y0, SEA + 1);
      for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
        const edge = Math.abs(dx) === 5 || Math.abs(dz) === 5;
        for (let y = y0 - 3; y < y0; y++) w.setBlock(sx + dx, y, sz + dz, B.COBBLE);
        w.setBlock(sx + dx, y0, sz + dz, edge ? B.PLANKS : B.COBBLE);
        for (let y = y0 + 1; y <= y0 + 5; y++) w.setBlock(sx + dx, y, sz + dz, B.AIR);
      }
      w.setBlock(sx, y0 + 1, sz, B.TRAINING);
      found = y0;
    }
    this.trainingPos = [sx, found + 1, sz];
    for (const m of this.mobs.list.filter(m => m.type === 'dummy')) this.mobs.remove(m);
    for (const [dx, dz] of [[-3, -3], [3, -3], [0, 3]]) this.mobs.spawn('dummy', new THREE.Vector3(sx + dx + 0.5, found + 1, sz + dz + 0.5));
  }
  waterNear(x, y, z) {
    for (let dy = 0; dy <= 1; dy++) for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++)
      if (BLOCKS[this.world.getBlock(x + dx, y + dy, z + dz)].liquid) return true;
    return false;
  }
  popCrop(x, y, z) {
    const b = BLOCKS[this.world.getBlock(x, y, z)];
    this.world.setBlock(x, y, z, B.AIR);
    for (const [did, n] of blockDrops(b, toolOf(null))) this.drops.spawn(did, n, new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5));
  }
  // ジャンプや落下で畑に着地すると踏み荒らす
  trample() {
    const p = this.rig.position, x = Math.floor(p.x), y = Math.floor(p.y - 0.1), z = Math.floor(p.z);
    if (!isFarmland(this.world.getBlock(x, y, z))) return;
    if (CROP_STAGES.includes(this.world.getBlock(x, y + 1, z))) this.popCrop(x, y + 1, z);
    this.world.setBlock(x, y, z, B.DIRT); this.toast('畑を踏み荒らしてしまった');
  }
  shieldSide() { return ['left', 'right'].find(s => this.inv.hands[s]?.id === 'shield'); }
  // 盾で火の玉を受け止める位置（VR：盾の場所、PC：顔の前）
  shieldBlockPoint() {
    const s = this.shieldSide(); if (!s) return null;
    if (this.vr) return this.hands[s].holder.getWorldPosition(new THREE.Vector3());
    const d = new THREE.Vector3(); this.camera.getWorldDirection(d);
    return this.playerHeadPos().add(d.multiplyScalar(0.6));
  }
  wearShield() { const s = this.shieldSide(); if (s) this.wearTool(s); }
  onBossDefeated(d) {
    this.dragonDefeated = true;
    this.addXp(100, d.pos.clone());
    this.toast('バトルドラゴンをたおした！');
    setTimeout(() => {
      const c = new THREE.Vector3(ARENA.x + 0.5, ARENA.y + 2, ARENA.z + 0.5);
      this.drops.spawn('dragon_scale', 8, c); this.drops.spawn('diamond', 5, c);
      this.toast('8秒後にもとの世界へもどります');
      setTimeout(() => { if (this.inArena) this.boss.leaveArena(); }, 8000);
    }, 4000);
    this.save();
  }
  eat(side) {
    const st = this.inv.hands[side], it = st && ITEMS[st.id];
    if (!it?.food || (this.hunger >= 20 && this.hp >= 20)) return false;
    this.hunger = Math.min(20, this.hunger + it.food);
    this.hp = Math.min(20, this.hp + Math.ceil(it.food / 2));
    this.inv.consumeHand(side); sfx.eat();
    this.particles.burst(this.playerHeadPos().add(new THREE.Vector3(0, -0.2, 0)), it.color || '#c84', 6);
    return true;
  }

  // ---- 道具 ----
  wearTool(side) {
    const st = this.inv.hands[side];
    if (!st || st.dur == null) return;
    if (--st.dur <= 0) { this.inv.hands[side] = null; sfx.break(); this.toast(`${ITEMS[st.id].name}がこわれた`); }
  }
  haptic(side, v, ms) {
    const src = this.inputSources?.[side];
    src?.gamepad?.hapticActuators?.[0]?.pulse?.(v, ms);
  }
  dropStack(stack) { this.drops.spawn(stack.id, stack.count, this.playerHeadPos(), stack); }

  // 腕を振ってブロックを叩く。factor=振りの強さ
  hitBlock(x, y, z, side, factor = 1) {
    const id = this.world.getBlock(x, y, z), b = BLOCKS[id];
    if (!id || b.liquid || b.hardness === Infinity) return false;
    const stack = this.inv.hands[side], tool = toolOf(stack);
    const center0 = new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5);
    // ランク制限：足りない道具では壊せない
    if (b.minTier > 0 && !(tool.type === b.tool && tool.tier >= b.minTier)) {
      this.particles.burst(center0, '#888888', 2); sfx.hit(); this.haptic(side, 0.2, 30);
      if ((this.tierWarnT || 0) <= 0) { this.tierWarnT = 2; this.toast(`${TIER_LABEL[b.minTier]}以上のツルハシが必要`); }
      return true;
    }
    // 1回の削り量：適切な道具なら2〜3回、不適切(素手含む)なら2倍の回数
    const proper = tool.type === b.tool || (b.soft && tool.type === 'hand');
    let rate = TIER_RATE[Math.max(1, tool.tier || 1)];
    if (!proper) rate /= 2;
    if (factor >= 1.3) rate *= 1.25; // 強く振るとおまけ
    const power = rate / b.tough;
    const k = `${x},${y},${z}`;
    const st = this.blockDamage.get(k) || { dmg: 0, t: 0, hardness: 1 };
    st.dmg += power; st.t = 3;
    const center = new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5);
    this.particles.burst(center, b.color, 4);
    this.haptic(side, 0.5, 40);
    if (st.dmg >= 1 - 1e-6) {
      this.blockDamage.delete(k);
      this.world.setBlock(x, y, z, B.AIR);
      const drops = blockDrops(b, tool);
      for (const [did, n] of drops) this.drops.spawn(did, n, center);
      if (drops.length) this.addXp(ORE_XP[b.key] || 0, center);
      this.particles.burst(center, b.color, 12);
      // 上の作物・草も落ちる
      const above = BLOCKS[this.world.getBlock(x, y + 1, z)];
      if (above.cross) { this.world.setBlock(x, y + 1, z, B.AIR); for (const [did, n] of blockDrops(above, tool)) this.drops.spawn(did, n, center.clone().setY(y + 1.5)); }
      if (b.tough > 0.5 && tool.type !== 'hand') this.wearTool(side);
      sfx.break(); this.haptic(side, 1, 80);
    } else {
      this.blockDamage.set(k, st);
      if (b.tool === 'pickaxe' && tool.type === 'pickaxe') sfx.clink(); else if (b.tool === 'axe' && !b.soft) sfx.chop(); else if (b.soft) sfx.thud(); else sfx.hit();
    }
    return true;
  }
  // 振った道具が対象に触れたらダメージ（VR・PC共通）
  // 前フレームから今フレームまでの軌跡を細かく調べ、速く振ってもすり抜けない
  checkSwing(side, dt) {
    const hand = this.hands[side];
    for (const [k, t] of hand.hitCd) if ((t - dt) <= 0) hand.hitCd.delete(k); else hand.hitCd.set(k, t - dt);
    const thr = this.settings?.swingMin ?? SWING_MIN;
    // 素振りの効果音（振り始めに1回）
    const sw = hand.swingSnd || (hand.swingSnd = { on: false, cd: 0 }); sw.cd -= dt;
    const big = hand.swingDisp > SWING_DISP; // ちゃんと腕を振ったか（小刻み・触れただけはダメ）
    if (!this.dead && !this.panel && big && hand.speed > thr * 1.15 && !sw.on && sw.cd <= 0) {
      sw.on = true; sw.cd = 0.28; sfx.swing(toolOf(this.inv.hands[side]).type, hand.speed);
    } else if (hand.speed < thr * 0.7) sw.on = false;
    if (this.dead || this.panel || hand.speed < thr || !big) return false;
    const factor = THREE.MathUtils.clamp(hand.speed / 3.5, 0.6, 1.6);
    const dir = hand.vel.clone().normalize();
    const pt = new THREE.Vector3();
    const steps = Math.min(8, Math.max(2, Math.ceil(hand.speed * dt / 0.1)));
    for (let s = 1; s <= steps; s++) {
      for (let i = 0; i < hand.cur.length; i++) {
        pt.lerpVectors(hand.prev[i], hand.cur[i], s / steps);
        // 矢を打ち払う（はじいた矢は敵にも当たる）
        const ar = this.mobs.arrows.find(a => !a.stuck && a.owner !== 'player' && a.pos.distanceTo(pt) < 0.5);
        if (ar) {
          ar.owner = 'player'; ar.life = 3;
          // 撃ってきたスケルトンへ打ち返す（いなければ振った方向へ）
          const sh = ar.shooter && !ar.shooter.dead ? ar.shooter : null;
          if (sh) ar.vel.copy(sh.pos.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(ar.pos).normalize().multiplyScalar(18));
          else { ar.vel.copy(dir).multiplyScalar(14); ar.vel.y += 2; }
          this.particles.burst(ar.pos.clone(), '#ffffa0', 8); sfx.hit(); this.haptic(side, 0.9, 60);
          return true;
        }
        // 火の玉を打ち返す
        const fb = this.boss.fireballs.find(f => f.owner === 'dragon' && f.pos.distanceTo(pt) < 0.5);
        if (fb) {
          const d = this.boss.dragon;
          fb.reflect(d && !d.dead ? d.pos.clone() : fb.pos.clone().add(dir.clone().multiplyScalar(10)));
          this.haptic(side, 1, 80); this.wearTool(side); return true;
        }
        const m = this.mobs.findAt(pt, 0.12);
        if (m) {
          if (hand.hitCd.has(m) || m.invuln > 0) continue;
          hand.hitCd.set(m, 0.5); this.hitMob(m, side, factor, dir, pt.clone()); return true;
        }
        const x = Math.floor(pt.x), y = Math.floor(pt.y), z = Math.floor(pt.z), k = `${x},${y},${z}`;
        const id = this.world.getBlock(x, y, z);
        if (!id || BLOCKS[id].liquid || hand.hitCd.has(k)) continue;
        if (this.hitBlock(x, y, z, side, factor)) { hand.hitCd.set(k, 0.25); return true; }
      }
    }
    return false;
  }
  hitMob(m, side, factor, dir, at = null) {
    const tool = toolOf(this.inv.hands[side]);
    if (!this.mobs.hit(m, tool.attack * factor, dir, 'player', (tool.knock ?? 4) * Math.min(1.3, factor), at)) return false;
    if (tool.type !== 'hand') this.wearTool(side);
    if (tool.type === 'sword' || tool.type === 'axe') sfx.slash();
    this.haptic(side, 0.9, 60);
    return true;
  }

  // 「使う」：エサやり・ハサミ・クワ・種まき・設置・食べる・釣り
  useAction(side, origin, dir, opts = {}) {
    if (this.dead) return;
    const stack = this.inv.hands[side], it = stack && ITEMS[stack.id];
    const reach = this.vr ? 3 * this.worldScale : 5;
    if (it?.use === 'bucket' || it?.use === 'water') {
      // バケツ：水をくむ／水を置く（畑の水やり用）
      const o = origin, dd = dir, reach2 = this.vr ? 3 * this.worldScale : 5;
      for (let t = 0.3; t < reach2; t += 0.2) {
        const px = Math.floor(o.x + dd.x * t), py = Math.floor(o.y + dd.y * t), pz = Math.floor(o.z + dd.z * t);
        const id = this.world.getBlock(px, py, pz);
        if (it.use === 'bucket' && BLOCKS[id].liquid) {
          this.world.setBlock(px, py, pz, B.AIR); this.inv.consumeHand(side);
          if (!this.inv.hands[side]) this.inv.hands[side] = makeStack('water_bucket', 1); else this.inv.add('water_bucket', 1);
          sfx.place(); return;
        }
        if (it.use === 'water' && (BLOCKS[id].solid)) {
          const back = [Math.floor(o.x + dd.x * (t - 0.2)), Math.floor(o.y + dd.y * (t - 0.2)), Math.floor(o.z + dd.z * (t - 0.2))];
          const cur = BLOCKS[this.world.getBlock(...back)];
          if (cur.id === B.AIR || cur.cross) { this.world.setBlock(...back, B.WATER); this.inv.hands[side] = makeStack('bucket', 1); sfx.place(); }
          return;
        }
      }
      return;
    }
    if (it?.use === 'arena') {
      if (this.inArena) { this.toast('もう竜の浮島にいる'); return; }
      this.inv.consumeHand(side); this.boss.enterArena(); return;
    }
    if (it?.tool?.type === 'rod') { this.fishing.use(side, opts.tipPos || origin, dir); this.wearTool(side); return; }
    // VRは口元に近づけたら食べる
    if (it?.food && opts.nearMouth && this.eat(side)) return;
    const mhit = (opts.handPos && this.mobs.findAt(opts.handPos, 0.35 * this.worldScale)) || this.mobs.raycast(origin, dir, reach)?.mob;
    if (mhit && this.mobs.use(mhit, stack, side)) return;
    const hit = this.world.raycast(origin, dir, reach);
    if (hit) {
      const tb = BLOCKS[hit.id];
      const above = this.world.getBlock(hit.x, hit.y + 1, hit.z);
      const aboveFree = above === B.AIR || above === B.TALL_GRASS;
      // 骨粉：作物を一気に育てる／草の上に草花を生やす
      if (it?.fertilizer) {
        if (CROP_STAGES.includes(hit.id) && !RIPE.has(hit.id)) {
          let id = hit.id; for (let i = 0; i < 1 + Math.floor(Math.random() * 2); i++) id = nextStage(id) ?? id;
          this.world.setBlock(hit.x, hit.y, hit.z, id);
        } else if (hit.id === B.GRASS) {
          for (let i = 0; i < 8; i++) {
            const gx = hit.x + Math.floor(Math.random() * 5) - 2, gz = hit.z + Math.floor(Math.random() * 5) - 2;
            if (this.world.getBlock(gx, hit.y, gz) === B.GRASS && this.world.getBlock(gx, hit.y + 1, gz) === B.AIR)
              this.world.setBlock(gx, hit.y + 1, gz, [B.TALL_GRASS, B.TALL_GRASS, B.FLOWER_RED, B.FLOWER_YELLOW][Math.floor(Math.random() * 4)]);
          }
        } else return;
        this.inv.consumeHand(side); this.particles.burst(new THREE.Vector3(hit.x + 0.5, hit.y + 1, hit.z + 0.5), '#80ff80', 8); sfx.place(); return;
      }
      if (it?.tool?.type === 'hoe' && (hit.id === B.GRASS || hit.id === B.DIRT || hit.id === B.SNOW_GRASS) && aboveFree) {
        if (above === B.TALL_GRASS) this.world.setBlock(hit.x, hit.y + 1, hit.z, B.AIR);
        this.world.setBlock(hit.x, hit.y, hit.z, B.FARMLAND); this.wearTool(side); sfx.place(); return;
      }
      if (it?.plant && isFarmland(hit.id) && above === B.AIR) {
        this.world.setBlock(hit.x, hit.y + 1, hit.z, it.plant); this.inv.consumeHand(side); sfx.place(); return;
      }
      if (hit.id === B.TRAINING) { this.toggleSkills(true); return; }
      if ((hit.id === B.CRAFTING_TABLE || hit.id === B.FURNACE) && it?.kind !== 'block') { this.toggleInventory(true); return; }
      if (it?.kind === 'block') {
        let [px, py, pz] = tb.cross ? [hit.x, hit.y, hit.z] : [hit.x + hit.n[0], hit.y + hit.n[1], hit.z + hit.n[2]];
        const cur = BLOCKS[this.world.getBlock(px, py, pz)];
        if (cur.id !== B.AIR && !cur.liquid && !cur.cross) return;
        if (this.blockedByBody(px, py, pz)) return;
        this.world.setBlock(px, py, pz, it.block); this.inv.consumeHand(side); sfx.place(); this.haptic(side, 0.4, 30);
        return;
      }
    }
    if (it?.food) this.eat(side);
  }
  // バッグ画面で手に取ったブロックを、画面の外（世界）をさして直接置く
  placeFromCursor(origin, dir) {
    const st = this.ui.cursor, it = st && ITEMS[st.id];
    if (!it || it.kind !== 'block') return false;
    const hit = this.world.raycast(origin, dir, this.vr ? 4 * this.worldScale : 6);
    if (!hit) return false;
    const tb = BLOCKS[hit.id];
    const [px, py, pz] = tb.cross ? [hit.x, hit.y, hit.z] : [hit.x + hit.n[0], hit.y + hit.n[1], hit.z + hit.n[2]];
    const cur = BLOCKS[this.world.getBlock(px, py, pz)];
    if ((cur.id !== B.AIR && !cur.liquid && !cur.cross) || this.blockedByBody(px, py, pz)) return false;
    this.world.setBlock(px, py, pz, it.block); sfx.place();
    if (--st.count <= 0) this.ui.cursor = null;
    this.ui.draw(); return true;
  }
  blockedByBody(x, y, z) {
    const p = this.rig.position, c = this.vr ? this.playerHeadPos() : p;
    const inter = (bx, by, bz, hw, h) => x + 1 > bx - hw && x < bx + hw && z + 1 > bz - hw && z < bz + hw && y + 1 > by && y < by + h;
    if (inter(c.x, p.y, c.z, 0.3, this.player.h)) return true;
    return this.mobs.list.some(m => inter(m.pos.x, m.pos.y, m.pos.z, m.hw, m.h));
  }

  stations() {
    const p = this.playerBodyPos(), s = { table: false, furnace: false };
    for (let y = -2; y <= 3; y++) for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++) {
      const id = this.world.getBlock(Math.floor(p.x) + x, Math.floor(p.y) + y, Math.floor(p.z) + z);
      if (id === B.CRAFTING_TABLE) s.table = true;
      if (id === B.FURNACE) s.furnace = true;
    }
    return s;
  }
  get panel() { return this.ui.isOpen ? this.ui : this.skills?.ui.isOpen ? this.skills.ui : null; }
  closePanels() {
    if (this.ui.isOpen) this.ui.close();
    if (this.skills?.ui.isOpen) this.skills.ui.close();
    this.onInventory?.(false);
  }
  // パネルを目の前に置く（VRは体に、PCはカメラに付ける）
  placePanel(m) {
    const head = this.playerHeadPos(), yaw = this.headYaw();
    const dist = this.vr ? 0.75 : 0.8;
    if (this.vr) {
      this.rig.add(m);
      m.position.copy(this.rig.worldToLocal(new THREE.Vector3(head.x - Math.sin(yaw) * dist, head.y - 0.2, head.z - Math.cos(yaw) * dist)));
      m.lookAt(head.x, head.y - 0.2, head.z);
    } else {
      this.camera.add(m); m.position.set(0, 0, -dist); m.quaternion.identity();
    }
  }
  toggleInventory(open = !this.ui.isOpen) {
    if (this.dead) return;
    if (!open) { this.closePanels(); return; }
    this.closePanels();
    this.placePanel(this.ui.mesh);
    this.ui.open(this.stations());
    this.onInventory?.(true);
  }
  toggleSkills(open = !this.skills.ui.isOpen) {
    if (this.dead) return;
    this.closePanels();
    if (!open) return;
    this.placePanel(this.skills.ui.mesh);
    this.skills.ui.open();
    this.onInventory?.(true);
  }
  // 移動入力が1秒続いたらダッシュ。止まるまで続く。戻り値=移動速度
  moveSpeed(moving, dt) {
    if (moving && !this.dead && !this.panel) this.moveTime += dt; else this.moveTime = 0;
    this.dashing = this.moveTime >= DASH_DELAY && !(this.vr && !this.settings?.vrDash);
    return this.dashing ? DASH_SPEED : WALK_SPEED;
  }
  jump() { const P = this.player; if (P.onGround || P.vel.y === 0) P.vel.y = 8.2; else if (P.inWater) P.vel.y = 3; }
  // VRでの世界の大きさ：体(リグ)を s 倍にすると世界が 1/s に見える
  setWorldScale(s) {
    this.worldScale = s; this.rig.scale.setScalar(s);
    this.player.h = s > 1 ? 1.8 * s : 1.7;
  }
  toast(msg) { this.toasts.push({ msg, t: 3 }); this.onToast?.(msg); }

  // ---- 雲（独自の見た目のための装飾） ----
  makeClouds() {
    this.clouds = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, fog: false });
    for (let i = 0; i < 40; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(8 + Math.random() * 16, 2, 6 + Math.random() * 12), m);
      c.position.set((Math.random() - 0.5) * 300, 85 + Math.random() * 6, (Math.random() - 0.5) * 300);
      this.clouds.add(c);
    }
    this.scene.add(this.clouds);
  }

  // ---- 毎フレーム ----
  update(dt) {
    const p = this.rig.position;
    this.world.update(p.x, p.z, this.vr ? 3 : 4, 1, 2);
    if (this.dead) { if ((this.deadTimer -= dt) <= 0) this.respawn(); }
    // 物理（チャンクが読み込まれるまでは待つ）
    if (this.world.getChunk(Math.floor(p.x / CS), Math.floor(p.z / CS))?.mesh) {
      const { landedSpeed, canStep } = moveBody(this.world, this.player, dt);
      // オートジャンプ：1段の段差に歩いてぶつかったら自動でジャンプ（設定でOFFにできる）
      if (canStep && this.settings?.autoJump !== false && !this.dead && this.player.vel.y <= 0) this.jump();
      if (landedSpeed > 5) this.trample();
      if (landedSpeed > 12 && !this.player.inWater) {
        const fall = landedSpeed * landedSpeed / 52;
        const dmg = Math.floor(fall - 3);
        if (dmg > 0) this.damagePlayer(dmg);
      }
      // 浮島から落ちたら島の上にもどす（少しダメージ）
      if (this.inArena && p.y < ARENA.y - 14) {
        p.set(ARENA.x + 0.5, ARENA.y + 1, ARENA.z + 6.5); this.player.vel.set(0, 0, 0);
        this.toast('浮島から落ちた！'); this.invuln = 0; this.damagePlayer(4);
      }
      if (p.y < -20) { this.damagePlayer(100); }
    }
    for (const s of ['left', 'right']) this.hands[s].setItem(this.inv.hands[s]);

    // ブロックのダメージは時間で回復
    for (const [k, st] of this.blockDamage) {
      if ((st.t -= dt) <= 0 || this.world.getBlock(...k.split(',').map(Number)) === B.AIR) this.blockDamage.delete(k);
    }
    this.cracks.update(this.blockDamage);

    // 空腹・回復
    this.hungerTimer += dt * (this.player.vel.lengthSq() > 4 ? 1.5 : 1);
    if (this.hungerTimer > 40) { this.hungerTimer = 0; this.hunger = Math.max(0, this.hunger - 1); }
    this.regenTimer += dt;
    if (this.regenTimer > 4) {
      this.regenTimer = 0;
      if (this.hunger >= 16 && this.hp < 20 && !this.dead) this.hp = Math.min(20, this.hp + 1);
      if (this.hunger <= 0 && this.hp > 1) this.damagePlayer(1);
    }

    // 畑と作物（水の近くで湿る、乾いた畑は土に戻る、湿っていると早く育つ）
    this.cropTimer += dt;
    if (this.cropTimer > 5) {
      this.cropTimer = 0;
      const loaded = (x, z) => this.world.getChunk(Math.floor(x / CS), Math.floor(z / CS));
      for (const k of [...this.world.farms]) {
        const [x, y, z] = k.split(',').map(Number);
        if (!loaded(x, z)) continue;
        const id = this.world.getBlock(x, y, z);
        if (!isFarmland(id)) { this.world.farms.delete(k); continue; }
        const wet = this.waterNear(x, y, z);
        const above = this.world.getBlock(x, y + 1, z);
        if (wet && id !== B.FARMLAND_WET) this.world.setBlock(x, y, z, B.FARMLAND_WET);
        else if (!wet && id === B.FARMLAND_WET) this.world.setBlock(x, y, z, B.FARMLAND);
        else if (!wet && !CROP_STAGES.includes(above) && Math.random() < 0.15) this.world.setBlock(x, y, z, B.DIRT);
        if (BLOCKS[above].solid) this.world.setBlock(x, y, z, B.DIRT);
      }
      for (const k of [...this.world.crops]) {
        const [x, y, z] = k.split(',').map(Number);
        if (!loaded(x, z)) continue;
        const id = this.world.getBlock(x, y, z);
        if (!CROP_STAGES.includes(id) || RIPE.has(id)) { this.world.crops.delete(k); continue; }
        const below = this.world.getBlock(x, y - 1, z);
        if (!isFarmland(below)) { this.popCrop(x, y, z); continue; }
        if (Math.random() < (below === B.FARMLAND_WET ? 0.3 : 0.1)) this.world.setBlock(x, y, z, nextStage(id));
      }
    }

    // 昼夜
    this.time = (this.time + dt / DAY_LEN) % 1;
    // BGM：ボス戦 > 夜 > 昼
    setMusic(this.inArena && this.boss.active && !this.boss.dragon.dead ? 'boss' : this.isNight() ? 'night' : 'day');
    const sunH = Math.sin(this.time * Math.PI * 2);
    const day = THREE.MathUtils.clamp(sunH * 3 + 0.5, 0, 1);
    const sky = new THREE.Color('#0b1030').lerp(new THREE.Color('#8fd0ff'), day);
    if (sunH > -0.2 && sunH < 0.2) sky.lerp(new THREE.Color('#ff9a60'), (0.2 - Math.abs(sunH)) * 1.5 * day);
    this.scene.background = sky; this.scene.fog.color.copy(sky);
    const viewDist = (this.vr ? 3 : 4) * CS;
    this.scene.fog.near = viewDist * 0.6; this.scene.fog.far = viewDist;
    this.hemi.intensity = 0.35 + day * 0.9; this.sun.intensity = day * 1.3;
    this.sun.position.set(Math.cos(this.time * Math.PI * 2) * 80, sunH * 80, 30).add(p);
    this.clouds.position.x = (this.clouds.position.x + dt * 0.8) % 100;
    this.clouds.position.z = p.z * 0.5;

    this.mobs.update(dt);
    this.boss.update(dt);
    this.skills.update(dt);
    this.drops.update(dt);
    this.particles.update(dt);
    this.fishing.update(dt);
    this.hurtFlash = Math.max(0, (this.hurtFlash || 0) - dt);
    this.tierWarnT = (this.tierWarnT || 0) - dt;
    this.invuln = Math.max(0, (this.invuln || 0) - dt);
    this.knockT = Math.max(0, (this.knockT || 0) - dt);
    this.speedFx.update(dt, this.dashing && this.settings?.dashFx !== false);
    this.toasts = this.toasts.filter(t => (t.t -= dt) > 0);

    this.saveTimer += dt;
    if (this.saveTimer > 20) { this.saveTimer = 0; this.save(); }
  }
}
export { makeStack };
