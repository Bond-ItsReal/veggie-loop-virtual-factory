// Pure self-driving traffic on the city road grid. No React, no three.js.
// Traffic never reads or writes the factory sim, so it cannot change deliveries.
import { AVENUES_Z, ROAD_WIDTH, STREETS_X } from "./city";

export const TRAFFIC_COUNT = 8;
export const CRUISE_SPEED = 11;
export const TURN_SPEED = 4;
const SLOW_DISTANCE = 14;
const ACCEL = 5;
const BRAKE = 12;
/** Trucks keep to the left half of the road. */
const LANE_OFFSET = ROAD_WIDTH / 4;
const KEEP_DISTANCE = 15;
const LANE_HALF = 3.5;
const FOLLOW = 5;
const TURN_RATE = 4;
/** Only one truck may be in an intersection at a time; the others wait at the stop line. */
const CLAIM_DISTANCE = 22;
const STOP_LINE = 12;
const CLEAR_DISTANCE = 12;
const NZ = AVENUES_Z.length;
const NODES = STREETS_X.length * NZ;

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

/** Intersections are numbered street by street. */
export const nodePos = (n: number) => ({ x: STREETS_X[Math.floor(n / NZ)] ?? 0, z: AVENUES_Z[n % NZ] ?? 0 });

function neighbours(n: number) {
  const xi = Math.floor(n / NZ);
  const zi = n % NZ;
  const out: number[] = [];
  if (xi > 0) out.push(n - NZ);
  if (xi < STREETS_X.length - 1) out.push(n + NZ);
  if (zi > 0) out.push(n - 1);
  if (zi < NZ - 1) out.push(n + 1);
  return out;
}
const isTurn = (a: number, b: number, c: number) => b - a !== c - b;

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
  const a = nodePos(tr.from);
  const b = nodePos(tr.to);
  const len = Math.abs(b.x - a.x) + Math.abs(b.z - a.z) || 1;
  return { a, len, ux: (b.x - a.x) / len, uz: (b.z - a.z) / len };
}

export function createTraffic(seed = 7, extras = 0): Traffic {
  const t: Traffic = { trucks: [], locks: new Array<number>(NODES).fill(-1), seed };
  for (let i = 0; i < TRAFFIC_COUNT + extras; i++) {
    const from = (i * 4) % NODES;
    const nb = neighbours(from);
    const to = nb[i % nb.length] ?? from;
    const tr: TrafficTruck = { kind: i < TRAFFIC_COUNT ? "truck" : i % 4 === 0 ? "bus" : "car", from, to, next: pickNext(t, from, to), d: 0, wheelPhase: 0, speed: CRUISE_SPEED, turned: false, x: 0, z: 0, heading: 0 };
    const p = piece(tr);
    tr.d = p.len / 2;
    tr.x = p.a.x + p.ux * tr.d + p.uz * LANE_OFFSET;
    tr.z = p.a.z + p.uz * tr.d - p.ux * LANE_OFFSET;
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
export function stepTraffic(t: Traffic, dt: number, player?: { x: number; z: number }) {
  t.trucks.forEach((tr, i) => {
    const p = piece(tr);
    const turning = (isTurn(tr.from, tr.to, tr.next) && p.len - tr.d < SLOW_DISTANCE) || (tr.turned && tr.d < SLOW_DISTANCE);
    let target: number = turning ? TURN_SPEED : CRUISE_SPEED;
    const left = p.len - tr.d;
    if (t.locks[tr.to] === -1 && left < CLAIM_DISTANCE) t.locks[tr.to] = i;
    if (t.locks[tr.to] !== i && left < STOP_LINE + 6) target = left > STOP_LINE ? Math.min(target, TURN_SPEED) : 0;
    if (t.locks[tr.from] === i && tr.d > CLEAR_DISTANCE) t.locks[tr.from] = -1;
    // Stay behind a truck driving the same way.
    t.trucks.forEach((o, j) => {
      if (j !== i && blocks(tr, o.x, o.z) && Math.cos(o.heading - tr.heading) > 0.5) target = 0;
    });
    if (player && blocks(tr, player.x, player.z)) target = 0;
    tr.speed = tr.speed < target ? Math.min(target, tr.speed + ACCEL * dt) : Math.max(target, tr.speed - BRAKE * dt);

    tr.d += tr.speed * dt;
    tr.wheelPhase += tr.speed * dt / 0.6;
    if (tr.d >= p.len) {
      tr.d -= p.len;
      tr.turned = isTurn(tr.from, tr.to, tr.next);
      const from = tr.to;
      tr.to = tr.next;
      tr.from = from;
      tr.next = pickNext(t, tr.from, tr.to);
    }
    const q = piece(tr);
    const k = 1 - Math.exp(-FOLLOW * dt);
    tr.x += (q.a.x + q.ux * tr.d + q.uz * LANE_OFFSET - tr.x) * k;
    tr.z += (q.a.z + q.uz * tr.d - q.ux * LANE_OFFSET - tr.z) * k;
    const diff = Math.atan2(q.uz, q.ux) - tr.heading;
    tr.heading += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-TURN_RATE * dt));
  });
}
