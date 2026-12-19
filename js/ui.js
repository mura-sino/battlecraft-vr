// バッグ画面（VR・PC共通の3Dパネル）：持ち物・装備・クラフト・レシピ一覧
import * as THREE from 'three';
import { ITEMS, maxStack, makeStack } from './registry.js';
import { RECIPES, ingredients, matchGrid, STATION_NAME } from './crafting.js';
import { EQUIP_NAME } from './inventory.js';
import { sfx } from './sound.js';

const W = 1024, H = 640, S = 56, SP = 60;
const BOOK = { x: 590, y: 96, w: 414, rowH: 50, rows: 10 };

export class InventoryUI {
  constructor(game) {
    this.game = game;
    this.canvas = document.createElement('canvas');
    this.canvas.width = W; this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.0, H / W),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false }));
    this.mesh.renderOrder = 1000;
    this.mesh.visible = false;
    this.isOpen = false;
    this.cursor = null; // 手に取っているスタック
    this.hover = null;
    this.grid = new Array(9).fill(null);
    this.gridSize = 2;
    this.scroll = 0;
    this.stations = {};
  }

  open(stations) {
    this.stations = stations;
    this.gridSize = stations.table ? 3 : 2;
    this.isOpen = true; this.mesh.visible = true; this.scroll = 0;
    this.draw();
  }
  close() {
    const inv = this.game.inv;
    for (let i = 0; i < 9; i++) if (this.grid[i]) { this.returnStack(this.grid[i]); this.grid[i] = null; }
    if (this.cursor) { this.returnStack(this.cursor); this.cursor = null; }
    this.isOpen = false; this.mesh.visible = false;
    void inv;
  }
  returnStack(s) {
    const left = this.game.inv.addStack(s);
    if (left > 0) this.game.dropStack({ ...s, count: left });
  }

  // ---- スロット一覧（位置と読み書き） ----
  slots() {
    const inv = this.game.inv, list = [];
    const n = this.gridSize;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * 3 + x;
      list.push({ x: 40 + x * SP, y: 80 + y * SP, get: () => this.grid[i], set: s => { this.grid[i] = s; } });
    }
    list.push({ x: 300, y: 80 + SP, result: true, get: () => this.craftResult(), set: () => {} });
    const eq = [['hand', 'left', '左手'], ['hand', 'right', '右手'], ['equip', 'leftHip', EQUIP_NAME.leftHip], ['equip', 'back', EQUIP_NAME.back], ['equip', 'rightHip', EQUIP_NAME.rightHip]];
    eq.forEach(([kind, k, label], j) => {
      const obj = kind === 'hand' ? inv.hands : inv.equip;
      list.push({ x: 20 + j * 108, y: 296, label, get: () => obj[k], set: s => { obj[k] = s; } });
    });
    for (let i = 0; i < 36; i++) {
      list.push({ x: 20 + (i % 9) * SP, y: 384 + Math.floor(i / 9) * SP, get: () => inv.slots[i], set: s => { inv.slots[i] = s; } });
    }
    return list;
  }
  gridIds() { return this.grid.map(s => s ? { id: s.id } : null); }
  craftResult() {
    const g = this.gridIds();
    // 2x2のときは3x3配列の左上だけ使う
    const r = matchGrid(g, 3, this.stations);
    return r ? makeStack(r.out, r.n) : null;
  }
  bookList() {
    const inv = this.game.inv;
    return RECIPES.map(r => {
      const need = ingredients(r);
      const hasMat = Object.entries(need).every(([id, n]) => inv.count(id) >= n);
      const hasStation = !r.station || this.stations[r.station];
      return { r, need, ok: hasMat && hasStation, hasMat, hasStation };
    }).sort((a, b) => (b.ok - a.ok) || (b.hasMat - a.hasMat));
  }

  // ---- 入力 ----
  pointer(px, py) { this.hover = px == null ? null : { x: px, y: py }; this.draw(); }
  click(px, py, secondary = false) {
    const inside = (x, y, w, h) => px >= x && px < x + w && py >= y && py < y + h;
    if (inside(900, 10, 110, 44)) { this.game.closePanels(); return; }
    if (inside(BOOK.x + BOOK.w - 100, 56, 44, 34)) { this.scroll = Math.max(0, this.scroll - 1); this.draw(); return; }
    if (inside(BOOK.x + BOOK.w - 50, 56, 44, 34)) { this.scroll++; this.draw(); return; }
    if (inside(BOOK.x, BOOK.y, BOOK.w, BOOK.rowH * BOOK.rows)) {
      const list = this.bookList();
      const row = list[Math.floor((py - BOOK.y) / BOOK.rowH) + this.scroll];
      if (row) this.quickCraft(row);
      return;
    }
    for (const s of this.slots()) {
      if (!inside(s.x, s.y, S, S)) continue;
      if (s.result) this.takeResult();
      else this.slotClick(s, secondary);
      sfx.click(); this.draw(); return;
    }
  }
  slotClick(slot, secondary) {
    const cur = this.cursor, st = slot.get();
    if (!secondary) {
      if (!cur) { this.cursor = st; slot.set(null); return; }
      if (!st) { slot.set(cur); this.cursor = null; return; }
      if (st.id === cur.id && maxStack(st.id) > 1) {
        const n = Math.min(cur.count, maxStack(st.id) - st.count);
        st.count += n; cur.count -= n; if (cur.count <= 0) this.cursor = null; return;
      }
      slot.set(cur); this.cursor = st; return;
    }
    // 副ボタン：半分取る / 1個置く
    if (!cur) {
      if (!st) return;
      const n = Math.ceil(st.count / 2);
      this.cursor = { ...st, count: n }; st.count -= n; if (st.count <= 0) slot.set(null); return;
    }
    if (!st) { slot.set({ ...cur, count: 1 }); }
    else if (st.id === cur.id && st.count < maxStack(st.id)) st.count++;
    else return;
    if (--cur.count <= 0) this.cursor = null;
  }
  takeResult() {
    const res = this.craftResult();
    if (!res) return;
    if (this.cursor && (this.cursor.id !== res.id || this.cursor.count + res.count > maxStack(res.id))) return;
    for (let i = 0; i < 9; i++) if (this.grid[i] && --this.grid[i].count <= 0) this.grid[i] = null;
    if (this.cursor) this.cursor.count += res.count; else this.cursor = res;
    sfx.craft();
  }
  quickCraft(row) {
    if (!row.ok) { sfx.click(); return; }
    const inv = this.game.inv;
    for (const [id, n] of Object.entries(row.need)) inv.remove(id, n);
    const left = inv.addStack(makeStack(row.r.out, row.r.n));
    if (left > 0) this.game.dropStack({ ...makeStack(row.r.out, left) });
    sfx.craft(); this.draw();
  }

  // ---- 描画 ----
  drawStack(c, s, x, y, size = S) {
    if (!s) return;
    const icon = this.game.icons[s.id];
    if (icon) { c.imageSmoothingEnabled = false; c.drawImage(icon, x + 6, y + 6, size - 12, size - 12); }
    if (s.count > 1) {
      c.font = 'bold 20px sans-serif'; c.textAlign = 'right';
      c.fillStyle = '#000'; c.fillText(s.count, x + size - 3, y + size - 3);
      c.fillStyle = '#fff'; c.fillText(s.count, x + size - 5, y + size - 5);
      c.textAlign = 'left';
    }
    const tool = ITEMS[s.id]?.tool;
    if (tool && s.dur != null && s.dur < tool.durability) {
      const f = s.dur / tool.durability;
      c.fillStyle = '#000'; c.fillRect(x + 6, y + size - 9, size - 12, 4);
      c.fillStyle = `hsl(${f * 120},90%,50%)`; c.fillRect(x + 6, y + size - 9, (size - 12) * f, 4);
    }
  }
  draw() {
    if (!this.isOpen) return;
    const c = this.ctx, inv = this.game.inv;
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(24,26,36,0.94)'; c.beginPath(); c.roundRect(0, 0, W, H, 24); c.fill();
    c.fillStyle = '#fff'; c.font = 'bold 30px sans-serif'; c.fillText('バッグ', 24, 40);
    c.fillStyle = '#c33'; c.beginPath(); c.roundRect(900, 10, 110, 44, 10); c.fill();
    c.fillStyle = '#fff'; c.font = 'bold 22px sans-serif'; c.fillText('とじる', 922, 40);

    c.font = '18px sans-serif'; c.fillStyle = '#bbb';
    c.fillText(this.gridSize === 3 ? 'クラフト（作業台 3×3）' : 'クラフト（2×2・作業台の近くで3×3）', 40, 72);
    c.fillText('装備（腰・背中）と両手', 20, 288);
    c.fillText('持ち物', 20, 378);
    // 矢印
    c.fillStyle = '#ddd'; c.beginPath(); c.moveTo(240, 128 + 10); c.lineTo(280, 128 + 28); c.lineTo(240, 128 + 46); c.fill();

    const hoverSlot = this.hover && this.slots().find(s => this.hover.x >= s.x && this.hover.x < s.x + S && this.hover.y >= s.y && this.hover.y < s.y + S);
    for (const s of this.slots()) {
      c.fillStyle = s === hoverSlot ? '#b8b8d0' : (s.result ? '#7a6a3a' : '#8b8b8b');
      c.fillRect(s.x, s.y, S, S);
      c.strokeStyle = '#333'; c.lineWidth = 2; c.strokeRect(s.x + 1, s.y + 1, S - 2, S - 2);
      if (s.label) { c.fillStyle = '#ffd860'; c.font = 'bold 16px sans-serif'; c.fillText(s.label, s.x + S + 4, s.y + 34); }
      this.drawStack(c, s.get(), s.x, s.y);
    }

    // レシピ一覧
    c.fillStyle = '#fff'; c.font = 'bold 22px sans-serif'; c.fillText('レシピ（押すとクラフト）', BOOK.x, 82);
    c.fillStyle = '#556'; c.fillRect(BOOK.x + BOOK.w - 100, 56, 44, 34); c.fillRect(BOOK.x + BOOK.w - 50, 56, 44, 34);
    c.fillStyle = '#fff'; c.fillText('▲', BOOK.x + BOOK.w - 90, 82); c.fillText('▼', BOOK.x + BOOK.w - 40, 82);
    const list = this.bookList();
    this.scroll = Math.min(this.scroll, Math.max(0, list.length - BOOK.rows));
    for (let i = 0; i < BOOK.rows; i++) {
      const row = list[i + this.scroll]; if (!row) break;
      const y = BOOK.y + i * BOOK.rowH;
      const hov = this.hover && this.hover.x >= BOOK.x && this.hover.y >= y && this.hover.y < y + BOOK.rowH && this.hover.x < BOOK.x + BOOK.w;
      c.fillStyle = row.ok ? (hov ? '#3e6e3e' : '#2e4e2e') : '#33343c';
      c.fillRect(BOOK.x, y + 2, BOOK.w, BOOK.rowH - 4);
      this.drawStack(c, makeStack(row.r.out, row.r.n), BOOK.x, y - 3, 52);
      c.fillStyle = row.ok ? '#fff' : '#999'; c.font = 'bold 18px sans-serif';
      c.fillText(ITEMS[row.r.out].name, BOOK.x + 56, y + 22);
      c.font = '14px sans-serif';
      const mats = Object.entries(row.need).map(([id, n]) => `${ITEMS[id].name}×${n}`).join(' ');
      const st = row.r.station && !row.hasStation ? ` 【${STATION_NAME[row.r.station]}が必要】` : '';
      c.fillText(mats + st, BOOK.x + 56, y + 42);
    }

    // ツールチップ
    const hs = hoverSlot?.get();
    if (hs) {
      const it = ITEMS[hs.id], t = it.tool;
      c.fillStyle = '#fff'; c.font = 'bold 22px sans-serif'; c.fillText(it.name, 140, 32);
      if (t) { // 道具の性能
        c.font = '15px sans-serif'; c.fillStyle = '#ffd860';
        c.fillText(`攻撃${t.attack} ノックバック${t.knock.toFixed(1)} 耐久${hs.dur ?? t.durability}/${t.durability}`, 140, 52);
      } else if (it.food) { c.font = '15px sans-serif'; c.fillStyle = '#ffd860'; c.fillText(`満腹度 +${it.food}`, 140, 52); }
      else if (it.desc) { c.font = '15px sans-serif'; c.fillStyle = '#ffd860'; c.fillText(it.desc, 140, 52); }
    }
    // カーソル
    if (this.hover) {
      if (this.cursor) this.drawStack(c, this.cursor, this.hover.x - S / 2, this.hover.y - S / 2);
      c.fillStyle = '#ffeb3b'; c.beginPath(); c.arc(this.hover.x, this.hover.y, 6, 0, Math.PI * 2); c.fill();
    }
    void inv;
    this.tex.needsUpdate = true;
  }
}
