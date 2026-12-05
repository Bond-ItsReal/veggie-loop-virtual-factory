import { describe, expect, it } from 'vitest';
import { DELIVERY_POINTS, INTERSECTIONS, LAYER_Y, ROAD_MARKS, ROAD_STRIPS, ROAD_WIDTH, SIDEWALK_WIDTH, STRAIGHT_ROADS, VEG_SHOP, onRoad } from './city';
import { createHaulers, HAUL_ROUTE, stepHaulers } from './agents';
import { CollisionWorld } from './collisions';
import { BAG_PRICE, createSim, stepTruck } from './factory';

describe('targeted city repairs', () => {
  it('keeps road mats outside the flat junction squares', () => {
    expect(ROAD_STRIPS.length).toBeGreaterThan(0);
    for (const r of ROAD_STRIPS) for (const p of INTERSECTIONS) {
      const horizontal = r.z1 === r.z2;
      if (horizontal ? p.z !== r.z1 : p.x !== r.x1) continue;
      const value = horizontal ? p.x : p.z;
      const a = horizontal ? r.x1 : r.z1, b = horizontal ? r.x2 : r.z2;
      expect(value + 9 <= a || value - 9 >= b).toBe(true);
    }
  });
  it('ends all straight pavements before each junction', () => {
    for (const r of STRAIGHT_ROADS) for (const p of INTERSECTIONS) {
      const horizontal = r.z1 === r.z2;
      if (horizontal ? p.z !== r.z1 : p.x !== r.x1) continue;
      const value = horizontal ? p.x : p.z;
      const a = horizontal ? r.x1 : r.z1, b = horizontal ? r.x2 : r.z2;
      expect(value + ROAD_WIDTH / 2 + SIDEWALK_WIDTH <= a || value - ROAD_WIDTH / 2 - SIDEWALK_WIDTH >= b).toBe(true);
    }
  });
  it('connects the factory exit and edge shop to the road network', () => {
    expect(VEG_SHOP.x).toBeLessThan(165);
    expect(onRoad(92, 0)).toBe(true);
    for (let z = VEG_SHOP.z; z <= 0; z++) expect(onRoad(126, z)).toBe(true);
    expect(onRoad(VEG_SHOP.x, VEG_SHOP.z)).toBe(true);
    expect(onRoad(165, VEG_SHOP.z)).toBe(true);
  });
  it('keeps both waste trucks on connected roads over repeated round trips', () => {
    for (let i = 0; i < HAUL_ROUTE.length; i++) {
      const a = HAUL_ROUTE[i], b = HAUL_ROUTE[(i + 1) % HAUL_ROUTE.length];
      if (!a || !b) throw new Error('missing route point');
      for (let k = 0; k <= 20; k++) expect(onRoad(a[0] + (b[0] - a[0]) * k / 20, a[1] + (b[1] - a[1]) * k / 20)).toBe(true);
    }
    const haulers = createHaulers(), world = new CollisionWorld();
    world.dynamic = haulers.map(h => h.body);
    for (let i = 0; i < 18000; i++) {
      stepHaulers(haulers, world, 0.05);
      for (const h of haulers) expect(onRoad(h.x, h.z)).toBe(true);
    }
    expect(haulers).toHaveLength(2);
    expect(haulers.every(h => h.trips >= 2 && h.wheelPhase > 0)).toBe(true);
  });
  it('adds six distinct reachable destinations with sales, thanks and next-target highlighting', () => {
    expect(DELIVERY_POINTS).toHaveLength(11);
    const added = DELIVERY_POINTS.slice(5);
    expect(added.map(p => p.name)).toEqual(['Hotel', 'Hospital Kitchen', 'School Canteen', 'Restaurant Row', 'Community Garden', 'Supermarket']);
    for (const [offset, p] of added.entries()) {
      expect(onRoad(p.x, p.z)).toBe(true);
      const s = createSim(); Object.assign(s.truck, { x: p.x, z: p.z, cargo: 2 });
      stepTruck(s, 0.05, 0, 0);
      expect(s.truck.money).toBe(2 * BAG_PRICE);
      expect(s.truck.thanks).toBeGreaterThan(0);
      expect(s.truck.thanksAt).toBe(offset + 5);
      expect(s.truck.target).toBe((offset + 6) % 11);
    }
  });
  it('has one junction per crossing and a separate height for every flat layer', () => {
    const keys = INTERSECTIONS.map(p => `${p.x},${p.z}`);
    expect(new Set(keys).size).toBe(keys.length);
    const heights = Object.values(LAYER_Y);
    expect(new Set(heights).size).toBe(heights.length);
    expect(LAYER_Y.pavement).toBeGreaterThanOrEqual(0.15);
  });
  it('keeps every painted line out of the junction squares', () => {
    const marks = [...ROAD_MARKS.white, ...ROAD_MARKS.yellow];
    expect(ROAD_MARKS.yellow.length).toBeGreaterThan(100);
    const inside = marks.filter(m => INTERSECTIONS.some(p =>
      Math.abs(m.x - p.x) - m.w / 2 < ROAD_WIDTH / 2 && Math.abs(m.z - p.z) - m.d / 2 < ROAD_WIDTH / 2));
    expect(inside).toEqual([]);
  });
});