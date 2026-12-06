/**
 * Bespoke WebGL 1 Linen / Curtain Cloth Hover Shader for Selected Works.
 *
 * Renders a 72×72 subdivided quad mesh pinned at the top edge, driven by
 * multi-harmonic diagonal traveling waves, critically-damped pointer spring
 * tracking, horizontal velocity wind gusts, and directional half-Lambert
 * lighting + soft woven sheen. Zero external dependencies, 0% idle GPU cost.
 */

interface ClothConfig {
  angle: number;
  waves: number;
  amp: number;
  edgeBillow: number;
  speed: number;
  light: number;
  sheen: number;
  overscan: number;
  hoverIn: number;
  settle: number;
  lag: number;
  grid: number;
  minSize: number;
}

interface ClothItem {
  im: HTMLImageElement;
  tex: WebGLTexture;
  cv: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  o: number;
  d: number;
  cw: number;
  ch: number;
  k: number;
  kt: number;
  cx: number;
  vx: number;
  tcx: number;
  g: number;
  gt: number;
  gv: number;
  t: number;
  ph: [number, number, number];
  lx: number | null;
  on: boolean;
}

const CONFIG: ClothConfig = {
  angle: 24,
  waves: 1.65,
  amp: 0.026,
  edgeBillow: 0.064,
  speed: 0.92,
  light: 0.22,
  sheen: 0.045,
  overscan: 0.085,
  hoverIn: 0.65,
  settle: 1.35,
  lag: 2.3,
  grid: 60,
  minSize: 180,
};

const VERT_SRC = `
precision highp float;
attribute vec2 a;
uniform vec2 S;
uniform float O;
uniform vec4 T, F;
uniform vec3 P;
varying vec2 vu;
varying vec3 vn;
varying float vz;

void main() {
  float w = S.x, h = S.y;
  float t = T.x, K = T.y, cx = T.z, g = 1.0 + T.w * 0.5;
  vec2 p = vec2((a.x - 0.5) * w, a.y * h);

  // Pin top edge (0 at top, 1 at bottom) like a suspended gallery linen sheet
  float r = a.y * (2.0 - a.y);

  // Diagonal traveling wave basis
  float th = F.x;
  vec2 f = vec2(-cx * sin(th), cos(th));
  vec2 n = vec2(f.y, -f.x);
  float k = 6.2832 * F.y / w;
  float X = dot(p, n), Y = dot(p, f);

  // Three non-commensurate harmonics for organic cloth folds
  vec3 A = vec3(1.0, 0.3, 0.35);
  vec3 Kn = vec3(k, k * 1.28, k * 0.55);
  vec3 Kf = vec3(k * 0.14, k * 0.2, k * 0.08);
  vec3 ph = Kn * X + Kf * Y + P;
  vec3 sn = sin(ph), cs = cos(ph);

  float amp = F.z * K * g * r;
  float z = amp * dot(A, sn);
  vec2 dz = amp * (dot(A * cs, Kn) * n + dot(A * cs, Kf) * f) * 0.6;

  // Edge billow & gentle wind drift beyond frame overscan
  float ce = 0.35 + 0.65 * pow(abs(a.x - 0.5) * 2.0, 1.2);
  vec2 d = -n * amp * 0.55 * ce * dot(A, cs);
  float sx = sign(a.x - 0.5);
  float edge = pow(abs(a.x - 0.5) * 2.0, 1.6);
  float away = -cx * sx;
  d.x += sx * F.w * K * g * edge * (a.y * (0.275 + 0.575 * away) + r * 0.3 * sin(t * 0.62 - a.y * 2.4 + sx * 1.3));
  d.y += -F.w * 0.35 * K * g * a.y * a.y * (0.5 + 0.5 * sin(t * 0.5 + a.x * 3.1 * -cx));
  d.x += -cx * F.w * 0.3 * K * g * r * (0.6 + 0.4 * sin(t * 0.37));

  // Perspective foreshortening
  float D = 2.4 * max(w, h);
  float sc = D / (D - z * (0.45 + 0.55 * ce));
  vec2 q = vec2((p.x + d.x) * sc, h * 0.5 + (p.y + d.y - h * 0.5) * sc);

  gl_Position = vec4(q.x / (w * 0.5 + O), 1.0 - 2.0 * (q.y + O) / (h + 2.0 * O), 0.0, 1.0);
  vu = a;
  vn = normalize(vec3(-dz, 1.0));
  vz = z / max(F.z, 1.0);
}
`;

const FRAG_SRC = `
precision highp float;
uniform sampler2D I;
uniform vec4 Q;
varying vec2 vu;
varying vec3 vn;
varying float vz;

void main() {
  vec3 c = texture2D(I, vu).rgb;
  vec3 n = normalize(vn);
  vec3 L = normalize(vec3(-0.35, -0.45, 0.82));
  float hl = dot(n, L) * 0.5 + 0.5;
  float h0 = L.z * 0.5 + 0.5;
  float diff = hl * hl - h0 * h0;

  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(n, H), 0.0), 6.0) - pow(H.z, 6.0);

  // Soft exponential tone-clamping for tactile matte linen folds
  float l = Q.x * diff * 2.2 + Q.y * spec * 1.6;
  l = l < 0.0 ? -0.1 * (1.0 - exp(l * 10.0)) : 0.075 * (1.0 - exp(-l * 14.0));
  gl_FragColor = vec4(c * (1.0 + l), 1.0);
}
`;

export function initCurtainFx(): void {
  if (typeof window === 'undefined') return;

  const forceFx = /[?&]fx=force\b/.test(window.location.search);
  const reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  const desktopMQ = window.matchMedia('(min-width: 761px) and (any-pointer: fine)');
  if (reducedMQ.matches || (!forceFx && !desktopMQ.matches)) return;

  const images = Array.from(
    document.querySelectorAll<HTMLImageElement>('img[data-curtain-img]'),
  );
  if (!images.length) return;

  const glCanvas = document.createElement('canvas');
  const gl = glCanvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: true,
    depth: false,
    powerPreference: 'low-power',
  });
  if (!gl) return;

  // Skip software rasterizers unless explicitly forced via ?fx=force
  const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = debugExt
    ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL))
    : '';
  if (
    !forceFx &&
    /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i.test(
      renderer,
    )
  ) {
    return;
  }

  const compile = (type: number, src: string): WebGLShader | null => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };

  const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return;

  const program = gl.createProgram();
  if (!program) return;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  // Build subdivided grid mesh once
  const g = CONFIG.grid;
  const verts = new Float32Array((g + 1) * (g + 1) * 2);
  const indices = new Uint16Array(g * g * 6);
  for (let row = 0, ptr = 0; row <= g; row++) {
    for (let col = 0; col <= g; col++) {
      verts[ptr++] = col / g;
      verts[ptr++] = row / g;
    }
  }
  for (let row = 0, ptr = 0; row < g; row++) {
    for (let col = 0; col < g; col++) {
      const idx = row * (g + 1) + col;
      indices[ptr++] = idx;
      indices[ptr++] = idx + 1;
      indices[ptr++] = idx + g + 1;
      indices[ptr++] = idx + 1;
      indices[ptr++] = idx + g + 2;
      indices[ptr++] = idx + g + 1;
    }
  }

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

  const posLoc = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const uniforms = {
    I: gl.getUniformLocation(program, 'I'),
    S: gl.getUniformLocation(program, 'S'),
    O: gl.getUniformLocation(program, 'O'),
    T: gl.getUniformLocation(program, 'T'),
    F: gl.getUniformLocation(program, 'F'),
    Q: gl.getUniformLocation(program, 'Q'),
    P: gl.getUniformLocation(program, 'P'),
  };
  gl.uniform1i(uniforms.I, 0);
  gl.clearColor(0, 0, 0, 0);

  // Pre-crop image matching object-fit: cover + object-position
  const rasterizeCover = (
    img: HTMLImageElement,
    tw: number,
    th: number,
  ): HTMLCanvasElement => {
    const ow = img.offsetWidth || tw;
    const oh = img.offsetHeight || th;
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const coverScale = Math.max(ow / nw, oh / nh);
    const drawnW = ow / coverScale;
    const objPos = getComputedStyle(img)
      .objectPosition.split(' ')
      .map((val) => (/%$/.test(val) ? parseFloat(val) / 100 : 0.5));

    const scale = tw / drawnW;
    const scaled = document.createElement('canvas');
    scaled.width = Math.max(1, Math.round(nw * scale));
    scaled.height = Math.max(1, Math.round(nh * scale));
    const sctx = scaled.getContext('2d');
    if (sctx) {
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(img, 0, 0, scaled.width, scaled.height);
    }

    const out = document.createElement('canvas');
    out.width = tw;
    out.height = th;
    const octx = out.getContext('2d');
    if (octx) {
      octx.imageSmoothingQuality = 'high';
      const ox = -Math.round((scaled.width - tw) * objPos[0]);
      const oy = -Math.round(
        (scaled.height - th) * (objPos[1] === undefined ? 0.5 : objPos[1]),
      );
      octx.drawImage(scaled, ox, oy);
    }
    return out;
  };

  const items = new Map<HTMLImageElement, ClothItem>();
  document.documentElement.classList.add('fx-curtain-on');

  const isReadyImage = (img: HTMLImageElement): boolean =>
    img.complete &&
    img.naturalWidth > 0 &&
    img.offsetWidth >= CONFIG.minSize &&
    (!img.classList.contains('rv-img') || img.classList.contains('in'));

  const ensureItem = (img: HTMLImageElement): ClothItem | null => {
    let item = items.get(img);
    const w = img.offsetWidth;
    const h = img.offsetHeight;
    if (item && item.w === w && item.h === h) return item;
    if (!isReadyImage(img)) return null;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const overscan = Math.round(Math.max(w, h) * CONFIG.overscan);

    if (!item) {
      const tex = gl.createTexture();
      const cv = document.createElement('canvas');
      const ctx = cv.getContext('2d');
      if (!tex || !ctx) return null;
      cv.className = 'fx-curtain';
      cv.setAttribute('aria-hidden', 'true');
      item = {
        im: img,
        tex,
        cv,
        ctx,
        w: 0,
        h: 0,
        o: overscan,
        d: dpr,
        cw: 0,
        ch: 0,
        k: 0,
        kt: 0,
        cx: 0,
        vx: 0,
        tcx: 0,
        g: 0,
        gt: 0,
        gv: 0,
        t: Math.random() * 20,
        ph: [Math.random() * 6, 1.9, 4.1],
        lx: null,
        on: false,
      };
      items.set(img, item);
    }

    item.w = w;
    item.h = h;
    item.o = overscan;
    item.d = dpr;
    item.cw = Math.round((w + 2 * overscan) * dpr);
    item.ch = Math.round((h + 2 * overscan) * dpr);
    item.cv.width = item.cw;
    item.cv.height = item.ch;
    item.cv.style.width = `${w + 2 * overscan}px`;
    item.cv.style.height = `${h + 2 * overscan}px`;

    gl.bindTexture(gl.TEXTURE_2D, item.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    try {
      const texSource = rasterizeCover(
        img,
        Math.round(w * dpr),
        Math.round(h * dpr),
      );
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGB,
        gl.RGB,
        gl.UNSIGNED_BYTE,
        texSource,
      );
    } catch {
      items.delete(img);
      return null;
    }

    if (glCanvas.width < item.cw || glCanvas.height < item.ch) {
      glCanvas.width = Math.max(glCanvas.width, item.cw);
      glCanvas.height = Math.max(glCanvas.height, item.ch);
    }

    // Warm shader pipeline
    gl.viewport(0, 0, 1, 1);
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    return item;
  };

  // Lazy texture warmup when images enter viewport and scrolling pauses
  const rIC =
    window.requestIdleCallback ||
    ((cb: IdleRequestCallback) => window.setTimeout(cb, 200));
  const inView = new Set<HTMLImageElement>();
  let lastScrollTime = 0;

  window.addEventListener(
    'scroll',
    () => {
      lastScrollTime = performance.now();
    },
    { passive: true },
  );

  const warm = (img: HTMLImageElement) => {
    rIC(() => {
      if (!inView.has(img) || items.has(img)) return;
      if (performance.now() - lastScrollTime < 280 || !ensureItem(img)) {
        window.setTimeout(() => warm(img), 320);
      }
    });
  };

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const target = entry.target as HTMLImageElement;
        if (entry.isIntersecting) {
          inView.add(target);
          warm(target);
        } else {
          inView.delete(target);
        }
      });
    },
    { rootMargin: '220px 0px' },
  );

  glCanvas.width = glCanvas.height = 2;
  gl.viewport(0, 0, 2, 2);
  gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);

  images.forEach((img) => {
    io.observe(img);
    img.addEventListener('load', () => {
      const existing = items.get(img);
      if (existing) existing.w = 0;
    });
  });

  const stepSpring = (
    pos: number,
    vel: number,
    target: number,
    omega: number,
    dt: number,
  ): [number, number] => {
    const accel = omega * omega * (target - pos) - 2 * omega * vel;
    const nextVel = vel + accel * dt;
    return [pos + nextVel * dt, nextVel];
  };

  const renderItem = (item: ClothItem, dt: number) => {
    const rate = item.kt > 0 ? CONFIG.hoverIn : CONFIG.settle;
    item.k += (item.kt - item.k) * (1 - Math.exp((-dt * 4.6) / rate));

    [item.cx, item.vx] = stepSpring(
      item.cx,
      item.vx,
      item.tcx,
      CONFIG.lag,
      dt,
    );
    item.gt *= Math.exp(-dt * 1.25);
    [item.g, item.gv] = stepSpring(item.g, item.gv, item.gt, 3.0, dt);

    const gust = Math.max(0, item.g);
    const speed = CONFIG.speed * (1 + gust * 0.6);
    item.t += dt * speed;
    const freqScale = [0.55, 0.83, 0.37];
    for (let i = 0; i < 3; i++) {
      item.ph[i] += dt * speed * freqScale[i] * (item.cx * 1.4 - 0.6);
    }

    if (glCanvas.width < item.cw || glCanvas.height < item.ch) {
      glCanvas.width = Math.max(glCanvas.width, item.cw);
      glCanvas.height = Math.max(glCanvas.height, item.ch);
    }

    gl.viewport(0, 0, item.cw, item.ch);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, item.cw, item.ch);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.SCISSOR_TEST);

    gl.bindTexture(gl.TEXTURE_2D, item.tex);
    gl.uniform2f(uniforms.S, item.w, item.h);
    gl.uniform1f(uniforms.O, item.o);
    gl.uniform4f(
      uniforms.F,
      (CONFIG.angle * Math.PI) / 180,
      CONFIG.waves,
      CONFIG.amp * item.w,
      CONFIG.edgeBillow * item.w,
    );
    gl.uniform4f(uniforms.Q, CONFIG.light, CONFIG.sheen, 0, 0);
    gl.uniform4f(uniforms.T, item.t, item.k, item.cx, gust);
    gl.uniform3f(uniforms.P, item.ph[0], item.ph[1], item.ph[2]);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);

    item.ctx.clearRect(0, 0, item.cw, item.ch);
    item.ctx.drawImage(
      glCanvas,
      0,
      glCanvas.height - item.ch,
      item.cw,
      item.ch,
      0,
      0,
      item.cw,
      item.ch,
    );

    const rect = item.im.getBoundingClientRect();
    const scale = rect.width / item.w || 1;
    item.cv.style.transform = `translate3d(${(rect.left - item.o * scale).toFixed(1)}px, ${(rect.top - item.o * scale).toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;

    if (!item.on) {
      item.on = true;
      document.body.appendChild(item.cv);
      item.im.classList.add('fx-linen-src');
    }
  };

  const unmountItem = (item: ClothItem) => {
    item.on = false;
    item.cv.remove();
    item.im.classList.remove('fx-linen-src');
    item.k = item.kt = 0;
    item.g = item.gt = item.gv = item.vx = 0;
  };

  let rafId = 0;
  let lastTime = 0;

  const tick = (now: number) => {
    rafId = 0;
    if (document.hidden) return;
    const dt = Math.min(0.05, lastTime ? (now - lastTime) / 1000 : 0.016);
    lastTime = now;

    let anyActive = false;
    items.forEach((item) => {
      if (!item.on && item.kt === 0) return;
      renderItem(item, dt);
      if (item.kt === 0 && item.k < 0.003) {
        unmountItem(item);
      } else {
        anyActive = true;
      }
    });

    if (anyActive) {
      rafId = requestAnimationFrame(tick);
    } else {
      lastTime = 0;
    }
  };

  const startLoop = () => {
    if (!rafId) rafId = requestAnimationFrame(tick);
  };

  const normX = (clientX: number, rect: DOMRect): number =>
    Math.max(-1, Math.min(1, (((clientX - rect.left) / rect.width) * 2 - 1) * 1.6));

  let activeImg: HTMLImageElement | null = null;

  const handleMove = (event: PointerEvent) => {
    if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') {
      return;
    }
    if (reducedMQ.matches) return;

    let hit: HTMLImageElement | null = null;
    let hitRect: DOMRect | null = null;

    for (const img of images) {
      const rect = img.getBoundingClientRect();
      if (
        rect.width > 0 &&
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom
      ) {
        hit = img;
        hitRect = rect;
        break;
      }
    }

    if (activeImg && activeImg !== hit) {
      const prev = items.get(activeImg);
      if (prev) {
        prev.kt = 0;
        prev.lx = null;
      }
      startLoop();
    }

    activeImg = hit;
    if (!hit || !hitRect) return;

    const item = ensureItem(hit);
    if (!item) return;

    item.tcx = normX(event.clientX, hitRect);
    if (item.lx !== null) {
      item.gt = Math.min(1, item.gt + Math.abs(event.clientX - item.lx) / 380);
    }
    item.lx = event.clientX;

    if (item.kt === 0) {
      if (!item.on) {
        item.cx = item.tcx;
        item.vx = 0;
      }
      item.kt = 1;
      renderItem(item, 1 / 60);
    }
    startLoop();
  };

  const clearAll = () => {
    items.forEach((item) => {
      if (item.on) unmountItem(item);
      item.w = 0;
    });
    activeImg = null;
  };

  document.addEventListener('pointermove', handleMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => {
    if (activeImg) {
      const item = items.get(activeImg);
      if (item) item.kt = 0;
      activeImg = null;
      startLoop();
    }
  });
  window.addEventListener('resize', clearAll);
  window.addEventListener('pagehide', clearAll);
  glCanvas.addEventListener('webglcontextlost', clearAll);

  // Live reduced-motion teardown (WCAG 2.3.3)
  reducedMQ.addEventListener('change', () => {
    if (reducedMQ.matches) {
      clearAll();
      document.documentElement.classList.remove('fx-curtain-on');
    }
  });
}
