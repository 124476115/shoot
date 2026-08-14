// 背景地面线与世界 y=0 投影对齐：鸟落到 y=0 时正好压着画面地面线。
// 相机位于原点平视 −Z，世界 y=0 恒投影到屏幕 h/2；背景地形顶线（地平线）
// 必须取同一值，否则下坠的鸟会在可见地面上方"空中爆炸"。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groundLineY, renderBackground } from '../js/render/background.js';
import { makeCamera, projectPoint } from '../js/core/camera.js';

const FOV = (60 * Math.PI) / 180;
const W = 800;
const H = 600;

test('地面线在屏幕正中（世界 y=0 平视投影到 h/2）', () => {
  assert.equal(groundLineY(H), H / 2);
});

test('任意深度的世界地面点 y=0 都投影到地面线上（落地即压线）', () => {
  const cam = makeCamera({ width: W, height: H, fovY: FOV });
  for (const d of [50, 106, 200, 320]) {
    const p = projectPoint(cam, 0, 0, -d);
    assert.ok(
      Math.abs(p.y - groundLineY(H)) < 0.5,
      `y=0 @ depth=${d} 投影 y=${p.y.toFixed(2)} 应等于地面线 ${groundLineY(H)}`,
    );
  }
});

// ---- 渲染器集成：地形顶线真的画在地面线附近 ----
function makeRecorder() {
  const calls = { lineTo: [], moveTo: [], fillStyle: [] };
  const ctx = new Proxy({}, {
    get(_, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
        return () => ({ addColorStop() {} });
      }
      if (prop === 'measureText') return () => ({ width: 0 });
      return (...args) => {
        if (prop === 'lineTo') calls.lineTo.push(args);
        if (prop === 'moveTo') calls.moveTo.push(args);
        return undefined;
      };
    },
    set(t, p, v) {
      if (p === 'fillStyle') calls.fillStyle.push(v);
      t[p] = v;
      return true;
    },
  });
  return { ctx, calls };
}

test('渲染器把地形顶线画在地面线附近（与 y=0 对齐，而非上方）', () => {
  const { ctx, calls } = makeRecorder();
  renderBackground(ctx, {
    width: W,
    height: H,
    bg: {
      id: 'test',
      skyTop: '#000000',
      skyBottom: '#123456',
      fog: '#333333',
      terrain: ['#aaaaaa', '#888888', '#666666'],
    },
  });
  // 每层地形以 lineTo(0, baseY) 开头，第一个即最远一层的地形顶线
  const top = calls.lineTo.find(([x]) => x === 0);
  assert.ok(top, '应绘制地形（lineTo(0, baseY)）');
  const tol = H * 0.05;
  assert.ok(
    Math.abs(top[1] - groundLineY(H)) <= tol,
    `地形顶线 y=${top[1].toFixed(1)} 应贴近地面线 ${groundLineY(H)}（容差 ${tol}）`,
  );
});
