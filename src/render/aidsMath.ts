// Cálculos puros de las ayudas visuales (sin Three.js, sin asignaciones en el bucle caliente).
import { ARENA, BALL, PHYSICS } from '../config';

export const TRAJ_STEP = 1 / 30;
export const TRAJ_STEPS = 75; // ~2,5 s

/**
 * Predice la trayectoria de la pelota (balística con rozamiento del aire y rebotes simples
 * contra suelo, paredes y techo). Escribe x,y,z consecutivos en `out`; devuelve nº de puntos.
 * Es una estimación visual: ignora coches y la curvatura de rampas/esquinas.
 */
export function predictBall(
  px: number,
  py: number,
  pz: number,
  vx: number,
  vy: number,
  vz: number,
  radius: number,
  gravityScale: number,
  restitution: number,
  out: Float32Array,
): number {
  const g = PHYSICS.gravity * gravityScale;
  const lx = ARENA.halfWidth - radius;
  const ly = ARENA.halfLength - radius;
  const top = ARENA.height - radius;
  const drag = Math.max(0, 1 - BALL.drag * TRAJ_STEP);
  const n = Math.min(TRAJ_STEPS, Math.floor(out.length / 3));
  let count = 0;
  for (let i = 0; i < n; i++) {
    vz += g * TRAJ_STEP;
    vx *= drag;
    vy *= drag;
    px += vx * TRAJ_STEP;
    py += vy * TRAJ_STEP;
    pz += vz * TRAJ_STEP;
    if (pz < radius) {
      pz = radius;
      vz = Math.abs(vz) > BALL.restitutionThreshold ? -vz * restitution : 0;
    } else if (pz > top) {
      pz = top;
      vz = -Math.abs(vz) * restitution;
    }
    if (px > lx || px < -lx) {
      px = px > 0 ? lx : -lx;
      vx = -vx * restitution;
    }
    // Las porterías son aberturas en y: la pelota puede entrar si va entre los palos.
    if (py > ly || py < -ly) {
      const inGoal = Math.abs(px) < ARENA.goal.halfWidth && pz < ARENA.goal.height;
      if (inGoal) {
        out[count * 3] = px;
        out[count * 3 + 1] = py;
        out[count * 3 + 2] = pz;
        return count + 1;
      }
      py = py > 0 ? ly : -ly;
      vy = -vy * restitution;
    }
    out[count * 3] = px;
    out[count * 3 + 1] = py;
    out[count * 3 + 2] = pz;
    count++;
  }
  return count;
}

/** Punto del suelo donde caerá un cuerpo en el aire (z de partida `z`, velocidad vertical `vz`). */
export function landingTime(z: number, vz: number, gravityScale: number, groundZ: number): number {
  const g = PHYSICS.gravity * gravityScale;
  // groundZ = z + vz·t + ½·g·t²  →  ½g t² + vz t + (z - groundZ) = 0 (g < 0, raíz positiva)
  const disc = vz * vz - 2 * g * (z - groundZ);
  if (disc < 0) return 0;
  const t = (-vz - Math.sqrt(disc)) / g;
  return t > 0 ? t : 0;
}

export interface PadLike {
  active: boolean;
  timer: number;
  spec: { x: number; y: number; size: string };
}

/** Pad de turbo disponible más cercano (activo, o que reaparece en <1 s). -1 si no hay. */
export function nearestPad(pads: readonly PadLike[], x: number, y: number): number {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    if (!p.active && p.timer > 1) continue;
    const dx = p.spec.x - x;
    const dy = p.spec.y - y;
    // Los pads grandes (100 de turbo) pesan más: «cuestan» como si estuvieran más cerca.
    const d = dx * dx + dy * dy * 1 - (p.spec.size === 'big' ? 0.35 * (dx * dx + dy * dy) : 0);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}
