/* =========================================================================
   DUOLINGO LANGUAGE CHALLENGE — script.js
   -------------------------------------------------------------------------
   Índice:
     0. Utilidades
     1. Banderas en SVG (sin emojis: se dibujan a mano)
     2. Datos de los idiomas
     3. Aleatoriedad criptográfica sin sesgo
     4. Motor de sonido (Web Audio API, 100 % sintético)
     5. Efectos de canvas (polvo ambiental + confeti)
     6. Referencias del DOM y construcción de tarjetas
     7. Historial de sorteos
     8. Máquina de estados del show
     9. Controles (sonido, pantalla completa, teclado) e inicialización
   ========================================================================= */
'use strict';

/* ------------------------------------------------------------ 0. Utilidades */

const $ = (selector, root = document) => root.querySelector(selector);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const reducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Tiempos del show, en milisegundos. Un único sitio donde ajustarlo todo. */
const TIMING = {
  countdownNumber: 780,   // duración de cada número (3, 2, 1)
  countdownGo:     900,   // duración de "¡Empieza el sorteo!"
  spin:           8600,   // duración de la animación del carrusel
  silence:        1000,   // silencio dramático antes de revelar
  leadIn:         1150,   // "El próximo idioma es…" antes de mostrar la tarjeta
  outroDelay:      950,   // retardo del bloque final con los botones
  confetti:       3400,   // duración de la emisión de confeti
  reducedSpin:    2600    // versión corta para prefers-reduced-motion
};

const SPIN_LOOPS = 7;     // vueltas completas antes de parar en el ganador
const STRIP_COPIES = 9;   // copias de la lista en la cinta del carrusel

/* Todos los sitios de proyecto de GitHub Pages de una misma cuenta comparten
   el origen usuario.github.io y, por tanto, el mismo localStorage. Por eso las
   claves llevan un prefijo propio de esta aplicación. */
const STORE_PREFIX = 'duolingo-language-challenge:';

/** Almacenamiento tolerante a fallos (Safari en file:// puede lanzar). */
const store = {
  read(key, fallback, session = false) {
    try {
      const raw = (session ? sessionStorage : localStorage).getItem(STORE_PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  write(key, value, session = false) {
    try {
      (session ? sessionStorage : localStorage).setItem(STORE_PREFIX + key, JSON.stringify(value));
    } catch { /* modo privado o file:// restringido: se ignora */ }
  }
};

/* ------------------------------------------- 1. Banderas en SVG (dibujadas) */
/* Las banderas NO usan emojis: se generan como SVG para que se vean idénticas
   en Chrome, Edge, Firefox y Safari, en cualquier sistema operativo.
   Todas comparten el mismo lienzo 90 × 60 (proporción 3:2).                  */

const svgFlag = (label, inner) =>
  `<svg viewBox="0 0 90 60" xmlns="http://www.w3.org/2000/svg" role="img" ` +
  `aria-label="Bandera: ${label}" preserveAspectRatio="xMidYMid meet">${inner}</svg>`;

/** Polígono de estrella de cinco puntas. rotation = 0 → punta hacia arriba. */
function starPoints(cx, cy, outerR, rotationDeg = 0) {
  const innerR = outerR * 0.382; // proporción clásica de la estrella pentagonal
  const points = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / 5) * i - Math.PI / 2 + (rotationDeg * Math.PI) / 180;
    points.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }
  return points.join(' ');
}

/** Barras de un trigrama coreano. '1' = línea continua, '0' = línea partida. */
function trigramBars(pattern) {
  const LENGTH = 15, THICK = 2.6, GAP = 2, BREAK = 3.6;
  const spacing = THICK + GAP;
  return pattern
    .split('')
    .map((bit, i) => {
      const y = (i - 1) * spacing - THICK / 2;
      if (bit === '1') {
        return `<rect x="${-LENGTH / 2}" y="${y}" width="${LENGTH}" height="${THICK}"/>`;
      }
      const half = (LENGTH - BREAK) / 2;
      return (
        `<rect x="${-LENGTH / 2}" y="${y}" width="${half}" height="${THICK}"/>` +
        `<rect x="${BREAK / 2}" y="${y}" width="${half}" height="${THICK}"/>`
      );
    })
    .join('');
}

const FLAGS = {
  germany: () =>
    svgFlag('Alemania',
      '<rect width="90" height="20" fill="#000000"/>' +
      '<rect y="20" width="90" height="20" fill="#dd0000"/>' +
      '<rect y="40" width="90" height="20" fill="#ffce00"/>'),

  china: () => {
    const big = { x: 15, y: 15, r: 9 };
    const smalls = [
      { x: 30, y: 6 }, { x: 36, y: 12 }, { x: 36, y: 21 }, { x: 30, y: 27 }
    ];
    // Cada estrella pequeña apunta una de sus puntas hacia la estrella grande.
    const stars = smalls
      .map(({ x, y }) => {
        const aim = (Math.atan2(big.y - y, big.x - x) * 180) / Math.PI + 90;
        return `<polygon points="${starPoints(x, y, 3, aim)}" fill="#ffde00"/>`;
      })
      .join('');
    return svgFlag('China',
      '<rect width="90" height="60" fill="#ee1c25"/>' +
      `<polygon points="${starPoints(big.x, big.y, big.r)}" fill="#ffde00"/>` +
      stars);
  },

  japan: () =>
    svgFlag('Japón',
      '<rect width="90" height="60" fill="#ffffff"/>' +
      '<circle cx="45" cy="30" r="18" fill="#bc002d"/>'),

  korea: () => {
    const cx = 45, cy = 30, R = 15;
    const taegeuk =
      `<g transform="rotate(-33.69 ${cx} ${cy})">` +
      `<circle cx="${cx}" cy="${cy}" r="${R}" fill="#0047a0"/>` +
      `<path d="M ${cx - R} ${cy} A ${R} ${R} 0 0 1 ${cx + R} ${cy} ` +
      `A ${R / 2} ${R / 2} 0 0 1 ${cx} ${cy} ` +
      `A ${R / 2} ${R / 2} 0 0 0 ${cx - R} ${cy} Z" fill="#cd2e3a"/></g>`;
    const trigram = (x, y, rot, pattern) =>
      `<g transform="translate(${x} ${y}) rotate(${rot})" fill="#0a0a0a">${trigramBars(pattern)}</g>`;
    return svgFlag('Corea del Sur',
      '<rect width="90" height="60" fill="#ffffff"/>' + taegeuk +
      trigram(22.5, 15, -56.31, '111') +   // ☰ geon (cielo)
      trigram(67.5, 15, 56.31, '010') +    // ☵ gam (agua)
      trigram(22.5, 45, -123.69, '101') +  // ☲ ri (fuego)
      trigram(67.5, 45, 123.69, '000'));   // ☷ gon (tierra)
  },

  russia: () =>
    svgFlag('Rusia',
      '<rect width="90" height="20" fill="#ffffff"/>' +
      '<rect y="20" width="90" height="20" fill="#0039a6"/>' +
      '<rect y="40" width="90" height="20" fill="#d52b1e"/>'),

  catalonia: () => {
    const stripe = 60 / 9; // la Senyera: 9 franjas, 4 rojas sobre fondo amarillo
    const red = [1, 3, 5, 7]
      .map((i) => `<rect y="${(i * stripe).toFixed(3)}" width="90" height="${stripe.toFixed(3)}" fill="#da121a"/>`)
      .join('');
    return svgFlag('Senyera (Cataluña)',
      '<rect width="90" height="60" fill="#fcdd09"/>' + red);
  },

  esperanto: () =>
    svgFlag('Esperanto',
      '<rect width="90" height="60" fill="#00913f"/>' +
      '<rect width="30" height="30" fill="#ffffff"/>' +
      `<polygon points="${starPoints(15, 15.5, 10.5)}" fill="#00913f"/>`)
};

/* ------------------------------------------------- 2. Datos de los idiomas */
/* Solo los siete cursos elegidos. Ni inglés, ni español, ni francés,
   ni italiano, ni portugués.                                                 */

const LANGUAGES = [
  {
    id: 'german',
    name: 'Alemán',
    nativeName: 'Deutsch',
    tag: 'de',
    flag: FLAGS.germany,
    victoryText: "Auf geht's!",
    glow: 'rgba(255, 206, 0, 0.55)',
    confetti: ['#ffce00', '#dd0000', '#f6f8ff', '#2b2b2b']
  },
  {
    id: 'chinese',
    name: 'Chino mandarín',
    nativeName: '中文',
    tag: 'zh-Hans',
    flag: FLAGS.china,
    victoryText: '出发吧！',
    glow: 'rgba(238, 28, 37, 0.55)',
    confetti: ['#ee1c25', '#ffde00', '#fff3c4', '#ff8a3d']
  },
  {
    id: 'japanese',
    name: 'Japonés',
    nativeName: '日本語',
    tag: 'ja',
    flag: FLAGS.japan,
    victoryText: '行きましょう！',
    glow: 'rgba(188, 0, 45, 0.55)',
    confetti: ['#bc002d', '#ffffff', '#ff9bb5', '#ffd9e2']
  },
  {
    id: 'korean',
    name: 'Coreano',
    nativeName: '한국어',
    tag: 'ko',
    flag: FLAGS.korea,
    victoryText: '가자!',
    glow: 'rgba(0, 71, 160, 0.55)',
    confetti: ['#cd2e3a', '#0047a0', '#ffffff', '#8fb8ff']
  },
  {
    id: 'russian',
    name: 'Ruso',
    nativeName: 'Русский',
    tag: 'ru',
    flag: FLAGS.russia,
    victoryText: 'Поехали!',
    glow: 'rgba(0, 57, 166, 0.55)',
    confetti: ['#0039a6', '#d52b1e', '#ffffff', '#7aa6ff']
  },
  {
    id: 'catalan',
    name: 'Catalán',
    nativeName: 'Català',
    tag: 'ca',
    flag: FLAGS.catalonia,
    victoryText: 'Som-hi!',
    glow: 'rgba(252, 221, 9, 0.55)',
    confetti: ['#fcdd09', '#da121a', '#fff6c2', '#ff7a5c']
  },
  {
    id: 'esperanto',
    name: 'Esperanto',
    nativeName: 'Esperanto',
    tag: 'eo',
    flag: FLAGS.esperanto,
    victoryText: 'Ni iru!',
    glow: 'rgba(0, 145, 63, 0.55)',
    confetti: ['#00913f', '#ffffff', '#7ee0a2', '#c9f5d8']
  }
];

/* ------------------------------------- 3. Aleatoriedad criptográfica limpia */
/*
   pickRandomIndex(n) devuelve un entero de [0, n) con probabilidad idéntica
   para cada valor (1/7 = 14,2857 % en este caso).

   Se usa crypto.getRandomValues() en lugar de Math.random(). Como 2^32 no es
   múltiplo de 7, hacer `valor % 7` directamente daría un sesgo mínimo a favor
   de los primeros índices; por eso se aplica muestreo por rechazo: se descarta
   cualquier valor por encima del mayor múltiplo de n que cabe en 32 bits.
   El bucle termina con probabilidad 1 (la zona de rechazo es < 0,0000002 %).
   Math.random() queda solo como último recurso si no existe Web Crypto.
*/
function pickRandomIndex(n) {
  const cryptoObj = window.crypto || window.msCrypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    return Math.floor(Math.random() * n);
  }
  const RANGE = 2 ** 32;
  const limit = Math.floor(RANGE / n) * n;
  const buffer = new Uint32Array(1);
  let value;
  do {
    cryptoObj.getRandomValues(buffer);
    value = buffer[0];
  } while (value >= limit);
  return value % n;
}

/* --------------------------------------------- 4. Motor de sonido sintético */
/* Todo se genera con la Web Audio API: no hay ningún MP3 externo.
   El AudioContext se crea en el primer clic del usuario, de modo que las
   políticas de autoplay de los navegadores nunca se incumplen.               */

const Sound = {
  ctx: null,
  master: null,
  enabled: true,
  roll: null,
  _noise: null,

  /** Se llama únicamente dentro de un gesto del usuario. */
  init() {
    if (this.ctx) { this.resume(); return; }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? 0.85 : 0;
    this.master.connect(this.ctx.destination);
  },

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },

  setEnabled(on) {
    this.enabled = on;
    if (!this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(on ? 0.85 : 0, now, 0.05);
  },

  get ready() {
    return Boolean(this.ctx) && this.enabled;
  },

  /** Buffer de ruido blanco reutilizable (base del redoble y de los clics). */
  noiseBuffer() {
    if (this._noise) return this._noise;
    const length = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this._noise = buffer;
    return buffer;
  },

  /** Tono suave con envolvente ADSR sencilla. */
  tone(freq, duration = 0.35, { type = 'sine', gain = 0.16, delay = 0, glide = 0 } = {}) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (glide) osc.frequency.exponentialRampToValueAtTime(freq * glide, t0 + duration);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  },

  /** Clic corto: acompaña a cada tarjeta que cruza el centro del carrusel. */
  tick(intensity = 1) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer();
    src.playbackRate.value = 1.4;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 2100;
    band.Q.value = 1.6;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.09 * intensity, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
    src.connect(band).connect(env).connect(this.master);
    src.start(t0);
    src.stop(t0 + 0.08);
  },

  /**
   * Redoble de tambor: ruido filtrado en banda estrecha modulado por un LFO
   * de diente de sierra invertido (ataque seco + caída) cuya frecuencia sube
   * de 15 a 34 golpes por segundo mientras el volumen crece. Un solo par de
   * nodos, sin cientos de temporizadores.
   */
  startRoll(durationMs) {
    if (!this.ready) return;
    this.stopRoll(0);
    const t0 = this.ctx.currentTime;
    const seconds = durationMs / 1000;

    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer();
    source.loop = true;

    const body = this.ctx.createBiquadFilter();
    body.type = 'bandpass';
    body.frequency.setValueAtTime(220, t0);
    body.frequency.linearRampToValueAtTime(340, t0 + seconds);
    body.Q.value = 0.9;

    const tremolo = this.ctx.createGain();
    tremolo.gain.setValueAtTime(0.5, t0);

    const lfo = this.ctx.createOscillator();
    lfo.type = 'sawtooth';
    lfo.frequency.setValueAtTime(15, t0);
    lfo.frequency.exponentialRampToValueAtTime(34, t0 + seconds);

    const depth = this.ctx.createGain();
    depth.gain.value = -0.5;         // sierra invertida: golpe seco y decaimiento
    lfo.connect(depth);
    depth.connect(tremolo.gain);

    const out = this.ctx.createGain();
    out.gain.setValueAtTime(0.05, t0);
    out.gain.exponentialRampToValueAtTime(0.42, t0 + seconds * 0.9);

    source.connect(body).connect(tremolo).connect(out).connect(this.master);
    source.start(t0);
    lfo.start(t0);
    this.roll = { source, lfo, out };
  },

  stopRoll(fadeSeconds = 0.14) {
    if (!this.roll || !this.ctx) return;
    const { source, lfo, out } = this.roll;
    const t0 = this.ctx.currentTime;
    out.gain.cancelScheduledValues(t0);
    out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), t0);
    out.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(fadeSeconds, 0.01));
    try {
      source.stop(t0 + fadeSeconds + 0.05);
      lfo.stop(t0 + fadeSeconds + 0.05);
    } catch { /* ya detenido */ }
    this.roll = null;
  },

  /** Fanfarria breve y cálida para la revelación. Nada estridente. */
  victory() {
    if (!this.ready) return;
    this.tone(65, 1.2, { type: 'sine', gain: 0.22 });                 // impacto grave
    const chord = [523.25, 659.25, 783.99, 1046.5];                   // Do mayor
    chord.forEach((freq, i) => {
      this.tone(freq, 1.5 - i * 0.12, { type: 'triangle', gain: 0.1, delay: i * 0.085 });
      this.tone(freq * 2, 0.9, { type: 'sine', gain: 0.035, delay: i * 0.085 + 0.02 });
    });
    // Brillo tipo platillo, muy filtrado para que no moleste.
    const t0 = this.ctx.currentTime;
    const shimmer = this.ctx.createBufferSource();
    shimmer.buffer = this.noiseBuffer();
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5200;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(0.06, t0 + 0.05);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6);
    shimmer.connect(hp).connect(env).connect(this.master);
    shimmer.start(t0);
    shimmer.stop(t0 + 1.7);
  }
};

/* ---------------------------------------- 5. Canvas: polvo ambiental y confeti */

const FX = {
  canvas: null,
  ctx: null,
  dust: [],
  confetti: [],
  emitUntil: 0,
  emitColors: [],
  running: false,
  lastTime: 0,

  init(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
    if (!reducedMotion()) {
      this.seedDust();
      this.start();
    }
  },

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  },

  seedDust() {
    const count = window.innerWidth < 720 ? 26 : 46;
    this.dust = Array.from({ length: count }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      r: 0.6 + Math.random() * 1.4,
      vy: -(4 + Math.random() * 12),          // px por segundo, hacia arriba
      vx: (Math.random() - 0.5) * 6,
      a: 0.05 + Math.random() * 0.16,
      phase: Math.random() * Math.PI * 2
    }));
  },

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  },

  /** Lanza confeti con la paleta de la bandera ganadora. */
  burst(colors, durationMs = TIMING.confetti) {
    if (reducedMotion()) return;
    this.emitColors = colors;
    this.emitUntil = performance.now() + durationMs * 0.45;
    this.spawn(90, colors);
    this.start();
  },

  spawn(amount, colors) {
    const cap = window.innerWidth < 720 ? 140 : 260;
    for (let i = 0; i < amount && this.confetti.length < cap; i++) {
      const fromLeft = Math.random() < 0.5;
      const cannonX = fromLeft ? this.width * 0.12 : this.width * 0.88;
      const angle = (fromLeft ? -Math.PI / 2.6 : -Math.PI + Math.PI / 2.6) + (Math.random() - 0.5) * 0.7;
      const speed = 520 + Math.random() * 520;
      this.confetti.push({
        x: cannonX,
        y: this.height * (0.86 + Math.random() * 0.1),
        vx: Math.cos(angle) * speed * (fromLeft ? 1 : -1),
        vy: Math.sin(angle) * speed,
        w: 5 + Math.random() * 6,
        h: 9 + Math.random() * 8,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 9,
        flutter: Math.random() * Math.PI * 2,
        color: colors[(Math.random() * colors.length) | 0],
        life: 0,
        maxLife: 2.6 + Math.random() * 1.6
      });
    }
  },

  frame(now) {
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // Polvo ambiental: partículas mínimas que suben muy despacio.
    for (const p of this.dust) {
      p.x += (p.vx + Math.sin(now / 2600 + p.phase) * 5) * dt;
      p.y += p.vy * dt;
      if (p.y < -10) { p.y = this.height + 10; p.x = Math.random() * this.width; }
      if (p.x < -10) p.x = this.width + 10;
      if (p.x > this.width + 10) p.x = -10;
      ctx.globalAlpha = p.a * (0.6 + 0.4 * Math.sin(now / 1400 + p.phase));
      ctx.fillStyle = '#ffe6ad';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Emisión escalonada del confeti (evita un pico de trabajo en un frame).
    if (now < this.emitUntil) this.spawn(6, this.emitColors);

    // Confeti: gravedad, rozamiento y aleteo.
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.life += dt;
      c.vy += 900 * dt;          // gravedad
      c.vx *= 1 - 1.15 * dt;     // rozamiento del aire
      c.vy *= 1 - 0.55 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vrot * dt;
      c.flutter += dt * 7;

      if (c.life > c.maxLife || c.y > this.height + 60) {
        this.confetti.splice(i, 1);
        continue;
      }
      const fade = clamp((c.maxLife - c.life) / 0.8, 0, 1);
      ctx.globalAlpha = fade;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.scale(Math.cos(c.flutter) * 0.7 + 0.35, 1);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }

    ctx.globalAlpha = 1;

    if (this.dust.length || this.confetti.length || now < this.emitUntil) {
      requestAnimationFrame((t) => this.frame(t));
    } else {
      this.running = false;
    }
  },

  clear() {
    this.confetti.length = 0;
    this.emitUntil = 0;
  }
};

/* ----------------------------------------- 6. DOM y construcción de tarjetas */

const dom = {
  body: document.body,
  screens: {
    INTRO: $('#screen-intro'),
    DRAW: $('#screen-draw'),
    RESULT: $('#screen-result')
  },
  grid: $('#candidates-grid'),
  track: $('#carousel-track'),
  carousel: $('#carousel'),
  status: $('#draw-status'),
  countdown: $('#countdown'),
  announcer: $('#announcer'),
  winnerFlag: $('#winner-flag'),
  winnerName: $('#winner-name'),
  winnerNative: $('#winner-native'),
  winnerVictory: $('#winner-victory'),
  winner: $('#winner'),
  historyList: $('#history-list'),
  historyEmpty: $('#history-empty'),
  historyCount: $('#history-count'),
  buttons: {
    start: $('#btn-start'),
    again: $('#btn-again'),
    restart: $('#btn-restart'),
    sound: $('#btn-sound'),
    fullscreen: $('#btn-fullscreen'),
    clearHistory: $('#btn-clear-history')
  },
  labels: {
    sound: $('#sound-label'),
    fullscreen: $('#fullscreen-label')
  }
};

/** Tarjeta reutilizada por la rejilla de candidatos y por el carrusel. */
function createCard(language, variant) {
  const card = document.createElement('article');
  card.className = `lang-card lang-card--${variant}`;
  card.innerHTML =
    `<div class="flag">${language.flag()}</div>` +
    `<h3 class="lang-card__name">${language.name}</h3>` +
    `<p class="lang-card__native" lang="${language.tag}">${language.nativeName}</p>`;
  return card;
}

function buildCandidates() {
  const fragment = document.createDocumentFragment();
  LANGUAGES.forEach((language) => fragment.appendChild(createCard(language, 'grid')));
  dom.grid.appendChild(fragment);
}

/** Cinta larga del carrusel: STRIP_COPIES repeticiones de la lista completa. */
function buildStrip() {
  const fragment = document.createDocumentFragment();
  for (let copy = 0; copy < STRIP_COPIES; copy++) {
    LANGUAGES.forEach((language) => fragment.appendChild(createCard(language, 'carousel')));
  }
  dom.track.appendChild(fragment);
  dom.track.setAttribute('aria-hidden', 'true'); // el resultado se anuncia aparte
}

/* -------------------------------------------------------- 7. Historial */

const HISTORY_KEY = 'history';
let history = store.read(HISTORY_KEY, [], true); // sessionStorage: solo esta sesión

function renderHistory() {
  dom.historyList.innerHTML = '';
  dom.historyCount.textContent = String(history.length);
  dom.historyEmpty.hidden = history.length > 0;

  history.forEach((id, index) => {
    const language = LANGUAGES.find((l) => l.id === id);
    if (!language) return;
    const item = document.createElement('li');
    item.className = 'history__item';
    item.innerHTML =
      `<span class="flag" aria-hidden="true">${language.flag()}</span>` +
      `<span class="history__index">${index + 1}.</span>` +
      `<span>${language.name}</span>`;
    dom.historyList.appendChild(item);
  });
}

function addToHistory(language) {
  history.push(language.id);
  store.write(HISTORY_KEY, history, true);
  renderHistory();
}

function clearHistory() {
  history = [];
  store.write(HISTORY_KEY, history, true);
  renderHistory();
}

/* ------------------------------------------- 8. Máquina de estados del show */
/* INTRO → COUNTDOWN → SHUFFLING → SUSPENSE → REVEAL → RESULT
   Toda la secuencia se orquesta con async/await, sin setTimeout anidados.    */

const STATE = {
  INTRO: 'INTRO',
  COUNTDOWN: 'COUNTDOWN',
  SHUFFLING: 'SHUFFLING',
  SUSPENSE: 'SUSPENSE',
  REVEAL: 'REVEAL',
  RESULT: 'RESULT'
};

let currentState = STATE.INTRO;
let isRunning = false;

function setState(next) {
  currentState = next;
  dom.body.dataset.state = next;
}

function showScreen(key) {
  Object.entries(dom.screens).forEach(([name, section]) => {
    section.classList.toggle('is-active', name === key);
  });
}

function setStatus(text) {
  dom.status.classList.remove('is-in');
  void dom.status.offsetWidth; // fuerza el reinicio de la animación
  dom.status.textContent = text;
  dom.status.classList.add('is-in');
}

/* --- Cuenta atrás --------------------------------------------------------- */

const COUNTDOWN_STEPS = [
  { text: '3', freq: 392.0 },
  { text: '2', freq: 440.0 },
  { text: '1', freq: 493.9 },
  { text: '¡Empieza el sorteo!', freq: 659.3, final: true }
];

async function runCountdown() {
  for (const step of COUNTDOWN_STEPS) {
    const item = document.createElement('span');
    item.className = `countdown__item countdown__item--${step.final ? 'go' : 'number'}`;
    item.textContent = step.text;
    dom.countdown.replaceChildren(item);

    Sound.tone(step.freq, step.final ? 0.5 : 0.28, {
      type: step.final ? 'triangle' : 'sine',
      gain: step.final ? 0.2 : 0.14
    });
    if (step.final) Sound.tone(step.freq * 1.5, 0.6, { type: 'sine', gain: 0.08, delay: 0.06 });

    await sleep(step.final ? TIMING.countdownGo : TIMING.countdownNumber);
  }
  dom.countdown.replaceChildren();
}

/* --- Animación del carrusel ---------------------------------------------- */

const SPIN_MESSAGES = [
  { at: 0.00, text: 'Calculando tu próximo destino…' },
  { at: 0.30, text: '7 idiomas siguen en juego' },
  { at: 0.62, text: 'La decisión está tomada…' },
  { at: 0.88, text: 'Ha llegado el momento.' }
];

/** Rampa suave de salida + larga desaceleración (cola de quinto grado). */
const SPIN_RAMP = 0.1;
function spinEasing(t) {
  const decelerate = 1 - Math.pow(1 - t, 5);
  if (t >= SPIN_RAMP) return decelerate;
  const u = t / SPIN_RAMP;
  return decelerate * u * (2 - u);
}

let centeredIndex = -1;
function setCentered(index) {
  const cards = dom.track.children;
  if (centeredIndex >= 0 && cards[centeredIndex]) cards[centeredIndex].classList.remove('is-center');
  if (cards[index]) cards[index].classList.add('is-center');
  centeredIndex = index;
}

function resetCarousel() {
  const cards = dom.track.children;
  if (centeredIndex >= 0 && cards[centeredIndex]) cards[centeredIndex].classList.remove('is-center');
  centeredIndex = -1;
  dom.track.style.filter = '';
  dom.track.style.transform = 'translate3d(0, -50%, 0)';
}

/**
 * El ganador ya está decidido: esta función solo construye el recorrido que
 * termina exactamente sobre su tarjeta. La animación nunca elige nada.
 */
function spinCarousel(winnerIndex) {
  return new Promise((resolve) => {
    const cards = dom.track.children;
    const cardWidth = cards[0].offsetWidth;
    const step = cards[1].offsetLeft - cards[0].offsetLeft; // ancho + hueco real
    const centerX = dom.carousel.clientWidth / 2;
    const endIndex = SPIN_LOOPS * LANGUAGES.length + winnerIndex;

    const startTime = performance.now();
    let previousPos = 0;
    let lastTick = 0;
    let messageIndex = 0;
    let lastBlur = -1;

    const frame = (now) => {
      const t = clamp((now - startTime) / TIMING.spin, 0, 1);
      const pos = spinEasing(t) * endIndex;

      dom.track.style.transform =
        `translate3d(${(centerX - pos * step - cardWidth / 2).toFixed(2)}px, -50%, 0)`;

      // Desenfoque de movimiento proporcional a la velocidad instantánea.
      const speed = pos - previousPos;
      previousPos = pos;
      const blur = Math.round(clamp(speed * 12, 0, 4.5) * 2) / 2;
      if (blur !== lastBlur) {
        dom.track.style.filter = blur > 0.2 ? `blur(${blur}px)` : '';
        lastBlur = blur;
      }

      const nearest = Math.round(pos);
      if (nearest !== centeredIndex) {
        setCentered(nearest);
        if (now - lastTick > 45) {
          Sound.tick(clamp(1.4 - speed, 0.5, 1.4));
          lastTick = now;
        }
      }

      while (messageIndex < SPIN_MESSAGES.length && t >= SPIN_MESSAGES[messageIndex].at) {
        setStatus(SPIN_MESSAGES[messageIndex].text);
        messageIndex++;
      }

      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        dom.track.style.filter = '';
        setCentered(endIndex);
        resolve();
      }
    };

    requestAnimationFrame(frame);
  });
}

/** Alternativa sin desplazamiento para quien pide movimiento reducido. */
async function spinReduced(winnerIndex) {
  const cards = dom.track.children;
  const cardWidth = cards[0].offsetWidth;
  const step = cards[1].offsetLeft - cards[0].offsetLeft;
  const centerX = dom.carousel.clientWidth / 2;
  const total = LANGUAGES.length + winnerIndex;

  for (let i = 0; i <= total; i++) {
    dom.track.style.transform =
      `translate3d(${(centerX - i * step - cardWidth / 2).toFixed(2)}px, -50%, 0)`;
    setCentered(i);
    Sound.tick(0.8);
    if (i === 0) setStatus(SPIN_MESSAGES[0].text);
    if (i === LANGUAGES.length - 2) setStatus(SPIN_MESSAGES[2].text);
    await sleep(TIMING.reducedSpin / (total + 1));
  }
  setStatus(SPIN_MESSAGES[3].text);
}

/* --- Revelación ----------------------------------------------------------- */

function renderWinner(language) {
  dom.winnerFlag.innerHTML = language.flag();
  dom.winnerName.textContent = language.name;
  dom.winnerName.classList.toggle('is-long', language.name.length > 9);
  dom.winnerNative.textContent = language.nativeName;
  dom.winnerNative.setAttribute('lang', language.tag);
  dom.winnerVictory.textContent = language.victoryText;
  dom.winnerVictory.setAttribute('lang', language.tag);
  dom.winner.style.setProperty('--win-glow', language.glow);
}

function resetResultScreen() {
  dom.screens.RESULT.classList.remove('is-revealed', 'is-complete');
}

/* --- Secuencia completa --------------------------------------------------- */

async function runShow() {
  if (isRunning) return;
  isRunning = true;
  dom.body.classList.add('is-busy');
  dom.buttons.start.disabled = true;
  FX.clear();
  resetResultScreen();
  resetCarousel();

  // 1. Sonido: se despierta dentro del gesto del usuario.
  Sound.init();
  Sound.resume();

  // 2. Cuenta atrás.
  setState(STATE.COUNTDOWN);
  showScreen('DRAW');
  setStatus('Preparando el sorteo…');
  await runCountdown();

  // 3. El ganador se decide AQUÍ, con crypto y probabilidad exacta 1/7.
  const winnerIndex = pickRandomIndex(LANGUAGES.length);
  const winner = LANGUAGES[winnerIndex];

  // 4. Barajado: la animación se limita a terminar sobre el ganador.
  setState(STATE.SHUFFLING);
  if (reducedMotion()) {
    Sound.startRoll(TIMING.reducedSpin);
    await spinReduced(winnerIndex);
  } else {
    Sound.startRoll(TIMING.spin);
    await spinCarousel(winnerIndex);
  }

  // 5. Suspense: silencio, oscurecimiento y pausa dramática.
  setState(STATE.SUSPENSE);
  Sound.stopRoll();
  dom.body.classList.add('is-suspense');
  await sleep(TIMING.silence);

  // 6. Revelación.
  setState(STATE.REVEAL);
  renderWinner(winner);
  showScreen('RESULT');
  await sleep(TIMING.leadIn);

  // Las luces vuelven justo en el instante de la revelación.
  dom.body.classList.remove('is-suspense');
  dom.screens.RESULT.classList.add('is-revealed');
  Sound.victory();
  FX.burst(winner.confetti);
  dom.announcer.textContent = `El próximo idioma es ${winner.name}, ${winner.nativeName}.`;
  await sleep(TIMING.outroDelay);

  // 7. Resultado listo: historial y controles.
  setState(STATE.RESULT);
  dom.screens.RESULT.classList.add('is-complete');
  addToHistory(winner);
  dom.body.classList.remove('is-busy');
  dom.buttons.start.disabled = false;
  isRunning = false;
  dom.buttons.again.focus({ preventScroll: true });
}

function backToIntro() {
  if (isRunning) return;
  FX.clear();
  resetResultScreen();
  resetCarousel();
  dom.body.classList.remove('is-suspense');
  setState(STATE.INTRO);
  showScreen('INTRO');
  dom.buttons.start.focus({ preventScroll: true });
}

/* ------------------------------------- 9. Controles e inicialización general */

const SOUND_KEY = 'sound';

function applySoundPreference(on) {
  Sound.setEnabled(on);
  dom.buttons.sound.setAttribute('aria-pressed', String(on));
  dom.labels.sound.textContent = on ? 'Sonido activado' : 'Sonido desactivado';
  store.write(SOUND_KEY, on);
}

function isFullscreen() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

function toggleFullscreen() {
  const root = document.documentElement;
  if (!isFullscreen()) {
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (request) request.call(root).catch(() => { /* el navegador puede denegarlo */ });
  } else {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) exit.call(document);
  }
}

function syncFullscreenLabel() {
  dom.labels.fullscreen.textContent = isFullscreen() ? 'Salir de pantalla completa' : 'Pantalla completa';
}

function init() {
  buildCandidates();
  buildStrip();
  renderHistory();
  FX.init($('#fx'));
  setState(STATE.INTRO);

  Sound.enabled = store.read(SOUND_KEY, true);
  dom.buttons.sound.setAttribute('aria-pressed', String(Sound.enabled));
  dom.labels.sound.textContent = Sound.enabled ? 'Sonido activado' : 'Sonido desactivado';

  dom.buttons.start.addEventListener('click', runShow);
  dom.buttons.again.addEventListener('click', runShow);
  dom.buttons.restart.addEventListener('click', backToIntro);
  dom.buttons.clearHistory.addEventListener('click', clearHistory);

  dom.buttons.sound.addEventListener('click', () => {
    Sound.init();              // primer gesto válido para crear el AudioContext
    applySoundPreference(!Sound.enabled);
  });

  dom.buttons.fullscreen.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', syncFullscreenLabel);
  document.addEventListener('webkitfullscreenchange', syncFullscreenLabel);

  // Atajos para el modo presentación.
  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'f') { event.preventDefault(); toggleFullscreen(); }
    if (key === 'm') { Sound.init(); applySoundPreference(!Sound.enabled); }
  });

  // Si cambia el tamaño con el resultado en pantalla, recolocamos la cinta.
  window.addEventListener('resize', () => {
    if (!isRunning) resetCarousel();
  });
}

/* Arranque: funciona tanto si el script se ejecuta durante el análisis del
   documento como si se carga más tarde (defer, async o inyectado). */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
