// 手（左右）：持っているアイテムの表示と、振ったときの当たり判定用の点
import * as THREE from 'three';
import { createItemModel } from './models.js';
import { toolOf } from './registry.js';

const gloveGeo = new THREE.BoxGeometry(0.07, 0.08, 0.1);
const gloveMat = new THREE.MeshLambertMaterial({ color: '#e0b090' });
export const TOOL_TILT = 0.45; // 道具を少し上向きに握る角度(rad)

export class Hand {
  constructor(side) {
    this.side = side;
    this.root = new THREE.Group(); // VRならコントローラーのgrip、PCならカメラの子
    this.holder = new THREE.Group();
    this.holder.rotation.x = TOOL_TILT;
    this.glove = new THREE.Mesh(gloveGeo, gloveMat);
    this.root.add(this.glove, this.holder);
    this.itemId = undefined; this.model = null;
    // 当たり判定点：道具の長さの 30%,55%,80%,100% の位置
    this.fracs = [0.3, 0.55, 0.8, 1.0];
    this.prev = this.fracs.map(() => new THREE.Vector3());
    this.cur = this.fracs.map(() => new THREE.Vector3());
    this.hitCd = new Map(); // 対象ごとの再ヒット待ち
    this.speed = 0; this.cooldown = 0; this.hasPrev = false;
    this.swing = 0; // PC用の振りアニメ
  }
  setItem(stack) {
    const id = stack ? stack.id : null;
    if (id === this.itemId) return;
    this.itemId = id;
    if (this.model) this.holder.remove(this.model);
    this.model = id ? createItemModel(id) : null;
    if (this.model) this.holder.add(this.model);
  }
  // 当たり判定点（道具の中ほどと先端）をワールド座標で更新し、先端の速さを計算
  updatePoints(stack, dt, rigDelta = null) {
    const L = toolOf(stack).length;
    this.root.updateWorldMatrix(true, true);
    for (let i = 0; i < this.cur.length; i++) {
      this.prev[i].copy(this.cur[i]);
      this.holder.localToWorld(this.cur[i].set(0, 0, -L * this.fracs[i]));
    }
    if (!this.hasPrev) for (let i = 0; i < this.cur.length; i++) this.prev[i].copy(this.cur[i]);
    // 歩き・旋回で動いた分は差し引いて「腕の振り」だけの速さにする
    const tip = this.cur.length - 1;
    const d = this.cur[tip].clone().sub(this.prev[tip]);
    if (rigDelta) d.sub(rigDelta);
    this.vel = d.divideScalar(Math.max(dt, 1e-4));
    this.speed = this.hasPrev && dt > 0 ? this.vel.length() : 0;
    this.hasPrev = true;
  }
  tipWorld(out = new THREE.Vector3()) {
    const t = this.model?.userData.tip;
    return t ? this.model.localToWorld(out.copy(t)) : this.holder.localToWorld(out.set(0, 0, -0.1));
  }
  // 指している方向（道具の向き）
  pointDir(out = new THREE.Vector3()) {
    const q = new THREE.Quaternion(); this.holder.getWorldQuaternion(q);
    return out.set(0, 0, -1).applyQuaternion(q).normalize();
  }
  worldPos(out = new THREE.Vector3()) { return this.root.getWorldPosition(out); }
}
