import { describe, expect, it } from 'vitest';
import { ARENA, BALL, DEFAULT_AIDS } from '../src/config';
import { landingTime, nearestPad, predictBall } from '../src/render/aidsMath';
import { defaultSettings, sanitizeSettings } from '../src/storage/settings';

describe('ayudas visuales', () => {
  it('por defecto todas activas y se sanean los valores guardados', () => {
    expect(defaultSettings().aids).toEqual(DEFAULT_AIDS);
    const s = sanitizeSettings({ aids: { trajectory: false, landing: 'x', foo: true } });
    expect(s.aids.trajectory).toBe(false);
    expect(s.aids.landing).toBe(true);
    expect(sanitizeSettings(null).aids).toEqual(DEFAULT_AIDS);
  });

  it('la trayectoria cae por gravedad y rebota en el suelo sin atravesarlo', () => {
    const out = new Float32Array(75 * 3);
    const n = predictBall(0, 0, 800, 0, 0, 0, BALL.radius, 1, BALL.restitution, out);
    expect(n).toBe(75);
    let minZ = Infinity;
    for (let i = 0; i < n; i++) minZ = Math.min(minZ, out[i * 3 + 2]);
    expect(minZ).toBeGreaterThanOrEqual(BALL.radius - 1e-3);
    expect(out[2]).toBeLessThan(800);
  });

  it('la trayectoria rebota en las paredes y se queda dentro de la arena', () => {
    const out = new Float32Array(75 * 3);
    const n = predictBall(3900, 0, 500, 3000, 0, 0, BALL.radius, 1, BALL.restitution, out);
    for (let i = 0; i < n; i++) {
      expect(Math.abs(out[i * 3])).toBeLessThanOrEqual(ARENA.halfWidth);
    }
  });

  it('el tiempo de aterrizaje cumple la ecuación de caída libre', () => {
    const t = landingTime(500, 0, 1, 17);
    expect(500 - 0.5 * 650 * t * t).toBeCloseTo(17, 3);
    expect(landingTime(17, 0, 1, 17)).toBe(0);
  });

  it('elige el pad disponible más cercano e ignora los que tardan en reaparecer', () => {
    const mk = (x: number, active: boolean, timer = 0) => ({
      active,
      timer,
      spec: { x, y: 0, size: 'small' },
    });
    expect(nearestPad([mk(1000, true), mk(300, true)], 0, 0)).toBe(1);
    expect(nearestPad([mk(1000, true), mk(300, false, 5)], 0, 0)).toBe(0);
    expect(nearestPad([mk(300, false, 5)], 0, 0)).toBe(-1);
  });
});
