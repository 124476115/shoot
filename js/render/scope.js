// 瞄准镜与准星：普通视图为十字准星；右键/Shift 进入放大瞄准镜（圆镜 + 密位刻度 + 暗角）。

import { rayFromScreen } from '../core/camera.js';

// 准星（普通视图）
export function drawCrosshair(ctx, x, y, size = 26, color = '#e8f6ff') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 3;
  const gap = 6;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ctx.beginPath();
    ctx.moveTo(x + dx * gap, y + dy * gap);
    ctx.lineTo(x + dx * size, y + dy * size);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 放大瞄准镜覆盖层（镜体跟随准星，即玩家移动镜筒指向）
export function drawScope(ctx, w, h, crossX, crossY, zoom) {
  const cx = crossX;
  const cy = crossY;
  const R = Math.min(w, h) * 0.44;

  // 镜外暗角
  ctx.save();
  const path = new Path2D();
  path.rect(0, 0, w, h);
  path.arc(cx, cy, R, 0, Math.PI * 2, true);
  ctx.fillStyle = 'rgba(0,0,0,0.82)';
  ctx.fill(path, 'evenodd');

  // 镜框
  ctx.strokeStyle = '#1b2733';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 镜内微光（轻微提升对比）
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  glow.addColorStop(0, 'rgba(255,255,255,0.06)');
  glow.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

  // 十字分划（密位刻度）
  ctx.strokeStyle = 'rgba(20,30,40,0.85)';
  ctx.lineWidth = 2;
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 0;
  // 主十字
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * R * 0.04, cy + dy * R * 0.04);
    ctx.lineTo(cx + dx * R * 0.9, cy + dy * R * 0.9);
    ctx.stroke();
  }
  // 细十字
  ctx.strokeStyle = 'rgba(40,60,80,0.55)';
  ctx.lineWidth = 1;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * R * 0.9, cy + dy * R * 0.9);
    ctx.lineTo(cx + dx * R, cy + dy * R);
    ctx.stroke();
  }
  // 密位刻度
  ctx.strokeStyle = 'rgba(30,45,60,0.8)';
  ctx.lineWidth = 1.6;
  for (let i = 1; i < 10; i++) {
    const a = (i / 10) * Math.PI; // 上半/下半刻度
    for (const s of [-1, 1]) {
      const r0 = R * 0.55;
      const r1 = i % 5 === 0 ? R * 0.63 : R * 0.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a * s) * r0, cy + Math.sin(a * s) * r0 * 0.6);
      ctx.lineTo(cx + Math.cos(a * s) * r1, cy + Math.sin(a * s) * r1 * 0.6);
      ctx.stroke();
    }
  }
  // 中心点
  ctx.fillStyle = 'rgba(10,20,30,0.9)';
  ctx.beginPath();
  ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

// 根据准星屏幕位置计算瞄准方向（供射击）
export function aimFromCrosshair(camera, x, y) {
  return rayFromScreen(camera, x, y);
}
