// PC操作（確認・テスト用）：WASD移動、マウス視点、左クリック=振る、右クリック=使う
import * as THREE from 'three';
import { EQUIP_SLOTS } from './inventory.js';

export class DesktopControls {
  constructor(game, canvas) {
    this.game = game; this.canvas = canvas;
    this.keys = {}; this.mouseL = false; this.enabled = false;
    this.raycaster = new THREE.Raycaster();
    // 右腕：肩を支点に、左ボタンを押したままマウスを動かすと腕を振れる
    this.shoulder = new THREE.Group();
    this.shoulder.position.set(0.18, -0.22, 0);
    this.attachHands();

    addEventListener('keydown', e => {
      if (!this.enabled) return;
      this.keys[e.code] = true;
      const inv = game.inv;
      if (e.code === 'KeyE' || e.code === 'Tab') { e.preventDefault(); game.toggleInventory(); }
      if (e.code === 'KeyF') { const t = inv.hands.left; inv.hands.left = inv.hands.right; inv.hands.right = t; }
      const n = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
      if (n >= 0) inv.swapEquip(EQUIP_SLOTS[n], 'right');
      if (e.code === 'KeyQ') this.use('left');
      if (e.code === 'KeyP') { game.save(); game.toast('セーブしました'); }
    });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('mousedown', e => {
      if (!this.enabled) return;
      if (game.panel) { const h = this.uiHit(e); if (h) game.panel.click(h.x, h.y, e.button === 2); return; }
      if (document.pointerLockElement !== canvas) { canvas.requestPointerLock(); return; }
      if (e.button === 0) { this.mouseL = true; this.armV.set(0, 0); }
      if (e.button === 2) this.use('right');
    });
    addEventListener('mouseup', e => { if (e.button === 0) this.mouseL = false; });
    addEventListener('mousemove', e => {
      if (!this.enabled) return;
      if (game.panel) { const h = this.uiHit(e); game.panel.pointer(h?.x ?? null, h?.y); return; }
      if (document.pointerLockElement !== canvas) return;
      if (this.mouseL) { // 振る：腕を動かす（視点は動かさない）
        this.arm.x = THREE.MathUtils.clamp(this.arm.x - e.movementX * 0.006, -1.3, 1.0);
        this.arm.y = THREE.MathUtils.clamp(this.arm.y - e.movementY * 0.006, -1.1, 1.1);
        return;
      }
      game.rig.rotation.y -= e.movementX * 0.0025 * (this.sens || 1);
      game.pitch.rotation.x = THREE.MathUtils.clamp(game.pitch.rotation.x - e.movementY * 0.0025 * (this.sens || 1), -1.5, 1.5);
    });
    game.onInventory = open => { if (open && !game.vr) document.exitPointerLock?.(); };
  }
  attachHands() {
    const g = this.game, cam = g.camera;
    this.arm = new THREE.Vector2(); this.armV = new THREE.Vector2();
    cam.add(this.shoulder, g.hands.left.root);
    this.shoulder.add(g.hands.right.root);
    g.hands.right.root.position.set(0.12, -0.08, -0.62); g.hands.right.root.quaternion.identity();
    g.hands.left.root.position.set(-0.32, -0.3, -0.5); g.hands.left.root.quaternion.identity();
  }
  uiHit(e) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.game.camera);
    const hit = this.raycaster.intersectObject(this.game.panel.mesh)[0];
    return hit ? { x: hit.uv.x * 1024, y: (1 - hit.uv.y) * 640 } : null;
  }
  camRay() {
    const o = new THREE.Vector3(), d = new THREE.Vector3();
    this.game.camera.getWorldPosition(o); this.game.camera.getWorldDirection(d);
    return { o, d };
  }
  use(side) {
    const { o, d } = this.camRay();
    this.game.hands[side].swing = 0.5;
    this.game.useAction(side, o, d, { tipPos: this.game.hands[side].tipWorld() });
  }
  update(dt) {
    const g = this.game, P = g.player, k = this.keys;
    g.camera.position.set(0, 1.6, 0);
    // 腕：押している間はマウスで動かし、離すとゆっくり戻る
    if (!this.mouseL) { this.arm.x += (0 - this.arm.x) * Math.min(1, dt * 8); this.arm.y += (0 - this.arm.y) * Math.min(1, dt * 8); }
    this.shoulder.rotation.set(this.arm.y, this.arm.x, 0, 'YXZ');
    if (!this.lastRig) this.lastRig = g.rig.position.clone();
    const rigDelta = g.rig.position.clone().sub(this.lastRig); this.lastRig.copy(g.rig.position);
    g.hands.right.updatePoints(g.inv.hands.right, dt, rigDelta);
    if (this.mouseL) g.checkSwing('right', dt);
    const yaw = g.rig.rotation.y;
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const wish = new THREE.Vector3();
    if (!g.panel && !g.dead) {
      if (k.KeyW) wish.add(fwd); if (k.KeyS) wish.sub(fwd);
      if (k.KeyD) wish.add(right); if (k.KeyA) wish.sub(right);
    }
    const spd = g.moveSpeed(wish.lengthSq() > 0, dt); // 1秒歩き続けるとダッシュ
    if (wish.lengthSq()) wish.normalize().multiplyScalar(spd * (P.inWater ? 0.5 : 1));
    // ダッシュ中は少し視野を広げる
    const fov = g.dashing ? 80 : 70;
    if (Math.abs(g.camera.fov - fov) > 0.1) { g.camera.fov += (fov - g.camera.fov) * Math.min(1, dt * 6); g.camera.updateProjectionMatrix(); }
    const kk = g.knockT > 0 ? 0.5 : (P.onGround ? 12 : 3);
    P.vel.x += (wish.x - P.vel.x) * Math.min(1, kk * dt);
    P.vel.z += (wish.z - P.vel.z) * Math.min(1, kk * dt);
    if (k.Space && !g.panel) { if (P.onGround) P.vel.y = 8.2; else if (P.inWater) P.vel.y = 3; }
    for (const s of ['left', 'right']) {
      const h = g.hands[s];
      h.swing = Math.max(0, h.swing - dt * 4);
      if (s === 'left') h.root.rotation.x = -Math.sin(h.swing * Math.PI) * 1.1;
      h.glove.visible = !g.inv.hands[s];
    }
    // 狙っているブロックの枠
    const { o, d } = this.camRay();
    const hit = !g.panel && g.world.raycast(o, d, 5);
    g.highlight.visible = !!hit;
    if (hit) g.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
  }
}
