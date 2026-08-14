// 鸟的运动：沿路径（巡航速度 + 正弦扑翼起伏）飞行，并受风场横向漂移。
// 动力学模型：速度 = 路径速度 + 风；位置积分速度。确定性、可单测。

export function makePath({ origin, dir, speed, bobAmp, bobFreq, phase, curve = 0 }) {
  const l = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const d = { x: dir.x / l, y: dir.y / l, z: dir.z / l };
  const tangent = d;
  const up = { x: 0, y: 1, z: 0 };
  const normal = {
    x: tangent.y * up.z - tangent.z * up.y,
    y: tangent.z * up.x - tangent.x * up.z,
    z: tangent.x * up.y - tangent.y * up.x,
  };
  const nLen = Math.hypot(normal.x, normal.y, normal.z) || 1;
  normal.x /= nLen; normal.y /= nLen; normal.z /= nLen;

  return {
    speed,
    curve,
    pointAt(t) {
      const along = speed * t;
      const s = Math.min(1, along / 60);
      const arc = curve * Math.sin(Math.PI * s);
      return {
        x: origin.x + d.x * along + normal.x * arc,
        y: origin.y + d.y * along + bobAmp * Math.sin(2 * Math.PI * bobFreq * t + phase),
        z: origin.z + d.z * along + normal.z * arc,
      };
    },
    velocityAt(t) {
      const yb = bobAmp * 2 * Math.PI * bobFreq * Math.cos(2 * Math.PI * bobFreq * t + phase);
      const along = speed * t;
      const s = Math.min(1, along / 60);
      // 弧线导数：当 s >= 1（弧线结束）时为 0，避免漂移
      const arcDot = s < 1 ? curve * Math.PI * speed * Math.cos(Math.PI * s) / 60 : 0;
      return {
        x: d.x * speed + normal.x * arcDot,
        y: d.y * speed + yb,
        z: d.z * speed + normal.z * arcDot,
      };
    },
  };
}

export function createBird({ type, path, wind }) {
  const w = wind || { x: 0, y: 0, z: 0 };
  const windSpeed = Math.hypot(w.x, w.y, w.z);
  const maxSpeed = Math.max(type.maxSpeed, path.speed + windSpeed);
  const bird = {
    type,
    path,
    wind: w,
    radius: type.radius,
    maxSpeed,
    position: path.pointAt(0),
    velocity: path.velocityAt(0),
    alive: true,
    age: 0,
    // 被击落后下坠状态（由 sim 维护，见 state/sim.js updateFalling）
    falling: false,
    fallT: 0,
    landed: false,
    impacted: false, // 是否已触发接近地面的 impact 爆炸特效（只触发一次）
    // 受惊状态（近距射击，由 sim 维护）：加速飞行、扇翅更急、横向跳飞
    spooked: false,
    spookT: 0,
    jinkX: 0, jinkY: 0, jinkZ: 0, // 受惊侧移的累计偏移
    jinkVX: 0, jinkVY: 0, jinkVZ: 0, // 受惊侧移速度（受惊瞬间爆发、指数衰减归零）
    update(dt, t) {
      // 位置直接取路径函数（消除 Euler 积分漂移）+ 风的线性漂移
      const pp = this.path.pointAt(t);
      this.position.x = pp.x + this.wind.x * t;
      this.position.y = pp.y + (this.wind.y || 0) * t;
      this.position.z = pp.z + this.wind.z * t;
      // 速度用于渲染朝向
      const pv = this.path.velocityAt(t);
      this.velocity.x = pv.x + this.wind.x;
      this.velocity.y = pv.y + (this.wind.y || 0);
      this.velocity.z = pv.z + this.wind.z;
    },
  };
  return bird;
}
