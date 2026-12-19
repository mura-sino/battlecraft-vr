// ダッシュ中の加速エフェクト（視界の周りを流れる光の線＋うすい周辺の暗さ）
import * as THREE from 'three';

const N = 46;
export class SpeedFX {
  constructor(camera) {
    this.group = new THREE.Group();
    this.group.renderOrder = 1500;
    camera.add(this.group);
    this.mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false });
    const geo = new THREE.BoxGeometry(0.006, 0.006, 0.5);
    this.lines = [];
    for (let i = 0; i < N; i++) {
      const m = new THREE.Mesh(geo, this.mat);
      m.renderOrder = 1500;
      this.reset(m, Math.random() * -4);
      this.group.add(m); this.lines.push(m);
    }
    // 周辺を少し暗くする（酔い軽減）
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const ctx = c.getContext('2d'), gr = ctx.createRadialGradient(64, 64, 20, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128);
    this.vigMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false });
    this.vig = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), this.vigMat); this.vig.position.z = -0.3; this.vig.renderOrder = 1499;
    this.group.add(this.vig);
    this.level = 0;
  }
  reset(m, z) {
    const a = Math.random() * Math.PI * 2, r = 0.55 + Math.random() * 0.6;
    m.position.set(Math.cos(a) * r, Math.sin(a) * r, z);
  }
  update(dt, on) {
    this.level += ((on ? 1 : 0) - this.level) * Math.min(1, dt * (on ? 4 : 6));
    this.group.visible = this.level > 0.01;
    if (!this.group.visible) return;
    this.mat.opacity = 0.45 * this.level;
    this.vigMat.opacity = 0.6 * this.level;
    for (const m of this.lines) {
      m.position.z += dt * 9;
      if (m.position.z > 0.3) this.reset(m, -3.5 - Math.random());
    }
  }
}
