// Decorative canvas scene for the start page: miniature machines playing themselves.
// Purely visual: nothing here touches bets, wallets or game results.

type Ctx = CanvasRenderingContext2D;
type Kind = 'reels' | 'hive' | 'vault' | 'reactor' | 'drum' | 'keno';

const GAMES: { title: string; accent: string; kind: Kind }[] = [
  { title: 'IRON VERDICT', accent: '#f2b824', kind: 'reels' },
  { title: 'SOLAR HIVE', accent: '#38bdf8', kind: 'hive' },
  { title: 'VAULT BREAKER', accent: '#10b981', kind: 'vault' },
  { title: 'FORGE REACTOR', accent: '#fb923c', kind: 'reactor' },
  { title: 'NEON DRUM', accent: '#e879f9', kind: 'drum' },
  { title: 'GOLDEN KENO', accent: '#facc15', kind: 'keno' },
];
const GEMS = ['#f2b824', '#38bdf8', '#10b981', '#fb923c', '#e879f9', '#f43f5e'];
const W = 260;
const H = 200;

/** Repeatable pseudo-random 0..1, so each round looks different without stored state */
const rand = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const pick = (n: number) => Math.floor(rand(n) * GEMS.length);

function symbol(c: Ctx, id: number, x: number, y: number, r: number) {
  c.fillStyle = GEMS[id];
  c.beginPath();
  if (id === 0) c.arc(x, y, r, 0, Math.PI * 2);
  else if (id === 1) [[0, -r], [r, 0], [0, r], [-r, 0]].forEach(([a, b], i) => (i ? c.lineTo(x + a, y + b) : c.moveTo(x + a, y + b)));
  else {
    const points = id === 4 ? 10 : id === 5 ? 3 : id + 2;
    for (let i = 0; i < points; i++) {
      const a = (i / points) * Math.PI * 2 - Math.PI / 2;
      const d = id === 4 && i % 2 ? r * 0.45 : r;
      c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
  }
  c.closePath();
  c.fill();
}

function cell(c: Ctx, x: number, y: number, w: number, h: number, lit: boolean, accent: string) {
  c.fillStyle = lit ? accent + '55' : '#ffffff0d';
  c.fillRect(x, y, w, h);
  if (lit) {
    c.strokeStyle = accent;
    c.lineWidth = 2;
    c.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }
}

const PLAY: Record<Kind, (c: Ctx, t: number, seed: number, accent: string) => void> = {
  reels(c, t, seed, accent) {
    const round = Math.floor(t / 3.2);
    const p = t % 3.2;
    for (let col = 0; col < 5; col++) {
      const stop = 0.9 + col * 0.22;
      const spinning = p < stop;
      const shift = spinning ? (t * 420 + col * 17) % 40 : 0;
      const win = p > 2 && rand(seed + round) > 0.3;
      for (let row = -1; row < 3; row++) {
        const y = 48 + row * 40 + shift;
        const id = pick(seed + col * 11 + row * 5 + (spinning ? Math.floor(t * 10) : round * 97));
        const lit = win && row === 1 && col < 4;
        const sym = lit ? 0 : id;
        cell(c, 20 + col * 45, y, 40, 36, lit, accent);
        symbol(c, sym, 40 + col * 45, y + 18, lit ? 13 + Math.sin(t * 12) * 2 : 12);
      }
    }
  },
  hive(c, t, seed) {
    const wave = (t % 2.4) * 90;
    for (let col = 0; col < 7; col++) {
      for (let row = 0; row < 4; row++) {
        const x = 40 + col * 30;
        const y = 58 + row * 34 + (col % 2) * 17;
        const dist = Math.abs(Math.hypot(x - 130, y - 110) - wave);
        symbol(c, pick(seed + col * 7 + row + Math.floor(t / 2.4) * 31), x, y, dist < 22 ? 17 : 12);
      }
    }
  },
  vault(c, t, seed, accent) {
    const round = Math.floor(t / 6);
    const locked = Math.floor((t % 6) * 2.4);
    for (let i = 0; i < 15; i++) {
      const x = 20 + (i % 5) * 45;
      const y = 50 + Math.floor(i / 5) * 45;
      const order = Math.floor(rand(seed + round * 13 + i) * 18);
      const coin = order < locked;
      cell(c, x, y, 40, 40, coin, accent);
      if (coin) {
        symbol(c, 0, x + 20, y + 20, 14);
        c.fillStyle = '#07090e';
        c.fillText(`${1 + Math.floor(rand(i + round) * 20)}x`, x + 20, y + 24);
      } else {
        symbol(c, pick(i + Math.floor(t * 9)), x + 20, y + 20, 7);
      }
    }
  },
  reactor(c, t, seed) {
    const round = Math.floor(t / 2);
    const p = t % 2;
    for (let col = 0; col < 7; col++) {
      for (let row = 0; row < 7; row++) {
        const fall = Math.max(0, 1 - p * 2.6 + row * 0.04 + col * 0.03);
        const id = pick(seed + col * 9 + row * 3 + round * 41);
        if (p > 1.4 && id === round % 6) {
          c.globalAlpha = Math.max(0, 1 - (p - 1.4) * 2);
          symbol(c, id, 49 + col * 27, 52 + row * 21, 9 + (p - 1.4) * 18);
          c.globalAlpha = 1;
        } else symbol(c, id, 49 + col * 27, 52 + row * 21 - fall * 150, 9);
      }
    }
  },
  drum(c, t, _seed, accent) {
    const turn = (t * 1.3) % (Math.PI * 2);
    for (let i = 0; i < 12; i++) {
      const a = turn + (i / 12) * Math.PI * 2;
      c.fillStyle = i % 2 ? accent + '40' : '#ffffff14';
      c.beginPath();
      c.moveTo(130, 114);
      c.arc(130, 114, 70, a, a + Math.PI / 6);
      c.fill();
      symbol(c, i % 6, 130 + Math.cos(a + 0.26) * 52, 114 + Math.sin(a + 0.26) * 52, 8);
    }
    symbol(c, 0, 130, 114, 14 + Math.sin(t * 6) * 3);
    symbol(c, 5, 130, 38, 10);
  },
  keno(c, t, seed, accent) {
    const round = Math.floor(t / 5);
    const drawn = Math.floor((t % 5) * 3);
    for (let i = 0; i < 40; i++) {
      const x = 17 + (i % 8) * 29;
      const y = 46 + Math.floor(i / 8) * 29;
      const lit = Math.floor(rand(seed + round * 53 + i) * 40) < drawn;
      cell(c, x, y, 25, 25, lit, accent);
      c.fillStyle = lit ? '#fff' : '#94a3b8';
      c.fillText(String(i + 1), x + 12.5, y + 17);
    }
  },
};

// The glow is slow to draw, so each card's frame is drawn once and then reused
const PAD = 40;
const frames = new Map<string, HTMLCanvasElement>();

function cardFrame(game: (typeof GAMES)[number]) {
  let sprite = frames.get(game.title);
  if (sprite) return sprite;
  sprite = document.createElement('canvas');
  sprite.width = W + PAD * 2;
  sprite.height = H + PAD * 2;
  const c = sprite.getContext('2d')!;
  c.translate(PAD, PAD);
  c.shadowColor = game.accent;
  c.shadowBlur = 28;
  c.fillStyle = '#0d111b';
  c.strokeStyle = game.accent + '99';
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(0, 0, W, H, 18);
  c.fill();
  c.stroke();
  c.shadowBlur = 0;
  c.fillStyle = game.accent;
  c.font = 'bold 13px system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText(game.title, W / 2, 24);
  frames.set(game.title, sprite);
  return sprite;
}

function card(c: Ctx, game: (typeof GAMES)[number], t: number, seed: number) {
  c.drawImage(cardFrame(game), -PAD, -PAD);
  c.save();
  c.beginPath();
  c.rect(8, 34, W - 16, H - 42);
  c.clip();
  PLAY[game.kind](c, t, seed, game.accent);
  c.restore();
}

/** Draws one frame. t is in seconds. */
export function drawScene(c: Ctx, width: number, height: number, t: number) {
  c.fillStyle = '#07090e';
  c.fillRect(0, 0, width, height);
  c.font = 'bold 13px system-ui, sans-serif';
  c.textAlign = 'center';

  const cols = width < 640 ? 2 : width < 1100 ? 3 : 4;
  const scale = Math.min(1.25, width / cols / (W + 30));
  const step = (H + 30) * scale;
  const colWidth = width / cols;
  const rows = Math.ceil(height / step) + 1;
  for (let col = 0; col < cols; col++) {
    // Neighbouring columns drift in opposite directions and wrap around
    const loop = rows * step;
    const drift = (t * (14 + col * 3) * (col % 2 ? -1 : 1) + col * 90) % loop;
    for (let row = 0; row < rows; row++) {
      const y = ((row * step + drift + loop) % loop) - step / 2;
      const index = (col * 2 + row) % GAMES.length;
      c.save();
      c.translate(col * colWidth + (colWidth - W * scale) / 2, y);
      c.scale(scale, scale);
      card(c, GAMES[index], t + col * 0.7 + row * 1.3, col * 100 + row * 10);
      c.restore();
    }
  }

  // Darken the middle so the menu stays readable
  const shade = c.createRadialGradient(width / 2, height / 2, 60, width / 2, height / 2, Math.max(width, height) * 0.65);
  shade.addColorStop(0, 'rgba(7,9,14,0.93)');
  shade.addColorStop(0.45, 'rgba(7,9,14,0.72)');
  shade.addColorStop(1, 'rgba(7,9,14,0.35)');
  c.fillStyle = shade;
  c.fillRect(0, 0, width, height);

  // Rising sparks and passing light beam
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 70; i++) {
    const x = rand(i) * width + Math.sin(t + i) * 14;
    const y = height - ((t * (18 + rand(i + 1) * 45) + rand(i + 2) * height) % height);
    c.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(t * 2 + i));
    c.fillStyle = GEMS[i % 3 ? 0 : i % GEMS.length];
    c.beginPath();
    c.arc(x, y, 0.8 + rand(i + 3) * 1.8, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  const beam = ((t * 0.12) % 1.6) * width - width * 0.3;
  const sweep = c.createLinearGradient(beam, 0, beam + width * 0.25, height * 0.25);
  sweep.addColorStop(0, 'rgba(242,184,36,0)');
  sweep.addColorStop(0.5, 'rgba(242,184,36,0.08)');
  sweep.addColorStop(1, 'rgba(242,184,36,0)');
  c.fillStyle = sweep;
  c.fillRect(0, 0, width, height);
  c.globalCompositeOperation = 'source-over';
}

/** Runs the scene on a canvas at about 30 fps. Returns a function that stops it. */
export function startScene(canvas: HTMLCanvasElement): () => void {
  const c = canvas.getContext('2d');
  if (!c) return () => {};
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame = 0;
  let last = 0;
  const render = (seconds: number) => {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawScene(c, width, height, seconds);
  };
  if (still) {
    const redraw = () => render(2.6);
    redraw();
    window.addEventListener('resize', redraw);
    return () => window.removeEventListener('resize', redraw);
  }
  const loop = (ms: number) => {
    frame = requestAnimationFrame(loop);
    if (ms - last < 32) return;
    last = ms;
    render(ms / 1000);
  };
  frame = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(frame);
}
