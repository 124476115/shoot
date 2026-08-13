// 鸟的绘制：屏幕空间朝向相机的"广告牌"造型，含扑翼动画、距离雾、夜光衰减。
// 绘制尺寸在真实透视基础上做适度放大以保证可玩性（命中判定仍用真实半径）。

import { projectPoint } from '../core/camera.js';

const PALETTE = {
  duck: {
    body: '#8a5a2b',
    bodyLight: '#a97a42',
    head: '#28543c',
    headLight: '#3d7a58',
    beak: '#e0862d',
    wing: '#5f3c1e',
    wingLight: '#7a5130',
    tail: '#6b4423',
  },
  sparrow: {
    body: '#7a746b',
    bodyLight: '#979084',
    head: '#4a4648',
    headLight: '#6a6262',
    beak: '#c9b89a',
    wing: '#5c5753',
    wingLight: '#776f66',
    tail: '#4a463f',
  },
  eagle: {
    body: '#4a3520',
    bodyLight: '#6b4e30',
    head: '#e8e0d0',
    headLight: '#fff5e8',
    beak: '#f4c430',
    wing: '#3a2818',
    wingLight: '#5a4028',
    tail: '#2a1c10',
  },
  goose: {
    body: '#5a5a5a',
    bodyLight: '#787878',
    head: '#2a2a2a',
    headLight: '#3d3d3d',
    beak: '#e8a040',
    wing: '#404040',
    wingLight: '#5a5a5a',
    tail: '#303030',
  },
  bomb: {
    body: '#1a1a1a',
    bodyLight: '#333333',
    head: '#1a1a1a',
    headLight: '#333333',
    beak: '#ff3333',
    wing: '#0d0d0d',
    wingLight: '#262626',
    tail: '#0a0a0a',
  },
};

function mixTo(hex, fog, fogColor, light) {
  // 先按雾混合到雾色，再按光照压暗
  let c = hexToRgb(hex);
  if (fog > 0) {
    const fc = hexToRgb(fogColor);
    c = [
      c[0] + (fc[0] - c[0]) * fog,
      c[1] + (fc[1] - c[1]) * fog,
      c[2] + (fc[2] - c[2]) * fog,
    ];
  }
  const k = Math.max(0, Math.min(1, light));
  return `rgb(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)})`;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function renderBird(ctx, camera, bird, opts) {
  const { fog = 0, fogColor = '#ffffff', light = 1, time = 0 } = opts;
  const P = projectPoint(camera, bird.position.x, bird.position.y, bird.position.z);
  if (!P.visible || P.depth < 1) return;

  const type = bird.type;
  const pal = PALETTE[bird.typeName] || PALETTE.duck;

  // 距离雾：越远越接近雾色
  const fogAmt = Math.min(0.95, fog * (P.depth / 320));
  const bodyColor = mixTo(pal.body, fogAmt, fogColor, light);
  const headColor = mixTo(pal.head, fogAmt, fogColor, light);
  const wingColor = mixTo(pal.wing, fogAmt, fogColor, light);
  const beakColor = mixTo(pal.beak, fogAmt, fogColor, light);

  // 尺寸：真实透视 + 可见性放大（近大远小仍成立，但保证最小可辨识度）
  let px = type.radius * type.scale * 4.0 * P.scale;
  const minPx = 14 * camera.zoom;
  if (px < minPx) px = minPx;

  // 朝向：由速度在屏幕上的投影决定（广告牌朝向镜头 + 航向旋转）
  const vp = projectPoint(camera,
    bird.position.x + bird.velocity.x,
    bird.position.y + bird.velocity.y,
    bird.position.z + bird.velocity.z);
  let ang = vp.visible ? Math.atan2(vp.y - P.y, vp.x - P.x) : 0;

  // 被击落后的鸟：整体翻滚下坠（下坠时间累积的旋转角 + 轻微左右晃动）
  const falling = !!bird.falling;
  if (falling) {
    const ft = bird.fallT || 0;
    ang += ft * 2.5 + Math.sin(ft * 11) * 0.6;
  }

  // 扑翼（被击落后停止扇动，改为半展翼随翻滚下坠；受惊时频率更高、幅度更大）
  const spooked = !!bird.spooked;
  const flapFreq = spooked ? type.bobFreq * 7 * 2.6 : type.bobFreq * 7;
  const flapAmp = spooked ? 1.15 : 0.9;
  const flap = falling ? 0.6 : Math.sin(time * flapFreq + bird.age * 9) * flapAmp;

  ctx.save();
  ctx.translate(P.x, P.y);
  ctx.rotate(ang);

  const s = px; // 半长基准
  const bodyW = s * 1.35;
  const bodyH = s * 0.72;
  const wingA = flap * (Math.PI / 3.2);

  // 尾羽
  ctx.fillStyle = mixTo(pal.tail, fogAmt, fogColor, light);
  ctx.beginPath();
  ctx.moveTo(-bodyW * 1.15, 0);
  ctx.lineTo(-bodyW * 0.55, -bodyH * 0.45);
  ctx.lineTo(-bodyW * 0.55, bodyH * 0.45);
  ctx.closePath();
  ctx.fill();

  // 身体
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.ellipse(0, 0, bodyW, bodyH, 0, 0, Math.PI * 2);
  ctx.fill();

  // 翅膀（左右，围绕肩部扑动）
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(-bodyW * 0.15, side * bodyH * 0.35);
    ctx.rotate(side * wingA * 0.6 + (side === -1 ? 0 : Math.PI));
    ctx.fillStyle = wingColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(bodyW * 1.05, -bodyH * 0.5);
    ctx.lineTo(bodyW * 0.85, bodyH * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 头 + 喙
  const hx = bodyW * 0.95;
  ctx.fillStyle = headColor;
  ctx.beginPath();
  ctx.arc(hx, 0, bodyH * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = beakColor;
  ctx.beginPath();
  ctx.moveTo(hx + bodyH * 0.5, 0);
  ctx.lineTo(hx + bodyH * 1.05, -bodyH * 0.22);
  ctx.lineTo(hx + bodyH * 1.05, bodyH * 0.22);
  ctx.closePath();
  ctx.fill();

  // 眼睛反光小圆点（帮助在背景中发现鸟）
  ctx.fillStyle = `rgba(255,255,255,${0.55 * (1 - fogAmt)})`;
  ctx.beginPath();
  ctx.arc(hx + bodyH * 0.12, -bodyH * 0.18, bodyH * 0.13, 0, Math.PI * 2);
  ctx.fill();

  // 轻微亮色轮廓，提升在各种背景下的辨识度
  const isBomb = bird.typeName === 'bomb';
  if (isBomb) {
    // 炸弹：红色闪烁轮廓 + 引线火花
    const blink = 0.5 + 0.5 * Math.sin(time * 12);
    ctx.strokeStyle = `rgba(255,${Math.round(60 * blink)},${Math.round(60 * blink)},${0.85 * (1 - fogAmt)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, bodyW, bodyH, 0, 0, Math.PI * 2);
    ctx.stroke();
    // 引线
    ctx.strokeStyle = `rgba(200,200,200,${0.7 * (1 - fogAmt)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bodyW * 0.3, -bodyH * 0.8);
    ctx.quadraticCurveTo(bodyW * 0.6, -bodyH * 1.5, bodyW * 0.4, -bodyH * 1.8);
    ctx.stroke();
    // 火花
    ctx.fillStyle = `rgba(255,${Math.round(180 + 75 * blink)},0,${(0.8 + 0.2 * blink) * (1 - fogAmt)})`;
    ctx.beginPath();
    ctx.arc(bodyW * 0.4, -bodyH * 1.8, bodyH * 0.22 * (1 + 0.3 * blink), 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = `rgba(255,255,255,${0.22 * (1 - fogAmt)})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, 0, bodyW, bodyH, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}
