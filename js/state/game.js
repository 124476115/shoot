// 浏览器端会话控制：状态机、输入、固定步长物理循环、事件→特效/音效接线、渲染调度、HUD。

import { makeCamera, rayFromScreen } from '../core/camera.js';
import { createRng } from '../core/rng.js';
import { LEVELS } from '../core/levels.js';
import { createWorld, stepWorld, fireShot, applyHit, pickBirdAtScreen, spookBirds, isBirdVisible, SIM_DT } from './sim.js';
import { renderBackground } from '../render/background.js';
import { renderBird } from '../render/bird.js';
import {
  createEffects, updateEffects, spawnFeathers, spawnImpact, spawnMuzzle,
  spawnHitMarker, spawnPopup, spawnSpookMark, renderParticles, renderScreenFx,
  renderSpookMarks, spawnTracer,
} from '../render/effects.js';
import { drawCrosshair, drawScope } from '../render/scope.js';
import { createSfx } from '../audio/sfx.js';

const FOV = (60 * Math.PI) / 180;
const BEST_KEY = 'duckhunt.best';
const PROGRESS_KEY = 'duckhunt.progress';
// 兼容 '#id' 与 'id' 两种写法
const $ = (id) => document.getElementById(String(id).replace(/^#/, ''));

export function createGame({ canvas, ctx }) {
  const sfx = createSfx();
  const camera = makeCamera({ width: 800, height: 600, fovY: FOV });

  let world = null;
  let effects = createEffects();
  let state = 'menu'; // menu | playing | cleared | failed | final
  let cross = { x: 400, y: 300 };
  let zoom = false;
  let acc = 0;
  let best = 0;
  try { best = Number(localStorage.getItem(BEST_KEY) || 0); } catch {}
  let levelIndex = 0;
  let introT = -1;
  let autoT = -1;
  let autoAction = null;
  let gunRecoil = 0;
  let time = 0;
  let demo = true; // 菜单时的演示世界是否需要推进

  function w() { return camera.width; }
  function h() { return camera.height; }

  // ---------- 状态切换 ----------
  function beginLevel(i) {
    levelIndex = Math.max(0, Math.min(i, LEVELS.length - 1));
    world = createWorld({ levelIndex, rng: createRng((Math.random() * 2 ** 31) | 0) });
    effects = createEffects();
    acc = 0;
    zoom = false;
    autoT = -1;
    autoAction = null;
    camera.setZoom(1);
    state = 'playing';
    demo = false;
    showOverlay('intro', true);
    $('#intro-title').textContent = `第 ${levelIndex + 1} 关 · ${world.level.name}`;
    $('#intro-hint').textContent = world.level.hint || '';
    introT = 2.4;
    hideOverlay('menu');
    hideOverlay('result');
    hideOverlay('final');
    updateHud();
  }

  function onLevelCleared() {
    state = 'cleared';
    updateBest();
    const isFinal = levelIndex >= LEVELS.length - 1;
    const s = world.score;
    const stats = `得分 ${s.score} ｜ 命中率 ${Math.round(s.accuracy * 100)}% ｜ 最大连击 x${s.maxCombo} ｜ 平均命中距离 ${Math.round(s.avgDistance)}m`;
    if (isFinal) {
      state = 'final';
      clearProgress();
      $('#final-score').textContent = `最终得分 ${s.score}`;
      $('#final-best').textContent = `历史最高 ${best}`;
      showOverlay('final', true);
      autoT = 4.0;
      autoAction = () => toMenu();
    } else {
      saveProgress();
      $('#result-title').textContent = '🎯 过关！';
      $('#result-title').style.color = '#7dffa8';
      $('#result-stats').textContent = stats;
      $('#btn-next').textContent = '进入下一关 →';
      showOverlay('result', true);
      autoT = 2.5;
      autoAction = () => nextOrRetry();
    }
    sfx.clear();
  }

  function onLevelFailed() {
    state = 'failed';
    const s = world.score;
    $('#result-title').textContent = '弹药用尽…';
    $('#result-title').style.color = '#ff8a7d';
    $('#result-stats').textContent =
      `得分 ${s.score} ｜ 命中率 ${Math.round(s.accuracy * 100)}% ｜ 已命中 ${s.hits}/${world.level.targetHits}`;
    $('#btn-next').textContent = '↻ 重试本关';
    showOverlay('result', true);
    autoT = 3.0;
    autoAction = () => toMenu();
    sfx.fail();
  }

  function updateBest() {
    if (world && world.score.score > best) {
      best = world.score.score;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch {}
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify({ levelIndex, best }));
    } catch {}
  }
  function loadProgress() {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      if (!raw) return null;
      const p = JSON.parse(raw);
      if (typeof p.levelIndex !== 'number' || p.levelIndex < 1) return null;
      if (p.levelIndex >= LEVELS.length) return null;
      return p;
    } catch { return null; }
  }
  function clearProgress() {
    try { localStorage.removeItem(PROGRESS_KEY); } catch {}
  }
  function refreshContinueBtn() {
    const p = loadProgress();
    const btn = $('btn-continue');
    if (!btn) return;
    if (p) {
      btn.style.display = '';
      btn.textContent = `继续游戏（第 ${p.levelIndex + 1} 关）`;
    } else {
      btn.style.display = 'none';
    }
  }
  function continueGame() {
    const p = loadProgress();
    if (!p) return;
    sfx.unlock();
    sfx.click();
    best = p.best || best;
    $('#menu-best').textContent = best;
    beginLevel(p.levelIndex);
  }

  // ---------- 对外接口 ----------
  function start() {
    sfx.unlock();
    sfx.click();
    beginLevel(0);
  }
  function selectLevel(i) {
    sfx.unlock();
    sfx.click();
    beginLevel(i);
  }
  function nextOrRetry() {
    sfx.click();
    if (state === 'cleared') beginLevel(levelIndex + 1);
    else if (state === 'failed') beginLevel(levelIndex);
  }
  function restartAll() {
    sfx.click();
    beginLevel(0);
  }
  function toMenu() {
    state = 'menu';
    demo = true;
    world = null;
    autoT = -1;
    autoAction = null;
    showOverlay('menu', true);
    hideOverlay('result');
    hideOverlay('final');
    hideOverlay('intro');
    refreshContinueBtn();
  }
  function setCrosshair(x, y) {
    cross.x = Math.max(0, Math.min(w(), x));
    cross.y = Math.max(0, Math.min(h(), y));
  }
  function setZoom(on) {
    if (on === zoom) return;
    zoom = on;
    camera.setZoom(on ? 2 : 1);
    sfx.zoom();
  }
  function shoot() {
    if (state !== 'playing' || !world) return;
    if (world.ammoLeft() <= 0) { sfx.empty(); return; }
    fireShot(world); // 登记开火（弹药 -1、shot 事件）
    // 即时命中：准星落在鸟的屏幕投影上即击落，无下坠、无提前量
    const bird = pickBirdAtScreen(camera, world.birds, cross.x, cross.y);
    if (bird) applyHit(world, bird);
    // 近距射击惊吓：子弹沿准星方向擦肩而过，惊动弹道射线旁的鸟（加速 + 急促扇翅 + 跳飞）
    spookBirds(world, { x: 0, y: 0, z: 0 }, rayFromScreen(camera, cross.x, cross.y));
    sfx.shot();
    gunRecoil = 1;
    effects.shake = 0.55;
    spawnMuzzle(effects, w() * 0.5, h() - 18);
    spawnTracer(effects, w() * 0.5, h() - 18, cross.x, cross.y);
  }
  function resize(width, height) {
    camera.width = width;
    camera.height = height;
    cross.x = Math.min(cross.x, width);
    cross.y = Math.min(cross.y, height);
  }

  // ---------- 事件 → 特效 ----------
  function drainEvents(events) {
    for (const e of events) {
      if (e.type === 'shot') {
        spawnMuzzle(effects, w() * 0.5, h() - 18);
      } else if (e.type === 'hit') {
        const mult = Math.min(world.score.combo, 5);
        const label = mult >= 2 ? `+${e.points}  x${mult}` : `+${e.points}`;
        spawnPopup(effects, cross.x, cross.y - 30, label, mult >= 3 ? '#ffd75e' : '#ffffff');
      } else if (e.type === 'kill') {
        const bird = e.bird;
        const featherColor = bird.typeName === 'eagle' ? '#8a7a5a'
          : bird.typeName === 'goose' ? '#9a9a9a'
          : bird.typeName === 'sparrow' ? '#8a8378'
          : '#b98a5a';
        spawnFeathers(effects, bird.position, featherColor);
        spawnHitMarker(effects, cross.x, cross.y);
        sfx.hit();
        sfx.fall(); // 击落后鸟向下坠的哨声（落地音效由后续 impact 事件触发）
      } else if (e.type === 'bomb') {
        spawnFeathers(effects, e.bird.position, '#ff4444');
        spawnHitMarker(effects, cross.x, cross.y);
        sfx.fail();
        sfx.fall();
      } else if (e.type === 'spook') {
        spawnSpookMark(effects, e.bird);
        sfx.squawk();
      } else if (e.type === 'impact') {
        spawnImpact(effects, e.point);
        sfx.impact();
      }
    }
  }

  // ---------- 主循环 ----------
  function update(dt) {
    time += dt;
    updateEffects(effects, dt);
    gunRecoil *= Math.exp(-9 * dt);

    if (state === 'menu' && demo) {
      // 菜单背景演示：跑一个世界让鸟飞过
      if (!world) world = createWorld({ levelIndex: 0, rng: createRng(7) });
      acc += dt;
      let guard = 0;
      while (acc >= SIM_DT && guard++ < 12) { stepWorld(world, SIM_DT); acc -= SIM_DT; }
      drainEvents(world.events.splice(0));
      return;
    }

    if (state === 'playing' && world) {
      acc += dt;
      let guard = 0;
      while (acc >= SIM_DT && guard++ < 20) { stepWorld(world, SIM_DT); acc -= SIM_DT; }
      drainEvents(world.events.splice(0));
      if (world.state === 'cleared') onLevelCleared();
      else if (world.state === 'failed') onLevelFailed();
      else updateHud();
    }

    if (introT >= 0) {
      introT -= dt;
      if (introT <= 0) hideOverlay('intro');
    }

    if (autoT >= 0) {
      autoT -= dt;
      if (state === 'cleared' || state === 'failed') {
        const btn = $('#btn-next');
        if (btn) {
          const label = (state === 'cleared' && !(levelIndex >= LEVELS.length - 1))
            ? `进入下一关 (${Math.max(1, Math.ceil(autoT))}) →`
            : `返回菜单 (${Math.max(1, Math.ceil(autoT))})`;
          btn.textContent = label;
        }
      } else if (state === 'final') {
        const btn = $('#btn-play-again');
        if (btn) btn.textContent = `返回菜单 (${Math.max(1, Math.ceil(autoT))})`;
      }
      if (autoT <= 0 && autoAction) {
        const fn = autoAction;
        autoT = -1;
        autoAction = null;
        fn();
      }
    }
  }

  function updateHud() {
    if (!world) return;
    const s = world.score;
    const L = world.level;
    $('#hud').classList.remove('hidden');
    $('#hud-level').textContent = `${levelIndex + 1}/${LEVELS.length} · ${L.name}`;
    $('#hud-score').textContent = s.score;
    $('#hud-best').textContent = best;
    const comboEl = $('#hud-combo');
    if (s.combo >= 2) {
      comboEl.textContent = `连击 x${s.combo}`;
      comboEl.classList.add('on');
    } else {
      comboEl.textContent = '';
      comboEl.classList.remove('on');
    }
    $('#hud-ammo').textContent = world.ammoLeft();
    $('#hud-targets').textContent = `${s.hits}/${L.targetHits}`;
    $('#hud-timer').textContent = Math.floor(world.time);
  }

  // ---------- 渲染 ----------
  function render() {
    const W = w();
    const H = h();
    ctx.clearRect(0, 0, W, H);
    ctx.save();

    if (effects.shake > 0) {
      const s = effects.shake * 7;
      ctx.translate((Math.random() * 2 - 1) * s, (Math.random() * 2 - 1) * s);
    }

    camera.setZoom(zoom ? 2 : 1);
    const bg = world ? world.level.background : LEVELS[0].background;
    const parallaxX = (cross.x - W / 2) / W * 0.9;
    renderBackground(ctx, { width: W, height: H, bg, parallaxX, time });

    if (world) {
      for (const bird of world.birds) {
        // 被击落但仍在坠落的鸟也要绘制（isBirdVisible），直到落地才消失
        if (!isBirdVisible(bird)) continue;
        renderBird(ctx, camera, bird, {
          fog: world.level.fog,
          fogColor: world.level.background.fog,
          light: world.level.background.light,
          time,
        });
      }
      renderParticles(ctx, camera, effects);
      renderSpookMarks(ctx, camera, effects);
    }

    ctx.restore();

    renderScreenFx(ctx, effects, W, H);

    // 瞄准
    if (zoom) drawScope(ctx, W, H, cross.x, cross.y);
    else drawCrosshair(ctx, cross.x, cross.y);

    updateHud();
  }

  // ---------- 覆盖层 ----------
  function showOverlay(id, on) {
    $(id).classList.toggle('hidden', !on);
  }
  function hideOverlay(id) { showOverlay(id, false); }

  // 初始：菜单
  showOverlay('menu', true);
  $('#menu-best').textContent = best;
  refreshContinueBtn();

  // 按钮接线
  $('btn-start').addEventListener('click', start);
  $('btn-continue').addEventListener('click', continueGame);
  $('btn-next').addEventListener('click', nextOrRetry);
  $('btn-play-again').addEventListener('click', restartAll);
  document.querySelectorAll('.btn-menu').forEach((b) => b.addEventListener('click', toMenu));

  // 直接选关：由 LEVELS 生成关卡按钮
  const grid = $('level-grid');
  if (grid) {
    LEVELS.forEach((L, i) => {
      const b = document.createElement('button');
      b.className = 'level-btn';
      b.title = L.hint;
      b.innerHTML =
        `<span class="level-num">${String(i + 1).padStart(2, '0')}</span>` +
        `<span class="level-name">${L.name}</span>` +
        `<span class="level-meta">命中×${L.targetHits} · 弹${L.ammo}</span>`;
      b.addEventListener('click', () => selectLevel(i));
      grid.appendChild(b);
    });
  }

  return {
    resize, setCrosshair, setZoom, shoot, update, render,
    start, selectLevel, nextOrRetry, restartAll, toMenu, continueGame,
    getState: () => state,
    getScore: () => (world ? world.score.score : 0),
    getWorld: () => world,
  };
}
