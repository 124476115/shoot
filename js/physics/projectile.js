// 弹道：半隐式欧拉积分，重力 + 二次空气阻力。确定性、纯更新，可单测。

export const GRAVITY = 9.81; // m/s²
export const DRAG_K = 0.0008; // m⁻¹，二次阻力系数（弹头尺度）
export const BULLET_SPEED = 300; // m/s，出膛速度

// 纯函数：对一个子步做积分（就地修改 pos/vel）
export function stepBallistic(pos, vel, dt, g = GRAVITY, k = DRAG_K) {
  const speed = Math.hypot(vel.x, vel.y, vel.z);
  if (k > 0 && speed > 1e-9) {
    const a = -k * speed; // 二次阻力：a = -k·|v|·v
    vel.x += a * vel.x * dt;
    vel.y += a * vel.y * dt - g * dt;
    vel.z += a * vel.z * dt;
  } else {
    vel.y -= g * dt;
  }
  pos.x += vel.x * dt;
  pos.y += vel.y * dt;
  pos.z += vel.z * dt;
}

export function makeProjectile({ origin, dir, speed = BULLET_SPEED, dragK = DRAG_K, g = GRAVITY }) {
  const l = Math.hypot(dir.x, dir.y, dir.z) || 1;
  return {
    position: { x: origin.x, y: origin.y, z: origin.z },
    velocity: { x: (dir.x / l) * speed, y: (dir.y / l) * speed, z: (dir.z / l) * speed },
    dragK,
    g,
    alive: true,
    advance(dt) {
      stepBallistic(this.position, this.velocity, dt, this.g, this.dragK);
    },
  };
}
