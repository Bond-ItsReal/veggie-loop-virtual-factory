import { describe, expect, it } from 'vitest';
import { DELIVERY_POINTS, INTERSECTIONS, LAYER_Y, ROAD_MARKS, ROAD_NODES, ROADS, ROUNDABOUTS, PARKS, inRiver, deliveryBuilding, segmentDistance, VEG_SHOP, onRoad } from './city';
import { createHaulers, HAUL_ROUTE, stepHaulers } from './agents';
import { CollisionWorld } from './collisions';
import { BAG_PRICE, createSim, stepTruck } from './factory';

describe('targeted city repairs', () => {
  it('connects every avenue, roundabout and ring-road node to the factory', () => {
    const seen=new Set([0]),queue=[0];
    while(queue.length){const n=queue.pop();if(n===undefined)break;for(const neighbour of ROAD_NODES[n]?.neighbours??[])
      if(!seen.has(neighbour)){seen.add(neighbour);queue.push(neighbour);}}
    expect(seen.size).toBe(ROAD_NODES.length);
    expect(ROUNDABOUTS).toHaveLength(3);
    expect(new Set(ROADS.map(r=>r.width)).size).toBeGreaterThanOrEqual(3);
    expect(ROADS.some(r=>r.x1!==r.x2&&r.z1!==r.z2)).toBe(true);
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
    expect(DELIVERY_POINTS).toHaveLength(16);
    const added = DELIVERY_POINTS.slice(5,11);
    expect(added.map(p => p.name)).toEqual(['Hotel', 'Hospital Kitchen', 'School Canteen', 'Restaurant Row', 'Community Garden', 'Supermarket']);
    for (const [offset, p] of added.entries()) {
      expect(onRoad(p.x, p.z)).toBe(true);
      const s = createSim(); Object.assign(s.truck, { x: p.x, z: p.z, cargo: 2 });
      stepTruck(s, 0.05, 0, 0);
      expect(s.truck.money).toBe(2 * BAG_PRICE);
      expect(s.truck.thanks).toBeGreaterThan(0);
      expect(s.truck.thanksAt).toBe(offset + 5);
      expect(s.truck.target).toBe((offset + 6) % 16);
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
    expect(ROAD_MARKS.yellow.length).toBeGreaterThan(40);
    const inside = marks.filter(m => INTERSECTIONS.some(p =>
      Math.hypot(m.x-p.x,m.z-p.z)<12));
    expect(inside).toEqual([]);
  });
  it('adds exactly five district destinations, all reachable and clear of river and islands', () => {
    const added=DELIVERY_POINTS.slice(11);
    expect(added.map(p=>p.name)).toEqual(['Cafe Terrace','Riverside Hotel','City Hospital Kitchen','University Canteen','Train Station Kiosk']);
    for(const p of DELIVERY_POINTS){
      expect(onRoad(p.x,p.z)).toBe(true);expect(inRiver(p.x,p.z)).toBe(false);
      const b=deliveryBuilding(p);expect(inRiver(b.x,b.z)).toBe(false);
      expect(Math.min(...ROADS.map(r=>segmentDistance(b.x,b.z,r)-r.width/2))).toBeGreaterThan(8.4);
      expect(ROUNDABOUTS.some(c=>Math.hypot(b.x-c.x,b.z-c.z)<c.radius-9)).toBe(false);
      const s=createSim();Object.assign(s.truck,{x:p.x,z:p.z,cargo:2});stepTruck(s,0.05,0,0);
      expect(s.truck.money).toBe(2*BAG_PRICE);expect(s.truck.thanks).toBeGreaterThan(0);
    }
  });
  it('keeps every park away from drivable asphalt', () => {
    for(const p of PARKS) expect(onRoad(p.x,p.z)).toBe(false);
  });
});