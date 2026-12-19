// VR操作：スティック移動・視点、腕振り攻撃、腰/背中スロット、バッグ、UIポインタ
import * as THREE from 'three';
import { EQUIP_SLOTS } from './inventory.js';
import { createItemModel } from './models.js';
import { sfx } from './sound.js';
import { ITEMS } from './registry.js';
import { drawHud, drawBossBar, HUD_W, HUD_H } from './hud.js';

// 頭を基準にした体の位置（頭の向きに合わせて回る）
const BODY = {
  leftHip: { off: [-0.2, -0.62, 0.02], r: 0.17 },
  rightHip: { off: [0.2, -0.62, 0.02], r: 0.17 },
  back: { off: [0, -0.22, 0.2], r: 0.22 },
  bag: { off: [0, -0.58, -0.18], r: 0.15 },
};
const TURN_SPEED = 2.0, DEAD = 0.18;

export class VRControls {
  constructor(game) {
    this.game = game;
    const r = game.renderer;
    game.inputSources = {};
    this.prevBtn = { left: [], right: [] };
    this.rays = {};
    this.raycaster = new THREE.Raycaster();
    this.prevRig = new THREE.Vector3();
    for (let i = 0; i < 2; i++) {
      const grip = r.xr.getControllerGrip(i), ray = r.xr.getController(i);
      game.offset.add(grip, ray);
      const laser = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -3)]), new THREE.LineBasicMaterial({ color: '#ffeb3b' }));
      laser.visible = false; ray.add(laser);
      grip.addEventListener('connected', e => {
        const side = e.data.handedness === 'left' ? 'left' : 'right';
        game.inputSources[side] = e.data;
        grip.add(game.hands[side].root);
        this.rays[side] = { obj: ray, laser };
        if (side === 'left') grip.add(this.wrist);
      });
      grip.addEventListener('disconnected', e => {
        const side = e.data?.handedness === 'left' ? 'left' : 'right';
        delete game.inputSources[side];
        grip.remove(game.hands[side].root);
      });
    }
    // 腰・背中・バッグの表示
    this.body = new THREE.Group(); this.body.visible = false; game.scene.add(this.body);
    this.markers = {}; this.holsterItems = {};
    for (const k of Object.keys(BODY)) {
      const g = new THREE.Group();
      let m;
      if (k === 'bag') {
        m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.08), new THREE.MeshLambertMaterial({ color: '#7a4a20' }));
        const flap = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.05, 0.09), new THREE.MeshLambertMaterial({ color: '#5a3010' }));
        flap.position.y = 0.06; g.add(flap);
      } else {
        m = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 16), new THREE.MeshBasicMaterial({ color: '#ffd860', transparent: true, opacity: 0.5 }));
        m.rotation.x = Math.PI / 2;
        const holder = new THREE.Group(); holder.rotation.x = Math.PI / 2 + 0.3; g.add(holder);
        this.holsterItems[k] = { holder, id: undefined };
      }
      g.add(m); this.markers[k] = { group: g, mesh: m };
      this.body.add(g);
    }
    // 左手首のステータス表示
    this.wristCanvas = document.createElement('canvas'); this.wristCanvas.width = 256; this.wristCanvas.height = 128;
    this.wristTex = new THREE.CanvasTexture(this.wristCanvas); this.wristTex.colorSpace = THREE.SRGBColorSpace;
    this.wrist = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.07), new THREE.MeshBasicMaterial({ map: this.wristTex, transparent: true }));
    this.wrist.position.set(0, 0.04, 0.1); this.wrist.rotation.x = -1.0;
    this.wristTimer = 0;
    // 視界の下のゲージ（体力・食事・経験値）
    this.barCanvas = document.createElement('canvas'); this.barCanvas.width = HUD_W; this.barCanvas.height = HUD_H;
    this.barTex = new THREE.CanvasTexture(this.barCanvas); this.barTex.colorSpace = THREE.SRGBColorSpace;
    this.bars = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36 * HUD_H / HUD_W),
      new THREE.MeshBasicMaterial({ map: this.barTex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    this.bars.position.set(0, -0.26, -0.7); this.bars.rotation.x = 0.3; this.bars.renderOrder = 1800; this.bars.visible = false;
    game.camera.add(this.bars);
    this.bossCanvas = document.createElement('canvas'); this.bossCanvas.width = 400; this.bossCanvas.height = 56;
    this.bossTex = new THREE.CanvasTexture(this.bossCanvas); this.bossTex.colorSpace = THREE.SRGBColorSpace;
    this.bossBar = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.05), new THREE.MeshBasicMaterial({ map: this.bossTex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    this.bossBar.position.set(0, 0.22, -0.7); this.bossBar.renderOrder = 1800; this.bossBar.visible = false;
    game.camera.add(this.bossBar);
    // ダメージ時に視界を赤く
    const hc = document.createElement('canvas'); hc.width = hc.height = 128;
    const hx = hc.getContext('2d'), hg = hx.createRadialGradient(64, 64, 24, 64, 64, 64);
    hg.addColorStop(0, 'rgba(255,0,0,0)'); hg.addColorStop(0.55, 'rgba(255,0,0,0.15)'); hg.addColorStop(1, 'rgba(220,0,0,0.95)');
    hx.fillStyle = hg; hx.fillRect(0, 0, 128, 128);
    this.hurtSphere = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(hc), transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
    this.hurtSphere.position.z = -0.25; this.hurtSphere.renderOrder = 2000; game.camera.add(this.hurtSphere);
    // 酔い対策：移動・回転中だけ視界のまわりを暗くする（トンネル効果）
    const vc = document.createElement('canvas'); vc.width = vc.height = 256;
    const vx = vc.getContext('2d'), vg = vx.createRadialGradient(128, 128, 30, 128, 128, 128);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.45, 'rgba(0,0,0,0)'); vg.addColorStop(0.75, 'rgba(0,0,0,0.85)'); vg.addColorStop(1, 'rgba(0,0,0,1)');
    vx.fillStyle = vg; vx.fillRect(0, 0, 256, 256);
    this.vignette = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(vc), transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
    this.vignette.position.z = -0.24; this.vignette.renderOrder = 1999; game.camera.add(this.vignette);
    this.blinkMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
    this.blinkMesh.position.z = -0.2; this.blinkMesh.renderOrder = 2001; game.camera.add(this.blinkMesh);
    this.vigLevel = 0; this.blink = 0; this.turning = false;
  }

  bodyPos(k, head, yaw) {
    const sc = this.game.worldScale, [x, y, z] = BODY[k].off.map(v => v * sc), c = Math.cos(yaw), s = Math.sin(yaw);
    return new THREE.Vector3(head.x + x * c + z * s, head.y + y, head.z - x * s + z * c);
  }
  pressed(side, i, gp) {
    const now = !!gp.buttons[i]?.pressed, was = !!this.prevBtn[side][i];
    this.prevBtn[side][i] = now;
    return now && !was;
  }
  uiHit(side) {
    const r = this.rays[side]; if (!r) return null;
    const o = new THREE.Vector3(), q = new THREE.Quaternion();
    r.obj.getWorldPosition(o); r.obj.getWorldQuaternion(q);
    this.raycaster.set(o, new THREE.Vector3(0, 0, -1).applyQuaternion(q));
    const hit = this.raycaster.intersectObject(this.game.panel.mesh)[0];
    return hit ? { x: hit.uv.x * 1024, y: (1 - hit.uv.y) * 640, dist: hit.distance } : null;
  }

  update(dt) {
    const g = this.game, inv = g.inv, P = g.player;
    const head = g.playerHeadPos(), yaw = g.headYaw();
    this.body.visible = true;
    // 体のパーツ位置
    for (const k of Object.keys(BODY)) {
      const mk = this.markers[k];
      mk.group.position.copy(this.bodyPos(k, head, yaw)); mk.group.rotation.set(0, yaw, 0); mk.group.scale.setScalar(g.worldScale);
      const near = ['left', 'right'].some(s => g.hands[s].worldPos().distanceTo(mk.group.position) < BODY[k].r * g.worldScale);
      if (k !== 'bag') {
        mk.mesh.material.opacity = near ? 1 : 0.45;
        const hi = this.holsterItems[k], id = inv.equip[k]?.id ?? null;
        if (hi.id !== id) { hi.holder.clear(); if (id) hi.holder.add(createItemModel(id)); hi.id = id; }
      } else mk.mesh.material.color.set(near ? '#b07030' : '#7a4a20');
    }

    let move = new THREE.Vector2();
    for (const side of ['left', 'right']) {
      const src = g.inputSources[side], gp = src?.gamepad, hand = g.hands[side];
      const laser = this.rays[side]?.laser;
      if (laser) laser.visible = !!g.panel;
      if (!gp) continue;
      const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0] || 0;
      const ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1] || 0;
      if (side === 'left') move.set(Math.abs(ax) > DEAD ? ax : 0, Math.abs(ay) > DEAD ? ay : 0);
      else {
        // 右スティック：左右で向きを変える（上下の視点移動はなし。上下は頭を動かす）
        // 設定 turn：'smooth'＝なめらかに回転、数値＝その角度ずつ回転（スナップ）
        const turn = g.settings?.turn ?? 45;
        const rotate = a => {
          const before = g.playerHeadPos();
          g.rig.rotation.y -= a; g.rig.updateMatrixWorld(true);
          const after = g.playerHeadPos();
          g.rig.position.x += before.x - after.x; g.rig.position.z += before.z - after.z;
        };
        if (turn === 'smooth') { if (Math.abs(ax) > DEAD) { rotate(ax * TURN_SPEED * dt); this.turning = true; } }
        else if (!this.snapLatch && Math.abs(ax) > 0.6) { this.snapLatch = true; rotate(Math.sign(ax) * THREE.MathUtils.degToRad(+turn)); this.blink = 0.12; }
        else if (Math.abs(ax) < 0.3) this.snapLatch = false;
        g.pitch.rotation.x = 0;
        if (gp.buttons[4]?.pressed && (P.onGround || P.inWater)) g.jump(); // Aボタン：ジャンプ / 水中で浮く
      }
      if (side === 'left') {
        if (this.pressed(side, 4, gp)) g.toggleInventory(); // Xボタン：バッグ
        if (this.pressed(side, 5, gp)) { g.save(); g.toast('セーブしました'); } // Yボタン
      }

      const trig = this.pressed(side, 0, gp), grip = this.pressed(side, 1, gp);
      hand.updatePoints(inv.hands[side], dt, g.rig);
      if (g.panel) {
        const h = this.uiHit(side);
        if (side === 'right' || !this.uiHit('right')) g.panel.pointer(h?.x ?? null, h?.y);
        if (h && (trig || grip)) g.panel.click(h.x, h.y, grip && !trig);
        else if (!h && trig && g.panel === g.ui && g.ui.cursor) {
          const o = new THREE.Vector3(), q = new THREE.Quaternion(); this.rays[side].obj.getWorldPosition(o); this.rays[side].obj.getWorldQuaternion(q);
          g.placeFromCursor(o, new THREE.Vector3(0, 0, -1).applyQuaternion(q));
        }
        continue;
      }
      if (g.dead) continue;
      const hp = hand.worldPos();
      if (trig) {
        if (hp.distanceTo(this.markers.bag.group.position) < BODY.bag.r * g.worldScale) { g.toggleInventory(true); sfx.click(); }
        else {
          const o = hand.holder.getWorldPosition(new THREE.Vector3());
          g.useAction(side, o, hand.pointDir(), { handPos: hand.cur[1], nearMouth: hp.distanceTo(head) < 0.3 * g.worldScale, tipPos: hand.tipWorld() });
        }
      }
      if (grip) {
        // 腰・背中に近ければ、手の物と入れ替え
        let best = null, bd = Infinity;
        for (const k of EQUIP_SLOTS) {
          const d = hp.distanceTo(this.markers[k].group.position);
          if (d < BODY[k].r * g.worldScale && d < bd) { bd = d; best = k; }
        }
        if (best) { inv.swapEquip(best, side); sfx.click(); g.haptic(side, 0.4, 40); }
      }
      // 腕振り判定（道具が触れたら当たり）
      g.checkSwing(side, dt);
    }
    // 移動（頭の向き基準、8方向＋斜めも自由）
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const wish = fwd.multiplyScalar(-move.y).add(right.multiplyScalar(move.x));
    if (wish.lengthSq() > 1) wish.normalize();
    const spd = g.moveSpeed(move.lengthSq() > 0.09, dt); // 1秒倒し続けるとダッシュ
    wish.multiplyScalar(g.dead ? 0 : spd * (P.inWater ? 0.5 : 1));
    const k = g.knockT > 0 ? 0.5 : (P.onGround ? 12 : 3);
    P.vel.x += (wish.x - P.vel.x) * Math.min(1, k * dt);
    P.vel.z += (wish.z - P.vel.z) * Math.min(1, k * dt);

    // ブロックの狙い表示（ブロック・クワ・種を持っているとき）
    const rs = inv.hands.right;
    g.highlight.visible = false;
    if (rs && !g.panel && (ITEMS[rs.id].tool?.type === 'hoe' || ITEMS[rs.id].plant || ITEMS[rs.id].kind === 'block')) {
      const hit = g.world.raycast(g.hands.right.holder.getWorldPosition(new THREE.Vector3()), g.hands.right.pointDir(), 3);
      if (hit) { g.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5); g.highlight.visible = true; }
    }
    this.hurtSphere.material.opacity = Math.min(1, (g.hurtFlash || 0) * 2.5);
    // ビネット：歩き・回転・落下中に強める
    const vs = g.settings?.vignette ?? 0.7;
    const hv = Math.hypot(P.vel.x, P.vel.z);
    const want = vs > 0 && (hv > 0.8 || this.turning || Math.abs(P.vel.y) > 3) ? vs : 0;
    this.vigLevel += (want - this.vigLevel) * Math.min(1, dt * (want > this.vigLevel ? 8 : 4));
    this.vignette.material.opacity = this.vigLevel; this.vignette.visible = this.vigLevel > 0.01;
    this.turning = false;
    // スナップ回転の瞬間だけ一瞬暗くする
    this.blink = Math.max(0, this.blink - dt);
    this.blinkMesh.material.opacity = g.settings?.turnBlink === false ? 0 : Math.min(1, this.blink / 0.12) * 0.9; this.blinkMesh.visible = this.blinkMesh.material.opacity > 0.01;
    this.bars.visible = true;
    this.barTimer = (this.barTimer || 0) - dt;
    if (this.barTimer <= 0) {
      this.barTimer = 0.1; drawHud(this.barCanvas.getContext('2d'), g); this.barTex.needsUpdate = true;
      const d = g.boss.dragon; this.bossBar.visible = !!d && !d.removed;
      if (this.bossBar.visible) { drawBossBar(this.bossCanvas.getContext('2d'), d, 400, 56); this.bossTex.needsUpdate = true; }
    }
    this.wristTimer -= dt;
    if (this.wristTimer <= 0) { this.wristTimer = 0.3; this.drawWrist(); }
  }

  drawWrist() {
    const g = this.game, c = this.wristCanvas.getContext('2d');
    c.clearRect(0, 0, 256, 128);
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.beginPath(); c.roundRect(0, 0, 256, 128, 16); c.fill();
    c.font = 'bold 26px sans-serif';
    c.fillStyle = '#ff5050'; c.fillText(`♥ ${Math.ceil(g.hp)}/20`, 12, 38);
    c.fillStyle = '#e8a040'; c.fillText(`🍖 ${g.hunger}/20`, 12, 74);
    const h = Math.floor((g.time * 24 + 6) % 24);
    c.fillStyle = '#fff'; c.font = '22px sans-serif'; c.fillText(`${g.isNight() ? '夜' : '昼'} ${h}時`, 12, 110);
    c.font = '15px sans-serif'; c.fillStyle = '#9fe0ff';
    c.fillText(g.skills.set.map(id => (g.skills.cd[id] > 0 ? '…' : '●') + id.slice(0, 0)).join(' '), 130, 38);
    const t = g.toasts[g.toasts.length - 1];
    if (t) { c.font = '16px sans-serif'; c.fillStyle = '#ffd860'; c.fillText(t.msg.slice(0, 9), 130, 110); }
    this.wristTex.needsUpdate = true;
  }
}
