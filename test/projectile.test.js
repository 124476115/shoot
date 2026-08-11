import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  makeProjectile,
  stepBallistic,
  GRAVITY,
  DRAG_K,
} from '../js/physics/projectile.js';

const G = 9.81;

test('无阻力竖直抛体的解析解一致', () => {
  const dt = 1 / 4000;
  const v0 = 40;
  const p = makeProjectile({ origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 1, z: 0 }, speed: v0, dragK: 0 });
  const T = 1.2;
  const steps = Math.round(T / dt);
  for (let i = 0; i < steps; i++) p.advance(dt);
  const expected = v0 * T - 0.5 * G * T * T;
  assert.ok(Math.abs(p.position.y - expected) < 0.5, `y=${p.position.y} vs ${expected}`);
});

test('水平发射：下坠与射程符合无阻力解析', () => {
  const dt = 1 / 4000;
  const muzzleY = 1.7;
  const speed = 300;
  const p = makeProjectile({
    origin: { x: 0, y: muzzleY, z: 0 },
    dir: { x: 0, y: 0, z: -1 },
    speed,
    dragK: 0,
  });
  let steps = 0;
  while (p.position.y > 0 && steps < 200000) {
    p.advance(dt);
    steps++;
  }
  const t = steps * dt;
  const expectedT = Math.sqrt((2 * muzzleY) / G);
  assert.ok(Math.abs(t - expectedT) < 0.01, `t=${t} vs ${expectedT}`);
  const expectedZ = -(speed * expectedT);
  assert.ok(Math.abs(p.position.z - expectedZ) < 3, `z=${p.position.z} vs ${expectedZ}`);
});

test('二次阻力存在终端速度', () => {
  // 竖直下落，阻力 k·v² 平衡重力 → v_term = sqrt(g/k)
  const k = 0.002;
  const dt = 1 / 4000;
  const p = makeProjectile({
    origin: { x: 0, y: 5000, z: 0 }, // 足够高让速度充分收敛到终端速度
    dir: { x: 0, y: -1, z: 0 },
    speed: 1,
    dragK: k,
  });
  for (let i = 0; i < 400000; i++) {
    p.advance(dt);
    if (p.position.y < 0) break;
  }
  const vTerm = Math.sqrt(GRAVITY / k);
  const v = p.velocity.y;
  assert.ok(Math.abs(v + vTerm) < 0.5, `v=${v} vs ${-vTerm}`);
});

test('阻力使水平弹速衰减', () => {
  const dt = 1 / 4000;
  const p = makeProjectile({
    origin: { x: 0, y: 1.7, z: 0 },
    dir: { x: 0, y: 0, z: -1 },
    speed: 300,
    dragK: DRAG_K,
  });
  for (let i = 0; i < 4000; i++) p.advance(dt); // 1 秒
  const v = Math.hypot(p.velocity.x, p.velocity.y, p.velocity.z);
  assert.ok(v < 300, `1s 后速度 ${v} < 300`);
  assert.ok(v > 200, `1s 后速度 ${v} > 200（阻力不至于过猛）`);
});

test('弹丸最终落回地面（y<0 终止）', () => {
  const dt = 1 / 4000;
  const p = makeProjectile({
    origin: { x: 0, y: 1.7, z: 0 },
    dir: { x: 0, y: 0.4, z: -1 },
    speed: 300,
    dragK: DRAG_K,
  });
  let steps = 0;
  while (p.position.y > 0 && steps < 2_000_000) {
    p.advance(dt);
    steps++;
  }
  assert.ok(steps < 2_000_000, '应能在有限步内落地');
  assert.ok(p.position.y <= 0);
});

test('stepBallistic 为确定性的纯更新', () => {
  const a = { x: 0, y: 0, z: 0 };
  const b = { x: 0, y: 0, z: 0 };
  const va = { x: 10, y: 20, z: -30 };
  const vb = { x: 10, y: 20, z: -30 };
  stepBallistic(a, va, 0.01, GRAVITY, 0.0008);
  stepBallistic(b, vb, 0.01, GRAVITY, 0.0008);
  assert.deepEqual(a, b);
  assert.deepEqual(va, vb);
});
