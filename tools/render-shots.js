// 开发工具：用 @napi-rs/canvas 渲染真实游戏画面到 PNG，供人工/自动化视觉检查。
// 用法：node tools/render-shots.js <输出目录，默认 /tmp/game-shots>
import { createCanvas } from '@napi-rs/canvas';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const outDir = process.argv[2] || '/tmp/game-shots';
mkdirSync(outDir, { recursive: true });

// ---- 最小 DOM 环境（复用冒烟测试思路）----
function makeEl(id) {
  return {
    id, textContent: '', style: {},
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      toggle(c, on) {
        if (on === undefined) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); }
        else { on ? this._s.add(c) : this._s.delete(c); }
      },
    },
    addEventListener() {},
  };
}
globalThis.document = {
  getElementById: (id) => makeEl(String(id).replace(/^#/, '')),
  querySelectorAll: () => [],
};
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.window = { AudioContext: undefined, addEventListener() {} };
globalThis.Path2D = (await import('@napi-rs/canvas')).Path2D;

const { createGame } = await import('../js/state/game.js');

const W = 1280;
const H = 720;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
const game = createGame({ canvas, ctx });
game.resize(W, H);

function save(name) {
  writeFileSync(join(outDir, name), canvas.toBuffer('image/png'));
  console.log('saved', name);
}

// 1) 主菜单
game.setCrosshair(W / 2, H * 0.45);
game.render();
save('00-menu.png');

// 2) 逐关截图（带飞鸟）
game.start();
for (let lv = 0; lv < 6; lv++) {
  for (let i = 0; i < 200; i++) game.update(1 / 60); // 3.3s，出鸟且 intro 淡出
  game.setCrosshair(W / 2, H * 0.4);
  game.render();
  save(`0${lv + 1}-level${lv + 1}.png`);
  if (lv === 5) break;
  const w = game.getWorld();
  for (let i = 0; i < w.level.targetHits; i++) w.recordHit({ base: 100, distance: 60 });
  for (let i = 0; i < 6; i++) game.update(1 / 60);
  game.nextOrRetry();
}

// 3) 射击瞬间（枪口火光 + 曳光）
game.setZoom(false);
game.setCrosshair(W / 2, H * 0.42);
game.shoot();
game.update(1 / 60);
game.update(1 / 60);
game.render();
save('08-shot.png');

// 4) 放大瞄准镜
game.setZoom(true);
game.render();
save('09-zoom.png');

// 5) 命中特效（羽毛粒子）
const w = game.getWorld();
const bird = w.birds[0];
if (bird) {
  w.placeBird?.({ type: bird.type, x: bird.position.x, y: bird.position.y, z: bird.position.z - 10 });
  // 制造一次命中事件驱动羽毛
  w.recordHit({ base: 100, distance: 90 });
  bird.alive = false;
}
game.setZoom(false);
game.setCrosshair(W / 2, H * 0.42);
game.shoot();
for (let i = 0; i < 3; i++) game.update(1 / 60);
game.render();
save('10-hiteffects.png');

console.log('done →', outDir);
