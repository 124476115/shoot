// 自动关卡切换测试：验证过关后自动进入下一关、失败后自动返回菜单、最终关通关后自动返回菜单。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../js/core/levels.js';

// ---- 最小 DOM / 环境 stub（复用 browserSmoke 模式）----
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

// ---- 辅助 ----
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

// ---- 测试 ----

test('过关后自动切换到下一关（2.5 秒倒计时）', async () => {
  const game = await setup();
  game.start();
  tick(game, 30);

  // 强制命中到目标数 → 过关
  const w = game.getWorld();
  for (let i = 0; i < w.level.targetHits; i++) w.recordHit({ base: 100, distance: 60 });
  tick(game, 5);
  assert.equal(game.getState(), 'cleared', '应进入过关态');

  // 按钮文本应含倒计时
  const btn = elements.get('btn-next');
  assert.match(btn.textContent, /进入下一关/, '按钮应显示"进入下一关"');
  assert.match(btn.textContent, /\d/, '按钮应含倒计时数字');

  // 推进不到 2.5 秒，仍处于 cleared
  tick(game, 120); // 2 秒
  assert.equal(game.getState(), 'cleared', '2 秒后仍为 cleared');

  // 推进超过 2.5 秒，自动进入下一关
  tick(game, 40); // 累计约 2.67 秒
  assert.equal(game.getState(), 'playing', '2.5 秒后应自动进入下一关');
  assert.equal(game.getWorld().levelIndex, 1, '应在第 2 关');
});

test('失败后自动返回主菜单（3.0 秒倒计时）', async () => {
  const game = await setup();
  game.start();
  tick(game, 30);

  // 强制打光弹量 → 失败
  const w = game.getWorld();
  while (w.score.shots < w.level.ammo) w.recordShot();
  tick(game, 5);
  assert.equal(game.getState(), 'failed', '应进入失败态');

  // 按钮文本应含倒计时
  const btn = elements.get('btn-next');
  assert.match(btn.textContent, /返回菜单/, '按钮应显示"返回菜单"');

  // 推进不到 3 秒，仍处于 failed
  tick(game, 150); // 2.5 秒
  assert.equal(game.getState(), 'failed', '2.5 秒后仍为 failed');

  // 推进超过 3 秒，自动返回菜单
  tick(game, 40); // 累计约 3.17 秒
  assert.equal(game.getState(), 'menu', '3 秒后应自动返回主菜单');
});

test('最终关通关后自动返回主菜单（4.0 秒倒计时）', async () => {
  const game = await setup();
  game.start();

  // 一路打到最后一关
  for (let lv = 0; lv < LEVELS.length - 1; lv++) {
    const w = game.getWorld();
    for (let i = 0; i < w.level.targetHits; i++) w.recordHit({ base: 100, distance: 60 });
    tick(game, 5);
    assert.equal(game.getState(), 'cleared');
    // 不手动点 nextOrRetry，让自动计时器触发
    tick(game, 160); // > 2.5s 自动进入下一关
    assert.equal(game.getState(), 'playing', `第 ${lv + 1} 关后应自动进入下一关`);
  }

  // 最后一关（索引 LEVELS.length - 1）
  const w = game.getWorld();
  assert.equal(w.levelIndex, LEVELS.length - 1, '应在最终关');
  for (let i = 0; i < w.level.targetHits; i++) w.recordHit({ base: 100, distance: 60 });
  tick(game, 5);
  assert.equal(game.getState(), 'final', '应进入通关结算');

  // 按钮文本应含倒计时
  const btn = elements.get('btn-play-again');
  assert.match(btn.textContent, /返回菜单/, '按钮应显示"返回菜单"');

  // 推进不到 4 秒，仍处于 final
  tick(game, 200); // 约 3.33 秒
  assert.equal(game.getState(), 'final', '3.3 秒后仍为 final');

  // 推进超过 4 秒，自动返回菜单
  tick(game, 50); // 累计约 4.17 秒
  assert.equal(game.getState(), 'menu', '4 秒后应自动返回主菜单');
});

test('手动点击按钮时立即切换且取消自动计时', async () => {
  const game = await setup();
  game.start();
  tick(game, 30);

  // 过关
  const w = game.getWorld();
  for (let i = 0; i < w.level.targetHits; i++) w.recordHit({ base: 100, distance: 60 });
  tick(game, 5);
  assert.equal(game.getState(), 'cleared');

  // 手动点击下一关
  game.nextOrRetry();
  assert.equal(game.getState(), 'playing', '手动点击应立即进入下一关');
  assert.equal(game.getWorld().levelIndex, 1);

  // 再推进很久不应自动跳关（计时器应已清除）
  tick(game, 300); // 5 秒
  assert.equal(game.getState(), 'playing', '手动切换后不应有残留的自动计时');
});
