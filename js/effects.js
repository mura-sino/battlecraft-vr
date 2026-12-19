// ドロップアイテムと破片パーティクル
import * as THREE from 'three';
import { createItemModel } from './models.js';
import { moveBody } from './physics.js';
import { makeStack } from './registry.js';
import { sfx } from './sound.js';

export class Drops {
  constructor(game) { this.game = game; this.list = []; }
  spawn(id, count, pos, stack = null) {
    const mesh = new THREE.Group();
    const model = createItemModel(id); model.scale.setScalar(1.6); model.position.z = 0.1;
    mesh.add(model);
    const d = {
      stack: stack || makeStack(id, count), mesh, pos: pos.clone(),
      vel: new THREE.Vector3((Math.random() - 0.5) * 2, 4, (Math.random() - 0.5) * 2),
      hw: 0.12, h: 0.24, age: 0, onGround: false,
    };
    this.list.push(d); this.game.scene.add(mesh);
    return d;
  }
  update(dt) {
    const g = this.game, body = g.playerBodyPos();
    for (const d of [...this.list]) {
      d.age += dt;
      moveBody(g.world, d, dt);
      d.vel.x *= 0.9; d.vel.z *= 0.9;
      d.mesh.position.set(d.pos.x, d.pos.y + 0.15 + Math.sin(d.age * 3) * 0.05, d.pos.z);
      d.mesh.rotation.y += dt * 1.5;
      const near = d.pos.distanceTo(body) < 1.6 * g.worldScale || g.handPositions().some(h => h.distanceTo(d.pos) < 0.35 * g.worldScale);
      if (d.age > 0.6 && near && !g.dead) {
        const left = g.inv.addStack(d.stack);
        if (left < d.stack.count) sfx.pickup();
        if (left === 0) { g.scene.remove(d.mesh); this.list.splice(this.list.indexOf(d), 1); }
        else d.stack.count = left;
      }
      if (d.age > 300 || d.pos.y < -10) { g.scene.remove(d.mesh); this.list.splice(this.list.indexOf(d), 1); }
    }
  }
}

const pgeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
export class Particles {
  constructor(scene) { this.scene = scene; this.list = []; this.mats = {}; }
  burst(pos, color, n = 8) {
    const m = (this.mats[color] ||= new THREE.MeshLambertMaterial({ color }));
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(pgeo, m);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.list.push({ mesh, vel: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4), life: 0.6 });
    }
  }
  update(dt) {
    for (const p of [...this.list]) {
      p.life -= dt; p.vel.y -= 15 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.life <= 0) { this.scene.remove(p.mesh); this.list.splice(this.list.indexOf(p), 1); }
    }
  }
}
