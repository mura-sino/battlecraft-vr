// 持ち物：バッグ36枠 + 装備3枠(左腰・右腰・背中) + 両手
import { maxStack, makeStack } from './registry.js';

export const EQUIP_SLOTS = ['leftHip', 'rightHip', 'back'];
export const EQUIP_NAME = { leftHip: '左腰', rightHip: '右腰', back: '背中' };

export class Inventory {
  constructor(data) {
    this.slots = new Array(36).fill(null);
    this.equip = { leftHip: null, rightHip: null, back: null };
    this.hands = { left: null, right: null };
    if (data) Object.assign(this, JSON.parse(JSON.stringify(data)));
  }
  toJSON() { return { slots: this.slots, equip: this.equip, hands: this.hands }; }

  // 追加できなかった数を返す
  add(id, count = 1) {
    const max = maxStack(id);
    for (let i = 0; i < this.slots.length && count > 0; i++) {
      const s = this.slots[i];
      if (s && s.id === id && s.count < max && max > 1) {
        const n = Math.min(count, max - s.count); s.count += n; count -= n;
      }
    }
    for (let i = 0; i < this.slots.length && count > 0; i++) {
      if (!this.slots[i]) {
        const n = Math.min(count, max);
        this.slots[i] = makeStack(id, n); count -= n;
      }
    }
    return count;
  }
  addStack(stack) {
    if (!stack) return 0;
    if (maxStack(stack.id) === 1) {
      const i = this.slots.indexOf(null);
      if (i < 0) return stack.count;
      this.slots[i] = stack; return 0;
    }
    return this.add(stack.id, stack.count);
  }
  count(id) { return this.slots.reduce((a, s) => a + (s && s.id === id ? s.count : 0), 0); }
  remove(id, count) {
    for (let i = this.slots.length - 1; i >= 0 && count > 0; i--) {
      const s = this.slots[i];
      if (s && s.id === id) {
        const n = Math.min(count, s.count); s.count -= n; count -= n;
        if (s.count <= 0) this.slots[i] = null;
      }
    }
    return count === 0;
  }
  // 手に持っているスタックを1つ消費
  consumeHand(side) {
    const s = this.hands[side];
    if (!s) return;
    if (--s.count <= 0) this.hands[side] = null;
  }
  // 腰・背中と手を入れ替え
  swapEquip(slot, side) {
    const t = this.equip[slot]; this.equip[slot] = this.hands[side]; this.hands[side] = t;
  }
}
