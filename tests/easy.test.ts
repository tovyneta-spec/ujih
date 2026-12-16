import { describe, expect, it } from 'vitest';
import { DEFAULT_AIDS } from '../src/config';
import { applyEasyAssist, steerScale } from '../src/input/easyAssist';
import { neutralInput, Quat, World } from '../src/sim';

describe('modo fácil', () => {
  it('está desactivado por defecto', () => {
    expect(DEFAULT_AIDS.easyDrive).toBe(false);
  });

  it('suaviza la dirección con la velocidad (1 parado, 0,5 a 2000 uu/s)', () => {
    expect(steerScale(0)).toBe(1);
    expect(steerScale(1000)).toBeCloseTo(0.75);
    expect(steerScale(5000)).toBeCloseTo(0.5);
  });

  it('en el aire, con un coche volteado, aterriza sobre las ruedas más a menudo con la ayuda', () => {
    const run = (assist: boolean): number => {
      const w = new World(3);
      const car = w.addCar(0, 'octane');
      w.resetKickoff();
      car.pos.set(0, 0, 1000);
      car.vel.set(0, 0, 0);
      // Inclinado 150º de alabeo y 40º de cabeceo.
      car.quat.copy(Quat.fromAxisAngle(1, 0, 0, 2.6));
      for (let i = 0; i < 360; i++) {
        const inp = neutralInput();
        if (assist) applyEasyAssist(inp, car);
        w.setInput(0, inp);
        w.step();
        if (car.grounded) break;
      }
      return car.up.z;
    };
    expect(run(true)).toBeGreaterThan(0.8);
    expect(run(false)).toBeLessThan(0.8);
  });

  it('no interfiere cuando el jugador controla el aire', () => {
    const w = new World(3);
    const car = w.addCar(0, 'octane');
    w.resetKickoff();
    car.pos.set(0, 0, 1000);
    car.quat.copy(Quat.fromAxisAngle(1, 0, 0, 2.6));
    const inp = neutralInput();
    inp.roll = 0.5;
    applyEasyAssist(inp, car);
    expect(inp.roll).toBe(0.5);
    expect(inp.pitch).toBe(0);
  });
});

describe('gráficos y red', () => {
  it('sanea la calidad gráfica guardada', async () => {
    const { sanitizeSettings } = await import('../src/storage/settings');
    expect(sanitizeSettings(null).graphics).toBe('auto');
    expect(sanitizeSettings({ graphics: 'high' }).graphics).toBe('high');
    expect(sanitizeSettings({ graphics: 'ultra' }).graphics).toBe('auto');
  });

  it('el gobernador con nivel fijado no cambia de nivel pero sí reduce la escala', async () => {
    const { PerformanceGovernor } = await import('../src/render/quality');
    const g = new PerformanceGovernor('high', 'high', 1000 / 60, true);
    for (let i = 0; i < 2000; i++) g.update(40); // equipo muy lento
    expect(g.tier).toBe('high');
    expect(g.scale).toBeLessThan(1);
  });
});
