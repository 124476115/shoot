// 游戏核心模拟：世界状态、生成器、即时命中判定、计分接线、关卡推进。
// 纯逻辑（无 DOM），在 Node 中可完整单测。渲染层读取 world 进行绘制。

import { getLevel, BIRD_TYPES, LEVELS } from '../core/levels.js';
import { createScore, recordShot as addShot, recordHit as addHit } from '../core/scoring.js';
import { createRng } from '../core/rng.js';
import { makePath, createBird } from '../physics/bird.js';
import { projectPoint } from '../core/camera.js';

export const SIM_DT = 1 / 240; // 固定物理步长
export const BIRD_FALL_G = 28; // 被击落后下坠的重力加速度 (m/s²)
export const BIRD_IMPACT_HEIGHT = 8; // 坠落到距地面多近时触发爆炸/落地特效 (m)
// 说明：鸟在接近地面时下坠速度约 25~33 m/s，阈值太小（如 3m）只比落地提前约 0.1s，
// 肉眼难辨；8m 可让爆炸尘土在触地前约 0.3s 显现，观感清晰仍属"接近地面"。
export const SPOOK_RADIUS = 10; // 近距射击（弹道射线旁）的惊吓半径 (m)
export const SPOOK_DURATION = 1.6; // 惊吓持续时间 (s)
export const SPOOK_SPEED = 1.8; // 惊吓期间速度倍率
export const SPOOK_JINK = 12; // 受惊瞬间横向跳飞的速度 (m/s)
export const SPOOK_JINK_DECAY = 6; // 侧移速度的衰减系数 (1/s)

export function createWorld({ levelIndex = 0, rng }) {
  const r = rng || createRng(1);
  const world = {
    levelIndex,
    level: getLevel(levelIndex),
    rng: r,
    time: 0,
    birds: [],
    score: createScore(),
    events: [],
    state: 'playing',
    _spawnAcc: 0,
    worldSeed: 1,
  };

  world.ammoLeft = () => world.level.ammo - world.score.shots;
  world.recordShot = () => { addShot(world.score); };
  world.recordHit = ({ base, distance }) => {
    const pts = addHit(world.score, { base, distance });
    world.events.push({ type: 'hit', distance, points: pts });
    return pts;
  };

  // 测试/关卡布局钩子：放置一只静态或匀速飞行的鸟
  world.placeBird = ({ type = BIRD_TYPES.duck, x, y, z, vx = 0, vy = 0, vz = 0 }) => {
    const path = makePath({
      origin: { x, y, z },
      dir: { x: vx, y: vy, z: vz },
      speed: Math.hypot(vx, vy, vz),
      bobAmp: 0,
      bobFreq: 0,
      phase: 0,
    });
    const bird = createBird({ type, path, wind: { x: 0, y: 0, z: 0 } });
    bird.typeName = 'duck';
    bird.position = { x, y, z };
    bird.velocity = { x: vx, y: vy, z: vz };
    world.birds.push(bird);
    return bird;
  };

  return world;
}

// 渲染可见性：活鸟应绘制；被击落但仍在坠落的鸟（alive=false、falling=true）
// 也应绘制——它正翻滚下坠，直到落地才消失。
export function isBirdVisible(b) {
  return !!b.alive || (!!b.falling && !b.landed);
}

// 近距射击惊吓：一条从 from 出发、方向为 dir 的弹道射线，凡距射线
// 不超过 radius 的活鸟（不含被击落者）都会受惊——加速飞行、更急促扇翅，
// 且朝远离射线的方向横向跳飞（jink）。受惊瞬间产生 'spook' 事件
// （渲染层据此显示"!"提示与惊叫声效）。
export function spookBirds(world, from, dir, radius = SPOOK_RADIUS) {
  const dl = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const d = { x: dir.x / dl, y: dir.y / dl, z: dir.z / dl };
  for (const b of world.birds) {
    if (!b.alive || b.falling) continue;
    const px = b.position.x - from.x;
    const py = b.position.y - from.y;
    const pz = b.position.z - from.z;
    const along = px * d.x + py * d.y + pz * d.z;
    const dist = Math.hypot(px - along * d.x, py - along * d.y, pz - along * d.z);
    if (dist > radius) continue;
    const first = !b.spooked;
    b.spooked = true;
    b.spookT = SPOOK_DURATION;
    // 横向跳飞：沿"远离弹道射线"的水平方向爆发，带一点上扑
    const ox = px - along * d.x;
    const oz = pz - along * d.z;
    const olen = Math.hypot(ox, oz) || 1e-6;
    b.jinkVX = SPOOK_JINK * (ox / olen);
    b.jinkVZ = SPOOK_JINK * (oz / olen);
    b.jinkVY = SPOOK_JINK * 0.35;
    if (first) world.events.push({ type: 'spook', bird: b });
  }
}

// 开火：登记一次射击（弹药 -1、shot 事件）。
// 命中判定为即时命中（hitscan）：由 pickBirdAtScreen 在屏幕空间选定目标、applyHit 落实击落。
// 无重力下坠、无空气阻力、无需提前量——子弹视为按下即抵达。
export function fireShot(world) {
  if (world.score.shots >= world.level.ammo) return false;
  world.recordShot();
  world.events.push({ type: 'shot' });
  return true;
}

// 屏幕空间命中拣选：把鸟投影到屏幕，按"绘制半径"判定准星是否落在鸟上。
// 与 render/bird.js 的尺寸公式一致，故"看到在哪、就能打中哪"，
// 避免物理半径远小于绘制尺寸导致的脱靶。返回屏幕距离最近的命中鸟（或 null）。
export function pickBirdAtScreen(camera, birds, sx, sy) {
  let best = null;
  let bestD = Infinity;
  for (const b of birds) {
    if (!b.alive) continue;
    const P = projectPoint(camera, b.position.x, b.position.y, b.position.z);
    if (!P.visible || P.depth < 1) continue;
    let px = b.type.radius * b.type.scale * 4.0 * P.scale;
    const minPx = 14 * camera.zoom;
    if (px < minPx) px = minPx;
    const d = Math.hypot(P.x - sx, P.y - sy);
    if (d <= px && d < bestD) { bestD = d; best = b; }
  }
  return best;
}

// 应用命中：击落指定鸟并计分。炸弹扣分并重置连击。
// 击落即标记为下坠：鸟保留击落瞬间的 x/z 动量，y 受重力下落（见 updateFalling）。
export function applyHit(world, bird) {
  if (!bird || !bird.alive) return 0;
  bird.alive = false;
  bird.falling = true;
  bird.fallT = 0;
  bird.landed = false;
  const dist = Math.hypot(bird.position.x, bird.position.y, bird.position.z);
  if (bird.type.isBomb) {
    // 炸弹：扣分、重置连击、不计入命中数
    const penalty = bird.type.baseScore; // 负数
    world.score.score = Math.max(0, world.score.score + penalty);
    world.score.combo = 0;
    world.events.push({ type: 'bomb', bird });
    return penalty;
  }
  const pts = world.recordHit({ base: bird.type.baseScore, distance: dist });
  world.events.push({ type: 'kill', bird });
  return pts;
}

// 权重随机选鸟种
function pickType(weights, rng) {
  const r = rng();
  let acc = 0;
  for (const [k, w] of Object.entries(weights)) {
    acc += w;
    if (r < acc) return k;
  }
  return Object.keys(weights)[0];
}

// 从远处生成一只鸟，飞向玩家视野
function spawnBird(world) {
  const L = world.level;
  const typeName = pickType(L.typeWeights, world.rng);
  const T = BIRD_TYPES[typeName];
  const x0 = (world.rng() * 2 - 1) * 70;
  const y0 = 7 + world.rng() * 22;
  const z0 = -(120 + world.rng() * 80);
  // 方向：朝玩家（+Z）飞来，带横向分量并略微收敛向屏幕中央
  const dx = (world.rng() * 2 - 1) * 0.5 - x0 * 0.0012;
  const l = Math.hypot(dx, 1);
  const dir = { x: dx / l, y: 0, z: 1 / l };
  const speedMul = 0.9 + world.rng() * 0.25;
  const curve = (world.rng() * 2 - 1) * 5;
  const path = makePath({
    origin: { x: x0, y: y0, z: z0 },
    dir,
    speed: L.birdSpeed * speedMul,
    bobAmp: T.bobAmp * (0.8 + world.rng() * 0.4),
    bobFreq: T.bobFreq * (0.9 + world.rng() * 0.2),
    phase: world.rng() * Math.PI * 2,
    curve,
  });
  const bird = createBird({ type: T, path, wind: L.wind });
  bird.typeName = typeName;
  bird.age = 0;
  world.birds.push(bird);
  return bird;
}

// 被击落的鸟：保留击落瞬间的 x/z 动量，y 受重力下坠；
// 接近地面（y ≤ BIRD_IMPACT_HEIGHT）时先触发一次 impact 事件（爆炸尘土+闷响，
// 位置略高于地面），随后继续坠落至 y≤0 落地并从世界中移除。
function updateFalling(b, dt, world) {
  if (b.landed || !b.falling) return;
  b.fallT += dt;
  b.velocity.y -= BIRD_FALL_G * dt;
  b.position.x += b.velocity.x * dt;
  b.position.y += b.velocity.y * dt;
  b.position.z += b.velocity.z * dt;
  if (!b.impacted && b.position.y <= BIRD_IMPACT_HEIGHT) {
    b.impacted = true;
    world.events.push({
      type: 'impact',
      point: { x: b.position.x, y: b.position.y, z: b.position.z },
    });
  }
  if (b.position.y <= 0) {
    b.position.y = 0;
    b.landed = true;
  }
}

// 推进一帧：生成、鸟运动、清理（命中已在 fireShot 即时判定）
export function stepWorld(world, dt) {
  world.time += dt;

  // 1) 按间隔生成鸟
  world._spawnAcc += dt;
  while (world._spawnAcc >= world.level.spawnInterval) {
    world._spawnAcc -= world.level.spawnInterval;
    if (world.birds.length < 60) spawnBird(world);
  }

  // 2) 鸟运动：活鸟沿路径飞行（受惊时路径时间加速）；被击落的鸟自由下坠
  for (const b of world.birds) {
    if (!b.alive) {
      updateFalling(b, dt, world);
      continue;
    }
    // 惊吓计时衰减；期间 age 加速推进 → 沿同一条路径更快飞行（无位置跳变）
    if (b.spooked) {
      b.spookT -= dt;
      if (b.spookT <= 0) { b.spooked = false; b.spookT = 0; }
    }
    b.age += dt * (b.spooked ? SPOOK_SPEED : 1);
    b.update(dt, b.age);
    // 受惊侧移（jink）：在路径位置之上叠加横向跳飞，速度随衰减渐归零
    if (b.jinkVX || b.jinkVY || b.jinkVZ) {
      b.jinkX += b.jinkVX * dt;
      b.jinkY += b.jinkVY * dt;
      b.jinkZ += b.jinkVZ * dt;
      b.position.x += b.jinkVX * dt;
      b.position.y += b.jinkVY * dt;
      b.position.z += b.jinkVZ * dt;
      b.velocity.x += b.jinkVX;
      b.velocity.y += b.jinkVY;
      b.velocity.z += b.jinkVZ;
      const dk = Math.exp(-SPOOK_JINK_DECAY * dt);
      b.jinkVX *= dk; b.jinkVY *= dk; b.jinkVZ *= dk;
    }
  }

  // 3) 清理失效对象（活鸟飞过身后、被击落且已落地的鸟；命中已在 fireShot 即时判定）
  world.birds = world.birds.filter((b) => (b.alive ? b.position.z < 0 : b.falling && !b.landed));

  // 4) 状态判定
  if (isLevelCleared(world)) world.state = 'cleared';
  else if (world.ammoLeft() <= 0) world.state = 'failed';
}

export function isLevelCleared(world) {
  return world.score.hits >= world.level.targetHits;
}

export function nextLevel(world) {
  world.levelIndex = Math.min(world.levelIndex + 1, LEVELS.length - 1);
  world.level = getLevel(world.levelIndex);
  world.time = 0;
  world.birds = [];
  world.events = [];
  world.score = createScore();
  world._spawnAcc = 0;
  world.state = 'playing';
}
