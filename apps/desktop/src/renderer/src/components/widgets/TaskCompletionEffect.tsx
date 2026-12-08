import type { TaskItem, TaskPriority } from '@bentodesk/shared';
import { useAnimationControls } from 'framer-motion';
import { Check } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface SimpleRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface TaskFlightData {
  flightId: string;
  task: TaskItem;
  fromRect: SimpleRect;
  toRect: SimpleRect;
}

const PRIORITY_DOT: Record<TaskPriority, string> = {
  urgent: 'priority-dot-urgent',
  high: 'priority-dot-high',
  medium: 'priority-dot-medium',
  low: 'priority-dot-low',
};

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  urgent: 'priority-badge-urgent',
  high: 'priority-badge-high',
  medium: 'priority-badge-medium',
  low: 'priority-badge-low',
};

const PRIORITY_LABEL: Record<TaskPriority, string> = {
  urgent: '紧急',
  high: '高',
  medium: '中',
  low: '低',
};

const STAR_COLORS = ['#fbbf24', '#f59e0b', '#10b981', '#38bdf8', '#fb7185'];

interface BallisticStarSpec {
  id: number;
  anchorX: number;
  anchorY: number;
  vx: number;
  vy: number;
  size: number;
  spinRate: number;
  delayS: number;
  lifeS: number;
  color: string;
}

const PERIMETER_STARS: BallisticStarSpec[] = [
  { id: 0, anchorX: 0.08, anchorY: 0.16, vx: -155, vy: -140, size: 14, spinRate: -210, delayS: 0.01, lifeS: 0.54, color: STAR_COLORS[0] },
  { id: 1, anchorX: 0.26, anchorY: 0.04, vx: -72, vy: -195, size: 11, spinRate: 185, delayS: 0.025, lifeS: 0.52, color: STAR_COLORS[2] },
  { id: 2, anchorX: 0.48, anchorY: 0.02, vx: 12, vy: -215, size: 15, spinRate: 240, delayS: 0.015, lifeS: 0.56, color: STAR_COLORS[1] },
  { id: 3, anchorX: 0.72, anchorY: 0.04, vx: 98, vy: -185, size: 12, spinRate: -165, delayS: 0.035, lifeS: 0.52, color: STAR_COLORS[3] },
  { id: 4, anchorX: 0.92, anchorY: 0.16, vx: 170, vy: -135, size: 14, spinRate: 225, delayS: 0.015, lifeS: 0.55, color: STAR_COLORS[0] },
  { id: 5, anchorX: 0.98, anchorY: 0.48, vx: 195, vy: -45, size: 11, spinRate: -250, delayS: 0.03, lifeS: 0.5, color: STAR_COLORS[4] },
  { id: 6, anchorX: 0.94, anchorY: 0.82, vx: 155, vy: 55, size: 13, spinRate: 195, delayS: 0.045, lifeS: 0.52, color: STAR_COLORS[2] },
  { id: 7, anchorX: 0.72, anchorY: 0.96, vx: 65, vy: 85, size: 10, spinRate: -180, delayS: 0.025, lifeS: 0.48, color: STAR_COLORS[0] },
  { id: 8, anchorX: 0.46, anchorY: 0.98, vx: -18, vy: 92, size: 12, spinRate: 160, delayS: 0.04, lifeS: 0.5, color: STAR_COLORS[3] },
  { id: 9, anchorX: 0.22, anchorY: 0.94, vx: -95, vy: 72, size: 11, spinRate: -205, delayS: 0.02, lifeS: 0.5, color: STAR_COLORS[1] },
  { id: 10, anchorX: 0.04, anchorY: 0.76, vx: -168, vy: 32, size: 13, spinRate: 215, delayS: 0.035, lifeS: 0.52, color: STAR_COLORS[2] },
  { id: 11, anchorX: 0.02, anchorY: 0.44, vx: -190, vy: -52, size: 14, spinRate: -195, delayS: 0.02, lifeS: 0.53, color: STAR_COLORS[4] },
  { id: 12, anchorX: 0.35, anchorY: 0.14, vx: -115, vy: -165, size: 9, spinRate: 260, delayS: 0.05, lifeS: 0.48, color: STAR_COLORS[1] },
  { id: 13, anchorX: 0.64, anchorY: 0.14, vx: 120, vy: -162, size: 9, spinRate: -255, delayS: 0.05, lifeS: 0.48, color: STAR_COLORS[3] },
];

const LANDING_FOUNTAIN_STARS: Array<{
  id: number;
  vx: number;
  vy: number;
  size: number;
  spinRate: number;
  color: string;
}> = [
  { id: 0, vx: -115, vy: -135, size: 11, spinRate: -220, color: STAR_COLORS[0] },
  { id: 1, vx: 115, vy: -135, size: 11, spinRate: 220, color: STAR_COLORS[2] },
  { id: 2, vx: -58, vy: -175, size: 12, spinRate: 180, color: STAR_COLORS[1] },
  { id: 3, vx: 58, vy: -175, size: 12, spinRate: -180, color: STAR_COLORS[3] },
  { id: 4, vx: 0, vy: -195, size: 10, spinRate: 260, color: STAR_COLORS[0] },
  { id: 5, vx: -145, vy: -65, size: 9, spinRate: -240, color: STAR_COLORS[4] },
  { id: 6, vx: 145, vy: -65, size: 9, spinRate: 240, color: STAR_COLORS[2] },
  { id: 7, vx: 0, vy: 85, size: 9, spinRate: 190, color: STAR_COLORS[1] },
];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/** Exact closed-form underdamped harmonic spring response (0 -> 1 with natural overshoot). */
function springStep(t: number, omega = 28, zeta = 0.52): number {
  if (t <= 0) return 0;
  const omegaD = omega * Math.sqrt(Math.max(0.01, 1 - zeta * zeta));
  const decay = Math.exp(-zeta * omega * t);
  const ratio = zeta / Math.sqrt(Math.max(0.01, 1 - zeta * zeta));
  return 1 - decay * (Math.cos(omegaD * t) + ratio * Math.sin(omegaD * t));
}

/** Closed-form position of a particle with initial velocity, exponential air drag k, and gravity g. */
function simulateParticle(
  t: number,
  vx0: number,
  vy0: number,
  dragK: number,
  gravity: number,
): { x: number; y: number } {
  const expTerm = 1 - Math.exp(-dragK * t);
  const x = (vx0 / dragK) * expTerm;
  const y = ((vy0 / dragK) - gravity / (dragK * dragK)) * expTerm + (gravity / dragK) * t;
  return { x, y };
}

function FourPointStar({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 1.5L14.5 9.5L22.5 12L14.5 14.5L12 22.5L9.5 14.5L1.5 12L9.5 9.5L12 1.5Z"
        fill={color}
      />
    </svg>
  );
}

const POP_END_S = 0.22;
const CROUCH_END_S = 0.28;
const FLIGHT_S = 0.44;
const LAND_TIME_S = CROUCH_END_S + FLIGHT_S; // 0.72s
const LAND_STAR_LIFE_S = 0.38;
const TOTAL_LIFE_S = LAND_TIME_S + LAND_STAR_LIFE_S + 0.04; // ~1.14s

function FlightItem({ flight }: { flight: TaskFlightData }) {
  const { task, fromRect, toRect } = flight;
  const cardRef = useRef<HTMLDivElement>(null);
  const perimeterRefs = useRef<Array<HTMLDivElement | null>>([]);
  const landingRefs = useRef<Array<HTMLDivElement | null>>([]);

  const fromCenterX = fromRect.left + fromRect.width / 2;
  const fromCenterY = fromRect.top + fromRect.height / 2;
  const toCenterX = toRect.left + toRect.width / 2;
  const toCenterY = toRect.top + toRect.height / 2;

  useEffect(() => {
    const dx = toCenterX - fromCenterX;
    const dy = toCenterY - fromCenterY;
    const launchY = -4;
    const dyRel = dy - launchY;

    // Exact Newtonian constant-gravity parabola from (0, launchY) to (dx, dy)
    const distance = Math.hypot(dx, dyRel);
    const arcClearance = clamp(distance * 0.24, 48, 88);
    const yPeak = Math.min(0, dyRel) - arcClearance;
    const hClimb = Math.max(1, -yPeak);
    const hDrop = Math.max(1, dyRel - yPeak);
    const sqrtClimb = Math.sqrt(hClimb);
    const sqrtDrop = Math.sqrt(hDrop);
    const g = (2 * Math.pow(sqrtClimb + sqrtDrop, 2)) / (FLIGHT_S * FLIGHT_S);
    const tApex = (FLIGHT_S * sqrtClimb) / (sqrtClimb + sqrtDrop);
    const vy0 = -g * tApex;

    let rafId = 0;
    const startMs = performance.now();

    const frame = (nowMs: number) => {
      const t = (nowMs - startMs) / 1000;

      // 1. Update Card Transform (Zero React Re-renders)
      const cardEl = cardRef.current;
      if (cardEl) {
        if (t < POP_END_S) {
          const s = springStep(t, 28, 0.52);
          const sc = 0.96 + (1.07 - 0.96) * s;
          const y = -7 * s;
          cardEl.style.transform = `translate3d(0px, ${y.toFixed(2)}px, 0) scale(${sc.toFixed(4)})`;
          cardEl.style.opacity = '1';
        } else if (t < CROUCH_END_S) {
          const c = (t - POP_END_S) / (CROUCH_END_S - POP_END_S);
          const smooth = c * c * (3 - 2 * c);
          const dipBell = Math.sin(c * Math.PI);
          const y = -7 + 3 * smooth;
          const sx = 1.07 + 0.025 * dipBell - 0.01 * smooth;
          const sy = 1.07 - 0.045 * dipBell - 0.01 * smooth;
          cardEl.style.transform = `translate3d(0px, ${y.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
          cardEl.style.opacity = '1';
        } else if (t <= LAND_TIME_S) {
          const ft = t - CROUCH_END_S;
          const u = clamp(ft / FLIGHT_S, 0, 1);

          // Horizontal displacement with mild air drag
          const oneMinusU = Math.max(0.0005, 1 - u);
          const x = dx * (1 - Math.pow(oneMinusU, 1.12));
          const vx = (dx * 1.12 * Math.pow(oneMinusU, 0.12)) / FLIGHT_S;

          // Vertical displacement under constant gravity
          const y = launchY + vy0 * ft + 0.5 * g * ft * ft;
          const vy = vy0 + g * ft;

          // Velocity-coupled tangent pitch angle
          const dirSign = dx >= 0 ? 1 : -1;
          const rawSlopeDeg = (Math.atan2(vy, Math.max(220, Math.abs(vx))) * 180) / Math.PI;
          const rampIn = clamp(u / 0.12, 0, 1);
          const rotDeg = clamp(rawSlopeDeg * 0.25 * dirSign * rampIn, -14, 14);

          // Smooth shrink with slight mid-flight aerodynamic stretch
          const baseScale = 1.06 + (0.2 - 1.06) * Math.pow(u, 1.35);
          const stretch = Math.sin(u * Math.PI) * 0.045;
          const sx = baseScale * (1 - stretch * 0.35);
          const sy = baseScale * (1 + stretch);

          const opacity = u <= 0.85 ? 1 : clamp(1 - (u - 0.85) / 0.15, 0, 1);

          cardEl.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rotDeg.toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
          cardEl.style.opacity = opacity.toFixed(3);
        } else {
          cardEl.style.opacity = '0';
        }
      }

      // 2. Update Perimeter Ballistic Sparkle Stars
      for (let i = 0; i < PERIMETER_STARS.length; i += 1) {
        const spec = PERIMETER_STARS[i];
        const el = perimeterRefs.current[i];
        if (!el) continue;

        const pt = t - spec.delayS;
        if (pt <= 0 || pt >= spec.lifeS) {
          el.style.opacity = '0';
          continue;
        }
        const pu = pt / spec.lifeS;
        const { x, y } = simulateParticle(pt, spec.vx, spec.vy, 3.2, 420);
        const popScale =
          pu < 0.22
            ? springStep(pt, 36, 0.55) * 1.15
            : 1.15 * (1 - Math.pow((pu - 0.22) / 0.78, 1.4));
        const opacity = pu < 0.15 ? pu / 0.15 : Math.max(0, 1 - Math.pow((pu - 0.15) / 0.85, 1.6));
        const rot = spec.spinRate * pt;

        el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rot.toFixed(1)}deg) scale(${Math.max(0, popScale).toFixed(3)})`;
        el.style.opacity = opacity.toFixed(3);
      }

      // 3. Update Landing Impact Fountain Stars at "已完成" Tab
      const lt = t - (LAND_TIME_S - 0.02);
      for (let i = 0; i < LANDING_FOUNTAIN_STARS.length; i += 1) {
        const spec = LANDING_FOUNTAIN_STARS[i];
        const el = landingRefs.current[i];
        if (!el) continue;

        if (lt <= 0 || lt >= LAND_STAR_LIFE_S) {
          el.style.opacity = '0';
          continue;
        }
        const lu = lt / LAND_STAR_LIFE_S;
        const { x, y } = simulateParticle(lt, spec.vx, spec.vy, 2.8, 520);
        const sc = lu < 0.25 ? (lu / 0.25) * 1.15 : 1.15 * (1 - (lu - 0.25) / 0.75);
        const opacity = lu < 0.18 ? lu / 0.18 : Math.max(0, 1 - Math.pow((lu - 0.18) / 0.82, 1.5));
        const rot = spec.spinRate * lt;

        el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rot.toFixed(1)}deg) scale(${Math.max(0, sc).toFixed(3)})`;
        el.style.opacity = opacity.toFixed(3);
      }

      if (t < TOTAL_LIFE_S) {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [fromCenterX, fromCenterY, toCenterX, toCenterY]);

  return (
    <>
      {PERIMETER_STARS.map((s, idx) => {
        const originX = fromRect.left + fromRect.width * s.anchorX;
        const originY = fromRect.top + fromRect.height * s.anchorY;
        return (
          <div
            key={`pstar-${s.id}`}
            ref={(el) => {
              perimeterRefs.current[idx] = el;
            }}
            style={{
              position: 'fixed',
              left: originX - s.size / 2,
              top: originY - s.size / 2,
              opacity: 0,
              willChange: 'transform, opacity',
              pointerEvents: 'none',
            }}
          >
            <FourPointStar size={s.size} color={s.color} />
          </div>
        );
      })}

      <div
        ref={cardRef}
        style={{
          position: 'fixed',
          left: fromRect.left,
          top: fromRect.top,
          width: fromRect.width,
          height: fromRect.height,
          transformOrigin: 'center center',
          willChange: 'transform, opacity',
          pointerEvents: 'none',
        }}
        className="flex items-center gap-2.5 rounded-[16px] border border-emerald-500/45 bg-[var(--bg-surface)] px-3 py-2 text-xs shadow-[0_18px_42px_rgba(0,0,0,0.18)]"
      >
        <span className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border border-emerald-500 bg-emerald-500 text-white">
          <Check className="h-2.5 w-2.5" />
        </span>
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${PRIORITY_DOT[task.priority]}`} />
        <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-primary)] line-through">
          {task.title}
        </span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] ${PRIORITY_BADGE[task.priority]}`}>
          {PRIORITY_LABEL[task.priority]}
        </span>
      </div>

      {LANDING_FOUNTAIN_STARS.map((s, idx) => (
        <div
          key={`lstar-${s.id}`}
          ref={(el) => {
            landingRefs.current[idx] = el;
          }}
          style={{
            position: 'fixed',
            left: toCenterX - s.size / 2,
            top: toCenterY - s.size / 2,
            opacity: 0,
            willChange: 'transform, opacity',
            pointerEvents: 'none',
          }}
        >
          <FourPointStar size={s.size} color={s.color} />
        </div>
      ))}
    </>
  );
}

export function TaskCompletionOverlay({ flights }: { flights: TaskFlightData[] }) {
  if (flights.length === 0 || typeof document === 'undefined') return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[90] overflow-hidden" aria-hidden="true">
      {flights.map((flight) => (
        <FlightItem key={flight.flightId} flight={flight} />
      ))}
    </div>,
    document.body,
  );
}

export function useDoneTabCatchControls(pulse: number) {
  const controls = useAnimationControls();

  useEffect(() => {
    if (pulse <= 0) return;
    void controls.start({
      y: [0, 3, -1.5, 0],
      scaleX: [1, 1.13, 0.96, 1],
      scaleY: [1, 0.87, 1.06, 1],
      transition: { duration: 0.38, times: [0, 0.28, 0.65, 1], ease: [0.22, 1, 0.36, 1] },
    });
  }, [controls, pulse]);

  return controls;
}

export function useTaskCompletionFlights(onCommitDone: (taskId: string) => Promise<unknown>) {
  const [flights, setFlights] = useState<TaskFlightData[]>([]);
  const [completingIds, setCompletingIds] = useState<Set<string>>(() => new Set());
  const [doneTabPulse, setDoneTabPulse] = useState(0);
  const timersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const completingRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const t of timers) clearTimeout(t);
      timers.clear();
    };
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timersRef.current.delete(timer);
      fn();
    }, ms);
    timersRef.current.add(timer);
  }, []);

  const triggerComplete = useCallback(
    (task: TaskItem, sourceEl: HTMLElement | null, targetEl: HTMLElement | null) => {
      if (completingRef.current.has(task.id)) return;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (prefersReducedMotion || !sourceEl || !targetEl) {
        void onCommitDone(task.id);
        return;
      }

      const sr = sourceEl.getBoundingClientRect();
      const tr = targetEl.getBoundingClientRect();
      if (sr.width === 0 || sr.height === 0 || tr.width === 0 || tr.height === 0) {
        void onCommitDone(task.id);
        return;
      }

      const flightId = `${task.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      completingRef.current.add(task.id);
      setCompletingIds(new Set(completingRef.current));

      setFlights((prev) => [
        ...prev,
        {
          flightId,
          task,
          fromRect: { left: sr.left, top: sr.top, width: sr.width, height: sr.height },
          toRect: { left: tr.left, top: tr.top, width: tr.width, height: tr.height },
        },
      ]);

      schedule(() => {
        void onCommitDone(task.id);
      }, 300);

      schedule(() => {
        setDoneTabPulse((p) => p + 1);
      }, 715);

      schedule(() => {
        completingRef.current.delete(task.id);
        setCompletingIds(new Set(completingRef.current));
        setFlights((prev) => prev.filter((f) => f.flightId !== flightId));
      }, 1140);
    },
    [onCommitDone, schedule],
  );

  return {
    flights,
    completingIds,
    doneTabPulse,
    triggerComplete,
  };
}
