// 命中判定：子弹视为移动质点，鸟视为球体；相邻步之间做"球-线段"扫掠碰撞，避免大步长穿模漏判。

// 点 p 到线段 [a, b] 上的最近点
export function closestPointOnSegment(p, a, b) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const len2 = abx * abx + aby * aby + abz * abz;
  if (len2 < 1e-12) return { x: a.x, y: a.y, z: a.z };
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / len2;
  t = Math.max(0, Math.min(1, t));
  return { x: a.x + abx * t, y: a.y + aby * t, z: a.z + abz * t };
}

// 线段 [p0,p1] 是否与球心 center、半径 r 相交
export function segmentHitsSphere(p0, p1, center, r) {
  const c = closestPointOnSegment(center, p0, p1);
  const dx = c.x - center.x;
  const dy = c.y - center.y;
  const dz = c.z - center.z;
  return dx * dx + dy * dy + dz * dz <= r * r;
}

// 两步之间的扫掠碰撞（等价于线段-球）
export function sweptHit(prev, curr, center, r) {
  return segmentHitsSphere(prev, curr, center, r);
}
