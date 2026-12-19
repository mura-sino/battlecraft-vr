// 箱(AABB)とボクセルの当たり判定。プレイヤーとモブで共用
import { BLOCKS } from './registry.js';

export function collides(world, x, y, z, hw, h) {
  for (let iy = Math.floor(y); iy <= Math.floor(y + h - 1e-4); iy++)
    for (let iz = Math.floor(z - hw); iz <= Math.floor(z + hw - 1e-4); iz++)
      for (let ix = Math.floor(x - hw); ix <= Math.floor(x + hw - 1e-4); ix++)
        if (world.isSolid(ix, iy, iz)) return true;
  return false;
}

// body: { pos, vel, hw, h, onGround, inWater }
export function moveBody(world, body, dt) {
  const p = body.pos, v = body.vel;
  const feet = world.getBlock(Math.floor(p.x), Math.floor(p.y + 0.4), Math.floor(p.z));
  body.inWater = BLOCKS[feet].liquid;
  if (body.inWater) { v.y -= 6 * dt; v.y = Math.max(v.y, -3); }
  else { v.y -= 26 * dt; v.y = Math.max(v.y, -40); }

  const wasGround = body.onGround;
  body.onGround = false;
  let hitWall = false, landedSpeed = 0, canStep = false;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) * dt / 0.2));
  for (let s = 0; s < steps; s++) {
    for (const ax of ['x', 'z', 'y']) {
      const dd = v[ax] * dt / steps;
      if (!dd) continue;
      p[ax] += dd;
      if (!collides(world, p.x, p.y, p.z, body.hw, body.h)) continue;
      if (ax !== 'y') {
        // 1ブロックの段差：モブと水中は自動で登る。プレイヤーは登れることだけ知らせる（ジャンプで登る）
        const free = !collides(world, p.x, p.y + 1.01, p.z, body.hw, body.h);
        if (free && ((body.autoStep !== false && wasGround) || body.inWater)) { p.y += 1.01; continue; }
        if (free && wasGround) canStep = true;
        p[ax] -= dd; v[ax] = 0; hitWall = true;
      } else {
        p.y -= dd;
        if (dd < 0) {
          const snap = Math.floor(p.y + dd) + 1;
          if (snap <= p.y && !collides(world, p.x, snap, p.z, body.hw, body.h)) p.y = snap;
          body.onGround = true; landedSpeed = -v.y;
        }
        v.y = 0;
      }
    }
  }
  return { hitWall, landedSpeed, canStep };
}
