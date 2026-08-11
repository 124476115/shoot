import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  closestPointOnSegment,
  segmentHitsSphere,
  sweptHit,
} from '../js/physics/hitTest.js';

test('线段穿过球心 → 命中', () => {
  const p0 = { x: -10, y: 0, z: 0 };
  const p1 = { x: 10, y: 0, z: 0 };
  assert.equal(segmentHitsSphere(p0, p1, { x: 0, y: 0, z: 0 }, 1), true);
});

test('线段远离球 → 不命中', () => {
  const p0 = { x: -10, y: 0, z: 0 };
  const p1 = { x: 10, y: 0, z: 0 };
  assert.equal(segmentHitsSphere(p0, p1, { x: 0, y: 3, z: 0 }, 1), false);
});

test('最近点在端点、距离略大于半径 → 不命中（擦边过）', () => {
  const p0 = { x: 0, y: 0, z: 0 };
  const p1 = { x: 0, y: 0, z: 10 };
  assert.equal(segmentHitsSphere(p0, p1, { x: 2.1, y: 0, z: 0 }, 2), false);
  assert.equal(segmentHitsSphere(p0, p1, { x: 2, y: 0, z: 0 }, 2), true, '相切算命中');
});

test('closestPointOnSegment：投影点夹在段内', () => {
  const c = closestPointOnSegment({ x: 5, y: 5, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 });
  assert.ok(Math.abs(c.x - 5) < 1e-9 && Math.abs(c.y) < 1e-9);
});

test('sweptHit 在子弹大步长下不穿透漏判', () => {
  // 子弹两步间跨过整个球体，仍应命中
  const before = { x: -100, y: 0, z: 0 };
  const after = { x: 100, y: 0, z: 0 };
  assert.equal(sweptHit(before, after, { x: 0, y: 0, z: 0 }, 5), true);
});

test('sweptHit 高速掠过（最近距离>半径）→ 不命中', () => {
  const before = { x: -100, y: 20, z: 0 };
  const after = { x: 100, y: 20, z: 0 };
  assert.equal(sweptHit(before, after, { x: 0, y: 0, z: 0 }, 5), false);
});
