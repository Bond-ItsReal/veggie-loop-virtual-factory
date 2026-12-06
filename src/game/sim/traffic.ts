// Pure self-driving traffic on the city road grid. No React, no three.js.
// Traffic never reads or writes the factory sim, so it cannot change deliveries.
import { ROAD_NODES, ROAD_EDGES, onRoad } from "./city";

export const TRAFFIC_COUNT = 8;
export const CRUISE_SPEED = 11;
export const TURN_SPEED = 4;
const SLOW_DISTANCE = 14;
const ACCEL = 5;
const BRAKE = 12;
/** Trucks keep to the left half of the road. */

const KEEP_DISTANCE = 15;
const LANE_HALF = 3.5;
const FOLLOW = 5;
const TURN_RATE = 4;
/** Only one truck may be in an intersection at a time; the others wait at the stop line. */
const CLAIM_DISTANCE = 22;
const STOP_LINE = 12;
const CLEAR_DISTANCE = 12;
const NODES = ROAD_NODES.length;

export interface TrafficTruck {
  kind: "truck" | "car" | "bus";
  from: number;
  to: number;
  next: number;
  /** Metres driven along the current road piece. */
  d: number;
  wheelPhase: number;
  speed: number;
  /** True when this road piece was entered by turning. */
  turned: boolean;
  x: number;
  z: number;
  heading: number;
}
export interface Traffic {
  trucks: TrafficTruck[];
  /** Which truck holds each intersection, or -1 when it is free. */
  locks: number[];
  seed: number;
}

/** Precomputed graph edges: diagonals and roundabout chords use real Euclidean lengths. */
export const nodePos = (n: number) => ROAD_NODES[n] ?? { x: 0, z: 0, neighbours: [], roundabout: false };
const neighbours = (n: number) => nodePos(n).neighbours;
const isTurn = (a: number, b: number, c: number) => {
  const p=nodePos(a), q=nodePos(b), r=nodePos(c);
  return nodePos(b).roundabout || Math.abs(Math.atan2(Math.sin(Math.atan2(r.z-q.z,r.x-q.x)-Math.atan2(q.z-p.z,q.x-p.x)),Math.cos(Math.atan2(r.z-q.z,r.x-q.x)-Math.atan2(q.z-p.z,q.x-p.x))))>0.12;
};
const pieces = new Map<string, { a:{x:number;z:number};len:number;ux:number;uz:number;lane:number }>();
for (const e of ROAD_EDGES) for (const [from,to] of [[e.a,e.b],[e.b,e.a]]) {
  if(from===undefined||to===undefined)continue;
  const a=nodePos(from), b=nodePos(to);
  pieces.set(`${from},${to}`, {a, len:e.length, ux:(b.x-a.x)/e.length, uz:(b.z-a.z)/e.length, lane:Math.min(4,e.width/4)});
}
function random(t: Traffic) {
  t.seed = (Math.imul(t.seed, 1664525) + 1013904223) >>> 0;
  return t.seed / 4294967296;
}
/** Any road out of `to` except straight back where the truck came from. */
function pickNext(t: Traffic, from: number, to: number) {
  const options = neighbours(to).filter((n) => n !== from);
  return options[Math.floor(random(t) * options.length)] ?? from;
}

function piece(tr: TrafficTruck) {
  return pieces.get(`${tr.from},${tr.to}`) ?? {a:nodePos(tr.from),len:1,ux:1,uz:0,lane:3};
}

export function createTraffic(seed = 7, extras = 0): Traffic {
  const t: Traffic = { trucks: [], locks: new Array<number>(NODES).fill(-1), seed };
  for (let i = 0; i < TRAFFIC_COUNT + extras; i++) {
    const edge = ROAD_EDGES.filter(e => !e.roundabout && e.length > 60 && nodePos(e.a).x > 185)[i * 3 % ROAD_EDGES.filter(e => !e.roundabout && e.length > 60 && nodePos(e.a).x > 185).length];
    const from = edge?.a ?? 0;
    const nb = neighbours(from);
    const to = edge?.b ?? nb[i % nb.length] ?? from;
    const tr: TrafficTruck = { kind: i < TRAFFIC_COUNT ? "truck" : i % 4 === 0 ? "bus" : "car", from, to, next: pickNext(t, from, to), d: 0, wheelPhase: 0, speed: CRUISE_SPEED, turned: false, x: 0, z: 0, heading: 0 };
    const p = piece(tr);
    tr.d = p.len / 2;
    tr.x = p.a.x + p.ux * tr.d + p.uz * p.lane;
    tr.z = p.a.z + p.uz * tr.d - p.ux * p.lane;
    tr.heading = Math.atan2(p.uz, p.ux);
    t.trucks.push(tr);
  }
  return t;
}

/** Is the point (x, z) close in front of the truck, in its lane? */
function blocks(tr: TrafficTruck, x: number, z: number) {
  const hx = Math.cos(tr.heading);
  const hz = Math.sin(tr.heading);
  const ahead = (x - tr.x) * hx + (z - tr.z) * hz;
  const side = Math.abs((x - tr.x) * hz - (z - tr.z) * hx);
  return ahead > 0 && ahead < KEEP_DISTANCE && side < LANE_HALF;
}

/** `player` is only looked at, so traffic brakes behind the player's truck. */
export function stepTraffic(t: Traffic, dt: number, player?: { x: number; z: number }, activeCount = t.trucks.length) {
  t.trucks.forEach((tr, i) => {
    if(i>=activeCount)return;
    const old = { from:tr.from,to:tr.to,next:tr.next,d:tr.d,turned:tr.turned,wheelPhase:tr.wheelPhase };
    const p = piece(tr);
    const turning = (isTurn(tr.from, tr.to, tr.next) && p.len - tr.d < SLOW_DISTANCE) || (tr.turned && tr.d < SLOW_DISTANCE);
    let target: number = turning ? TURN_SPEED : CRUISE_SPEED;
    const left = p.len - tr.d;
    const controlled = nodePos(tr.to).neighbours.length > 2 && !nodePos(tr.to).roundabout;
    if (controlled && t.locks[tr.to] === -1 && left < CLAIM_DISTANCE) t.locks[tr.to] = i;
    if (controlled && t.locks[tr.to] !== i && left < STOP_LINE + 6) target = left > STOP_LINE ? Math.min(target, TURN_SPEED) : 0;
    if (t.locks[tr.from] === i && tr.d > Math.min(CLEAR_DISTANCE, p.len * 0.4)) t.locks[tr.from] = -1;
    // Stay behind a truck driving the same way.
    t.trucks.forEach((o, j) => {
      if (j < activeCount && j !== i && blocks(tr, o.x, o.z) && Math.cos(o.heading - tr.heading) > 0.5) target = 0;
    });
    if (player && blocks(tr, player.x, player.z)) target = 0;
    tr.speed = tr.speed < target ? Math.min(target, tr.speed + ACCEL * dt) : Math.max(target, tr.speed - BRAKE * dt);

    tr.d += tr.speed * dt;
    tr.wheelPhase += tr.speed * dt / 0.6;
    if (tr.d >= p.len) {
      if (t.locks[tr.from] === i) t.locks[tr.from] = -1;
      tr.d -= p.len;
      tr.turned = isTurn(tr.from, tr.to, tr.next);
      const from = tr.to;
      tr.to = tr.next;
      tr.from = from;
      tr.next = pickNext(t, tr.from, tr.to);
    }
    const q = piece(tr);
    const k = 1 - Math.exp(-FOLLOW * dt);
    const desiredX=q.a.x+q.ux*tr.d+q.uz*q.lane,desiredZ=q.a.z+q.uz*tr.d-q.ux*q.lane;
    let nx=tr.x+(desiredX-tr.x)*k,nz=tr.z+(desiredZ-tr.z)*k;
    if(!onRoad(nx,nz)){nx=desiredX;nz=desiredZ;}
    // A final nearby position check also covers crossing lanes and opposing roundabout traffic.
    const blocked=t.trucks.some((o,j)=>j<activeCount&&j!==i&&Math.hypot(nx-o.x,nz-o.z)<6)||(player&&Math.hypot(nx-player.x,nz-player.z)<6);
    if(blocked){Object.assign(tr,old);tr.speed=0;return;}
    tr.x=nx;tr.z=nz;
    const diff = Math.atan2(q.uz, q.ux) - tr.heading;
    tr.heading += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-TURN_RATE * dt));
  });
}
