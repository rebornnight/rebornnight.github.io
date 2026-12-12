import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { CSSProperties, HTMLAttributes, KeyboardEvent } from 'react';
import { Mesh, Program, Renderer, Texture, Triangle, type OGLRenderingContext } from 'ogl';
import { gsap } from 'gsap';

import './MorphSlider.css';

export type MorphTransition = 'melt' | 'ripple' | 'shear' | 'swirl';

export interface MorphSliderItem {
  image: string;
  caption?: string;
}

export interface MorphSliderHandle {
  next: () => void;
  prev: () => void;
  reverseToStart: (duration?: number) => void;
  resetToStart: () => void;
  resize: (w?: number, h?: number) => void;
  isReady: () => boolean;
}

export interface MorphSliderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  items?: MorphSliderItem[];
  startIndex?: number;
  transition?: MorphTransition;
  duration?: number;
  ease?: string;
  intensity?: number;
  scale?: number;
  aberration?: number;
  drift?: number;
  currentScale?: number;
  vignette?: number;
  bufferSize?: [number, number];
  active?: boolean;
  autoplay?: boolean;
  autoplayDelay?: number;
  loop?: boolean;
  radius?: number;
  overlayColor?: string;
  showCaptions?: boolean;
  showControls?: boolean;
  showIndicators?: boolean;
  interactive?: boolean;
  onReady?: () => void;
  className?: string;
  style?: CSSProperties;
}

interface MorphOptions {
  transition: MorphTransition;
  duration: number;
  ease: string;
  intensity: number;
  scale: number;
  aberration: number;
  drift: number;
  currentScale: number;
  vignette: number;
  bufferSize?: [number, number];
  active: boolean;
  overlayColor: string;
  loop: boolean;
}

const TRANSITIONS: Record<MorphTransition, number> = {
  melt: 0,
  ripple: 1,
  shear: 2,
  swirl: 3
};

const DEFAULT_ITEMS: MorphSliderItem[] = [
  {
    image: 'https://images.unsplash.com/photo-1782977389500-dd7adad33ebe?q=80&w=1600&auto=format&fit=crop',
    caption: 'One'
  },
  {
    image: 'https://images.unsplash.com/photo-1781499455083-6ccc3beb20cd?q=80&w=1600&auto=format&fit=crop',
    caption: 'Two'
  },
  {
    image: 'https://images.unsplash.com/photo-1776394254711-4a0d7345269a?q=80&w=1600&auto=format&fit=crop',
    caption: 'Three'
  },
  {
    image: 'https://images.unsplash.com/photo-1781242629922-6f39cc3671cd?q=80&w=1600&auto=format&fit=crop',
    caption: 'Four'
  }
];

const vertexShader = `
attribute vec2 position;
attribute vec2 uv;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const fragmentShader = `
precision highp float;

uniform sampler2D tCurrent;
uniform sampler2D tNext;
uniform vec2 uResolution;
uniform vec2 uCanvasSize;
uniform vec2 uCurrentSize;
uniform vec2 uNextSize;
uniform float uProgress;
uniform float uDir;
uniform int uMode;
uniform float uIntensity;
uniform float uScale;
uniform float uAberration;
uniform float uDrift;
uniform float uCurrentScale;
uniform float uNextScale;
uniform float uVignette;
uniform float uTime;
uniform float uReduce;
uniform vec2 uPointer;
uniform vec3 uOverlay;

varying vec2 vUv;

const float PI = 3.14159265359;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p *= 2.0;
    a *= 0.5;
  }
  return v;
}

mat2 rot(float a) {
  float s = sin(a);
  float c = cos(a);
  return mat2(c, -s, s, c);
}

vec2 coverUV(vec2 uv, vec2 res, vec2 img) {
  float rA = res.x / max(res.y, 1.0);
  float iA = img.x / max(img.y, 1.0);
  vec2 s = vec2(1.0);
  float ratio = rA / max(iA, 0.0001);
  if (ratio > 1.0) {
    s.y = 1.0 / ratio;
  } else {
    s.x = ratio;
  }
  return (uv - 0.5) * s + 0.5;
}

void main() {
  float p = clamp(uProgress, 0.0, 1.0);
  float env = sin(p * PI);

  vec2 uv = (vUv - 0.5) * (uCanvasSize / max(uResolution, vec2(1.0))) + 0.5;

  uv += vec2(sin(uTime * 0.25 + uv.y * 4.0), cos(uTime * 0.22 + uv.x * 4.0)) * uDrift * 0.008;
  uv = (uv - 0.5) * (1.0 - uDrift * 0.02 * sin(uTime * 0.4)) + 0.5;

  vec2 uvC = uv;
  vec2 uvN = uv;
  float m = smoothstep(0.0, 1.0, p);

  if (uReduce < 0.5) {
    if (uMode == 3) {
      vec2 c = uv - 0.5;
      float r = length(c);
      float ang = env * uIntensity * 3.5 * (1.0 - r);
      uvC = rot(ang) * c + 0.5;
      uvN = rot(-ang) * c + 0.5;
      m = smoothstep(0.0, 1.0, p);
    } else if (uMode == 1) {
      float d = distance(uv, uPointer);
      float ring = p * 1.6;
      float wave = sin((d - ring) * 30.0) * env;
      vec2 dir = normalize(uv - uPointer + 1e-4);
      vec2 disp = dir * wave * uIntensity * 0.25;
      uvC = uv + disp;
      uvN = uv + disp * 0.6;
      m = 1.0 - smoothstep(ring - 0.03, ring + 0.03, d);
    } else if (uMode == 2) {
      float slices = 14.0;
      float row = floor(uv.y * slices);
      float rnd = hash11(row);
      vec2 disp = vec2((rnd - 0.5) * env * uIntensity * 0.6, 0.0);
      uvC = uv + disp;
      uvN = uv + disp;
      float localX = uDir > 0.0 ? uv.x : 1.0 - uv.x;
      float th = p * 1.5 - 0.25 + (rnd - 0.5) * 0.25;
      m = 1.0 - smoothstep(th - 0.06, th + 0.06, localX);
    } else {
      float nn = fbm(uv * uScale + uTime * 0.03);
      float warp = fbm(uv * uScale * 1.7 - uTime * 0.02);
      vec2 g = vec2(nn, warp) - 0.5;
      uvC = uv + g * uIntensity * 0.5 * p;
      uvN = uv - g * uIntensity * 0.5 * (1.0 - p);
      m = smoothstep(nn - 0.15, nn + 0.15, p);
    }
  }

  vec2 sC = coverUV((uvC - 0.5) / max(uCurrentScale, 1.0) + 0.5, uResolution, uCurrentSize);
  vec2 sN = coverUV((uvN - 0.5) / max(uNextScale, 1.0) + 0.5, uResolution, uNextSize);

  float ca = uReduce < 0.5 ? uAberration * env * 0.03 : 0.0;

  vec3 colC = vec3(
    texture2D(tCurrent, sC + vec2(ca, 0.0)).r,
    texture2D(tCurrent, sC).g,
    texture2D(tCurrent, sC - vec2(ca, 0.0)).b
  );
  vec3 colN = vec3(
    texture2D(tNext, sN + vec2(ca, 0.0)).r,
    texture2D(tNext, sN).g,
    texture2D(tNext, sN - vec2(ca, 0.0)).b
  );

  vec3 col = mix(colC, colN, m);

  float vig = smoothstep(1.25, 0.25, length(uv - 0.5));
  col = mix(col, uOverlay, (1.0 - vig) * uVignette);

  gl_FragColor = vec4(col, 1.0);
}
`;

function makeFallbackTexture(gl: OGLRenderingContext) {
  const size = 4;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = 24;
    data[i * 4 + 1] = 24;
    data[i * 4 + 2] = 28;
    data[i * 4 + 3] = 255;
  }
  return new Texture(gl, { image: data, width: size, height: size, generateMipmaps: false });
}

function hexToRgb(hex: string): [number, number, number] {
  let h = (hex || '#000000').replace('#', '');
  if (h.length === 3) {
    h = h
      .split('')
      .map(c => c + c)
      .join('');
  }
  const n = parseInt(h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

interface MorphEngineConfig {
  items: MorphSliderItem[];
  startIndex: number;
  reducedMotion: boolean;
  dprCap: number;
  getOptions: () => MorphOptions;
  onIndexChange: (index: number) => void;
  onReady?: () => void;
}

class MorphEngine {
  container: HTMLDivElement;
  items: MorphSliderItem[];
  getOptions: () => MorphOptions;
  onIndexChange: (index: number) => void;
  onReady?: () => void;
  reducedMotion: boolean;
  current: number;
  animating = false;
  dragging = false;
  dragDir = 0;
  shownIndex: number;
  tween: gsap.core.Tween | null = null;
  renderer: Renderer;
  gl: OGLRenderingContext;
  canvas: HTMLCanvasElement;
  geometry: Triangle;
  textures: Texture[];
  sizes: [number, number][];
  settled: boolean[];
  readyNotified = false;
  destroyed = false;
  active = true;
  loadEpoch = 0;
  lastWidth = 0;
  lastHeight = 0;
  bufWidth = 0;
  bufHeight = 0;
  program: Program;
  mesh: Mesh;
  resizeObserver: ResizeObserver;
  raf = 0;
  boundContextLost: (e: Event) => void;
  boundLoop: (t: number) => void;

  constructor(container: HTMLDivElement, config: MorphEngineConfig) {
    this.container = container;
    this.items = config.items;
    this.getOptions = config.getOptions;
    this.onIndexChange = config.onIndexChange;
    this.onReady = config.onReady;
    this.reducedMotion = config.reducedMotion;
    this.current = config.startIndex;
    this.shownIndex = config.startIndex;
    const opts = this.getOptions();
    this.active = opts.active;

    this.renderer = new Renderer({
      alpha: false,
      antialias: true,
      dpr: Math.min(window.devicePixelRatio || 1, config.dprCap)
    });
    this.gl = this.renderer.gl;
    this.gl.clearColor(0.05, 0.05, 0.06, 1);

    this.canvas = this.gl.canvas;
    this.canvas.className = 'morph-slider-canvas';
    container.appendChild(this.canvas);

    this.geometry = new Triangle(this.gl);
    this.textures = this.items.map(() => makeFallbackTexture(this.gl));
    this.sizes = this.items.map(() => [1, 1]);
    this.settled = this.items.map(() => false);

    this.program = new Program(this.gl, {
      vertex: vertexShader,
      fragment: fragmentShader,
      uniforms: {
        tCurrent: { value: this.textures[this.current] },
        tNext: { value: this.textures[this.current] },
        uResolution: { value: [1, 1] },
        uCanvasSize: { value: [1, 1] },
        uCurrentSize: { value: this.sizes[this.current] },
        uNextSize: { value: this.sizes[this.current] },
        uProgress: { value: 0 },
        uDir: { value: 1 },
        uMode: { value: TRANSITIONS[opts.transition] ?? 0 },
        uIntensity: { value: opts.intensity },
        uScale: { value: opts.scale },
        uAberration: { value: opts.aberration },
        uDrift: { value: opts.drift },
        uCurrentScale: { value: this.current === 0 ? opts.currentScale : 1 },
        uNextScale: { value: 1 },
        uVignette: { value: opts.vignette },
        uTime: { value: 0 },
        uReduce: { value: config.reducedMotion ? 1 : 0 },
        uPointer: { value: [0.5, 0.5] },
        uOverlay: { value: hexToRgb(opts.overlayColor) }
      }
    });

    this.mesh = new Mesh(this.gl, { geometry: this.geometry, program: this.program });

    this.boundContextLost = this.onContextLost.bind(this);
    this.canvas.addEventListener('webglcontextlost', this.boundContextLost, false);

    this.resizeObserver = new ResizeObserver(() => {
      if (this.active) this.resize();
    });
    this.resizeObserver.observe(container);
    this.resize();

    this.loadTextures();

    this.boundLoop = this.loop.bind(this);
    if (this.active) this.raf = requestAnimationFrame(this.boundLoop);
  }

  setActive(nextActive: boolean) {
    if (this.destroyed || this.active === nextActive) return;
    this.active = nextActive;
    if (nextActive) {
      this.syncOptions();
      this.resize();
      if (!this.raf) this.raf = requestAnimationFrame(this.boundLoop);
    } else {
      if (this.tween) {
        this.tween.kill();
        this.tween = null;
      }
      this.animating = false;
      this.dragging = false;
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  setItems(nextItems: MorphSliderItem[], nextStart = 0) {
    if (this.destroyed) return;
    if (this.tween) {
      this.tween.kill();
      this.tween = null;
    }
    this.animating = false;
    this.dragging = false;
    this.dragDir = 0;
    this.textures.forEach(tex => {
      if (tex && tex.texture) this.gl.deleteTexture(tex.texture);
    });
    this.items = nextItems;
    this.current = nextStart;
    this.shownIndex = nextStart;
    this.textures = this.items.map(() => makeFallbackTexture(this.gl));
    this.sizes = this.items.map(() => [1, 1]);
    this.settled = this.items.map(() => false);
    this.readyNotified = false;
    this.program.uniforms.tCurrent.value = this.textures[this.current];
    this.program.uniforms.tNext.value = this.textures[this.current];
    this.program.uniforms.uCurrentSize.value = this.sizes[this.current];
    this.program.uniforms.uNextSize.value = this.sizes[this.current];
    this.program.uniforms.uCurrentScale.value = this.current === 0 ? this.getOptions().currentScale : 1;
    this.program.uniforms.uNextScale.value = 1;
    this.program.uniforms.uProgress.value = 0;
    this.syncOptions();
    this.loadTextures();
  }

  isReady() {
    return this.settled.every(Boolean);
  }

  markSettled(index: number) {
    this.settled[index] = true;
    if (!this.readyNotified && this.isReady()) {
      this.readyNotified = true;
      this.onReady?.();
    }
  }

  loadTextures() {
    const epoch = ++this.loadEpoch;
    this.items.forEach((item, index) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (this.destroyed || this.loadEpoch !== epoch) return;
        const texture = new Texture(this.gl, { generateMipmaps: false });
        texture.image = img;
        const prev = this.textures[index];
        if (prev && prev.texture) this.gl.deleteTexture(prev.texture);
        this.textures[index] = texture;
        this.sizes[index] = [img.naturalWidth || 1, img.naturalHeight || 1];
        if (index === this.current) {
          this.program.uniforms.tCurrent.value = texture;
          this.program.uniforms.uCurrentSize.value = this.sizes[index];
        }
        this.markSettled(index);
      };
      img.onerror = () => {
        if (this.destroyed || this.loadEpoch !== epoch) return;
        this.markSettled(index);
      };
      img.src = item.image;
    });
  }

  resize(explicitW?: number, explicitH?: number) {
    if (this.destroyed) return;
    const opts = this.getOptions();
    const buf = opts.bufferSize;
    let w = explicitW;
    let h = explicitH;
    if (w === undefined || h === undefined) {
      w = Math.max(this.container.clientWidth, 1);
      h = Math.max(this.container.clientHeight, 1);
    } else {
      w = Math.max(w, 1);
      h = Math.max(h, 1);
    }

    if (buf) {
      const bw = Math.max(Math.round(buf[0]), 1);
      const bh = Math.max(Math.round(buf[1]), 1);
      if (this.bufWidth !== bw || this.bufHeight !== bh) {
        this.bufWidth = bw;
        this.bufHeight = bh;
        this.canvas.classList.add('is-buffered');
        this.renderer.setSize(bw, bh);
      }
      this.program.uniforms.uCanvasSize.value = [this.gl.canvas.width, this.gl.canvas.height];
      this.program.uniforms.uResolution.value = [w * this.renderer.dpr, h * this.renderer.dpr];
      this.lastWidth = w;
      this.lastHeight = h;
      this.renderer.render({ scene: this.mesh });
      return;
    }

    this.canvas.classList.remove('is-buffered');
    if (Math.abs(w - this.lastWidth) < 0.25 && Math.abs(h - this.lastHeight) < 0.25) return;
    this.lastWidth = w;
    this.lastHeight = h;
    this.renderer.setSize(w, h);
    this.program.uniforms.uCanvasSize.value = [this.gl.canvas.width, this.gl.canvas.height];
    this.program.uniforms.uResolution.value = [this.gl.canvas.width, this.gl.canvas.height];
    this.renderer.render({ scene: this.mesh });
  }

  syncOptions() {
    const opts = this.getOptions();
    this.program.uniforms.uMode.value = TRANSITIONS[opts.transition] ?? 0;
    this.program.uniforms.uIntensity.value = opts.intensity;
    this.program.uniforms.uScale.value = opts.scale;
    this.program.uniforms.uAberration.value = opts.aberration;
    this.program.uniforms.uDrift.value = opts.drift;
    this.program.uniforms.uCurrentScale.value = this.current === 0 ? opts.currentScale : 1;
    this.program.uniforms.uVignette.value = opts.vignette;
    this.program.uniforms.uOverlay.value = hexToRgb(opts.overlayColor);
  }

  loop(t: number) {
    if (this.destroyed || !this.active) {
      this.raf = 0;
      return;
    }
    this.program.uniforms.uTime.value = t * 0.001;
    if (!this.dragging && !this.animating) this.syncOptions();
    this.renderer.render({ scene: this.mesh });
    this.raf = requestAnimationFrame(this.boundLoop);
  }

  wrap(i: number) {
    const n = this.items.length;
    return ((i % n) + n) % n;
  }

  prepareNext(dir: number) {
    const target = this.wrap(this.current + dir);
    const opts = this.getOptions();
    this.program.uniforms.tCurrent.value = this.textures[this.current];
    this.program.uniforms.uCurrentSize.value = this.sizes[this.current];
    this.program.uniforms.uCurrentScale.value = this.current === 0 ? opts.currentScale : 1;
    this.program.uniforms.tNext.value = this.textures[target];
    this.program.uniforms.uNextSize.value = this.sizes[target];
    this.program.uniforms.uNextScale.value = target === 0 ? opts.currentScale : 1;
    this.program.uniforms.uDir.value = dir;
    return target;
  }

  goTo(dir: number) {
    if (this.animating || this.dragging || this.items.length < 2) return;
    const opts = this.getOptions();
    if (!opts.loop) {
      const raw = this.current + dir;
      if (raw < 0 || raw > this.items.length - 1) return;
    }
    this.syncOptions();
    const target = this.prepareNext(dir);
    this.animating = true;
    this.announce(target);
    const duration = this.reducedMotion ? Math.min(opts.duration, 0.4) : opts.duration;
    this.tween = gsap.fromTo(
      this.program.uniforms.uProgress,
      { value: 0 },
      {
        value: 1,
        duration,
        ease: opts.ease,
        onComplete: () => this.commit(target)
      }
    );
  }

  announce(index: number) {
    if (index === this.shownIndex) return;
    this.shownIndex = index;
    this.onIndexChange(index);
  }

  commit(target: number) {
    if (this.destroyed) return;
    this.current = target;
    this.program.uniforms.tCurrent.value = this.textures[target];
    this.program.uniforms.uCurrentSize.value = this.sizes[target];
    this.program.uniforms.uCurrentScale.value = target === 0 ? this.getOptions().currentScale : 1;
    this.program.uniforms.uProgress.value = 0;
    this.animating = false;
    this.tween = null;
    this.announce(target);
  }

  next() {
    this.goTo(1);
  }

  prev() {
    this.goTo(-1);
  }

  reverseToStart(duration = 0.55) {
    if (this.destroyed || this.items.length < 2) return;
    if (this.tween) {
      this.tween.kill();
      this.tween = null;
    }
    this.dragging = false;
    const d = this.reducedMotion ? Math.min(duration, 0.25) : duration;
    if (this.current === 0) {
      const p = Number(this.program.uniforms.uProgress.value) || 0;
      if (p <= 0.001) {
        this.animating = false;
        return;
      }
      this.animating = true;
      this.tween = gsap.to(this.program.uniforms.uProgress, {
        value: 0,
        duration: Math.max(0.18, d * p),
        ease: 'power2.out',
        onComplete: () => {
          this.animating = false;
          this.tween = null;
          this.announce(0);
        }
      });
      return;
    }
    this.syncOptions();
    const opts = this.getOptions();
    this.program.uniforms.tCurrent.value = this.textures[this.current];
    this.program.uniforms.uCurrentSize.value = this.sizes[this.current];
    this.program.uniforms.uCurrentScale.value = this.current === 0 ? opts.currentScale : 1;
    this.program.uniforms.tNext.value = this.textures[0];
    this.program.uniforms.uNextSize.value = this.sizes[0];
    this.program.uniforms.uNextScale.value = opts.currentScale;
    this.program.uniforms.uDir.value = -1;
    this.animating = true;
    this.tween = gsap.fromTo(
      this.program.uniforms.uProgress,
      { value: 0 },
      {
        value: 1,
        duration: d,
        ease: 'power2.inOut',
        onComplete: () => this.commit(0)
      }
    );
  }

  resetToStart() {
    if (this.destroyed || !this.items.length) return;
    if (this.tween) {
      this.tween.kill();
      this.tween = null;
    }
    this.animating = false;
    this.dragging = false;
    this.dragDir = 0;
    const opts = this.getOptions();
    this.current = 0;
    this.shownIndex = 0;
    this.program.uniforms.tCurrent.value = this.textures[0];
    this.program.uniforms.uCurrentSize.value = this.sizes[0];
    this.program.uniforms.uCurrentScale.value = opts.currentScale;
    this.program.uniforms.uNextScale.value = 1;
    this.program.uniforms.uProgress.value = 0;
    this.announce(0);
    this.renderer.render({ scene: this.mesh });
  }

  setPointer(x: number, y: number) {
    this.program.uniforms.uPointer.value = [x, y];
  }

  beginDrag() {
    if (this.animating || this.items.length < 2) return false;
    this.dragging = true;
    this.dragDir = 0;
    this.syncOptions();
    return true;
  }

  drag(ndx: number) {
    if (!this.dragging) return;
    const opts = this.getOptions();
    const dir = ndx < 0 ? 1 : -1;
    if (!opts.loop) {
      const raw = this.current + dir;
      if (raw < 0 || raw > this.items.length - 1) {
        this.program.uniforms.uProgress.value = 0;
        return;
      }
    }
    if (dir !== this.dragDir) {
      this.dragDir = dir;
      this.prepareNext(dir);
    }
    const progress = Math.min(Math.abs(ndx), 1);
    this.program.uniforms.uProgress.value = progress;
    this.announce(progress > 0.5 ? this.wrap(this.current + dir) : this.current);
  }

  endDrag() {
    if (!this.dragging) return;
    this.dragging = false;
    const p = this.program.uniforms.uProgress.value as number;
    if (this.dragDir === 0) return;
    const target = this.wrap(this.current + this.dragDir);
    const duration = this.reducedMotion ? 0.3 : 0.5;
    this.animating = true;
    if (p > 0.4) {
      this.announce(target);
      this.tween = gsap.to(this.program.uniforms.uProgress, {
        value: 1,
        duration,
        ease: 'power2.out',
        onComplete: () => this.commit(target)
      });
    } else {
      this.announce(this.current);
      this.tween = gsap.to(this.program.uniforms.uProgress, {
        value: 0,
        duration,
        ease: 'power2.out',
        onComplete: () => {
          this.animating = false;
          this.tween = null;
        }
      });
    }
  }

  onContextLost(e: Event) {
    e.preventDefault();
    cancelAnimationFrame(this.raf);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    if (this.tween) this.tween.kill();
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener('webglcontextlost', this.boundContextLost);
    this.textures.forEach(tex => {
      if (tex && tex.texture) this.gl.deleteTexture(tex.texture);
    });
    if (this.program && this.program.program) this.gl.deleteProgram(this.program.program);
    const ext = this.gl.getExtension('WEBGL_lose_context');
    if (ext) ext.loseContext();
    if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
  }
}

const MorphSlider = forwardRef<MorphSliderHandle, MorphSliderProps>(function MorphSlider(
  {
    items = DEFAULT_ITEMS,
    startIndex = 0,
    transition = 'melt',
    duration = 1.1,
    ease = 'power2.inOut',
    intensity = 0.55,
    scale = 2.4,
    aberration = 0.35,
    drift = 0.4,
    currentScale = 1,
    vignette = 0.28,
    bufferSize,
    active = true,
    autoplay = false,
    autoplayDelay = 4,
    loop = true,
    radius = 16,
    overlayColor = '#000000',
    showCaptions = true,
    showControls = true,
    showIndicators = true,
    interactive = true,
    onReady,
    className = '',
    style,
    ...props
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<MorphEngine | null>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const [index, setIndex] = useState(startIndex);
  const [hovering, setHovering] = useState(false);

  const optsRef = useRef<MorphOptions>({
    transition,
    duration,
    ease,
    intensity,
    scale,
    aberration,
    drift,
    currentScale,
    vignette,
    bufferSize,
    active,
    overlayColor,
    loop
  });
  optsRef.current = {
    transition,
    duration,
    ease,
    intensity,
    scale,
    aberration,
    drift,
    currentScale,
    vignette,
    bufferSize,
    active,
    overlayColor,
    loop
  };

  useImperativeHandle(ref, () => ({
    next: () => engineRef.current?.next(),
    prev: () => engineRef.current?.prev(),
    reverseToStart: (d?: number) => engineRef.current?.reverseToStart(d),
    resetToStart: () => engineRef.current?.resetToStart(),
    resize: (w?: number, h?: number) => engineRef.current?.resize(w, h),
    isReady: () => engineRef.current?.isReady() ?? false
  }));

  const initialItemsRef = useRef(items);
  const initialStartRef = useRef(startIndex);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    const engine = new MorphEngine(el, {
      items: initialItemsRef.current,
      startIndex: initialStartRef.current,
      reducedMotion,
      dprCap: 2,
      getOptions: () => optsRef.current,
      onIndexChange: setIndex,
      onReady: () => onReadyRef.current?.()
    });
    engineRef.current = engine;
    setIndex(initialStartRef.current);

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const itemsSignature = items.map(item => item.image).join('|');
  const lastSignatureRef = useRef(itemsSignature);
  const lastStartRef = useRef(startIndex);
  useEffect(() => {
    if (lastSignatureRef.current === itemsSignature && lastStartRef.current === startIndex) return;
    lastSignatureRef.current = itemsSignature;
    lastStartRef.current = startIndex;
    engineRef.current?.setItems(items, startIndex);
    setIndex(startIndex);
  }, [items, itemsSignature, startIndex]);

  useEffect(() => {
    engineRef.current?.setActive(active);
  }, [active]);

  const bufW = bufferSize?.[0] ?? 0;
  const bufH = bufferSize?.[1] ?? 0;
  useEffect(() => {
    engineRef.current?.resize();
  }, [bufW, bufH]);

  const handleNext = useCallback(() => engineRef.current?.next(), []);
  const handlePrev = useCallback(() => engineRef.current?.prev(), []);

  useEffect(() => {
    if (!autoplay || hovering) return undefined;
    const id = setTimeout(() => engineRef.current?.next(), Math.max(autoplayDelay, 1) * 1000);
    return () => clearTimeout(id);
  }, [autoplay, autoplayDelay, hovering, index]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !interactive) return undefined;
    let startX = 0;
    let width = 1;
    let active = false;

    const onDown = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      width = rect.width || 1;
      startX = e.clientX;
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      engineRef.current?.setPointer(px, 1 - py);
      active = engineRef.current?.beginDrag() ?? false;
      if (active && el.setPointerCapture) {
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          /* Ignore pointer capture errors on non-primary targets. */
        }
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!active) return;
      const ndx = (e.clientX - startX) / width;
      engineRef.current?.drag(ndx);
    };
    const onUp = () => {
      if (!active) return;
      active = false;
      engineRef.current?.endDrag();
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);

    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
    };
  }, [interactive]);

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (!interactive) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      }
    },
    [interactive, handleNext, handlePrev]
  );

  const hasCaptions = items.some(item => item.caption);

  return (
    <div
      className={`morph-slider ${className}`.trim()}
      style={
        {
          ...style,
          borderRadius: `${radius}px`,
          '--ms-swap': `${(duration * 0.66).toFixed(3)}s`,
          '--ms-dot': `${(duration * 0.45).toFixed(3)}s`
        } as CSSProperties
      }
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      {...props}
    >
      <div
        ref={containerRef}
        className={`morph-slider-stage ${interactive ? '' : 'is-static'}`.trim()}
        role={interactive ? 'group' : undefined}
        aria-roledescription={interactive ? 'carousel' : undefined}
        aria-label={interactive ? 'Image morph slider' : undefined}
        tabIndex={interactive ? 0 : -1}
        onKeyDown={onKeyDown}
      />

      {showCaptions && hasCaptions && (
        <div className="morph-slider-caption" aria-live="polite">
          {items.map((item, i) =>
            item.caption ? (
              <span
                key={i}
                aria-hidden={i === index ? undefined : true}
                className={`morph-slider-caption-text ${i === index ? 'is-active' : ''}`}
              >
                {item.caption}
              </span>
            ) : null
          )}
        </div>
      )}

      {showControls && (
        <div className="morph-slider-controls">
          <button type="button" className="morph-slider-btn" aria-label="Previous slide" onClick={handlePrev}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                d="M15 5l-7 7 7 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button type="button" className="morph-slider-btn" aria-label="Next slide" onClick={handleNext}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                d="M9 5l7 7-7 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      )}

      {showIndicators && (
        <div className="morph-slider-indicators" role="tablist" aria-label="Slides">
          {items.map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Go to slide ${i + 1}`}
              className={`morph-slider-dot ${i === index ? 'is-active' : ''}`}
              onClick={() => {
                const engine = engineRef.current;
                if (!engine || i === index) return;
                engine.goTo(i > index ? 1 : -1);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
});

export default MorphSlider;
