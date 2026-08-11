// 计分：基础分 + 距离奖励，连击（1→5 倍封顶），脱靶重置连击。

// 距离奖励：50 米内无奖励，每多 10 米 +1 分
export function distanceBonus(distance) {
  return Math.max(0, Math.floor((distance - 50) / 10));
}

export function createScore() {
  return {
    score: 0,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    shots: 0,
    totalDistance: 0,
    accuracy: 0,
    avgDistance: 0,
  };
}

// 射出一发（无论是否命中）：弹量计数 +1，连击清零
export function recordShot(s) {
  s.shots++;
  s.combo = 0;
  s.accuracy = s.shots ? s.hits / s.shots : 0;
}

// 命中：返回所得分数。连击倍率 = min(当前连击+1, 5)
export function recordHit(s, { base, distance }) {
  const mult = Math.min(s.combo + 1, 5);
  const pts = Math.round(base + distanceBonus(distance)) * mult;
  s.score += pts;
  s.hits++;
  s.totalDistance += distance;
  s.combo = Math.min(s.combo + 1, 5);
  s.maxCombo = Math.max(s.maxCombo, s.combo);
  s.accuracy = s.shots ? s.hits / s.shots : 0;
  s.avgDistance = s.hits ? s.totalDistance / s.hits : 0;
  return pts;
}
