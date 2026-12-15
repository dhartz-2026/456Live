import { useEffect, useRef, useState } from 'react';
import type { ActiveRollEvent, DiceTriplet } from '../shared/ceeLoEngine';

interface CircularDicePitCanvasProps {
  activeRoll: ActiveRollEvent | null;
  restingDice: DiceTriplet | null;
  highlightMode: 'none' | 'celebrate' | 'bust' | 'point' | 'unmatched';
  onWallTap?: (speed: number) => void;
  onDieClack?: (speed: number) => void;
  onPhysicsSettled?: (rollId: string) => void;
}

interface DieBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  tumblePhase: number;
  targetFace: number;
  displayFace: number;
}

const PIP_GRID: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [
    [-0.52, -0.52],
    [0.52, 0.52],
  ],
  3: [
    [-0.54, -0.54],
    [0, 0],
    [0.54, 0.54],
  ],
  4: [
    [-0.52, -0.52],
    [0.52, -0.52],
    [-0.52, 0.52],
    [0.52, 0.52],
  ],
  5: [
    [-0.54, -0.54],
    [0.54, -0.54],
    [0, 0],
    [-0.54, 0.54],
    [0.54, 0.54],
  ],
  6: [
    [-0.52, -0.58],
    [0.52, -0.58],
    [-0.52, 0],
    [0.52, 0],
    [-0.52, 0.58],
    [0.52, 0.58],
  ],
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function CircularDicePitCanvas({
  activeRoll,
  restingDice,
  highlightMode,
  onWallTap,
  onDieClack,
  onPhysicsSettled,
}: CircularDicePitCanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState<number>(280);

  const bodiesRef = useRef<DieBody[] | null>(null);
  const activeRollIdRef = useRef<string | null>(null);
  const rafRef = useRef<number>(0);

  const onWallTapRef = useRef(onWallTap);
  const onDieClackRef = useRef(onDieClack);
  const onSettledRef = useRef(onPhysicsSettled);
  onWallTapRef.current = onWallTap;
  onDieClackRef.current = onDieClack;
  onSettledRef.current = onPhysicsSettled;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const next = Math.max(220, Math.min(340, Math.floor(rect.width)));
      setSize(next);
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const drawFrame = (
    ctx: CanvasRenderingContext2D,
    cssSize: number,
    bodies: DieBody[] | null,
    mode: 'none' | 'celebrate' | 'bust' | 'point' | 'unmatched',
    isMoving: boolean
  ) => {
    const cx = cssSize / 2;
    const cy = cssSize / 2;
    const arenaRadius = cssSize * 0.455;
    const dieSize = Math.max(30, cssSize * 0.145);

    ctx.clearRect(0, 0, cssSize, cssSize);

    // Inner felt/ceramic pit surface
    const pitGrad = ctx.createRadialGradient(cx, cy - arenaRadius * 0.15, 10, cx, cy, arenaRadius);
    pitGrad.addColorStop(0, '#FFFFFF');
    pitGrad.addColorStop(0.72, '#F3FAF6');
    pitGrad.addColorStop(1, '#E4F4EB');

    ctx.beginPath();
    ctx.arc(cx, cy, arenaRadius, 0, Math.PI * 2);
    ctx.fillStyle = pitGrad;
    ctx.fill();

    // Inner rim shadow & emerald ring border
    ctx.beginPath();
    ctx.arc(cx, cy, arenaRadius, 0, Math.PI * 2);
    ctx.strokeStyle =
      mode === 'celebrate' && !isMoving
        ? '#10B981'
        : mode === 'bust' && !isMoving
        ? '#F43F5E'
        : mode === 'unmatched' && !isMoving
        ? '#F59E0B'
        : 'rgba(16, 185, 129, 0.34)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Subtle inner guide circle
    ctx.beginPath();
    ctx.arc(cx, cy, arenaRadius - 8, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(17, 24, 23, 0.06)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (!bodies || bodies.length === 0) {
      // Subtle empty pit placeholders
      const offsets = [-dieSize * 1.25, 0, dieSize * 1.25];
      offsets.forEach((ox) => {
        ctx.save();
        drawRoundedRectPath(
          ctx,
          cx + ox - dieSize / 2,
          cy - dieSize / 2,
          dieSize,
          dieSize,
          dieSize * 0.24
        );
        ctx.strokeStyle = 'rgba(156, 163, 175, 0.55)';
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      });
      return;
    }

    // Draw each die body
    for (const body of bodies) {
      const speed = Math.hypot(body.vx, body.vy);
      const scaleX = isMoving
        ? 1 - 0.14 * Math.abs(Math.sin(body.tumblePhase))
        : 1;
      const scaleY = isMoving
        ? 1 + 0.09 * Math.cos(body.tumblePhase)
        : 1;
      const lift = isMoving ? Math.min(6, speed * 0.55) : 0;

      // Soft cast shadow
      ctx.save();
      ctx.translate(body.x + 2 + lift * 0.4, body.y + 3.5 + lift * 0.65);
      ctx.rotate(body.angle);
      ctx.scale(scaleX, scaleY);
      drawRoundedRectPath(
        ctx,
        -dieSize / 2,
        -dieSize / 2,
        dieSize,
        dieSize,
        dieSize * 0.24
      );
      ctx.fillStyle = 'rgba(17, 24, 23, 0.16)';
      ctx.fill();
      ctx.restore();

      // Die body
      ctx.save();
      ctx.translate(body.x, body.y - lift * 0.3);
      ctx.rotate(body.angle);
      ctx.scale(scaleX, scaleY);

      const faceGrad = ctx.createLinearGradient(
        -dieSize / 2,
        -dieSize / 2,
        dieSize / 2,
        dieSize / 2
      );
      if (!isMoving && mode === 'celebrate') {
        faceGrad.addColorStop(0, '#FFFBEB');
        faceGrad.addColorStop(1, '#D1FAE5');
      } else if (!isMoving && mode === 'bust') {
        faceGrad.addColorStop(0, '#FFF1F2');
        faceGrad.addColorStop(1, '#FFE4E6');
      } else {
        faceGrad.addColorStop(0, '#FFFFFF');
        faceGrad.addColorStop(1, '#F3F4F6');
      }

      drawRoundedRectPath(
        ctx,
        -dieSize / 2,
        -dieSize / 2,
        dieSize,
        dieSize,
        dieSize * 0.24
      );
      ctx.fillStyle = faceGrad;
      ctx.fill();

      ctx.strokeStyle =
        !isMoving && mode === 'celebrate'
          ? '#10B981'
          : !isMoving && mode === 'bust'
          ? '#FB7185'
          : '#D1D5DB';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Render pips
      const pips = PIP_GRID[body.displayFace] ?? PIP_GRID[1];
      const pipRadius = Math.max(2.1, dieSize * 0.088);
      const pipSpan = dieSize * 0.34;

      for (const [px, py] of pips) {
        ctx.beginPath();
        ctx.arc(px * pipSpan, py * pipSpan, pipRadius, 0, Math.PI * 2);
        if (!isMoving && mode === 'celebrate') {
          ctx.fillStyle = '#047857';
        } else if (!isMoving && mode === 'bust') {
          ctx.fillStyle = '#E11D48';
        } else if (body.displayFace === 1) {
          ctx.fillStyle = '#059669';
        } else {
          ctx.fillStyle = '#111817';
        }
        ctx.fill();
      }

      ctx.restore();
    }
  };

  // Run physics simulation whenever activeRoll changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetPx = Math.round(size * dpr);
    if (canvas.width !== targetPx || canvas.height !== targetPx) {
      canvas.width = targetPx;
      canvas.height = targetPx;
    }

    if (!activeRoll) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);

      const cx = size / 2;
      const cy = size / 2;
      const dieSize = Math.max(30, size * 0.145);

      if (restingDice) {
        // Keep existing settled positions if available and matching target faces, else place neatly
        const current = bodiesRef.current;
        if (current && current.length === 3) {
          bodiesRef.current = current.map((b, i) => ({
            ...b,
            vx: 0,
            vy: 0,
            vAngle: 0,
            targetFace: restingDice[i],
            displayFace: restingDice[i],
          }));
        } else {
          const spread = dieSize * 1.28;
          bodiesRef.current = restingDice.map((val, i) => ({
            x: cx + (i - 1) * spread,
            y: cy + (i === 1 ? -4 : 6),
            vx: 0,
            vy: 0,
            angle: (i - 1) * 0.08,
            vAngle: 0,
            tumblePhase: 0,
            targetFace: val,
            displayFace: val,
          }));
        }
      } else {
        bodiesRef.current = null;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      drawFrame(ctx, size, bodiesRef.current, highlightMode, false);
      ctx.restore();
      return;
    }

    // Initialize new rigid-body throw from the active player's outer seat edge
    if (activeRollIdRef.current !== activeRoll.rollId) {
      activeRollIdRef.current = activeRoll.rollId;
      const rng = mulberry32(activeRoll.seed);
      const cx = size / 2;
      const cy = size / 2;
      const arenaRadius = size * 0.455;
      const dieSize = Math.max(30, size * 0.145);
      const dieRadius = dieSize * 0.62;

      const seatAngle =
        -Math.PI / 2 +
        (activeRoll.seatIndex / Math.max(1, activeRoll.totalSeats)) * Math.PI * 2;
      const spawnDist = arenaRadius - dieRadius - 10;
      const tangentX = -Math.sin(seatAngle);
      const tangentY = Math.cos(seatAngle);
      const inwardBaseAngle = seatAngle + Math.PI;

      const lateralOffsets = [-dieSize * 0.95, 0, dieSize * 0.95];
      const scaleFactor = size / 280;

      bodiesRef.current = activeRoll.dice.map((targetFace, i) => {
        const sx = cx + Math.cos(seatAngle) * spawnDist + tangentX * lateralOffsets[i];
        const sy = cy + Math.sin(seatAngle) * spawnDist + tangentY * lateralOffsets[i];

        const launchAngle = inwardBaseAngle + (rng() - 0.5) * 0.72;
        const launchSpeed = (6.8 + rng() * 1.8) * scaleFactor;
        const spinDir = rng() > 0.5 ? 1 : -1;

        return {
          x: sx,
          y: sy,
          vx: Math.cos(launchAngle) * launchSpeed,
          vy: Math.sin(launchAngle) * launchSpeed,
          angle: rng() * Math.PI * 2,
          vAngle: spinDir * (0.22 + rng() * 0.16),
          tumblePhase: rng() * Math.PI * 2,
          targetFace,
          displayFace: Math.floor(rng() * 6) + 1,
        };
      });
    }

    let lastTime = performance.now();
    let settledNotified = false;
    const rollStartTime = performance.now();
    let faceCycleTimer = 0;

    const step = (now: number) => {
      const dtMs = Math.min(36, Math.max(4, now - lastTime));
      lastTime = now;
      const dtScale = dtMs / 16.667;
      faceCycleTimer += dtMs;

      const bodies = bodiesRef.current;
      if (!bodies) return;

      const cx = size / 2;
      const cy = size / 2;
      const arenaRadius = size * 0.455;
      const dieSize = Math.max(30, size * 0.145);
      const dieRadius = dieSize * 0.62;
      const friction = Math.pow(0.965, dtScale);
      const angularFriction = Math.pow(0.955, dtScale);

      const cycleTick = faceCycleTimer >= 65;
      if (cycleTick) faceCycleTimer = 0;

      // 1. Integrate positions, surface friction & circular wall ricochets
      for (const b of bodies) {
        b.x += b.vx * dtScale;
        b.y += b.vy * dtScale;
        b.angle += b.vAngle * dtScale;

        b.vx *= friction;
        b.vy *= friction;
        b.vAngle *= angularFriction;

        const speed = Math.hypot(b.vx, b.vy);
        b.tumblePhase += (0.28 + speed * 0.08) * dtScale;

        if (speed > 1.25) {
          if (cycleTick) {
            b.displayFace = (b.displayFace % 6) + 1;
          }
        } else {
          b.displayFace = b.targetFace;
        }

        // Circular wall collision check
        const dx = b.x - cx;
        const dy = b.y - cy;
        const dist = Math.hypot(dx, dy);

        if (dist + dieRadius >= arenaRadius && dist > 0.0001) {
          const nx = dx / dist;
          const ny = dy / dist;

          // Push back inside perimeter
          const maxDist = arenaRadius - dieRadius;
          b.x = cx + nx * maxDist;
          b.y = cy + ny * maxDist;

          const vn = b.vx * nx + b.vy * ny;
          if (vn > 0) {
            // Reflect with restitution 0.72
            b.vx -= (1 + 0.72) * vn * nx;
            b.vy -= (1 + 0.72) * vn * ny;

            // Tangential spin kick
            const vt = b.vx * -ny + b.vy * nx;
            b.vAngle += vt * 0.02;

            if (vn > 1.0) {
              onWallTapRef.current?.(vn);
            }
          }
        }
      }

      // 2. Elastic Die-to-Die Collisions
      const minSep = dieRadius * 2.04;
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i];
          const b = bodies[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);

          if (dist < minSep && dist > 0.0001) {
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = (minSep - dist) / 2;

            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;

            if (velAlongNormal < 0) {
              const restitution = 0.78;
              const jImpulse = (-(1 + restitution) * velAlongNormal) / 2;
              a.vx -= jImpulse * nx;
              a.vy -= jImpulse * ny;
              b.vx += jImpulse * nx;
              b.vy += jImpulse * ny;

              const impact = Math.abs(velAlongNormal);
              a.vAngle += (impact * 0.03) * (i % 2 === 0 ? 1 : -1);
              b.vAngle += (impact * 0.03) * (j % 2 === 0 ? -1 : 1);

              if (impact > 0.9) {
                onDieClackRef.current?.(impact);
              }
            }
          }
        }
      }

      const allStopped = bodies.every((b) => Math.hypot(b.vx, b.vy) < 0.15);
      const timedOut = now - rollStartTime > 2300;

      if (allStopped || timedOut) {
        for (const b of bodies) {
          b.vx = 0;
          b.vy = 0;
          b.vAngle = 0;
          b.displayFace = b.targetFace;
        }
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      drawFrame(ctx, size, bodies, highlightMode, !(allStopped || timedOut));
      ctx.restore();

      if (allStopped || timedOut) {
        if (!settledNotified) {
          settledNotified = true;
          onSettledRef.current?.(activeRoll.rollId);
        }
      } else {
        rafRef.current = requestAnimationFrame(step);
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [activeRoll, restingDice, size, highlightMode]);

  return (
    <div
      ref={wrapRef}
      className="relative w-[248px] h-[248px] sm:w-[292px] sm:h-[292px] mx-auto select-none"
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="block rounded-full"
        aria-label="Circular dice physics arena"
      />
    </div>
  );
}
