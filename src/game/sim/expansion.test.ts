import { describe, expect, it } from 'vitest';
import { CITY, ROAD_WIDTH } from './city';
import { CollisionWorld, overlaps, type Body } from './collisions';
import { createWorkers, createHaulers, createPedestrians, stepWorkers, stepHaulers } from './agents';
import { BAG, CARGO, cargoPosition } from './cargo';
import { TRUCK_CAPACITY } from './factory';
const body = (): Body => ({ x: 0, y: 1, z: 0, hx: 0.35, hy: 0.9, hz: 0.35, id: -1 });
describe('expanded world rules', () => {
  it('doubles both city dimensions and widens roads', () => {
    expect(CITY.x1 - CITY.x0).toBe(600);
    expect(CITY.z1 - CITY.z0).toBe(560);
    expect(ROAD_WIDTH).toBeGreaterThan(12);
  });
  it('sweeps against a thin wall and slides tangentially', () => {
    const w = new CollisionWorld(); w.add({ x: 2, y: 1, z: 0, hx: 0.05, hy: 2, hz: 10 });
    const b = body(); w.move(b, 15, 0, 4, b.id);
    expect(b.x).toBeLessThan(1.6); expect(b.z).toBe(4);
    expect(w.blocked(b, b.id)).toBe(false);
  });
  it('leaves door openings traversable but blocks glass and walls', () => {
    const w = new CollisionWorld();
    w.add({ x: 2, y: 3, z: -4, hx: 0.1, hy: 3, hz: 2 });
    w.add({ x: 2, y: 3, z: 4, hx: 0.1, hy: 3, hz: 2 });
    const b = body(); w.move(b, 4, 0, 0, b.id); expect(b.x).toBe(4);
    b.x = 0; b.z = 4; w.move(b, 4, 0, 0, b.id); expect(b.x).toBeLessThan(1.6);
  });
  it('blocks moving vehicles and workers without floor penetration', () => {
    const w = new CollisionWorld(); w.dynamic.push({ ...body(), x: 2, id: -2 });
    const b = body(); w.move(b, 10, -20, 0, b.id);
    expect(overlaps(b, w.dynamic[0] ?? body())).toBe(false); expect(b.y - b.hy).toBeCloseTo(0.08);
  });
  it('samples walkable inclined belt heights', () => {
    const w = new CollisionWorld(); w.ramps.push({ x0: 0, x1: 10, y0: 1, y1: 6, z: 0, halfWidth: 1.5 });
    expect(w.floor(5, 0, 3)).toBe(3.5); expect(w.floor(5, 4, 3)).toBe(0.08);
  });
  it('has eight workers that stop near the player and avoid machines', () => {
    const workers = createWorkers(); expect(workers).toHaveLength(8);
    const first = workers[0]; if (!first) throw new Error('missing worker');
    const w = new CollisionWorld(); const x = first.x;
    stepWorkers(workers, w, 1, { x, z: first.z }); expect(first.x).toBe(x);
    w.add({ x: x + 1, z: first.z, y: 1, hx: 0.3, hz: 2, hy: 1 });
    for (let n = 0; n < 50; n++) stepWorkers(workers, w, 0.1, { x: -200, z: -200 });
    expect(first.x).toBeGreaterThan(x); expect(first.x).toBeLessThan(x + 0.36);
  });
  it('has two waste trucks that repeatedly load and unload independently', () => {
    const h = createHaulers(); const w = new CollisionWorld(); w.dynamic = h.map(t => t.body);
    let loaded = false;
    for (let n = 0; n < 12000; n++) { stepHaulers(h, w, 0.05); loaded ||= h.some(t => t.loaded); }
    expect(h).toHaveLength(2); expect(loaded).toBe(true);
    expect(h.every(t => t.trips >= 2)).toBe(true);
  });
  it('keeps every delivery bag fully inside the cargo dimensions', () => {
    for (let i = 0; i < TRUCK_CAPACITY; i++) {
      const p = cargoPosition(i);
      expect(Math.abs(p.x) + BAG.w / 2).toBeLessThan(CARGO.w / 2);
      expect(p.y - BAG.h / 2).toBeGreaterThan(CARGO.floor);
      expect(p.y + BAG.h / 2).toBeLessThan(CARGO.floor + CARGO.h);
      expect(p.z - BAG.l / 2).toBeGreaterThan(CARGO.back);
      expect(p.z + BAG.l / 2).toBeLessThan(CARGO.back + CARGO.length);
    }
  });
  it('keeps a modest twelve city pedestrians on looping independent paths',()=>{
    const people=createPedestrians();expect(people).toHaveLength(12);
    const world=new CollisionWorld();let moved=0;
    for(const p of people){const x=p.x,z=p.z;stepWorkers([p],world,0.2,{x:-100,z:-100});moved+=Math.hypot(p.x-x,p.z-z);expect(p.path).toHaveLength(2);}
    expect(moved).toBeGreaterThan(1);
  });
});
