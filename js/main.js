// 入口：画布初始化、输入接线、主循环。
import { createGame } from './state/game.js';

const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');

let dpr = Math.max(1, window.devicePixelRatio || 1);

function resize() {
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  game.resize(rect.width, rect.height);
}

const game = createGame({ canvas, ctx });
resize();
window.addEventListener('resize', resize);

// 鼠标：移动瞄准 / 左键射击 / 右键缩放
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  game.setCrosshair(e.clientX - rect.left, e.clientY - rect.top);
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
