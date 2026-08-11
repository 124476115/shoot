import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../js/core/rng.js';
import { makePath, createBird } from '../js/physics/bird.js';
import { BIRD_TYPES } from '../js/core/levels.js';

test('路径：x 线性推进，y 正弦起伏', () => {
  const path = makePath({
    origin: { x: -30, y: 18, z: -220 },
    dir: { x: 0.3, y: 0, z: Math.sqrt(1 - 0.09) }, // 单位方向：x 分量为 0.3
    speed: 12,
    bobAmp: 4,
    bobFreq: 0.8,
    phase: 0,
  });
  const a = path.pointAt(0);
  const b = path.pointAt(5);
  assert.ok(Math.abs(b.x - a.x - 0.3 * 60) < 1e-6, `x 推进 ${b.x - a.x}`);
  assert.ok(Math.abs(b.z - a.z - Math.sqrt(1 - 0.09) * 60) < 1e-6, `z 推进 ${b.z - a.z}`);
  const ys = [];
  for (let t = 0; t <= 2; t += 0.05) ys.push(path.pointAt(t).y);
  const range = Math.max(...ys) - Math.min(...ys);
  assert.ok(range > 6, `y 起伏 ${range}`);
});

test('鸟沿路径飞行：速度不超过最大速度，且贴紧路径', () => {
  const path = makePath({
    origin: { x: -30, y: 18, z: -220 },
    dir: { x: 0.3, y: 0, z: 0.95 },
    speed: 14,
    bobAmp: 3,
    bobFreq: 0.7,
    phase: 0.3,
  });
  const bird = createBird({ type: BIRD_TYPES.duck, path, wind: { x: 0, y: 0, z: 0 } });
  bird.position = path.pointAt(0);
  bird.velocity = path.velocityAt(0);
  const dt = 1 / 120;
  for (let i = 0; i < 1200; i++) bird.update(dt, i / 120);
  const maxSpeed = bird.maxSpeed + 0.01;
  const sp = Math.hypot(bird.velocity.x, bird.velocity.y, bird.velocity.z);
  assert.ok(sp <= maxSpeed, `速度 ${sp} <= ${maxSpeed}`);
  const want = path.pointAt(10);
  const err = Math.hypot(bird.position.x - want.x, bird.position.y - want.y, bird.position.z - want.z);
  assert.ok(err < 0.5, `路径跟踪误差 ${err}`);
});

test('风使鸟偏航（物理合理）', () => {
  const path = makePath({
    origin: { x: 0, y: 18, z: -100 },
    dir: { x: 0, y: 0, z: 1 },
    speed: 12,
    bobAmp: 2,
    bobFreq: 0.5,
    phase: 0,
  });
  const calm = createBird({ type: BIRD_TYPES.duck, path, wind: { x: 0, y: 0, z: 0 } });
  const windy = createBird({ type: BIRD_TYPES.duck, path, wind: { x: 0, y: 0, z: 12 } });
  const dt = 1 / 60;
  for (let i = 0; i < 180; i++) {
    calm.update(dt, i / 60);
    windy.update(dt, i / 60);
  }
  const windShift = Math.abs(windy.position.z - calm.position.z);
  assert.ok(windShift > 8, `顺风偏移 ${windShift}`);
});

test('确定性：相同种子、相同输入 → 完全相同的轨迹', () => {
  const mk = () => {
    const path = makePath({
      origin: { x: -30, y: 18, z: -220 },
      dir: { x: 0.3, y: 0, z: 0.95 },
      speed: 14,
      bobAmp: 3,
      bobFreq: 0.7,
      phase: 0.3,
    });
    const bird = createBird({ type: BIRD_TYPES.sparrow, path, wind: { x: 2, y: 0, z: 1 } });
    bird.position = path.pointAt(0.4);
    bird.velocity = path.velocityAt(0.4);
    return bird;
  };
  const a = mk();
  const b = mk();
  for (let i = 0; i < 600; i++) {
    a.update(1 / 120, i / 120);
    b.update(1 / 120, i / 120);
  }
  assert.deepEqual(a.position, b.position);
  assert.deepEqual(a.velocity, b.velocity);
});

test('createRng 确定性且范围在 [0,1)', () => {
  const r1 = createRng(12345);
  const r2 = createRng(12345);
  const seq1 = Array.from({ length: 10 }, () => r1());
  const seq2 = Array.from({ length: 10 }, () => r2());
  assert.deepEqual(seq1, seq2);
  assert.ok(seq1.every((v) => v >= 0 && v < 1));
  const r3 = createRng(1);
  const r4 = createRng(2);
  assert.notDeepEqual(Array.from({ length: 5 }, () => r3()), Array.from({ length: 5 }, () => r4()));
});
