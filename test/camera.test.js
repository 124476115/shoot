import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCamera, rayFromScreen, projectPoint } from '../js/core/camera.js';

const CAM = { width: 1280, height: 720, fovY: (60 * Math.PI) / 180 };

test('正视前方的点投影到屏幕中心', () => {
  const c = makeCamera(CAM);
  const p = projectPoint(c, 0, 0, -100);
  assert.ok(p.visible);
  assert.ok(Math.abs(p.x - 640) < 1e-6, `x=${p.x}`);
  assert.ok(Math.abs(p.y - 360) < 1e-6, `y=${p.y}`);
});

test('距离减半时投影尺寸放大一倍', () => {
  const c = makeCamera(CAM);
  const a = projectPoint(c, 5, 0, -100);
  const b = projectPoint(c, 5, 0, -50);
  const scaleA = a.scale;
  const scaleB = b.scale;
  assert.ok(Math.abs(scaleB - scaleA * 2) < 1e-9, `scale ${scaleA} vs ${scaleB}`);
});

test('屏幕中心反投影为 -Z 方向', () => {
  const c = makeCamera(CAM);
  const d = rayFromScreen(c, 640, 360);
  assert.ok(Math.abs(d.x) < 1e-9 && Math.abs(d.y) < 1e-9 && d.z < 0);
  const len = Math.hypot(d.x, d.y, d.z);
  assert.ok(Math.abs(len - 1) < 1e-9, '单位向量');
});

test('投影→反投影往返一致（方向平行）', () => {
  const c = makeCamera(CAM);
  const p = { x: 120, y: -30, z: -200 };
  const s = projectPoint(c, p.x, p.y, p.z);
  const d = rayFromScreen(c, s.x, s.y);
  // d 与 p 平行（方向一致）⇔ 叉积为零
  const cx = d.y * p.z - d.z * p.y;
  const cy = d.z * p.x - d.x * p.z;
  const cz = d.x * p.y - d.y * p.x;
  const cross = Math.hypot(cx, cy, cz);
  assert.ok(cross < 1e-6, `cross=${cross}`);
});

test('视口外的点 visible=false', () => {
  const c = makeCamera(CAM);
  const p = projectPoint(c, -5000, 0, -1);
  assert.equal(p.visible, false);
});

test('缩放(瞄准镜)后 FOV 变小、投影更放大', () => {
  const c = makeCamera(CAM);
  c.setZoom(2);
  const p = projectPoint(c, 5, 0, -100);
  const c2 = makeCamera(CAM);
  const p0 = projectPoint(c2, 5, 0, -100);
  assert.ok(Math.abs(p.x - 640) > Math.abs(p0.x - 640), '放大后偏移更大');
});
