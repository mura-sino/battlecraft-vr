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
    this.hist = []; this.clock = 0; this.swingDisp = 0; this.localPrev = new THREE.Vector3();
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
  // ref：体(リグ)。リグ基準の座標で測るので、歩き・旋回・世界の大きさの影響を受けない（単位は実際のメートル）
  updatePoints(stack, dt, ref) {
    const L = toolOf(stack).length;
    this.root.updateWorldMatrix(true, true);
    for (let i = 0; i < this.cur.length; i++) {
      this.prev[i].copy(this.cur[i]);
      this.holder.localToWorld(this.cur[i].set(0, 0, -L * this.fracs[i]));
    }
    if (!this.hasPrev) for (let i = 0; i < this.cur.length; i++) this.prev[i].copy(this.cur[i]);
    const tip = this.cur.length - 1;
    const local = ref.worldToLocal(this.cur[tip].clone());
    const d = this.hasPrev ? local.clone().sub(this.localPrev) : new THREE.Vector3();
    this.localPrev.copy(local);
    this.speed = this.hasPrev && dt > 0 ? d.length() / dt : 0;
    const q = new THREE.Quaternion(); ref.getWorldQuaternion(q);
    this.vel = d.applyQuaternion(q).divideScalar(Math.max(dt, 1e-4)); // 向きはワールド、大きさは実際のm/s
    // 直近0.15秒で先端がどれだけ動いたか（小刻みに揺らしただけでは小さい）
    this.clock += dt; this.hist.push({ t: this.clock, p: local });
    while (this.hist.length > 2 && this.hist[0].t < this.clock - 0.15) this.hist.shift();
    this.swingDisp = this.hist[0].p.distanceTo(local);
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
