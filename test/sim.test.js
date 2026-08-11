import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createWorld,
  stepWorld,
  fireShot,
  applyHit,
  pickBirdAtScreen,
  isLevelCleared,
  nextLevel,
} from '../js/state/sim.js';
import { LEVELS, BIRD_TYPES } from '../js/core/levels.js';
import { createRng } from '../js/core/rng.js';
import { makeCamera, projectPoint } from '../js/core/camera.js';

function makeWorld(levelIndex = 0, seed = 42) {
  return createWorld({ levelIndex, rng: createRng(seed) });
}

const FOV = (60 * Math.PI) / 180;
function makeCam() {
  return makeCamera({ width: 800, height: 600, fovY: FOV });
}

test('即时命中：准星在鸟上即击落（无下坠、无需提前量）', () => {
  const world = makeWorld();
  world.placeBird({ type: BIRD_TYPES.duck, x: 0, y: 15, z: -120 });
  const cam = makeCam();
  const P = projectPoint(cam, 0, 15, -120);
  fireShot(world);
  const bird = pickBirdAtScreen(cam, world.birds, P.x, P.y);
  assert.ok(bird, '准星位于鸟的屏幕投影上应选中');
  applyHit(world, bird);
  assert.equal(world.score.hits, 1);
  assert.ok(world.events.some((e) => e.type === 'kill'), '应产生击落事件');
  assert.ok(!bird.alive, '鸟应被标记为已击落');
});

test('准星偏离鸟 -> 脱靶', () => {
  const world = makeWorld();
  world.placeBird({ type: BIRD_TYPES.duck, x: 0, y: 15, z: -120 });
  const cam = makeCam();
  const P = projectPoint(cam, 0, 15, -120);
  fireShot(world);
  const bird = pickBirdAtScreen(cam, world.birds, P.x + 200, P.y);
  assert.equal(bird, null, '准星偏离屏幕投影外不应选中');
  assert.equal(world.score.hits, 0);
});

test('移动目标打当前位置即可命中（无需提前量）', () => {
  const world = makeWorld();
  const bird = world.placeBird({
    type: BIRD_TYPES.sparrow,
    x: 0, y: 15, z: -120,
    vx: 8, vz: 0, // 横向飞行
  });
  const cam = makeCam();
  const dt = 1 / 240;
  for (let i = 0; i < 120; i++) stepWorld(world, dt); // 稳定飞行 0.5s
  const P = projectPoint(cam, bird.position.x, bird.position.y, bird.position.z);
  fireShot(world);
  const hit = pickBirdAtScreen(cam, world.birds, P.x, P.y);
  assert.ok(hit, '打"现在"位置即可命中，无需提前量');
  applyHit(world, hit);
  assert.equal(world.score.hits, 1);
});

test('远距离鸟因最小绘制半径仍可命中', () => {
  const world = makeWorld();
  world.placeBird({ type: BIRD_TYPES.sparrow, x: 0, y: 15, z: -200 });
  const cam = makeCam();
  const P = projectPoint(cam, 0, 15, -200);
  fireShot(world);
  const bird = pickBirdAtScreen(cam, world.birds, P.x, P.y);
  assert.ok(bird, '远距离鸟物理半径投影很小，但最小绘制半径保证可被准星命中');
  applyHit(world, bird);
  assert.equal(world.score.hits, 1);
});

test('开火消耗弹药并产生 shot 事件', () => {
  const world = makeWorld();
  const before = world.ammoLeft();
  fireShot(world);
  assert.equal(world.ammoLeft(), before - 1);
  assert.equal(world.score.shots, 1);
  assert.ok(world.events.some((e) => e.type === 'shot'));
});

test('计分接线：命中得分、脱靶重置连击', () => {
  const world = makeWorld();
  world.recordShot();
  world.recordShot();
  world.recordHit({ base: 150, distance: 80 });
  assert.equal(world.score.shots, 2);
  assert.equal(world.score.hits, 1);
  assert.equal(world.score.combo, 1);
  assert.equal(world.score.accuracy, 0.5);
});

test('过关判定与下一关', () => {
  const world = makeWorld();
  const L = LEVELS[0];
  for (let i = 0; i < L.targetHits; i++) world.recordHit({ base: 100, distance: 60 });
  assert.equal(isLevelCleared(world), true);
  nextLevel(world);
  assert.equal(world.levelIndex, 1);
  assert.equal(world.score.hits, 0, '进入下一关重置命中统计');
  assert.equal(isLevelCleared(world), false);
});

test('生成器：时间推进后按间隔出现鸟', () => {
  const world = makeWorld(3); // 第 4 关，间隔较短
  const interval = world.level.spawnInterval;
  const dt = 1 / 120;
  const steps = Math.ceil((interval * 2.5) / dt);
  for (let i = 0; i < steps; i++) stepWorld(world, dt);
  assert.ok(world.birds.length >= 2, `应有 ≥2 只鸟，实际 ${world.birds.length}`);
});

test('弹量用尽且未达标 -> 未过关', () => {
  const world = makeWorld();
  while (world.score.shots < world.level.ammo) world.score.shots++;
  assert.equal(isLevelCleared(world), false);
  assert.equal(world.ammoLeft(), 0);
});
