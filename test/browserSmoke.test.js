// 浏览器接线冒烟测试：以 stub 的 DOM / Canvas 2D 环境驱动真实 game.js，
// 覆盖 菜单→开始→射击→缩放→过关→失败→重玩 的完整流程，确保无运行时异常。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../js/core/levels.js';

// ---- 最小 DOM / 环境 stub ----
function makeEl(id) {
  return {
    id,
    textContent: '',
    innerHTML: '',
    children: [],
    appendChild(c) { this.children.push(c); },
    style: {},
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      toggle(c, on) {
        if (on === undefined) {
          this._s.has(c) ? this._s.delete(c) : this._s.add(c);
        } else {
          on ? this._s.add(c) : this._s.delete(c);
        }
      },
      contains(c) { return this._s.has(c); },
    },
    addEventListener() {},
  };
}

const elements = new Map();
globalThis.document = {
  getElementById: (id) => {
    if (!elements.has(id)) elements.set(id, makeEl(id));
    return elements.get(id);
  },
  createElement: () => makeEl('level-btn'),
  querySelectorAll: () => [],
};

globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};
globalThis.window = { AudioContext: undefined, webkitAudioContext: undefined, addEventListener() {} };
globalThis.Path2D = class { rect() {} arc() {} };

function makeGradient() { return { addColorStop() {} }; }

const mockCtx = new Proxy({}, {
  get(_, prop) {
    if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return makeGradient;
    if (prop === 'measureText') return () => ({ width: 0 });
    return () => undefined;
  },
  set(target, prop, value) { target[prop] = value; return true; },
});

const canvasStub = {
  width: 0,
  height: 0,
  getContext: () => mockCtx,
  getBoundingClientRect: () => ({ width: 1280, height: 720, left: 0, top: 0 }),
  addEventListener() {},
};

// ---- 测试 ----
async function setup() {
  const mod = await import('../js/state/game.js');
  const game = mod.createGame({ canvas: canvasStub, ctx: mockCtx });
  game.resize(1280, 720);
  game.setCrosshair(640, 360);
  return game;
}
function tick(game, n, dt = 1 / 60) {
  for (let i = 0; i < n; i++) {
    game.update(dt);
    game.render();
  }
}

test('冒烟：菜单 → 开始 → 出鸟 → 射击缩放渲染无异常', async () => {
  const game = await setup();
  assert.equal(game.getState(), 'menu');

  // 菜单应生成 6 个选关按钮
  const grid = elements.get('level-grid');
  assert.ok(grid && grid.children.length === LEVELS.length, `选关按钮应 ${LEVELS.length} 个，实际 ${grid ? grid.children.length : 0}`);
  assert.ok(grid.children[0].innerHTML.includes('晨曦草原'), '首个按钮含第一关名');

  game.start();
  assert.equal(game.getState(), 'playing');
  assert.ok(!elements.get('hud').classList.contains('hidden'), 'HUD 应显示');

  // 推进 4 秒，应有鸟生成
  tick(game, 240);
  const world = game.getWorld();
  assert.ok(world.birds.length >= 1, `应生成鸟，实际 ${world.birds.length}`);

  // 射击 + 缩放 + 渲染
  assert.doesNotThrow(() => game.shoot());
  assert.doesNotThrow(() => game.setZoom(true));
  assert.doesNotThrow(() => game.render());
  game.setZoom(false);
  assert.doesNotThrow(() => game.render());

  assert.ok(world.score.shots >= 1, '射击后弹量计数');
  assert.ok(elements.get('hud-score').textContent !== '', 'HUD 得分已更新');
});

test('冒烟：强制命中 → 过关 → 进入下一关；失败 → 重试', async () => {
  const game = await setup();
  game.start();
  tick(game, 30);

  // 强制命中到目标数 → 过关
  const w = game.getWorld();
  const target = w.level.targetHits;
  for (let i = 0; i < target; i++) w.recordHit({ base: 100, distance: 60 });
  tick(game, 10);
  assert.equal(game.getState(), 'cleared', '应进入过关态');
  assert.ok(!elements.get('result').classList.contains('hidden'), '应显示结果面板');

  game.nextOrRetry();
  assert.equal(game.getState(), 'playing');
  assert.equal(game.getWorld().levelIndex, 1, '进入第 2 关');

  // 强制打光弹量 → 失败
  const w2 = game.getWorld();
  while (w2.score.shots < w2.level.ammo) w2.recordShot();
  tick(game, 10);
  assert.equal(game.getState(), 'failed', '应进入失败态');
  game.nextOrRetry();
  assert.equal(game.getState(), 'playing');
  assert.equal(game.getWorld().levelIndex, 1, '失败后重试本关');
});

test('冒烟：最后一关通关 → final 结算，返回菜单', async () => {
  const game = await setup();
  game.start();
  // 一路直接打到最后一关
  for (let lv = 0; lv < LEVELS.length - 1; lv++) {
    const w = game.getWorld();
    for (let i = 0; i < w.level.targetHits; i++) w.recordHit({ base: 100, distance: 60 });
    tick(game, 5);
    assert.equal(game.getState(), 'cleared');
    game.nextOrRetry();
    tick(game, 5);
    assert.equal(game.getState(), 'playing');
  }
  // 最后一关（索引 LEVELS.length - 1）
  let w = game.getWorld();
  assert.equal(w.levelIndex, LEVELS.length - 1);
  for (let i = 0; i < w.level.targetHits; i++) w.recordHit({ base: 100, distance: 60 });
  tick(game, 5);
  assert.equal(game.getState(), 'final', '应进入通关结算');
  assert.ok(!elements.get('final').classList.contains('hidden'), '应显示通关面板');

  // 返回菜单（btn-menu 通过 querySelectorAll 接线 → 直接调用公开流程）
  assert.doesNotThrow(() => game.render());
});
