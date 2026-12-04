// Pure simulation of the AgroLoop line. No React, no three.js.
import { CITY, DELIVERY_POINTS } from "./city";
export type Stage = "filling" | "levelling" | "heating" | "transfer" | "grinding" | "sieving";
export const STAGES: Stage[] = ["filling", "levelling", "heating", "transfer", "grinding", "sieving"];
/** Real seconds each stage takes on screen. */
export const STAGE_SECONDS: Record<Stage, number> = {
  filling: 14,
  levelling: 4,
  heating: 10,
  transfer: 5,
  grinding: 20,
  sieving: 8,
};
/** The powdering chamber runs for 10 minutes of factory time. */
export const GRIND_MINUTES = 10;
export const SAFE_RPM = 3000;
export const MIN_SET_RPM = 600;
export const MAX_SET_RPM = 3600;
export const DEFAULT_RPM = 2400;
const RPM_SPINUP = 0.9;
const RPM_SPINDOWN = 0.8;
const RPM_BRAKE = 4;
export const WET_MOISTURE = 85;
export const DRY_MOISTURE = 8;
export const AMBIENT_TEMP = 30;
export const HEAT_TEMP = 180;
const OVERSIZE_SHARE = 0.15;
export const BAGS_PER_CYCLE = 5;
export const MAX_BAGS_AT_DOCK = 36;
export const FIRE_OUT_SECONDS = 6;

export const DOCK = { x: 104, z: 3 };
export { MARKET } from "./city";
export const LOAD_RADIUS = 7;
export const SELL_RADIUS = 9;
export const TRUCK_CAPACITY = 20;
export const BAG_PRICE = 250;
const TRUCK_ACCEL = 14;
const TRUCK_DRAG = 0.7;
const TRUCK_MAX = 22;
const TRUCK_TURN = 1.2;
const STOPPED_SPEED = 3;
export const THANKS_SECONDS = 7;

export interface Sim {
  estop: boolean;
  estopReason: "" | "manual" | "overspeed";
  stage: Stage;
  t: number;
  dryerFill: number;
  levelled: number;
  moisture: number;
  temp: number;
  grinderFill: number;
  carry: number;
  fineness: number;
  rpm: number;
  targetRpm: number;
  grindMinutesLeft: number;
  powderPile: number;
  bagsAtDock: number;
  cycles: number;
  beltPhase: number;
  pourPhase: number;
  sievePhase: number;
  fire: { active: boolean; x: number; z: number; intensity: number };
  firesPutOut: number;
  truck: {
    x: number;
    z: number;
    heading: number;
    speed: number;
    cargo: number;
    money: number;
    sales: number;
    thanks: number;
    /** Index of the suggested next delivery point. */
    target: number;
    /** Index of the delivery point that last said thank you. */
    thanksAt: number;
  };
}

export function createSim(): Sim {
  return {
    estop: false,
    estopReason: "",
    stage: "filling",
    t: 0,
    dryerFill: 0,
    levelled: 0,
    moisture: WET_MOISTURE,
    temp: AMBIENT_TEMP,
    grinderFill: 0,
    carry: 0,
    fineness: 0,
    rpm: 0,
    targetRpm: DEFAULT_RPM,
    grindMinutesLeft: GRIND_MINUTES,
    powderPile: 0,
    bagsAtDock: 6,
    cycles: 0,
    beltPhase: 0,
    pourPhase: 0,
    sievePhase: 0,
    fire: { active: false, x: 0, z: 0, intensity: 0 },
    firesPutOut: 0,
    truck: { x: 126, z: 0, heading: Math.PI, speed: 0, cargo: 0, money: 0, sales: 0, thanks: 0, target: 0, thanksAt: 0 },
  };
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** The line only moves when no emergency stop is set and nothing is burning. */
export const lineActive = (s: Sim) => !s.estop && !s.fire.active;

export function setTargetRpm(s: Sim, rpm: number) {
  s.targetRpm = clamp(rpm, MIN_SET_RPM, MAX_SET_RPM);
}
export function tripEstop(s: Sim, reason: "manual" | "overspeed") {
  s.estop = true;
  s.estopReason = reason;
}
export function resetEstop(s: Sim) {
  s.estop = false;
  s.estopReason = "";
  if (s.targetRpm > SAFE_RPM) s.targetRpm = DEFAULT_RPM;
}
export function startFire(s: Sim, x: number, z: number) {
  if (s.fire.active) return;
  s.fire = { active: true, x, z, intensity: 1 };
}

export function stepFactory(s: Sim, dt: number) {
  // Extinguishers switch on by themselves as soon as a fire is active.
  if (s.fire.active) {
    s.fire.intensity -= dt / FIRE_OUT_SECONDS;
    if (s.fire.intensity <= 0) {
      s.fire.intensity = 0;
      s.fire.active = false;
      s.firesPutOut += 1;
    }
  }
  const active = lineActive(s);
  const grinding = active && s.stage === "grinding";
  const k = grinding ? RPM_SPINUP : s.estop ? RPM_BRAKE : RPM_SPINDOWN;
  s.rpm += ((grinding ? s.targetRpm : 0) - s.rpm) * (1 - Math.exp(-k * dt));
  if (s.rpm < 1) s.rpm = 0;
  if (s.rpm > SAFE_RPM && !s.estop) {
    tripEstop(s, "overspeed");
    return;
  }
  if (!active) return;

  s.beltPhase += dt;
  s.t += dt;
  const p = Math.min(s.t / STAGE_SECONDS[s.stage], 1);
  switch (s.stage) {
    case "filling":
      s.pourPhase += dt;
      s.dryerFill = p;
      break;
    case "levelling":
      s.levelled = p;
      break;
    case "heating":
      s.temp = AMBIENT_TEMP + (HEAT_TEMP - AMBIENT_TEMP) * p;
      s.moisture = WET_MOISTURE - (WET_MOISTURE - DRY_MOISTURE) * p;
      break;
    case "transfer":
      s.dryerFill = 1 - p;
      s.grinderFill = s.carry + (1 - s.carry) * p;
      s.temp = HEAT_TEMP - (HEAT_TEMP - AMBIENT_TEMP) * p;
      break;
    case "grinding":
      s.grindMinutesLeft = GRIND_MINUTES * (1 - p);
      s.fineness = p;
      break;
    case "sieving":
      s.sievePhase += dt;
      s.grinderFill = 1 - (1 - OVERSIZE_SHARE) * p;
      s.powderPile = p;
      break;
  }
  if (p < 1) return;
  s.t = 0;
  if (s.stage === "sieving") {
    // Fine powder is bagged; the oversize share stays in the loop for the next grind.
    s.bagsAtDock = Math.min(MAX_BAGS_AT_DOCK, s.bagsAtDock + BAGS_PER_CYCLE);
    s.cycles += 1;
    s.carry = OVERSIZE_SHARE;
    s.fineness = 0;
    s.levelled = 0;
    s.moisture = WET_MOISTURE;
    s.powderPile = 0;
    s.grindMinutesLeft = GRIND_MINUTES;
    s.stage = "filling";
  } else {
    s.stage = STAGES[STAGES.indexOf(s.stage) + 1] ?? "filling";
  }
}

/** throttle and steer are -1..1; steer > 0 turns right. */
export function stepTruck(s: Sim, dt: number, throttle: number, steer: number, resolve?: (x: number, z: number, heading: number) => { x: number; z: number }) {
  const t = s.truck;
  t.speed += throttle * TRUCK_ACCEL * dt;
  t.speed *= Math.exp(-TRUCK_DRAG * dt);
  t.speed = clamp(t.speed, -TRUCK_MAX / 2, TRUCK_MAX);
  t.heading += steer * TRUCK_TURN * dt * clamp(t.speed / 8, -1, 1);
  const nx = t.x + Math.cos(t.heading) * t.speed * dt;
  const nz = t.z + Math.sin(t.heading) * t.speed * dt;
  const resolved = resolve?.(nx, nz, t.heading);
  t.x = clamp(resolved?.x ?? nx, -40, CITY.x1 + 30);
  t.z = clamp(resolved?.z ?? nz, CITY.z0 - 30, CITY.z1 + 30);
  // Hitting the factory wall or the edge of the map stops the truck.
  if (t.x !== nx || t.z !== nz) t.speed = 0;
  t.thanks = Math.max(0, t.thanks - dt);
  if (Math.abs(t.speed) > STOPPED_SPEED) return;
  if (s.bagsAtDock > 0 && t.cargo < TRUCK_CAPACITY && Math.hypot(t.x - DOCK.x, t.z - DOCK.z) < LOAD_RADIUS) {
    const n = Math.min(s.bagsAtDock, TRUCK_CAPACITY - t.cargo);
    s.bagsAtDock -= n;
    t.cargo += n;
  }
  // Any delivery point buys the whole load; the next one in the list becomes the suggested target.
  const at = t.cargo > 0 ? DELIVERY_POINTS.findIndex((p) => Math.hypot(t.x - p.x, t.z - p.z) < SELL_RADIUS) : -1;
  if (at >= 0) {
    t.money += t.cargo * BAG_PRICE;
    t.cargo = 0;
    t.sales += 1;
    t.thanks = THANKS_SECONDS;
    t.thanksAt = at;
    t.target = (at + 1) % DELIVERY_POINTS.length;
  }
}
