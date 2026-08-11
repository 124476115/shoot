import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createScore,
  recordShot,
  recordHit,
  distanceBonus,
} from '../js/core/scoring.js';

test('distanceBonus：50 米内无奖励，每 10 米 +1', () => {
  assert.equal(distanceBonus(30), 0);
  assert.equal(distanceBonus(50), 0);
  assert.equal(distanceBonus(70), 2);
  assert.equal(distanceBonus(105), 5);
  assert.equal(distanceBonus(50.1), 0, '不足 10 米舍去');
});

test('命中：基础分 + 距离奖励，首击连击为 1 倍', () => {
  const s = createScore();
  const pts = recordHit(s, { base: 100, distance: 70 });
  assert.equal(pts, 102); // 100 + 2
  assert.equal(s.score, 102);
  assert.equal(s.combo, 1);
  assert.equal(s.hits, 1);
  assert.equal(s.maxCombo, 1);
});

test('连击成倍递增，封顶 5 倍', () => {
  const s = createScore();
  const points = [];
  for (let i = 0; i < 7; i++) {
    points.push(recordHit(s, { base: 100, distance: 40 }));
  }
  assert.deepEqual(points, [100, 200, 300, 400, 500, 500, 500]);
  assert.equal(s.combo, 5, '封顶');
  assert.equal(s.maxCombo, 5);
});

test('脱靶重置连击', () => {
  const s = createScore();
  recordHit(s, { base: 100, distance: 40 });
  recordHit(s, { base: 100, distance: 40 });
  assert.equal(s.combo, 2);
  recordShot(s); // 射出一发未命中
  assert.equal(s.combo, 0);
  assert.equal(s.shots, 1);
  const pts = recordHit(s, { base: 100, distance: 40 });
  assert.equal(pts, 100, '连击重置后恢复 1 倍');
  assert.equal(s.combo, 1);
});

test('统计字段：命中率与平均距离', () => {
  const s = createScore();
  recordShot(s);
  recordShot(s);
  recordHit(s, { base: 150, distance: 80 });
  assert.equal(s.shots, 2);
  assert.equal(s.hits, 1);
  assert.equal(s.accuracy, 0.5);
  assert.equal(s.totalDistance, 80);
  assert.equal(s.avgDistance, 80);
});
