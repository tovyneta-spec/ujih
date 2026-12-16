// Modo fácil: ayudas de conducción que se aplican sobre la entrada del jugador.
//  - La dirección se suaviza al ir rápido (menos trompos).
//  - En el aire, sin tocar nada, el coche se endereza solo para aterrizar sobre las ruedas.
import { ARENA } from '../config';
import type { CarInput } from '../sim/input';

/** Subconjunto del coche que necesita la ayuda (facilita las pruebas). */
export interface AssistCar {
  grounded: boolean;
  flipActive: boolean;
  demolished: boolean;
  speed: number;
  pos: { x: number; y: number; z: number };
  forward: { x: number; y: number; z: number };
  leftAxis: { x: number; y: number; z: number };
  up: { x: number; y: number; z: number };
}

/** Factor de dirección según la velocidad: 1 parado, 0,5 a 2000 uu/s o más. */
export function steerScale(speed: number): number {
  const k = Math.max(0, Math.min(1, speed / 2000));
  return 1 - 0.5 * k;
}

/** Margen (uu) respecto a paredes y techo dentro del cual no se endereza (se puede aterrizar en ellos). */
const WALL_MARGIN = 700;

export function applyEasyAssist(o: CarInput, car: AssistCar): void {
  if (car.demolished) return;
  if (car.grounded) {
    o.steer *= steerScale(car.speed);
    return;
  }
  if (car.flipActive || o.jump) return;
  if (o.pitch !== 0 || o.yaw !== 0 || o.roll !== 0) return;
  const p = car.pos;
  if (
    p.z < 60 ||
    p.z > ARENA.height - WALL_MARGIN ||
    Math.abs(p.x) > ARENA.halfWidth - WALL_MARGIN ||
    Math.abs(p.y) > ARENA.halfLength - WALL_MARGIN
  )
    return;
  // Objetivo: que el lateral y el morro queden a nivel (leftAxis.z y forward.z → 0).
  // Alabeo positivo sube el lado izquierdo; cabeceo positivo sube el morro.
  const c = (v: number): number => Math.max(-1, Math.min(1, v * 2.5));
  let roll = -c(car.leftAxis.z);
  // Boca abajo el error se anula: se fuerza un giro mínimo en el sentido en que ya iba inclinado.
  if (car.up.z < 0 && Math.abs(roll) < 0.5) roll = (roll >= 0 ? 1 : -1) * 0.5;
  o.roll = roll;
  o.pitch = -c(car.forward.z);
}
