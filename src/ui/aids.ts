// Ayudas visuales dibujadas en un canvas 2D sobre la partida: flechas a la pelota y al turbo,
// trayectoria prevista y marcador de aterrizaje. Proyecta con la cámara del renderer.
import { ARENA, PADS } from '../config';
import type { AidSettings } from '../config';
import { landingTime, nearestPad, predictBall } from '../render/aidsMath';
import type { GameRenderer } from '../render/gameRenderer';
import type { Car, World } from '../sim';

const TEAM_BLUE = '#4aa8ff';
const TEAM_ORANGE = '#ff9a3c';

export class Aids {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private pt = { x: 0, y: 0 };
  private pt2 = { x: 0, y: 0 };
  private traj = new Float32Array(75 * 3);
  settings: AidSettings | null = null;

  constructor(parent: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'aids-canvas';
    parent.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
  }

  clear(): void {
    this.ctx?.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private fit(): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w !== this.w || h !== this.h || dpr !== this.dpr) {
      this.w = w;
      this.h = h;
      this.dpr = dpr;
      this.canvas.width = Math.max(1, Math.round(w * dpr));
      this.canvas.height = Math.max(1, Math.round(h * dpr));
    }
  }

  update(world: World, renderer: GameRenderer, carId: number, active: boolean): void {
    const ctx = this.ctx;
    const s = this.settings;
    if (!ctx) return;
    this.fit();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    const car = world.cars[carId];
    const cp = renderer.carRenderPos[carId];
    if (!active || !s || !car || !cp || car.demolished || renderer.ballHidden) return;
    const bp = renderer.ballPos;
    const color = car.team === 0 ? TEAM_BLUE : TEAM_ORANGE;

    if (s.trajectory) this.drawTrajectory(ctx, world, renderer, color);
    if (s.landing && cp.z > 90) this.drawLanding(ctx, renderer, car, cp);
    if (s.ballArrow) {
      const on = renderer.project(bp.x, bp.y, bp.z, this.pt) && this.inside(this.pt, 40);
      if (!on) this.arrow(ctx, renderer, bp.x, bp.y, bp.z, color, 1, '');
    }
    if (s.padArrow && car.boost < 40) {
      const i = nearestPad(world.pads, cp.x, cp.y);
      if (i >= 0) {
        const p = world.pads[i];
        const big = p.spec.size === 'big';
        const label = `${Math.round(Math.hypot(p.spec.x - cp.x, p.spec.y - cp.y) / 100)} m`;
        const onScreen =
          renderer.project(p.spec.x, p.spec.y, PADS[p.spec.size].height, this.pt) &&
          this.inside(this.pt, 60);
        if (!onScreen)
          this.arrow(
            ctx,
            renderer,
            p.spec.x,
            p.spec.y,
            40,
            big ? '#ffd23c' : '#7dff8a',
            0.7,
            label,
          );
      }
    }
  }

  private inside(p: { x: number; y: number }, m: number): boolean {
    return p.x > m && p.x < this.w - m && p.y > m && p.y < this.h - m;
  }

  private drawTrajectory(
    ctx: CanvasRenderingContext2D,
    world: World,
    renderer: GameRenderer,
    color: string,
  ): void {
    const b = world.ball;
    // Sólo cuando la pelota se mueve de verdad.
    if (b.vel.x * b.vel.x + b.vel.y * b.vel.y + b.vel.z * b.vel.z < 150 * 150) return;
    const bp = renderer.ballPos;
    const n = predictBall(
      bp.x,
      bp.y,
      bp.z,
      b.vel.x,
      b.vel.y,
      b.vel.z,
      b.radius,
      b.gravityScale,
      b.restitution,
      this.traj,
    );
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = color;
    let prevOk = renderer.project(bp.x, bp.y, bp.z, this.pt);
    for (let i = 0; i < n; i++) {
      const ok = renderer.project(
        this.traj[i * 3],
        this.traj[i * 3 + 1],
        this.traj[i * 3 + 2],
        this.pt2,
      );
      if (ok && prevOk && i % 2 === 0) {
        ctx.globalAlpha = 0.75 * (1 - i / n);
        ctx.lineWidth = 3.5 * (1 - 0.5 * (i / n));
        ctx.beginPath();
        ctx.moveTo(this.pt.x, this.pt.y);
        ctx.lineTo(this.pt2.x, this.pt2.y);
        ctx.stroke();
      }
      this.pt.x = this.pt2.x;
      this.pt.y = this.pt2.y;
      prevOk = ok;
    }
    ctx.restore();
  }

  private drawLanding(
    ctx: CanvasRenderingContext2D,
    renderer: GameRenderer,
    car: Car,
    cp: { x: number; y: number; z: number },
  ): void {
    const t = landingTime(cp.z, car.vel.z, 1, 17);
    if (t <= 0 || t > 4) return;
    const lx = Math.max(-ARENA.halfWidth, Math.min(ARENA.halfWidth, cp.x + car.vel.x * t));
    const ly = Math.max(-ARENA.halfLength, Math.min(ARENA.halfLength, cp.y + car.vel.y * t));
    const R = 110;
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 3;
    ctx.beginPath();
    let started = false;
    for (let a = 0; a <= 24; a++) {
      const ang = (a / 24) * Math.PI * 2;
      if (!renderer.project(lx + Math.cos(ang) * R, ly + Math.sin(ang) * R, 3, this.pt)) continue;
      if (started) ctx.lineTo(this.pt.x, this.pt.y);
      else ctx.moveTo(this.pt.x, this.pt.y);
      started = true;
    }
    ctx.closePath();
    ctx.stroke();
    if (renderer.project(lx, ly, 3, this.pt)) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fill();
    }
    ctx.restore();
  }

  /** Flecha pegada al borde de la pantalla apuntando a un punto del mundo. */
  private arrow(
    ctx: CanvasRenderingContext2D,
    renderer: GameRenderer,
    x: number,
    y: number,
    z: number,
    color: string,
    scale: number,
    label: string,
  ): void {
    const ok = renderer.project(x, y, z, this.pt);
    const cx = this.w / 2;
    const cy = this.h / 2;
    let dx = this.pt.x - cx;
    let dy = this.pt.y - cy;
    // Detrás de la cámara la proyección se invierte: se voltea para apuntar al lado correcto.
    if (!ok) {
      dx = -dx;
      dy = -dy;
    }
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) dy = this.h; // justo detrás: apunta abajo
    const m = 54;
    const k = Math.min(
      (cx - m) / Math.max(1e-3, Math.abs(dx)),
      (cy - m) / Math.max(1e-3, Math.abs(dy)),
    );
    const ax = cx + dx * k;
    let ay = cy + dy * k;
    // Evita tapar el indicador de turbo (esquina inferior derecha).
    if (ax > this.w - 230 && ay > this.h - 230) ay = this.h - 230;
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.scale(scale, scale);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-14, -16);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-14, 16);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    if (label) {
      ctx.save();
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 3;
      const lx = ax - Math.cos(ang) * 30;
      const ly = ay - Math.sin(ang) * 30 + 4;
      ctx.strokeText(label, lx, ly);
      ctx.fillText(label, lx, ly);
      ctx.restore();
    }
  }
}
