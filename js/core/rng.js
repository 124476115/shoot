// 确定性伪随机：Mulberry32。相同种子 → 完全相同的序列，便于单测复现。
export function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 在 [min, max) 之间取随机数
export function randRange(rng, min, max) {
  return min + rng() * (max - min);
}
