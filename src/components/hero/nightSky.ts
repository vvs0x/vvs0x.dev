/**
 * A quiet night sky in ASCII characters: Las Tres Marías (Orion's belt) as
 * three bright stars in a row, a field of fainter stars around them, a slow
 * twinkle, and now and then a meteor. Each of the three is drawn like a small
 * piece of the black hole: a patch of characters from the black hole's ramp,
 * glyph and ink following the light of a bright core, a glow and four thin
 * rays.
 *
 * Canvas 2D only, no three.js: the phone hero uses this instead of the black
 * hole (blackHole.ts).
 */

const RAMP = ' .:-=+*#%@'; // the black hole's ramp, for Las Tres Marías
const STAR_RAMP = '.:+*#'; // faint to bright: the star-like signs of the ramp
const METEOR_RAMP = '*+:.'; // head first, faintest last
const CELL = { width: 7, height: 12 }; // one character, in CSS pixels
const FONT_SCALE = 0.86; // font size relative to the cell height
const SEED = 7;

// Las Tres Marías: three stars in a row that rises a little to the right.
const BELT = {
  x: 0.5, // middle star, share of the width
  y: 0.34, // middle star, share of the height
  half: 0.22, // half the row's width, share of the width
  rise: 0.14, // how much higher the right star sits, share of half the width
  radius: 0.4, // radius of a star, share of half the row's width
  outer: 0.93, // the two outer stars are a touch smaller ...
  middle: 1.02, // ... than the middle one
  pulseBase: 0.92, // their light breathes between ...
  pulse: 0.08, // ... this share plus and minus this much
};

// Light of one María at (u, v), in star radii from its centre: a bright core,
// a glow and a thin ray across and one down.
const MARIA = {
  core: 0.16, // gaussian width of the core, in radii
  halo: 0.5, // brightness of the glow
  haloWidth: 0.4,
  haloPower: 1.7,
  ray: 0.36, // brightness of the rays
  rayWidthH: 0.13, // thinness of the horizontal ray ...
  rayWidthV: 0.16, // ... and of the vertical ray
  rayLengthH: 0.62, // how far the horizontal ray reaches ...
  rayLengthV: 0.72, // ... and the vertical one
};

const SHADES = 12; // steps from dim to ink for a María's glyphs

const METEOR = {
  trail: 9, // characters from head to tail
  interval: 3, // seconds between meteors at frequency 1, at least ...
  spread: 4, // ... plus up to this many
};

/** Tunables of the sky; the defaults are the values tuned on the phone. */
export interface SkySettings {
  /** Share of grid cells that hold a background star. */
  density: number;
  /** Overall brightness of the field stars; 1 is the default. */
  brightness: number;
  /** Meteors per 3–7 seconds; 0 turns them off. */
  meteors: number;
}

export const SKY_SETTINGS: SkySettings = { density: 0.03, brightness: 1, meteors: 1 };

interface Star {
  col: number;
  row: number;
  base: number; // brightness before twinkling, 0..1
  amp: number; // how deep the twinkle is
  speed: number; // radians per second
  phase: number;
  fade: number; // dimmer towards the bottom, where the name sits
}

interface BeltStar {
  x: number;
  y: number;
  radius: number; // in CSS pixels
}

type Rgb = [number, number, number];

interface Sky {
  cols: number;
  rows: number;
  stars: Star[];
  belt: BeltStar[];
}

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function segmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

function parseHex(value: string): Rgb | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  const hex = match[1].length === 3 ? [...match[1]].map((c) => c + c).join('') : match[1];
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
}

function mixRgb(a: Rgb, b: Rgb, t: number) {
  const channel = (i: number) => Math.round(a[i] + (b[i] - a[i]) * t);
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

/** Light of one María at (u, v), in star radii from its centre; 1 is full. */
function mariaLight(u: number, v: number) {
  const d = Math.hypot(u, v);
  const core = Math.exp(-((d / MARIA.core) ** 2));
  const glow = MARIA.halo / (1 + (d / MARIA.haloWidth) ** MARIA.haloPower);
  const across =
    MARIA.ray * Math.exp(-((v / MARIA.rayWidthH) ** 2)) * Math.exp(-Math.abs(u) / MARIA.rayLengthH);
  const down =
    MARIA.ray * Math.exp(-((u / MARIA.rayWidthV) ** 2)) * Math.exp(-Math.abs(v) / MARIA.rayLengthV);
  return core + glow + across + down;
}

function beltStars(width: number, height: number): BeltStar[] {
  const half = Math.min(width * BELT.half, height * 0.3);
  const rise = half * BELT.rise;
  const cx = width * BELT.x;
  const cy = height * BELT.y;
  const radius = half * BELT.radius;
  return [
    { x: cx - half, y: cy + rise, radius: radius * BELT.outer },
    { x: cx, y: cy, radius: radius * BELT.middle },
    { x: cx + half, y: cy - rise, radius: radius * BELT.outer },
  ];
}

function makeSky(width: number, height: number, density: number): Sky {
  const cols = Math.max(1, Math.floor(width / CELL.width));
  const rows = Math.max(1, Math.floor(height / CELL.height));
  const random = mulberry32(SEED);
  const belt = beltStars(width, height);
  // Keep the sky clear around the three stars so they stand out.
  const half = Math.min(width * BELT.half, height * 0.3);
  const clear = half * BELT.radius * 1.35;
  const stars: Star[] = [];

  for (let row = 1; row < rows - 1; row++) {
    for (let col = 1; col < cols - 1; col++) {
      const px = (col + 0.5) * CELL.width;
      const py = (row + 0.5) * CELL.height;
      const d = Math.min(
        segmentDistance(px, py, belt[0].x, belt[0].y, belt[1].x, belt[1].y),
        segmentDistance(px, py, belt[1].x, belt[1].y, belt[2].x, belt[2].y),
      );
      const keep = smoothstep(clear, clear * 1.8, d);
      const v = (row + 0.5) / rows;
      // Fewer and dimmer stars behind the name at the bottom.
      const low = 1 - 0.55 * smoothstep(0.62, 0.95, v);
      const roll = random();
      const shape = random();
      const tw = random();
      const sp = random();
      const ph = random();
      if (roll > density * keep * low) continue;
      stars.push({
        col,
        row,
        // Mostly faint stars, a few bright ones.
        base: 0.26 + Math.pow(shape, 2.2) * 0.8,
        amp: 0.22 + tw * 0.42,
        speed: 0.5 + sp * 1.3,
        phase: ph * Math.PI * 2,
        fade: 1 - 0.8 * smoothstep(0.6, 0.96, v),
      });
    }
  }

  return { cols, rows, stars, belt };
}

function spawnMeteor(width: number, height: number, random: () => number): Meteor {
  const left = random() < 0.65; // most fall to the left
  const x = width * (left ? 0.64 + random() * 0.3 : 0.06 + random() * 0.3);
  const y = height * (0.05 + random() * 0.2);
  const travel = width * (0.45 + random() * 0.2);
  const drop = Math.min(travel * (0.28 + random() * 0.2), height * 0.28);
  const life = 0.8 + random() * 0.35;
  return {
    x,
    y,
    vx: ((left ? -1 : 1) * travel) / life,
    vy: drop / life,
    age: 0,
    life,
  };
}

/**
 * Draws the sky into `container`. Returns a function that stops everything,
 * or null without a 2D canvas context.
 */
export function mountNightSky(
  container: HTMLElement,
  settings: SkySettings = SKY_SETTINGS,
): (() => void) | null {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return null;
  const ctx: CanvasRenderingContext2D = context;
  canvas.setAttribute('aria-hidden', 'true');
  container.appendChild(canvas);

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const random = mulberry32(SEED + 1);

  const colors = { bg: '#ffffff', ink: '#111111', dim: '#666666' };
  let font = 'monospace';
  let fieldFont = '';
  let shades: string[] = []; // dim to ink, for the glyphs of Las Tres Marías
  let width = 0;
  let height = 0;
  let sky: Sky | null = null;
  let seconds = 0;
  let meteor: Meteor | null = null;
  let nextMeteor = 1.6 + random() * 2.2;
  let frame = 0;
  let last = 0;

  function readColors() {
    const style = getComputedStyle(document.documentElement);
    const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    colors.bg = token('--color-bg', '#ffffff');
    colors.ink = token('--color-text', '#111111');
    colors.dim = token('--color-text-muted', '#666666');
    font = token('--font-mono', 'monospace');
    fieldFont = `${Math.round(CELL.height * FONT_SCALE)}px ${font}`;
    const dim = parseHex(colors.dim);
    const ink = parseHex(colors.ink);
    shades = Array.from({ length: SHADES + 1 }, (_, i) =>
      dim && ink ? mixRgb(dim, ink, i / SHADES) : colors.ink,
    );
  }

  function drawMeteor(m: Meteor) {
    const u = Math.min(1, m.age / m.life);
    const envelope = Math.max(0, Math.min(1, u / 0.12, (1 - u) / 0.4));
    if (envelope <= 0 || !sky) return;
    const speed = Math.hypot(m.vx, m.vy);
    const ux = m.vx / speed;
    const uy = m.vy / speed;
    // One step per cell, so every character of the trail sits in its own cell.
    const step = Math.min(
      CELL.width / Math.max(Math.abs(ux), 1e-3),
      CELL.height / Math.max(Math.abs(uy), 1e-3),
    );
    ctx.font = fieldFont;
    ctx.fillStyle = colors.ink;
    const seen = new Set<number>();
    for (let k = 0; k < METEOR.trail; k++) {
      const col = Math.floor((m.x - ux * step * k) / CELL.width);
      const row = Math.floor((m.y - uy * step * k) / CELL.height);
      if (col < 0 || row < 0 || col >= sky.cols || row >= sky.rows) continue;
      const key = row * sky.cols + col;
      if (seen.has(key)) continue;
      seen.add(key);
      const along = 1 - k / (METEOR.trail - 1); // 1 at the head
      const glyph = METEOR_RAMP[Math.min(METEOR_RAMP.length - 1, Math.round((1 - along) * (METEOR_RAMP.length - 1)))];
      ctx.globalAlpha = envelope * along;
      ctx.fillText(glyph, (col + 0.5) * CELL.width, (row + 0.5) * CELL.height);
    }
  }

  function draw(time: number) {
    if (!sky) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Background stars.
    ctx.font = fieldFont;
    for (const star of sky.stars) {
      const wave = 0.5 + 0.5 * Math.sin(time * star.speed + star.phase);
      const level = Math.min(
        1,
        Math.max(0, star.base * (1 - star.amp * wave) * star.fade * settings.brightness),
      );
      const glyph = STAR_RAMP[Math.round(level * (STAR_RAMP.length - 1))];
      ctx.globalAlpha = Math.min(1, 0.3 + level * 0.8);
      ctx.fillStyle = level > 0.52 ? colors.ink : colors.dim;
      ctx.fillText(glyph, (star.col + 0.5) * CELL.width, (star.row + 0.5) * CELL.height);
    }

    if (meteor) drawMeteor(meteor);

    // Las Tres Marías: each one a small ASCII picture in the manner of the
    // black hole. Glyph and ink follow the light, which slowly breathes.
    ctx.globalAlpha = 1;
    ctx.font = fieldFont;
    for (let s = 0; s < sky.belt.length; s++) {
      const star = sky.belt[s];
      const col0 = Math.floor(star.x / CELL.width);
      const row0 = Math.floor(star.y / CELL.height);
      const pulse = BELT.pulseBase + BELT.pulse * Math.sin(time * 0.9 + s * 2.1);
      const cols = Math.ceil((star.radius * 1.5) / CELL.width);
      const rows = Math.ceil((star.radius * 1.7) / CELL.height);
      for (let j = -rows; j <= rows; j++) {
        for (let i = -cols; i <= cols; i++) {
          const col = col0 + i;
          const row = row0 + j;
          if (col < 0 || row < 0 || col >= sky.cols || row >= sky.rows) continue;
          const light =
            mariaLight((i * CELL.width) / star.radius, (j * CELL.height) / star.radius) * pulse;
          const glyph = Math.min(RAMP.length - 1, Math.floor(light * RAMP.length));
          if (glyph === 0) continue;
          ctx.fillStyle = shades[Math.round(smoothstep(0.15, 0.65, light) * SHADES)];
          ctx.fillText(RAMP[glyph], (col + 0.5) * CELL.width, (row + 0.5) * CELL.height);
        }
      }
    }
  }

  function tick(now: number) {
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    seconds += dt;
    if (meteor) {
      meteor.age += dt;
      if (meteor.age >= meteor.life) {
        meteor = null;
        nextMeteor = seconds + (METEOR.interval + random() * METEOR.spread) / Math.max(0.1, settings.meteors);
      }
    }
    if (!meteor && settings.meteors > 0 && width > 0 && seconds >= nextMeteor) {
      meteor = spawnMeteor(width, height, random);
    }
    draw(seconds);
    frame = requestAnimationFrame(tick);
  }

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    if (w === width && h === height) return;
    width = w;
    height = h;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    sky = makeSky(w, h, settings.density);
    meteor = null;
    draw(seconds);
  }

  const resizeObserver = new ResizeObserver(resize);
  // Follow the light/dark switch.
  const themeObserver = new MutationObserver(() => {
    readColors();
    draw(seconds);
  });

  const onVisibility = () => {
    if (still) return;
    if (document.hidden) {
      cancelAnimationFrame(frame);
    } else {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };

  readColors();
  canvas.style.cssText = 'display:block;width:100%;height:100%;pointer-events:none';
  resize();
  resizeObserver.observe(container);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', onVisibility);
  if (!still) {
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  return () => {
    cancelAnimationFrame(frame);
    resizeObserver.disconnect();
    themeObserver.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    canvas.remove();
  };
}
