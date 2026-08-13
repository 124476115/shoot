import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, BIRD_TYPES, getLevel } from '../js/core/levels.js';

test('共有 8 个关卡', () => {
  assert.equal(LEVELS.length, 8);
});

test('每关都有完整配置字段', () => {
  for (const L of LEVELS) {
    assert.ok(L.id && L.name && L.background && L.background.skyTop, L.id);
    assert.equal(typeof L.birdSpeed, 'number');
    assert.equal(typeof L.spawnInterval, 'number');
    assert.equal(typeof L.ammo, 'number');
    assert.equal(typeof L.targetHits, 'number');
    assert.ok(L.spawnInterval > 0);
    assert.ok(L.ammo > 0);
    assert.ok(L.targetHits > 0);
    const w = L.typeWeights;
    const sum = Object.values(w).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `${L.id} 类型权重和为 1`);
    assert.ok(Object.keys(w).every((k) => Object.hasOwn(BIRD_TYPES, k)), `${L.id} 类型已知`);
  }
});

test('难度单调递增：速度不降、出鸟间隔不升、目标命中不降', () => {
  for (let i = 1; i < LEVELS.length; i++) {
    assert.ok(LEVELS[i].birdSpeed >= LEVELS[i - 1].birdSpeed, `速度 L${i}`);
    assert.ok(LEVELS[i].spawnInterval <= LEVELS[i - 1].spawnInterval, `间隔 L${i}`);
    assert.ok(LEVELS[i].targetHits >= LEVELS[i - 1].targetHits, `目标 L${i}`);
  }
});

test('弹量随难度不增加', () => {
  for (let i = 1; i < LEVELS.length; i++) {
    assert.ok(LEVELS[i].ammo <= LEVELS[i - 1].ammo, `弹量 L${i}`);
  }
});

test('每关背景不同', () => {
  const keys = LEVELS.map((L) => L.background.id);
  assert.equal(new Set(keys).size, LEVELS.length, '背景 id 各不相同');
  const skyTops = new Set(LEVELS.map((L) => L.background.skyTop));
  assert.ok(skyTops.size >= 4, '天空色调至少有 4 种不同');
});

test('高关卡麻雀(快速小目标)占比不低', () => {
  const first = LEVELS[0];
  const last = LEVELS[LEVELS.length - 1];
  assert.ok(
    last.typeWeights.sparrow >= first.typeWeights.sparrow,
    '最后一关麻雀占比不低于第一关'
  );
});

test('BIRD_TYPES 有合理物理参数', () => {
  for (const t of Object.values(BIRD_TYPES)) {
    assert.ok(t.radius > 0, '半径>0');
    assert.ok(t.maxSpeed > 0, '最大速度>0');
    if (!t.isBomb) assert.ok(t.baseScore > 0, '基础分>0（炸弹除外）');
  }
  assert.ok(BIRD_TYPES.duck.radius > BIRD_TYPES.sparrow.radius, '鸭子比麻雀大');
  assert.ok(BIRD_TYPES.eagle.radius > BIRD_TYPES.duck.radius, '老鹰比鸭子大');
  assert.ok(BIRD_TYPES.bomb.isBomb, '炸弹标记');
});

test('getLevel 越界处理', () => {
  assert.equal(getLevel(0).id, LEVELS[0].id);
  assert.equal(getLevel(99).id, LEVELS[LEVELS.length - 1].id);
});
