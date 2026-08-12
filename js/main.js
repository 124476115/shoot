// 入口：画布初始化、输入接线、主循环。
import { createGame } from './state/game.js';

// 固定内部渲染分辨率（1920×1080），与显示尺寸、设备像素比无关。
// 显示层由 CSS 拉伸到全屏（见 css/style.css #scene { width:100%; height:100% }），
// 因此高分辨率屏幕（大 dpr/大窗口）不会提高 Canvas 渲染负载。
const RENDER_W = 1920;
const RENDER_H = 1080;

const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');

canvas.width = RENDER_W;
canvas.height = RENDER_H;
ctx.setTransform(1, 0, 0, 1, 0, 0);

const game = createGame({ canvas, ctx });
game.resize(RENDER_W, RENDER_H);

// 鼠标：移动瞄准 / 左键射击 / 右键缩放
// CSS 像素 → 内部 1920×1080 逻辑坐标（按两轴独立比例换算，兼容非 16:9 拉伸）
function toInternal(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const sx = rect.width > 0 ? RENDER_W / rect.width : 1;
  const sy = rect.height > 0 ? RENDER_H / rect.height : 1;
  return {
    x: (clientX - rect.left) * sx,
    y: (clientY - rect.top) * sy,
  };
}

canvas.addEventListener('mousemove', (e) => {
  const p = toInternal(e.clientX, e.clientY);
  game.setCrosshair(p.x, p.y);
});
canvas.addEventListener('mousedown', (e) => {
  if (e.button === 0) game.shoot();
  else if (e.button === 2) game.setZoom(true);
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 2) game.setZoom(false);
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

// 键盘：Shift 保持缩放
window.addEventListener('keydown', (e) => {
  if (e.key === 'Shift') game.setZoom(true);
});
window.addEventListener('keyup', (e) => {
  if (e.key === 'Shift') game.setZoom(false);
});

// 主循环
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt);
  game.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
