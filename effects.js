// Schneefall und Weihnachtsmusik.
// Musik: "Silent Night", Sonora Choristers (78er-Aufnahme, Datierung 1945), in music/silent-night.mp3.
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

  const label = musicBtn.querySelector('span');
  const audio = new Audio('music/jingle-bells.mp3');
  audio.loop = true;
  audio.volume = 0.5;
  audio.preload = 'none';

  audio.addEventListener('error', () => {
    label.textContent = 'Musik fehlt';
    musicBtn.disabled = true;
  });

  let playing = false;
  musicBtn.addEventListener('click', () => {
    playing = !playing;
    musicBtn.setAttribute('aria-pressed', String(playing));
    label.textContent = playing ? 'Musik aus' : 'Musik an';
    if (playing) {
      audio.play().catch(() => {
        playing = false;
        musicBtn.setAttribute('aria-pressed', 'false');
        label.textContent = 'Musik an';
      });
    } else {
      audio.pause();
    }
  });
})();
