// 程序化音效（WebAudio，无外部音频文件）：枪声、命中、落地、空仓、过关、失败。

export function createSfx() {
  let ctx = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noiseBuffer(seconds) {
    const n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function playNoise({ seconds, gain, freq, q = 1, type = 'lowpass', slideTo }) {
    const ac = ensure();
    if (!ac) return;
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(seconds);
    const filter = ac.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + seconds);
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + seconds);
    src.connect(filter).connect(g).connect(ac.destination);
    src.start();
  }

  function playTone({ freq, seconds, gain, type = 'sine', slideTo, delay = 0 }) {
    const ac = ensure();
    if (!ac) return;
    const t0 = ac.currentTime + delay;
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    o.connect(g).connect(ac.destination);
    o.start(t0);
    o.stop(t0 + seconds + 0.05);
  }

  return {
    unlock() {
      ensure();
    },
    shot() {
      playNoise({ seconds: 0.16, gain: 0.5, freq: 3200, type: 'lowpass', slideTo: 180 });
      playTone({ freq: 88, seconds: 0.14, gain: 0.5, type: 'triangle', slideTo: 50 });
    },
    hit() {
      playNoise({ seconds: 0.07, gain: 0.3, freq: 5000, type: 'highpass' });
      playTone({ freq: 210, seconds: 0.12, gain: 0.35, type: 'sine', slideTo: 90 });
    },
    impact() {
      playNoise({ seconds: 0.12, gain: 0.22, freq: 700, type: 'lowpass', slideTo: 150 });
    },
    // 鸟被击中后向下坠：由高到低的"坠落哨声"
    fall() {
      playTone({ freq: 1500, seconds: 0.45, gain: 0.09, type: 'sine', slideTo: 220 });
      playTone({ freq: 2100, seconds: 0.4, gain: 0.045, type: 'triangle', slideTo: 330, delay: 0.03 });
    },
    // 受惊（近距射击）：短促的"嘎"声
    squawk() {
      playTone({ freq: 520, seconds: 0.16, gain: 0.16, type: 'sawtooth', slideTo: 340 });
      playTone({ freq: 740, seconds: 0.12, gain: 0.1, type: 'sawtooth', slideTo: 520, delay: 0.05 });
    },
    empty() {
      playTone({ freq: 900, seconds: 0.04, gain: 0.2, type: 'square' });
      playTone({ freq: 640, seconds: 0.04, gain: 0.2, type: 'square', delay: 0.05 });
    },
    zoom() {
      playTone({ freq: 500, seconds: 0.05, gain: 0.12, type: 'sine', slideTo: 900 });
    },
    clear() {
      [523, 659, 784, 1046].forEach((f, i) =>
        playTone({ freq: f, seconds: 0.28, gain: 0.22, type: 'triangle', delay: i * 0.12 }));
    },
    fail() {
      [392, 311, 233].forEach((f, i) =>
        playTone({ freq: f, seconds: 0.34, gain: 0.22, type: 'triangle', delay: i * 0.18 }));
    },
    click() {
      playTone({ freq: 340, seconds: 0.05, gain: 0.15, type: 'sine' });
    },
  };
}
