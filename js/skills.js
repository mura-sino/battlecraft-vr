// ワザ：修練場で覚えてセットすると、決まった腕の動きで発動する
import * as THREE from 'three';
import { ITEMS, toolOf } from './registry.js';
import { sfx } from './sound.js';

// pattern：腕の振りの向き（頭から見て right/left/up/down/forward）の並び
export const SKILLS = {
  cross_slash: {
    name: '十字斬り', weapon: ['sword'], pattern: ['right', 'down'], cost: 3, cd: 4,
    how: '剣：左→右に切り払い、すぐに上→下へ切り下ろす', desc: '前方へ十字の斬撃を飛ばす（攻撃力×2.5）',
  },
  gale_thrust: {
    name: '疾風突き', weapon: ['sword'], pattern: ['forward', 'forward'], cost: 4, cd: 5,
    how: '剣：前へすばやく2回突く', desc: '前へ一気に踏みこみ、通り道の敵をつらぬく（攻撃力×2）',
  },
  earth_split: {
    name: '大地割り', weapon: ['axe', 'pickaxe'], pattern: ['up', 'down'], cost: 4, cd: 6,
    how: 'オノ/ツルハシ：大きく振り上げてから、強く振り下ろす', desc: 'まわりの敵に衝撃波（攻撃力×2・打ち上げ）',
  },
  shield_bash: {
    name: 'シールドバッシュ', weapon: ['shield'], pattern: ['forward', 'forward'], cost: 2, cd: 4,
    how: '盾：前へ2回押し出す', desc: '目の前の敵を大きくふきとばし、火の玉もはじく',
  },
};
export const MAX_SET = 3;
const STROKE_START = 2.2, STROKE_END = 1.0, MIN_LEN = 0.3, COMBO_TIME = 2.0;

// 片手の「振り」を1本ずつ切り出して向きを判定する
class StrokeTracker {
  constructor() { this.active = false; this.start = new THREE.Vector3(); this.t = 0; this.list = []; }
  update(game, hand, dt, now) {
    const head = game.playerHeadPos(), yaw = game.headYaw();
    // 頭の向きを基準にした先端の位置
    const p = hand.cur[hand.cur.length - 1].clone().sub(head);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const local = new THREE.Vector3(p.x * c - p.z * s, p.y, p.x * s + p.z * c); // x=右, y=上, z=後ろ
    if (!this.active && hand.speed > STROKE_START) { this.active = true; this.start.copy(this.last || local); this.t = 0; }
    if (this.active) {
      this.t += dt;
      if (hand.speed < STROKE_END || this.t > 0.7) {
        this.active = false;
        const d = local.clone().sub(this.start);
        if (d.length() > MIN_LEN) {
          const ax = Math.abs(d.x), ay = Math.abs(d.y), az = Math.abs(d.z);
          let dir;
          if (az > ax && az > ay) dir = d.z < 0 ? 'forward' : 'back';
          else if (ax > ay) dir = d.x > 0 ? 'right' : 'left';
          else dir = d.y > 0 ? 'up' : 'down';
          this.list.push({ dir, t: now });
          if (this.list.length > 4) this.list.shift();
        }
      }
    }
    this.last = local;
  }
  match(pattern, now) {
    // 間に「構え直し」の動き（振り上げ・引き戻しなど）が1つ入っても良い
    const l = this.list.filter(s => now - s.t < COMBO_TIME);
    if (!l.length || l[l.length - 1].dir !== pattern[pattern.length - 1]) return false;
    let pi = pattern.length - 2, extra = 0;
    for (let i = l.length - 2; i >= 0 && pi >= 0; i--) {
      if (l[i].dir === pattern[pi]) pi--;
      else if (++extra > 1) return false;
    }
    return pi < 0;
  }
}

export class SkillSystem {
  constructor(game) {
    this.game = game;
    this.learned = []; this.set = [];
    this.cd = {}; this.trackers = { left: new StrokeTracker(), right: new StrokeTracker() };
    this.effects = [];
    this.ui = new SkillUI(this);
  }
  load(d) { this.learned = d?.learned || []; this.set = d?.set || []; }
  toJSON() { return { learned: this.learned, set: this.set }; }

  update(dt) {
    const g = this.game, now = performance.now() / 1000;
    for (const k in this.cd) this.cd[k] -= dt;
    if (!g.dead && !g.panel) {
      for (const side of ['left', 'right']) {
        const tr = this.trackers[side];
        tr.update(g, g.hands[side], dt, now);
        const tool = toolOf(g.inv.hands[side]);
        for (const id of this.set) {
          const sk = SKILLS[id];
          if (!sk.weapon.includes(tool.type) || (this.cd[id] || 0) > 0) continue;
          if (tr.match(sk.pattern, now)) { tr.list = []; this.cast(id, side); break; }
        }
      }
    }
    for (const e of [...this.effects]) { e.t += dt; if (e.update(dt) === false) { g.scene.remove(e.obj); this.effects.splice(this.effects.indexOf(e), 1); } }
  }

  // ---- 発動 ----
  cast(id, side) {
    const g = this.game, sk = SKILLS[id];
    this.cd[id] = sk.cd;
    const tool = toolOf(g.inv.hands[side]);
    const head = g.playerHeadPos(), yaw = g.headYaw();
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    g.toast(`ワザ：${sk.name}！`); sfx.craft(); g.haptic(side, 1, 200);
    const hitOnce = new Set();
    const damageAt = (p, r, dmg, knock, up = 0) => {
      for (const m of [...g.mobs.list, g.boss.dragon].filter(Boolean)) {
        if (m.dead || hitOnce.has(m) || m.tamed) continue;
        const c = m.isBoss ? m.pos : m.pos.clone().add(new THREE.Vector3(0, m.h / 2, 0));
        if (c.distanceTo(p) > r + (m.isBoss ? 1.5 : m.hw)) continue;
        hitOnce.add(m); m.invuln = 0;
        const dir = c.clone().sub(head).setY(0).normalize();
        g.mobs.hit(m, dmg, dir, 'player', knock, p.clone());
        if (up && !m.isBoss && !m.dead) m.vel.y = up;
      }
    };
    if (id === 'cross_slash') {
      const obj = new THREE.Group();
      const m = new THREE.MeshBasicMaterial({ color: '#a0e8ff', transparent: true, opacity: 0.85, depthWrite: false, fog: false });
      const a = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.05), m), b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.05), m);
      obj.add(a, b);
      obj.position.copy(head).addScaledVector(fwd, 0.8); obj.rotation.y = yaw;
      g.scene.add(obj);
      let t = 0;
      this.effects.push({ obj, t: 0, update: dt => {
        t += dt;
        obj.position.addScaledVector(fwd, dt * 12); obj.rotation.z += dt * 2; m.opacity = Math.max(0, 0.85 * (1 - t / 0.7));
        damageAt(obj.position, 1.3, tool.attack * 2.5, 9);
        // 火の玉も切り落とす
        for (const f of g.boss.fireballs) if (f.owner === 'dragon' && f.pos.distanceTo(obj.position) < 1.3) f.life = 0;
        return obj.position.distanceTo(head) < 8;
      } });
    } else if (id === 'gale_thrust') {
      g.player.vel.x = fwd.x * 16; g.player.vel.z = fwd.z * 16; g.player.vel.y = 2; g.knockT = 0.3;
      const obj = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.6, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false }));
      obj.rotation.x = -Math.PI / 2; g.camera.add(obj); obj.position.set(0, -0.2, -1.2);
      let t = 0;
      this.effects.push({ obj, t: 0, update: dt => {
        t += dt; const p = g.playerHeadPos().addScaledVector(fwd, 1);
        damageAt(p, 1.4, tool.attack * 2, 10);
        if (t > 0.35) { g.camera.remove(obj); return false; }
        return true;
      } });
    } else if (id === 'earth_split') {
      const feet = g.playerBodyPos().clone();
      const obj = new THREE.Mesh(new THREE.RingGeometry(0.6, 1, 32), new THREE.MeshBasicMaterial({ color: '#ffcf60', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
      obj.rotation.x = -Math.PI / 2; obj.position.copy(feet).add(new THREE.Vector3(0, 0.1, 0)); g.scene.add(obj);
      damageAt(feet, 4.5, tool.attack * 2, 5, 10);
      g.particles.burst(feet.clone().add(new THREE.Vector3(0, 0.3, 0)), '#8b5a2b', 20);
      sfx.break();
      let t = 0;
      this.effects.push({ obj, t: 0, update: dt => { t += dt; obj.scale.setScalar(1 + t * 9); obj.material.opacity = 0.9 * (1 - t / 0.5); return t < 0.5; } });
    } else if (id === 'shield_bash') {
      const p = head.clone().addScaledVector(fwd, 1.2);
      damageAt(p, 1.6, 3, 16, 6);
      for (const f of g.boss.fireballs) if (f.owner === 'dragon' && f.pos.distanceTo(p) < 2.5) f.reflect(g.boss.dragon?.pos.clone() || p.clone().addScaledVector(fwd, 10));
      g.particles.burst(p, '#ffffff', 12);
      g.wearTool(side);
    }
  }

  learn(id) {
    const g = this.game, sk = SKILLS[id];
    if (this.learned.includes(id)) return;
    if (g.level < sk.cost) { g.toast(`レベルが${sk.cost}必要`); return; }
    g.level -= sk.cost; this.learned.push(id);
    if (this.set.length < MAX_SET) this.set.push(id);
    g.toast(`${sk.name}を覚えた！`); sfx.craft();
  }
  toggleSet(id) {
    if (!this.learned.includes(id)) return;
    const i = this.set.indexOf(id);
    if (i >= 0) this.set.splice(i, 1);
    else if (this.set.length < MAX_SET) this.set.push(id);
    else this.game.toast(`セットできるのは${MAX_SET}つまで`);
  }
}

// ---- 修練場の画面 ----
const W = 1024, H = 640;
class SkillUI {
  constructor(sys) {
    this.sys = sys; this.game = sys.game;
    this.canvas = document.createElement('canvas'); this.canvas.width = W; this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.0, H / W), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false }));
    this.mesh.renderOrder = 1000; this.mesh.visible = false;
    this.isOpen = false; this.hover = null;
  }
  open() { this.isOpen = true; this.mesh.visible = true; this.draw(); }
  close() { this.isOpen = false; this.mesh.visible = false; }
  rows() { return Object.keys(SKILLS).map((id, i) => ({ id, y: 120 + i * 118 })); }
  pointer(x, y) { this.hover = x == null ? null : { x, y }; this.draw(); }
  click(x, y) {
    const inside = (bx, by, w, h) => x >= bx && x < bx + w && y >= by && y < by + h;
    if (inside(900, 10, 110, 44)) { this.game.closePanels(); return; }
    for (const r of this.rows()) {
      if (inside(800, r.y + 20, 190, 56)) {
        if (this.sys.learned.includes(r.id)) this.sys.toggleSet(r.id); else this.sys.learn(r.id);
        sfx.click(); this.draw(); return;
      }
    }
  }
  draw() {
    if (!this.isOpen) return;
    const c = this.ctx, sys = this.sys, g = this.game;
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(30,20,40,0.95)'; c.beginPath(); c.roundRect(0, 0, W, H, 24); c.fill();
    c.fillStyle = '#ffd860'; c.font = 'bold 32px sans-serif'; c.fillText('修練場 ― ワザを覚えてセットしよう', 24, 46);
    c.fillStyle = '#c33'; c.beginPath(); c.roundRect(900, 10, 110, 44, 10); c.fill();
    c.fillStyle = '#fff'; c.font = 'bold 22px sans-serif'; c.fillText('とじる', 922, 40);
    c.font = '18px sans-serif'; c.fillStyle = '#ccc';
    c.fillText(`レベル ${g.level}　セット中 ${sys.set.length}/${MAX_SET}　（セットしたワザだけ、決まった動きで発動します）`, 24, 92);
    for (const r of this.rows()) {
      const sk = SKILLS[r.id], learned = sys.learned.includes(r.id), on = sys.set.includes(r.id);
      c.fillStyle = on ? '#3a4a2a' : '#2a2a3a'; c.fillRect(20, r.y, W - 40, 106);
      c.fillStyle = '#fff'; c.font = 'bold 26px sans-serif'; c.fillText(sk.name, 36, r.y + 36);
      c.font = '17px sans-serif'; c.fillStyle = '#9fe0ff'; c.fillText('動き：' + sk.how, 36, r.y + 66);
      c.fillStyle = '#ddd'; c.fillText('効果：' + sk.desc + `　(再使用 ${sk.cd}秒)`, 36, r.y + 92);
      const hov = this.hover && this.hover.x >= 800 && this.hover.x < 990 && this.hover.y >= r.y + 20 && this.hover.y < r.y + 76;
      const label = !learned ? `覚える Lv${sk.cost}` : on ? 'はずす' : 'セットする';
      c.fillStyle = !learned ? (g.level >= sk.cost ? '#c08020' : '#555') : on ? '#606060' : '#3a8a3a';
      if (hov) c.fillStyle = '#d0a040';
      c.beginPath(); c.roundRect(800, r.y + 20, 190, 56, 10); c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 22px sans-serif'; c.textAlign = 'center'; c.fillText(label, 895, r.y + 56); c.textAlign = 'left';
    }
    if (this.hover) { c.fillStyle = '#ffeb3b'; c.beginPath(); c.arc(this.hover.x, this.hover.y, 6, 0, Math.PI * 2); c.fill(); }
    this.tex.needsUpdate = true;
  }
}
void ITEMS;
