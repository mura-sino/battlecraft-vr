// 釣り：投げる → 水に浮く → 魚がかかったら(ウキが沈む)もう一度ボタンで釣り上げ
import * as THREE from 'three';
import { BLOCKS } from './registry.js';
import { sfx } from './sound.js';

const CATCH = [['raw_fish', 0.75], ['raw_fish', 0.1], ['bone', 0.05], ['string', 0.05], ['leather', 0.05]];

export class Fishing {
  constructor(game) {
    this.game = game; this.state = null; this.side = null;
    this.bobber = new THREE.Group();
    const red = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.1), new THREE.MeshLambertMaterial({ color: '#d02020' }));
    const white = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.1), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
    white.position.y = 0.06; this.bobber.add(red, white);
    this.lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.line = new THREE.Line(this.lineGeo, new THREE.LineBasicMaterial({ color: '#dddddd' }));
    this.line.frustumCulled = false;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.timer = 0;
  }
  get active() { return this.state !== null; }
  use(side, origin, dir) {
    if (this.active) return this.reel();
    this.side = side; this.state = 'flying';
    this.pos.copy(origin); this.vel.copy(dir).multiplyScalar(11); this.vel.y += 3;
    this.game.scene.add(this.bobber, this.line);
    sfx.click();
  }
  reel() {
    const g = this.game;
    if (this.state === 'bite') {
      let r = Math.random(), id = 'raw_fish';
      for (const [cid, p] of CATCH) { if (r < p) { id = cid; break; } r -= p; }
      const d = g.drops.spawn(id, 1, this.pos.clone().add(new THREE.Vector3(0, 0.3, 0)));
      // 手元へ飛ばす
      const to = g.playerBodyPos().clone().add(new THREE.Vector3(0, 1, 0)).sub(this.pos);
      d.vel.copy(to.multiplyScalar(1.1)); d.vel.y += 6;
      sfx.pickup(); g.toast(`${id === 'raw_fish' ? '魚' : 'なにか'}が釣れた！`);
      g.wearTool(this.side); g.addXp(2);
    }
    this.stop();
  }
  stop() { this.state = null; this.game.scene.remove(this.bobber, this.line); }
  update(dt) {
    if (!this.active) return;
    const g = this.game;
    const hand = g.hands[this.side];
    if (g.inv.hands[this.side]?.id !== 'fishing_rod') return this.stop();
    const tip = hand.tipWorld();
    const id = g.world.getBlock(Math.floor(this.pos.x), Math.floor(this.pos.y), Math.floor(this.pos.z));
    const inWater = BLOCKS[id].liquid;
    if (this.state === 'flying') {
      this.vel.y -= 14 * dt;
      this.pos.addScaledVector(this.vel, dt);
      if (inWater) { this.state = 'wait'; this.timer = 4 + Math.random() * 9; this.vel.set(0, 0, 0); }
      else if (BLOCKS[id].solid) { this.pos.addScaledVector(this.vel, -dt); this.vel.set(0, 0, 0); this.state = 'ground'; }
    } else if (this.state === 'wait' || this.state === 'bite') {
      const surf = Math.floor(this.pos.y) + 0.88;
      const aboveWater = BLOCKS[g.world.getBlock(Math.floor(this.pos.x), Math.floor(this.pos.y) + 1, Math.floor(this.pos.z))].liquid;
      this.pos.y += ((aboveWater ? surf + 1 : surf) - this.pos.y) * Math.min(1, dt * 5);
      this.timer -= dt;
      if (this.state === 'wait' && this.timer <= 0) {
        this.state = 'bite'; this.timer = 1.3; sfx.hit(); g.haptic(this.side, 0.8, 200);
        g.particles.burst(this.pos.clone(), '#80b0ff', 6);
      } else if (this.state === 'bite') {
        if (this.timer <= 0) { this.state = 'wait'; this.timer = 4 + Math.random() * 9; }
      }
    }
    if (this.pos.distanceTo(tip) > 32) return this.stop();
    this.bobber.position.copy(this.pos);
    if (this.state === 'bite') this.bobber.position.y -= 0.12;
    const p = this.lineGeo.attributes.position;
    p.setXYZ(0, tip.x, tip.y, tip.z); p.setXYZ(1, this.pos.x, this.pos.y + 0.1, this.pos.z); p.needsUpdate = true;
  }
}
