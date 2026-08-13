// 特效：羽毛/尘土粒子（世界坐标）、枪口闪光与命中标记（屏幕坐标）、
// 得分飘字、弹道曳光、屏幕震动。

import { projectPoint } from '../core/camera.js';

export function createEffects() {
  return {
    particles: [], // 世界坐标粒子
    screenFx: [], // 屏幕坐标特效 {type, x, y, t, life, ...}
    spookMarks: [], // 受惊"!"标记（钉在对应鸟上，随鸟移动）
    shake: 0,
  };
}

export function updateEffects(effects, dt) {
  for (let i = effects.particles.length - 1; i >= 0; i--) {
    const p = effects.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      effects.particles.splice(i, 1);
      continue;
    }
    p.vel.y -= (p.gravity || 0) * dt;
    const drag = p.drag || 0.8;
    p.vel.x *= Math.exp(-drag * dt);
    p.vel.y *= Math.exp(-drag * dt);
    p.vel.z *= Math.exp(-drag * dt);
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    p.pos.z += p.vel.z * dt;
    if (p.pos.y < 0 && (p.pos.y - p.vel.y * dt) >= 0) {
      p.pos.y = 0;
      p.vel.y *= -0.3;
      p.vel.x *= 0.5;
      p.vel.z *= 0.5;
    }
  }
  for (let i = effects.screenFx.length - 1; i >= 0; i--) {
    const f = effects.screenFx[i];
    f.t += dt;
    if (f.t >= f.life) effects.screenFx.splice(i, 1);
  }
  for (let i = effects.spookMarks.length - 1; i >= 0; i--) {
    const m = effects.spookMarks[i];
    m.t += dt;
    if (m.t >= m.life) effects.spookMarks.splice(i, 1);
  }
  effects.shake *= Math.exp(-6 * dt);
  if (effects.shake < 0.001) effects.shake = 0;
}

// 命中 → 羽毛四散
export function spawnFeathers(effects, pos, color, count = 14) {
  for (let i = 0; i < count; i++) {
    effects.particles.push({
      pos: { ...pos },
      vel: {
        x: (Math.random() * 2 - 1) * 7,
        y: (Math.random() * 2 - 1) * 7 + 2,
        z: (Math.random() * 2 - 1) * 7,
      },
      life: 0.8 + Math.random() * 0.7,
      maxLife: 1.5,
      size: 1.5 + Math.random() * 3,
      color,
      gravity: 6,
      drag: 1.4,
      kind: 'feather',
      rot: Math.random() * Math.PI * 2,
    });
  }
}

// 弹丸落地 → 尘土
export function spawnImpact(effects, pos, color = '#a0875f') {
  for (let i = 0; i < 10; i++) {
    effects.particles.push({
      pos: { ...pos },
      vel: {
        x: (Math.random() * 2 - 1) * 5,
        y: 2 + Math.random() * 5,
        z: (Math.random() * 2 - 1) * 5,
      },
      life: 0.4 + Math.random() * 0.4,
      maxLife: 0.8,
      size: 1.5 + Math.random() * 3,
      color,
      gravity: 9,
      drag: 2.5,
      kind: 'puff',
    });
  }
}

// 枪口闪光（屏幕底部中央）
export function spawnMuzzle(effects, x, y) {
  effects.screenFx.push({ type: 'muzzle', x, y, t: 0, life: 0.09 });
}

// 命中标记（十字中央）
export function spawnHitMarker(effects, x, y) {
  effects.screenFx.push({ type: 'hitmarker', x, y, t: 0, life: 0.22 });
}

// 受惊"!"标记：钉在对应鸟上，随鸟移动，短暂淡出
export function spawnSpookMark(effects, bird) {
  effects.spookMarks.push({ bird, t: 0, life: 0.8 });
}

// 得分飘字
export function spawnPopup(effects, x, y, text, color = '#ffd75e') {
  effects.screenFx.push({ type: 'popup', x, y, text, color, t: 0, life: 0.9 });
}

// 曳光束（屏幕空间）：从枪口到准星，约 0.1 秒淡出
export function spawnTracer(effects, x1, y1, x2, y2) {
  effects.screenFx.push({ type: 'tracer', x1, y1, x2, y2, t: 0, life: 0.1 });
}

// 世界坐标粒子渲染（投影）
export function renderParticles(ctx, camera, effects) {
  for (const p of effects.particles) {
    const P = projectPoint(camera, p.pos.x, p.pos.y, p.pos.z);
    if (!P.visible) continue;
    const a = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    if (p.kind === 'feather') {
      ctx.save();
      ctx.translate(P.x, P.y);
      ctx.rotate(p.rot + p.life * 4);
      const s = Math.max(1.5, p.size * P.scale * 2.4);
      ctx.fillRect(-s / 2, -s / 6, s, s / 3);
      ctx.restore();
    } else {
      const r = Math.max(1, p.size * P.scale * 2);
      ctx.beginPath();
      ctx.arc(P.x, P.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// 受惊"!"标记渲染：投影对应鸟的实时位置，随深度缩放、跳动并淡出
export function renderSpookMarks(ctx, camera, effects) {
  for (const m of effects.spookMarks) {
    if (!m.bird) continue;
    const P = projectPoint(camera, m.bird.position.x, m.bird.position.y, m.bird.position.z);
    if (!P.visible || P.depth < 1) continue;
    const k = m.t / m.life;
    const a = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
    const fs = Math.min(64, Math.max(14, 30 * P.scale));
    const bob = Math.abs(Math.sin(m.t * 12)) * 6 * P.scale + 26 * P.scale;
    ctx.globalAlpha = a;
    ctx.font = `900 ${fs}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = Math.max(2, fs * 0.18);
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText('!', P.x, P.y - bob);
    ctx.fillStyle = '#ffe14d';
    ctx.fillText('!', P.x, P.y - bob);
    ctx.globalAlpha = 1;
  }
}

export function renderScreenFx(ctx, effects, w, h) {
  for (const f of effects.screenFx) {
    const k = f.t / f.life;
    if (f.type === 'muzzle') {
      const a = 1 - k;
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 120 * a + 10);
      g.addColorStop(0, `rgba(255,240,180,${0.95 * a})`);
      g.addColorStop(0.5, `rgba(255,170,60,${0.5 * a})`);
      g.addColorStop(1, 'rgba(255,120,20,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 120 * a + 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (f.type === 'hitmarker') {
      const a = 1 - k * k;
      const r = 9 + k * 14;
      ctx.strokeStyle = `rgba(255,60,60,${a})`;
      ctx.lineWidth = 2.5;
      for (const [sx, sy] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(f.x + sx * r * 0.5, f.y + sy * r * 0.5);
        ctx.lineTo(f.x + sx * r, f.y + sy * r);
        ctx.stroke();
      }
    } else if (f.type === 'popup') {
      const a = f.t < f.life * 0.2 ? f.t / (f.life * 0.2) : 1 - (f.t - f.life * 0.2) / (f.life * 0.8);
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = `rgba(0,0,0,${a * 0.7})`;
      ctx.strokeText(f.text, f.x, f.y - k * 34);
      ctx.fillStyle = f.color;
      ctx.globalAlpha = a;
      ctx.fillText(f.text, f.x, f.y - k * 34);
      ctx.globalAlpha = 1;
    } else if (f.type === 'tracer') {
      const a = 1 - k;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(255,236,170,${0.8 * a})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(f.x1, f.y1);
      ctx.lineTo(f.x2, f.y2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${0.55 * a})`;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
  }
}

