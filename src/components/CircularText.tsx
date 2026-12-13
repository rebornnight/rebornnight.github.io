'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';

import './CircularText.css';

export type CircularTextHoverMode = 'slowDown' | 'speedUp' | 'pause' | 'goBonkers';
export type CircularTextDirection = 'clockwise' | 'counterclockwise';

export interface CircularTextProps {
  text: string;
  spinDuration?: number;
  onHover?: CircularTextHoverMode;
  direction?: CircularTextDirection;
  size?: number;
  fontSize?: number;
  fontWeight?: number;
  letterSpacing?: number;
  color?: string;
  startAngle?: number;
  fill?: boolean;
  repeat?: number;
  ring?: boolean;
  ringColor?: string;
  tilt?: number;
  hoverTilt?: number;
  draggable?: boolean;
  children?: ReactNode;
  className?: string;
}

interface SpringChannel {
  value: number;
  velocity: number;
  target: number;
  stiffness: number;
  damping: number;
}

const HOVER_SPEED: Record<CircularTextHoverMode, number> = {
  slowDown: 0.5,
  speedUp: 4,
  pause: 0,
  goBonkers: 20
};

const MAX_FLING = 1440;

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

const stepSpring = (s: SpringChannel, dt: number): boolean => {
  const force = s.stiffness * (s.target - s.value) - s.damping * s.velocity;
  s.velocity += force * dt;
  s.value += s.velocity * dt;
  if (Math.abs(s.target - s.value) < 0.001 && Math.abs(s.velocity) < 0.001) {
    s.value = s.target;
    s.velocity = 0;
    return false;
  }
  return true;
};

const CircularText = ({
  text,
  spinDuration = 20,
  onHover = 'speedUp',
  direction = 'clockwise',
  size = 200,
  fontSize = 24,
  fontWeight = 900,
  letterSpacing = 0,
  color = '',
  startAngle = 0,
  fill = true,
  repeat = 1,
  ring = false,
  ringColor = '',
  tilt = 0,
  hoverTilt = 0,
  draggable = false,
  children,
  className = ''
}: CircularTextProps) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const tiltRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const glyphRefs = useRef<(HTMLSpanElement | null)[]>([]);

  const stateRef = useRef({
    dragging: false,
    hovering: false,
    rotation: 0,
    fling: 0,
    cruise: 0,
    angle: null as number | null,
    travel: 0,
    samples: [] as [number, number][],
    speed: { value: 1, velocity: 0, target: 1, stiffness: 60, damping: 18 } as SpringChannel,
    scale: { value: 1, velocity: 0, target: 1, stiffness: 300, damping: 20 } as SpringChannel,
    tiltX: { value: 0, velocity: 0, target: 0, stiffness: 150, damping: 18 } as SpringChannel,
    tiltY: { value: 0, velocity: 0, target: 0, stiffness: 150, damping: 18 } as SpringChannel
  });

  const [advances, setAdvances] = useState<number[] | null>(null);
  const [settled, setSettled] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      setReduceMotion(mq.matches || document.documentElement.hasAttribute('data-reduced'));
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const glyphs = useMemo(() => Array.from(text ?? ''), [text]);
  const copies = Math.max(1, Math.round(repeat) || 1);
  const letters = useMemo(() => Array.from({ length: copies }, () => glyphs).flat(), [glyphs, copies]);

  const angles = useMemo(() => {
    const count = glyphs.length;
    if (!count) return [];
    if (fill) return letters.map((_, i) => startAngle + (360 / letters.length) * i);
    const known = advances && advances.length === count ? advances : null;
    const toDegrees = 180 / (Math.PI * Math.max(size / 2 - fontSize * 0.6, 1));
    const arcs = glyphs.map((glyph, i) => {
      const width = known ? known[i] : fontSize * (glyph === ' ' ? 0.3 : 0.6);
      return Math.max(0, width + letterSpacing * fontSize) * toDegrees;
    });
    const span = arcs.reduce((sum, arc) => sum + arc, 0);
    const fit = span > 0 ? Math.min(1, 360 / (span * copies)) : 1;
    const result: number[] = [];
    for (let copy = 0; copy < copies; copy += 1) {
      let cursor = startAngle + (360 / copies) * copy - (arcs[0] * fit) / 2;
      for (let i = 0; i < count; i += 1) {
        const arc = arcs[i] * fit;
        result.push(cursor + arc / 2);
        cursor += arc;
      }
    }
    return result;
  }, [glyphs, letters, copies, fill, startAngle, size, fontSize, letterSpacing, advances]);

  useIsomorphicLayoutEffect(() => {
    if (fill) return undefined;
    let alive = true;
    const measure = () => {
      if (!alive) return;
      const widths = glyphs.map((_, i) => glyphRefs.current[i]?.offsetWidth ?? 0);
      setAdvances(prev =>
        prev && prev.length === widths.length && prev.every((width, i) => width === widths[i]) ? prev : widths
      );
    };
    measure();
    document.fonts?.ready.then(measure).catch(() => {});
    return () => {
      alive = false;
    };
  }, [fill, glyphs, fontSize, fontWeight, className]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    const state = stateRef.current;
    const turn = direction === 'counterclockwise' ? -1 : 1;
    state.cruise = spinDuration > 0 && !reduceMotion ? (360 / spinDuration) * turn : 0;
    if (!root) return undefined;

    if (reduceMotion) {
      state.tiltX.value = 0;
      state.tiltX.target = 0;
      state.tiltY.value = 0;
      state.tiltY.target = 0;
      state.scale.value = 1;
      state.scale.target = 1;
      if (tiltRef.current) tiltRef.current.style.transform = '';
      if (ringRef.current) ringRef.current.style.transform = `rotate(${state.rotation.toFixed(3)}deg)`;
      return undefined;
    }

    let rafId = 0;
    let running = false;
    let lastTime = 0;

    const tick = (now: number) => {
      if (!running) return;
      const dt = lastTime ? Math.min(now - lastTime, 100) / 1000 : 1 / 60;
      lastTime = now;

      stepSpring(state.speed, dt);
      stepSpring(state.scale, dt);
      stepSpring(state.tiltX, dt);
      stepSpring(state.tiltY, dt);

      if (!state.dragging) {
        state.fling *= Math.exp(-dt / 0.7);
        if (Math.abs(state.fling) < 1) state.fling = 0;
        const velocity = state.cruise * state.speed.value + state.fling;
        if (velocity) {
          state.rotation = (state.rotation + velocity * dt) % 360;
        }
      }

      if (ringRef.current) {
        ringRef.current.style.transform = `rotate(${state.rotation.toFixed(3)}deg)`;
      }
      if (tiltRef.current) {
        tiltRef.current.style.transform = `rotateX(${state.tiltX.value.toFixed(3)}deg) rotateY(${state.tiltY.value.toFixed(3)}deg) scale(${state.scale.value.toFixed(4)})`;
      }

      rafId = requestAnimationFrame(tick);
    };

    const start = () => {
      if (running) return;
      running = true;
      lastTime = 0;
      rafId = requestAnimationFrame(tick);
    };

    const stop = () => {
      running = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) start();
      else stop();
    });
    observer.observe(root);

    return () => {
      observer.disconnect();
      stop();
    };
  }, [spinDuration, direction, reduceMotion]);

  useEffect(() => {
    if (hoverTilt && !reduceMotion) return;
    stateRef.current.tiltX.target = 0;
    stateRef.current.tiltY.target = 0;
  }, [hoverTilt, reduceMotion]);

  const applyScale = () => {
    const state = stateRef.current;
    const bonkers = state.hovering && onHover === 'goBonkers' && !reduceMotion;
    state.scale.target = (bonkers ? 0.8 : 1) * (state.dragging ? 0.96 : 1);
  };

  const pointerAngle = (e: ReactPointerEvent<HTMLDivElement>) => {
    const root = rootRef.current;
    if (!root) return null;
    const rect = root.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    if (Math.hypot(dx, dy) < rect.width * 0.06) return null;
    return (Math.atan2(dy, dx) * 180) / Math.PI;
  };

  const handleEnter = () => {
    const state = stateRef.current;
    state.hovering = true;
    if (onHover && !reduceMotion) state.speed.target = HOVER_SPEED[onHover] ?? 1;
    applyScale();
  };

  const handleLeave = () => {
    const state = stateRef.current;
    state.hovering = false;
    state.speed.target = 1;
    state.tiltX.target = 0;
    state.tiltY.target = 0;
    applyScale();
  };

  const handleMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = stateRef.current;
    const root = rootRef.current;
    if (!root) return;

    if (state.dragging) {
      const angle = pointerAngle(e);
      if (angle !== null) {
        if (state.angle !== null) {
          let delta = angle - state.angle;
          if (delta > 180) delta -= 360;
          if (delta < -180) delta += 360;
          state.travel += delta;
          state.rotation = (state.rotation + delta) % 360;
          if (ringRef.current) {
            ringRef.current.style.transform = `rotate(${state.rotation.toFixed(3)}deg)`;
          }
          state.samples.push([e.timeStamp, state.travel]);
          while (state.samples.length > 2 && e.timeStamp - state.samples[0][0] > 100) state.samples.shift();
        }
        state.angle = angle;
      }
    }

    if (!hoverTilt || reduceMotion || e.pointerType === 'touch') return;
    const rect = root.getBoundingClientRect();
    const nx = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
    const ny = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
    state.tiltX.target = -ny * hoverTilt;
    state.tiltY.target = nx * hoverTilt;
  };

  const handleDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggable || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const state = stateRef.current;
    state.dragging = true;
    state.fling = 0;
    state.angle = pointerAngle(e);
    state.travel = 0;
    state.samples = [[e.timeStamp, 0]];
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
    applyScale();
  };

  const handleUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const state = stateRef.current;
    if (!state.dragging) return;
    state.dragging = false;
    setDragging(false);
    applyScale();
    const [startTime, startTravel] = state.samples[0];
    const lastTime = state.samples[state.samples.length - 1][0];
    const elapsed = e.timeStamp - startTime;
    const velocity = elapsed > 0 && e.timeStamp - lastTime < 80 ? ((state.travel - startTravel) / elapsed) * 1000 : 0;
    state.fling = reduceMotion ? 0 : clamp(velocity, -MAX_FLING, MAX_FLING) - state.cruise * state.speed.value;
  };

  return (
    <div
      ref={rootRef}
      className={`circular-text ${className}`.trim()}
      data-settled={settled ? '' : undefined}
      style={{
        width: size,
        height: size,
        fontSize,
        fontWeight,
        color: color || undefined,
        perspective: size * 2.5,
        cursor: draggable ? (dragging ? 'grabbing' : 'grab') : undefined,
        touchAction: draggable ? 'none' : undefined,
        userSelect: draggable ? 'none' : undefined,
        WebkitUserSelect: draggable ? 'none' : undefined
      }}
      onPointerEnter={handleEnter}
      onPointerLeave={handleLeave}
      onPointerMove={handleMove}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
    >
      <div ref={tiltRef} className="circular-text__tilt">
        <div className="circular-text__plane" style={{ transform: tilt ? `rotateX(${tilt}deg)` : undefined }}>
          <span
            className="circular-text__line"
            style={{
              borderWidth: Math.max(1, fontSize / 14),
              borderColor: ringColor || undefined,
              opacity: ring ? 1 : 0
            }}
          />
          <div ref={ringRef} className="circular-text__ring" role="img" aria-label={text}>
            {letters.map((letter, i) => (
              <span key={i} className="circular-text__letter" style={{ transform: `rotate(${angles[i] ?? 0}deg)` }}>
                <span
                  ref={
                    i < glyphs.length
                      ? el => {
                          glyphRefs.current[i] = el;
                        }
                      : undefined
                  }
                >
                  {letter}
                </span>
              </span>
            ))}
          </div>
        </div>
        {children != null && children !== false ? <div className="circular-text__center">{children}</div> : null}
      </div>
    </div>
  );
};

export default CircularText;
