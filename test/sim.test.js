import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createWorld,
  stepWorld,
  fireShot,
  applyHit,
  pickBirdAtScreen,
  spookBirds,
  isBirdVisible,
  BIRD_IMPACT_HEIGHT,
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

// ---- 特效 1：命中后向下坠 ----
test('被击落的鸟向下坠：保留水平动量，落地后移除并产生 impact 事件', () => {
  const world = makeWorld();
  const bird = world.placeBird({ type: BIRD_TYPES.duck, x: 0, y: 20, z: -120, vx: 4 });
  const x0 = bird.position.x;
  applyHit(world, bird);
  assert.ok(bird.falling, '击落后应进入下坠状态');

  const dt = 1 / 240;
  // 下坠初期：仍在世界对象中、高度下降、水平位置仍在推进
  for (let i = 0; i < 60; i++) stepWorld(world, dt); // 0.25s
  assert.ok(world.birds.includes(bird), '下坠过程中鸟应保留在世界中');
  assert.ok(bird.position.y < 20, `高度应下降，实际 ${bird.position.y}`);
  assert.ok(bird.position.x > x0, '应保留水平动量继续前进');
  assert.equal(bird.landed, false, '尚未落地');

  // 继续推进：接近地面（y ≤ BIRD_IMPACT_HEIGHT）时先触发 impact，尚未落地
  let guard = 0;
  while (!bird.impacted && guard++ < 500) stepWorld(world, dt);
  const impactEvt = world.events.find((e) => e.type === 'impact');
  assert.ok(impactEvt, '接近地面时应产生 impact 事件');
  assert.ok(bird.position.y <= BIRD_IMPACT_HEIGHT, '触发时高度应已进入近地阈值');
  assert.ok(impactEvt.point.y > 0, 'impact 位置应略高于地面');
  assert.ok(!bird.landed, '触发 impact 时尚未落地');
  assert.ok(world.birds.includes(bird), '触发 impact 后鸟仍在坠落中');

  // 继续推进直到落地（t = sqrt(2*20/28) ≈ 1.2s）
  while (!bird.landed && guard++ < 500) stepWorld(world, dt);
  assert.ok(bird.landed, '鸟应最终落地');
  assert.equal(bird.position.y, 0, '落地高度归零');
  assert.ok(!world.birds.includes(bird), '落地后鸟应被移除');
});

test('坠落中的鸟保持可见（isBirdVisible），落地后不再可见', () => {
  const world = makeWorld();
  const bird = world.placeBird({ type: BIRD_TYPES.duck, x: 0, y: 20, z: -120 });
  assert.ok(isBirdVisible(bird), '活鸟应可见');
  applyHit(world, bird);
  assert.ok(!bird.alive, '被击落后 alive 为 false');
  assert.ok(isBirdVisible(bird), '但坠落中的鸟仍应可见（渲染循环不可跳过它）');

  const dt = 1 / 240;
  let guard = 0;
  while (!bird.landed && guard++ < 600) stepWorld(world, dt);
  assert.equal(isBirdVisible(bird), false, '落地后应不再绘制');
});

// ---- 特效 2：近距射击受惊 ----
test('近距射击惊吓：弹道射线旁的鸟受惊、远处鸟不受；产生 spook 事件并横向跳飞', () => {
  const world = makeWorld();
  // 两只鸟：一只距射线 ~5.4m（近），一只 ~40m（远）
  const near = world.placeBird({ type: BIRD_TYPES.duck, x: 2, y: 5, z: -120, vx: 8 });
  const far = world.placeBird({ type: BIRD_TYPES.duck, x: -40, y: 5, z: -120, vx: 8 });

  // 弹道：从原点沿 +Z（经过 x≈0,y≈5 附近）
  spookBirds(world, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, 10);
  assert.ok(near.spooked, '靠近弹道的鸟应受惊');
  assert.ok(!far.spooked, '远离弹道的鸟不受影响');
  assert.ok(world.events.some((e) => e.type === 'spook'), '受惊应产生 spook 事件（"!"提示）');
  assert.ok(Math.abs(near.jinkVX) > 0, '受惊应获得横向跳飞速度');
});

test('受惊期间路径时间加速推进，时长结束后恢复常速', () => {
  const world = makeWorld();
  const near = world.placeBird({ type: BIRD_TYPES.duck, x: 2, y: 5, z: -120, vx: 8 });
  const far = world.placeBird({ type: BIRD_TYPES.duck, x: -40, y: 5, z: -120, vx: 8 });
  const nearX0 = near.position.x;
  const farX0 = far.position.x;
  spookBirds(world, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, 10);

  const dt = 1 / 240;
  // 受惊期间（0.5s < 1.6s）：受惊鸟推进更快
  for (let i = 0; i < 120; i++) stepWorld(world, dt);
  assert.ok(near.spooked, '0.5s 后仍在受惊期');
  assert.ok(near.position.x - nearX0 > far.position.x - farX0, '受惊鸟应推进更快');
  assert.ok(near.age > far.age, '受惊鸟的"路径时间"推进更快');

  // 受惊结束（累计 >2.5s）恢复常速
  for (let i = 0; i < 480; i++) stepWorld(world, dt);
  assert.equal(near.spooked, false, '受惊结束后恢复平静');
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
