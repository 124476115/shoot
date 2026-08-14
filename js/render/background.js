// 分层背景渲染：天空渐变、日月与光晕、星空、三层视差地形、大气雾。
// 每关由 levels.js 的 background 配置驱动。

// 世界地面 y=0 在屏幕上的投影线：相机位于原点平视 −Z，y=0 恒投影到 h/2。
// 背景地平线（地形顶线）必须取此值，鸟落到 y=0 时才正好压着画面地面线；
// 否则下坠的鸟会在可见地面上方"空中爆炸"，观感不像触地。
export function groundLineY(h) {
  return h * 0.5;
}

// 确定性山脊线：多层正弦叠加（相位由关卡种子决定），平滑且每关不同
function ridge(x, seed, amp, freq) {
  const u = x * freq;
  return (
    Math.sin(u * 1.0 + seed * 1.7) * amp +
    Math.sin(u * 2.3 + seed * 3.1) * amp * 0.5 +
    Math.sin(u * 4.7 + seed * 5.3) * amp * 0.25
  );
}

// 填充一层地形轮廓：底部到 screenH，顶部沿基线起伏
function drawTerrainLayer(ctx, w, h, baseY, amp, seed, color) {
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, baseY);
  const step = 24;
  for (let x = 0; x <= w; x += step) {
    ctx.lineTo(x, baseY + ridge(x, seed, amp, 0.004));
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

// 星星（仅夜晚）
function drawStars(ctx, w, h, seed, time) {
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const sx = (Math.sin(i * 127.1 + seed * 311.7) * 0.5 + 0.5) * w;
    const sy = (Math.sin(i * 269.5 + seed * 74.7) * 0.5 + 0.5) * h * 0.6;
    const tw = 0.5 + 0.5 * Math.sin(time * 2 + i * 1.3);
    const r = 0.6 + 0.9 * tw;
    ctx.globalAlpha = 0.25 + 0.6 * tw;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// 可选云层：横向飘移的椭圆云带，位置/数量由关卡种子确定性生成
function drawClouds(ctx, w, h, clouds, time, seed) {
  if (!clouds || !clouds.length) return;
  ctx.save();
  for (const c of clouds) {
    const cy = c.y * h;
    const n = c.count || 6;
    const span = w * 1.6;
    for (let i = 0; i < n; i++) {
      const ph = i * 1.618 + seed * 100;
      const bx = (((i / n) * span + time * (c.speed || 10) + ph * 91) % span + span) % span - w * 0.3;
      const bw = w * (0.14 + 0.07 * (Math.sin(ph * 3.1) * 0.5 + 0.5));
      const bh = h * (0.018 + 0.01 * (Math.sin(ph * 5.7) * 0.5 + 0.5));
      const by = cy + Math.sin(ph * 2.3) * h * 0.02;
      ctx.globalAlpha = (c.alpha ?? 0.5) * (0.8 + 0.2 * Math.sin(ph * 4.1 + time * 2));
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.ellipse(bx, by, bw / 2, bh, 0, 0, Math.PI * 2);
      ctx.ellipse(bx + bw * 0.42, by - bh * 0.25, bw * 0.3, bh * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawCelestial(ctx, w, h, body, time) {
  if (!body) return;
  const cx = body.x * w;
  const cy = body.y * h;
  const R = body.r * Math.min(w, h);
  const glow = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 5);
  glow.addColorStop(0, body.glow);
  glow.addColorStop(0.4, body.glow + '44');
  glow.addColorStop(1, body.glow + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = body.color;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();
}

export function renderBackground(ctx, { width: w, height: h, bg, parallaxX = 0, time = 0 }) {
  const seed = hashId(bg.id);

  // 天空
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, bg.skyTop);
  sky.addColorStop(1, bg.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  if (!bg.sun && bg.moon) drawStars(ctx, w, h, seed, time);
  drawCelestial(ctx, w, h, bg.sun, time);
  drawCelestial(ctx, w, h, bg.moon, time);
  drawClouds(ctx, w, h, bg.clouds, time, seed);

  const horizon = groundLineY(h);
  const px = parallaxX; // 视差：-1..1，近层移动更多

  // 三层地形（远→近）
  drawTerrainLayer(ctx, w, h, horizon + h * 0.02 + ridge(seed * 3.7, seed, h * 0.01, 0.004), h * 0.012, seed, bg.terrain[0]);
  const mid = ctx.createLinearGradient(0, horizon, 0, h);
  mid.addColorStop(0, bg.terrain[1]);
  mid.addColorStop(1, darken(bg.terrain[1], 0.25));
  ctx.save();
  ctx.translate(px * w * 0.02, 0);
  drawTerrainLayer(ctx, w, h, horizon + h * 0.08 + ridge(seed * 1.3, seed * 2, h * 0.018, 0.003), h * 0.02, seed * 1.7, mid);
  ctx.restore();

  const near = ctx.createLinearGradient(0, horizon, 0, h);
  near.addColorStop(0, bg.terrain[2]);
  near.addColorStop(1, darken(bg.terrain[2], 0.4));
  ctx.save();
  ctx.translate(px * w * 0.05, 0);
  drawTerrainLayer(ctx, w, h, horizon + h * 0.16 + ridge(seed * 2.9, seed * 3, h * 0.03, 0.0025), h * 0.032, seed * 2.3, near);
  ctx.restore();

  // 近处地面（脚下）
  const ground = ctx.createLinearGradient(0, horizon + h * 0.2, 0, h);
  ground.addColorStop(0, darken(bg.terrain[2], 0.1));
  ground.addColorStop(1, darken(bg.terrain[2], 0.55));
  ctx.fillStyle = ground;
  ctx.beginPath();
  ctx.moveTo(0, horizon + h * 0.2);
  ctx.lineTo(w, horizon + h * 0.2);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();

  // 大气雾（地平线处最浓，向上淡出）
  const fog = ctx.createLinearGradient(0, horizon - h * 0.25, 0, horizon + h * 0.15);
  fog.addColorStop(0, bg.fog + '00');
  fog.addColorStop(1, bg.fog + 'cc');
  ctx.fillStyle = fog;
  ctx.fillRect(0, horizon - h * 0.25, w, h * 0.4);

  // 柔和暗角，聚焦视线
  const vig = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.42, w / 2, h * 0.5, Math.max(w, h) * 0.75);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

// 简单的字符串哈希 → 种子
function hashId(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

function darken(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * (1 - amt));
  const g = Math.round(((n >> 8) & 255) * (1 - amt));
  const b = Math.round((n & 255) * (1 - amt));
  return `rgb(${r},${g},${b})`;
}
