import { CollisionWorld, type Body, vehicleBox, fillVehicleBox } from './collisions';
import { VEG_SHOP, ROADS, inRiver } from './city';
export const WORKER_COUNT = 8;
export const HAULER_COUNT = 2;
export const WORKER_SPEED = 1.25;
export type Worker = { x: number; z: number; heading: number; phase: number; moving: boolean; target: number; path: readonly (readonly [number, number])[]; body: Body };
const PATHS: readonly (readonly (readonly [number, number])[])[] = [
  [[-8, 11], [44, 11]], [[40, -10], [-8, -10]],
  [[-5, 8.4]], [[12, 8.4]], [[43, 12]], [[70, 11.5]], [[86, 16]], [[81.5, -9.5]],
];
export function createWorkers(): Worker[] {
  return PATHS.map((path, i) => ({ x: path[0]?.[0] ?? 0, z: path[0]?.[1] ?? 0, heading: Math.PI, phase: i, moving: false, target: path.length > 1 ? 1 : 0, path,
    body: { x: path[0]?.[0] ?? 0, z: path[0]?.[1] ?? 0, y: 1, hx: 0.35, hz: 0.35, hy: 0.9, id: -100 - i } }));
}
/** A modest twelve residents reuse the crew's waypoint and collision logic. */
export function createPedestrians(): Worker[] {
  const routes=ROADS.filter(r=>!r.roundabout&&r.x1>200&&Math.hypot(r.x2-r.x1,r.z2-r.z1)>65&&!inRiver((r.x1+r.x2)/2,(r.z1+r.z2)/2));
  return routes.filter((_,i)=>i%3===0).slice(0,12).map((r,i)=>{
    const len=Math.hypot(r.x2-r.x1,r.z2-r.z1),dx=(r.x2-r.x1)/len,dz=(r.z2-r.z1)/len,distance=r.width/2+1.2;
    const path: [number,number][]=[[r.x1+dx*22-dz*distance,r.z1+dz*22+dx*distance],[r.x2-dx*22-dz*distance,r.z2-dz*22+dx*distance]];
    const p=path[0]??[0,0];return{x:p[0],z:p[1],heading:Math.atan2(dx,dz),phase:i,moving:false,target:1,path,body:{x:p[0],z:p[1],y:1.12,hx:0.3,hy:0.9,hz:0.3,id:-500-i}};
  });
}
export function stepWorkers(workers: Worker[], world: CollisionWorld, dt: number, player: { x: number; z: number }) {
  for (const w of workers) {
    w.phase += dt;
    w.moving = false;
    if (w.path.length < 2 || Math.hypot(w.x - player.x, w.z - player.z) < 2.5) continue;
    const p = w.path[w.target]; if (!p) continue;
    const dx = p[0] - w.x, dz = p[1] - w.z, distance = Math.hypot(dx, dz);
    if (distance < 0.4) { w.target = (w.target + 1) % w.path.length; continue; }
    w.heading = Math.atan2(dx, dz);
    world.move(w.body, dx / distance * WORKER_SPEED * dt, 0, dz / distance * WORKER_SPEED * dt, w.body.id);
    w.moving = Math.hypot(w.x - w.body.x, w.z - w.body.z) > 0.001;
    w.x = w.body.x; w.z = w.body.z;
  }
}
export const HAUL_ROUTE: readonly (readonly [number, number])[] = [
  [-24, 10], [-24, -25.5], [121.5, -25.5], [121.5, VEG_SHOP.z - 4.5], [VEG_SHOP.x, VEG_SHOP.z - 4.5],
  [VEG_SHOP.x, VEG_SHOP.z + 4.5], [130.5, VEG_SHOP.z + 4.5], [130.5, -34.5], [-33, -34.5], [-33, 10],
];
export type Hauler = { x: number; z: number; heading: number; speed: number; wheelPhase: number; target: number; wait: number; loaded: boolean; trips: number; body: Body };
export function createHaulers(): Hauler[] {
  return Array.from({ length: HAULER_COUNT }, (_, i) => {
    const x = i === 0 ? -24 : 121.5, z = i === 0 ? 10 : -25.5;
    return { x, z, heading: -Math.PI / 2, speed: 0, wheelPhase: 0, target: i === 0 ? 1 : 3, wait: i * 4, loaded: false, trips: 0, body: { ...vehicleBox(x, z, -Math.PI / 2), id: -200 - i } };
  });
}
/** Independent purchasing loop: never reads or writes delivery sales or player cargo. */
export function stepHaulers(haulers: Hauler[], world: CollisionWorld, dt: number) {
  for (const h of haulers) {
    if (h.wait > 0) { h.wait = Math.max(0, h.wait - dt); h.speed = 0; continue; }
    const p = HAUL_ROUTE[h.target]; if (!p) continue;
    const dx = p[0] - h.x, dz = p[1] - h.z, distance = Math.hypot(dx, dz);
    if (distance < 0.4) {
      if (h.target === 4) { h.loaded = true; h.wait = 5; }
      if (h.target === 0) { h.loaded = false; h.wait = 5; h.trips++; }
      h.target = (h.target + 1) % HAUL_ROUTE.length; h.speed = 0; continue;
    }
    const heading = Math.atan2(dz, dx);
    const speed = Math.min(distance < 10 ? 4 : 10, distance / dt);
    fillVehicleBox(h.body, h.x, h.z, heading);
    const ox = h.body.x, oz = h.body.z;
    world.move(h.body, dx / distance * speed * dt, 0, dz / distance * speed * dt, h.body.id);
    h.speed = Math.hypot(h.body.x - ox, h.body.z - oz) / dt;
    h.wheelPhase += h.speed * dt / 0.6;
    h.heading = heading; h.x = h.body.x; h.z = h.body.z;
  }
}
