// Schneefall und Weihnachtsmusik.
// Die Melodie ist "Jingle Bells" (1857, gemeinfrei) und wird direkt im Browser erzeugt.
(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Schneefall ----------
  const canvas = document.getElementById('snow');
  if (canvas && !reduceMotion) {
    const ctx = canvas.getContext('2d');
    let flakes = [];
    let w = 0;
    let h = 0;

    const makeFlake = (anywhereY) => ({
      x: Math.random() * w,
      y: anywhereY ? Math.random() * h : -10,
      r: 1 + Math.random() * 2.6,
      speed: 0.4 + Math.random() * 0.9,
      drift: Math.random() * Math.PI * 2,
      sway: 0.3 + Math.random() * 0.5,
      alpha: 0.45 + Math.random() * 0.5,
    });

    function resize() {
      const dpr = window.devicePixelRatio || 1;
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(130, Math.floor(w / 10));
      flakes = Array.from({ length: count }, () => makeFlake(true));
    }

    function frame() {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      for (const f of flakes) {
        f.drift += 0.01;
        f.y += f.speed;
        f.x += Math.sin(f.drift) * f.sway;
        if (f.y > h + 10) Object.assign(f, makeFlake(false));
        if (f.x < -10) f.x = w + 10;
        if (f.x > w + 10) f.x = -10;
        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(frame);
    }

    window.addEventListener('resize', resize);
    resize();
    requestAnimationFrame(frame);
  }

  // ---------- Musik ----------
  const musicBtn = document.getElementById('music-btn');
  if (!musicBtn) return;

  const BEAT = 0.5; // 120 BPM
  const C3 = 130.81, F3 = 174.61, G3 = 196.0;
  const C4 = 261.63, D4 = 293.66, E4 = 329.63, F4 = 349.23, G4 = 392.0;

  // Melodie als [Tonhöhe, Länge in Schlägen]
  const LINE1 = [[E4, 1], [E4, 1], [E4, 2], [E4, 1], [E4, 1], [E4, 2], [E4, 1], [G4, 1], [C4, 1], [D4, 1], [E4, 4]];
  const LINE2 = [[F4, 1], [F4, 1], [F4, 1], [F4, 1], [F4, 1], [E4, 1], [E4, 1], [E4, 1],
                 [E4, 1], [D4, 1], [D4, 1], [E4, 1], [D4, 2], [G4, 2]];
  // Bass: je ein Akkord-Grundton pro Takt (4 Schläge)
  const BASS1 = [C3, C3, G3, C3];
  const BASS2 = [F3, C3, G3, G3];
  const SECTIONS = [[LINE1, BASS1], [LINE2, BASS2], [LINE1, BASS1], [LINE2, BASS2]];
  const LOOP_BEATS = 64; // 4 Abschnitte à 16 Schläge

  let ctx = null;
  let gain = null;
  let timer = null;
  let nextStart = 0;

  function tone(freq, start, dur, vol, type = 'triangle') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(gain);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  function scheduleLoop(t0) {
    SECTIONS.forEach(([melody, bass], s) => {
      const base = t0 + s * 16 * BEAT;
      let beat = 0;
      for (const [freq, len] of melody) {
        const start = base + beat * BEAT;
        const dur = len * BEAT;
        tone(freq, start, dur * 0.9, 0.12);                 // Melodie
        tone(freq * 2, start, dur * 0.5, 0.025, 'sine');   // Glöckchen-Oberton
        beat += len;
      }
      bass.forEach((freq, bar) => {
        const start = base + bar * 4 * BEAT;
        tone(freq, start, 1.6 * BEAT, 0.09);
        tone(freq, start + 2 * BEAT, 1.6 * BEAT, 0.09);
      });
    });
  }

  function startMusic() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
    gain = ctx.createGain();
    gain.gain.value = 0.45;
    gain.connect(ctx.destination);
    nextStart = ctx.currentTime + 0.2;

    const tick = () => {
      while (nextStart < ctx.currentTime + 6) {
        scheduleLoop(nextStart);
        nextStart += LOOP_BEATS * BEAT;
      }
      timer = setTimeout(tick, 1000);
    };
    tick();
  }

  function stopMusic() {
    clearTimeout(timer);
    timer = null;
    if (ctx) {
      ctx.close();
      ctx = null;
    }
  }

  let playing = false;
  musicBtn.addEventListener('click', () => {
    playing = !playing;
    musicBtn.setAttribute('aria-pressed', String(playing));
    musicBtn.querySelector('span').textContent = playing ? 'Musik aus' : 'Musik an';
    if (playing) startMusic();
    else stopMusic();
  });
})();
