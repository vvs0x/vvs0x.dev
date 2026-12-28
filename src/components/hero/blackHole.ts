/**
 * A black hole in ASCII characters. Two passes: the first follows one bundle
 * of light rays per character through the curved space around the hole and
 * stores the brightness, one pixel per character; the second turns each of
 * those pixels into a glyph.
 *
 * Lengths are in Schwarzschild radii: the horizon is at 1, light can circle
 * the hole at 1.5, and matter falls in from orbits below 3. Dragging turns
 * the view around the hole.
 *
 * Loaded on the start page only (see Hero.tsx), so three.js is not part of
 * the other pages.
 */
import {
  CanvasTexture,
  Color,
  MathUtils,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

const RAMP = ' .:-=+*#%@'; // dark to bright
const CELL = { width: 5, height: 9.5 }; // one character, in CSS pixels
const CELL_PHONE = { width: 5, height: 9 };
const FONT_SCALE = 0.86; // font size relative to the cell height
const DISK_INNER = 3; // last stable orbit
const DISK_OUTER = 10;
const MAX_ELEVATION = 1.4; // how far up or down the view can be dragged
const DRAG = 0.006; // radians per dragged pixel
const LIGHT_SPEED = 900; // of the moving camera, in radii per second
const DISTANCE = 26; // camera to hole
const ELEVATION = 0.15; // camera above the disk, in radians
const ROLL = -0.3; // tilt of the whole picture, in radians
const SPEED = 7.7; // rotation of the disk
const GAIN = 1.9; // overall brightness
const SHIFT = 0.6; // strength of the red- and blueshift; 1 is physical, but very dark on one side
const HEAT = 2; // photon energy over disk temperature: higher means more contrast
const RING = 3; // extra light for the thin ring around the shadow
const RAYS = [3, 4]; // light rays per character, across and down
const STARS = 0.35; // share of sky cells that hold a star
const SKY = 50; // sky cells per radian: more cells, more stars

const VERTEX = /* glsl */ `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const HOLE = /* glsl */ `
  uniform vec2 uCell;    // character size in device pixels
  uniform vec2 uCenter;  // the hole, in device pixels from the bottom left
  uniform float uFocal;  // device pixels per unit of slope
  uniform float uTime;
  uniform vec3 uEye;
  uniform vec3 uRight;
  uniform vec3 uUp;
  uniform vec3 uForward;
  uniform vec3 uBeta;    // camera velocity as a fraction of the speed of light

  const float INNER = ${DISK_INNER.toFixed(2)};
  const vec2 RAYS = vec2(${RAYS[0]}, ${RAYS[1]});
  const float OUTER = ${DISK_OUTER.toFixed(2)};

  float hash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x),
          mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
          mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }

  // Brightness of a glowing body at one wavelength (Planck), 1 at t = 1.
  float planck(float t) {
    const float X = ${HEAT.toFixed(2)};
    return (exp(X) - 1.0) / (exp(X / max(t, 0.05)) - 1.0);
  }

  // Streaks along the orbits.
  float streaks(float r, float angle, float seed) {
    vec2 c = vec2(cos(angle), sin(angle));
    float n = 0.6 * noise(vec3(c * 1.8 + 20.0, r * 2.2 + seed));
    n += 0.4 * noise(vec3(c * 4.5 + 40.0, r * 5.0 + seed));
    return smoothstep(0.25, 0.75, n);
  }

  // Inner orbits are faster, which would wind the streaks up without end. So
  // two copies restart in turn, each while it is faded out.
  float gas(float r, float angle) {
    float omega = ${SPEED.toFixed(2)} * pow(r, -1.5);
    const float PERIOD = 4.6;
    float a = fract(uTime / PERIOD);
    float b = fract(uTime / PERIOD + 0.5);
    float seedA = 7.0 * mod(floor(uTime / PERIOD), 50.0);
    float seedB = 7.0 * mod(floor(uTime / PERIOD + 0.5), 50.0) + 400.0;
    float one = streaks(r, angle - omega * (a - 0.5) * PERIOD, seedA);
    float two = streaks(r, angle - omega * (b - 0.5) * PERIOD, seedB);
    return mix(two, one, 1.0 - abs(2.0 * a - 1.0));
  }

  // Brightness and opacity of the disk where a ray crosses it. b is the ray's
  // impact parameter around the disk's axis, positive where the gas comes
  // towards the camera.
  vec2 disk(vec3 p, float b) {
    float r = length(p.xz);
    if (r < INNER || r > OUTER) return vec2(0.0);
    float edge = smoothstep(INNER, INNER + 0.35, r) * (1.0 - smoothstep(OUTER * 0.55, OUTER, r));
    float texture = gas(r, atan(p.z, p.x));
    // Frequency shift of gas on a circular orbit: Doppler effect, time
    // dilation and gravity in one.
    float omega = sqrt(0.5 / (r * r * r));
    float g = sqrt(1.0 - 1.5 / r) / (1.0 - omega * b);
    // Temperature of a thin disk, 1 at its hottest orbit.
    float heat = pow((1.0 - sqrt(INNER / r)) / (r * r * r), 0.25) / 0.2141;
    float light = planck(heat * pow(g, ${SHIFT.toFixed(2)})) * mix(0.3, 1.15, texture);
    return vec2(light, 0.85) * edge;
  }

  float star(vec3 dir) {
    vec3 q = dir * ${SKY.toFixed(1)};
    vec3 cell = floor(q);
    float h = hash(cell + 90.0);
    if (h > ${STARS.toFixed(3)}) return 0.0;
    vec3 at = cell + 0.25 + 0.5 * vec3(hash(cell + 11.0), hash(cell + 23.0), hash(cell + 37.0));
    float size = 0.36 * uCell.y / uFocal * ${SKY.toFixed(1)};
    float d = length(cross(dir, at));
    if (d > size) return 0.0;
    // Random temperature and velocity; most stars are cool and faint.
    float shift = 1.0 + 0.1 * (hash(cell + 67.0) - 0.5);
    float t = 0.4 + pow(hash(cell + 51.0), 6.0);
    return min(0.5, 0.05 + 0.32 * planck(t * shift));
  }

  float trace(vec2 pixel, bool sky) {
    vec2 s = (pixel - uCenter) / uFocal;
    vec3 v = normalize(uForward + s.x * uRight + s.y * uUp);
    // Lorentz transform from the moving camera to the hole's frame (aberration).
    float along = dot(uBeta, v);
    float gamma = 1.0 / sqrt(1.0 - dot(uBeta, uBeta));
    v = normalize(v / gamma - uBeta + gamma / (gamma + 1.0) * along * uBeta);
    vec3 aim = v;
    vec3 p = uEye;
    int crossings = 0;
    // Straight on to the region where bending matters.
    p += v * max(0.0, -dot(p, v) - 16.0);
    vec3 c = cross(p, v);
    float h2 = dot(c, c);
    float light = 0.0;
    float clear = 1.0;

    for (int i = 0; i < 220; i++) {
      float r = length(p);
      if (r < 1.0) return light;
      if (r > 17.5 && dot(p, v) > 0.0) break;
      float dt = clamp(0.09 * (r - 0.6), 0.03, 0.7);
      v += -1.5 * h2 * p / pow(r, 5.0) * dt;
      vec3 next = p + v * dt;
      if (p.y * next.y < 0.0) {
        vec2 hit = disk(mix(p, next, p.y / (p.y - next.y)), c.y);
        // From the third crossing on, the light has circled the hole.
        crossings++;
        light += clear * hit.x * (crossings > 2 ? ${RING.toFixed(1)} : 1.0);
        clear *= 1.0 - hit.y;
      }
      p = next;
    }
    // Stars sit where the ray was aimed, not where it ends up: bent light
    // would smear them into dashes. None right next to the shadow.
    if (sky && dot(normalize(v), aim) > 0.8) light += clear * star(aim);
    return light;
  }

  void main() {
    vec2 corner = floor(gl_FragCoord.xy) * uCell;
    float light = 0.0;
    for (float j = 0.0; j < RAYS.y; j++) {
      for (float i = 0.0; i < RAYS.x; i++) {
        light += trace(corner + uCell * (vec2(i, j) + 0.5) / RAYS, false);
      }
    }
    light /= RAYS.x * RAYS.y;
    if (light < 0.02) light = trace(corner + 0.5 * uCell, true);
    gl_FragColor = vec4(vec3(1.0 - exp(-${GAIN.toFixed(2)} * light)), 1.0);
  }
`;

const ASCII = /* glsl */ `
  uniform sampler2D uLight;
  uniform sampler2D uGlyphs;
  uniform vec2 uCell;
  uniform vec3 uBg;
  uniform vec3 uDim;
  uniform vec3 uInk;
  uniform float uHeight;

  void main() {
    vec2 cell = floor(gl_FragCoord.xy / uCell);
    vec2 inside = gl_FragCoord.xy - cell * uCell;
    float light = texelFetch(uLight, ivec2(cell), 0).r;
    // Quieter at the bottom, where the name sits.
    light *= mix(0.3, 1.0, smoothstep(0.08, 0.42, (cell.y + 0.5) * uCell.y / uHeight));
    float index = min(floor(light * ${RAMP.length}.0), ${RAMP.length - 1}.0);
    float glyph = texelFetch(uGlyphs, ivec2(vec2(index * uCell.x, 0.0) + inside), 0).r;
    vec3 ink = mix(uDim, uInk, smoothstep(0.15, 0.65, light));
    gl_FragColor = vec4(mix(uBg, ink, glyph), 1.0);
  }
`;

/**
 * Draws the scene into `container`. Returns a function that stops everything
 * and frees the GPU, or null without WebGL.
 */
export function mountBlackHole(container: HTMLElement): (() => void) | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: false });
  } catch {
    return null; // no WebGL: the start page shows the name only
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  canvas.style.cursor = 'grab';
  canvas.style.userSelect = 'none';
  canvas.style.touchAction = 'pan-y'; // swiping up and down still scrolls the page
  container.appendChild(canvas);

  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const target = new WebGLRenderTarget(1, 1, {
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: false,
  });
  const glyphCanvas = document.createElement('canvas');
  let glyphs = new CanvasTexture(glyphCanvas);
  const cell = new Vector2(1, 1); // shared by both passes

  const hole = {
    uCell: { value: cell },
    uCenter: { value: new Vector2() },
    uFocal: { value: 1 },
    uTime: { value: 40 },
    uEye: { value: new Vector3() },
    uRight: { value: new Vector3() },
    uUp: { value: new Vector3() },
    uForward: { value: new Vector3() },
    uBeta: { value: new Vector3() },
  };
  const ascii = {
    uLight: { value: target.texture },
    uGlyphs: { value: glyphs },
    uCell: { value: cell },
    uBg: { value: new Color() },
    uDim: { value: new Color() },
    uInk: { value: new Color() },
    uHeight: { value: 1 },
  };

  const holeMaterial = new ShaderMaterial({ uniforms: hole, vertexShader: VERTEX, fragmentShader: HOLE });
  const asciiMaterial = new ShaderMaterial({ uniforms: ascii, vertexShader: VERTEX, fragmentShader: ASCII });
  const geometry = new PlaneGeometry(2, 2);
  const quad = new Mesh(geometry, holeMaterial);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  const camera = new OrthographicCamera();

  function readColors() {
    const style = getComputedStyle(document.documentElement);
    const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    // The glyph edges are blended in sRGB, as the browser does with text.
    ascii.uBg.value.set(token('--color-bg', '#ffffff')).convertLinearToSRGB();
    ascii.uDim.value.set(token('--color-text-muted', '#666666')).convertLinearToSRGB();
    ascii.uInk.value.set(token('--color-text', '#111111')).convertLinearToSRGB();
  }

  /** All characters of the ramp side by side, one cell each. */
  function drawGlyphs() {
    glyphCanvas.width = cell.x * RAMP.length;
    glyphCanvas.height = cell.y;
    const context = glyphCanvas.getContext('2d');
    if (!context) return;
    const mono = getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim();
    context.fillStyle = '#000';
    context.fillRect(0, 0, glyphCanvas.width, glyphCanvas.height);
    context.fillStyle = '#fff';
    context.font = `${Math.round(cell.y * FONT_SCALE)}px ${mono || 'monospace'}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    [...RAMP].forEach((char, i) => context.fillText(char, (i + 0.5) * cell.x, cell.y * 0.52));
    // A texture can't change its size, so each cell size gets a new one.
    glyphs.dispose();
    glyphs = new CanvasTexture(glyphCanvas);
    glyphs.minFilter = glyphs.magFilter = NearestFilter;
    glyphs.generateMipmaps = false;
    ascii.uGlyphs.value = glyphs;
  }

  // ----- Camera -----

  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
  // Where the view has been dragged to, and how fast it still turns.
  const view = { azimuth: 0, elevation: ELEVATION, spinX: 0, spinY: 0 };
  let seconds = 0;

  function turn(azimuth: number, elevation: number) {
    view.azimuth += azimuth;
    view.elevation = MathUtils.clamp(view.elevation + elevation, -MAX_ELEVATION, MAX_ELEVATION);
  }

  function placeCamera() {
    const azimuth = view.azimuth;
    const elevation = view.elevation + (still ? 0 : Math.sin(seconds * 0.11) * 0.025) + pointer.y * 0.05;
    const roll = ROLL + (still ? 0 : Math.sin(seconds * 0.07) * 0.03) + pointer.x * 0.05;
    const flat = Math.cos(elevation);
    hole.uEye.value
      .set(Math.sin(azimuth) * flat, Math.sin(elevation), Math.cos(azimuth) * flat)
      .multiplyScalar(DISTANCE);
    const forward = hole.uForward.value.copy(hole.uEye.value).normalize().negate();
    const right = hole.uRight.value.set(Math.cos(azimuth), 0, -Math.sin(azimuth)).applyAxisAngle(forward, roll);
    hole.uUp.value.crossVectors(right, forward);
  }

  const lastEye = new Vector3();
  const velocity = new Vector3();

  /** Smoothed camera velocity for the Lorentz transform. */
  function measureVelocity(dt: number) {
    if (dt <= 0) return;
    placeCamera();
    velocity.subVectors(hole.uEye.value, lastEye).divideScalar(dt * LIGHT_SPEED).clampLength(0, 0.03);
    lastEye.copy(hole.uEye.value);
    hole.uBeta.value.lerp(velocity, 1 - Math.exp(-8 * dt));
  }

  function draw() {
    placeCamera();
    quad.material = holeMaterial;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    quad.material = asciiMaterial;
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  // ----- Running -----

  let frame = 0;
  let last = 0;
  let width = 0;
  let height = 0;

  function tick(now: number) {
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    seconds += dt;
    hole.uTime.value += dt;
    const ease = 1 - Math.exp(-2.5 * dt);
    pointer.x += (pointer.targetX - pointer.x) * ease;
    pointer.y += (pointer.targetY - pointer.y) * ease;
    if (!drag) {
      turn(view.spinX * dt, view.spinY * dt);
      const slow = Math.exp(-4 * dt);
      view.spinX *= slow;
      view.spinY *= slow;
    }
    measureVelocity(dt);
    draw();
    frame = requestAnimationFrame(tick);
  }

  function resize() {
    if (!container.clientWidth || !container.clientHeight) return;
    if (container.clientWidth === width && container.clientHeight === height) return;
    width = container.clientWidth;
    height = container.clientHeight;
    renderer.setSize(width, height);

    const ratio = renderer.getPixelRatio();
    const phone = width < 640;
    const size = phone ? CELL_PHONE : CELL;
    const cellWidth = Math.round(size.width * ratio);
    const cellHeight = Math.round(size.height * ratio);
    if (cellWidth !== cell.x || cellHeight !== cell.y) {
      cell.set(cellWidth, cellHeight);
      drawGlyphs();
    }
    target.setSize(Math.ceil((width * ratio) / cell.x), Math.ceil((height * ratio) / cell.y));

    // Right of the middle on wide screens, in the upper part on phones.
    const portrait = width < height;
    const unit = portrait ? width * 0.066 : Math.min(width * 0.042, height * 0.07); // pixels per radius
    hole.uCenter.value.set(width * (portrait ? 0.5 : 0.62), height * (portrait ? 0.62 : 0.58)).multiplyScalar(ratio);
    hole.uFocal.value = unit * DISTANCE * ratio;
    ascii.uHeight.value = height * ratio;
    draw();
  }

  // ----- Dragging -----

  let drag: { id: number; x: number; y: number; time: number } | null = null;

  const onDragStart = (event: PointerEvent) => {
    if (drag || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    view.spinX = view.spinY = 0;
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
  };

  const onDrag = (event: PointerEvent) => {
    if (event.pointerId !== drag?.id) return;
    const azimuth = (drag.x - event.clientX) * DRAG;
    // On touch screens up and down belongs to scrolling.
    const elevation = event.pointerType === 'touch' ? 0 : (event.clientY - drag.y) * DRAG;
    const dt = Math.max(1, event.timeStamp - drag.time) / 1000;
    view.spinX += (MathUtils.clamp(azimuth / dt, -4, 4) - view.spinX) * 0.4;
    view.spinY += (MathUtils.clamp(elevation / dt, -4, 4) - view.spinY) * 0.4;
    drag = { id: drag.id, x: event.clientX, y: event.clientY, time: event.timeStamp };
    turn(azimuth, elevation);
    if (still) draw();
  };

  const onDragEnd = (event: PointerEvent) => {
    if (event.pointerId !== drag?.id) return;
    // Held still before letting go: no spin.
    if (event.timeStamp - drag.time > 80) view.spinX = view.spinY = 0;
    drag = null;
    canvas.style.cursor = 'grab';
  };

  const onPointerMove = (event: PointerEvent) => {
    if (drag) return;
    pointer.targetX = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.targetY = (event.clientY / window.innerHeight) * 2 - 1;
  };

  const resizeObserver = new ResizeObserver(resize);
  // Follow the light/dark switch.
  const themeObserver = new MutationObserver(() => {
    readColors();
    draw();
  });

  readColors();
  resize();
  lastEye.copy(hole.uEye.value);
  canvas.addEventListener('pointerdown', onDragStart);
  canvas.addEventListener('pointermove', onDrag);
  canvas.addEventListener('pointerup', onDragEnd);
  canvas.addEventListener('pointercancel', onDragEnd);
  resizeObserver.observe(container);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (!still) {
    if (mouse) window.addEventListener('pointermove', onPointerMove);
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('pointermove', onPointerMove);
    resizeObserver.disconnect();
    themeObserver.disconnect();
    geometry.dispose();
    holeMaterial.dispose();
    asciiMaterial.dispose();
    glyphs.dispose();
    target.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  };
}
