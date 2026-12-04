import { describe, expect, it } from "vitest";
import { DELIVERY_POINTS } from "./city";
import {
  BAG_PRICE, DOCK, GRIND_MINUTES, MARKET, SAFE_RPM, STAGE_SECONDS, createSim, resetEstop,
  setTargetRpm, startFire, stepFactory, stepTruck, tripEstop,
} from "./factory";

const run = (s: ReturnType<typeof createSim>, seconds: number) => {
  for (let i = 0; i < seconds * 20; i++) stepFactory(s, 0.05);
};
const untilGrinding = (s: ReturnType<typeof createSim>) => {
  for (let i = 0; i < 4000 && s.stage !== "grinding"; i++) stepFactory(s, 0.05);
};

describe("AgroLoop factory rules", () => {
  it("runs the powdering chamber for 10 factory minutes", () => {
    const s = createSim();
    untilGrinding(s);
    expect(s.grindMinutesLeft).toBe(GRIND_MINUTES);
    run(s, STAGE_SECONDS.grinding / 2);
    expect(s.grindMinutesLeft).toBeCloseTo(5, 0);
    run(s, STAGE_SECONDS.grinding / 2 + 0.2);
    expect(s.stage).toBe("sieving");
  });

  it("emergency stop freezes the line until it is reset", () => {
    const s = createSim();
    run(s, 2);
    tripEstop(s, "manual");
    const fill = s.dryerFill;
    run(s, 5);
    expect(s.dryerFill).toBe(fill);
    resetEstop(s);
    run(s, 1);
    expect(s.dryerFill).toBeGreaterThan(fill);
  });

  it("trips the emergency stop when the motor passes the safe speed", () => {
    const s = createSim();
    setTargetRpm(s, 3600);
    untilGrinding(s);
    run(s, 10);
    expect(s.estop).toBe(true);
    expect(s.estopReason).toBe("overspeed");
    run(s, 5);
    expect(s.rpm).toBeLessThan(SAFE_RPM / 10);
  });

  it("puts a fire out automatically and pauses the line meanwhile", () => {
    const s = createSim();
    startFire(s, 10, 10);
    const fill = s.dryerFill;
    run(s, 3);
    expect(s.fire.active).toBe(true);
    expect(s.dryerFill).toBe(fill);
    run(s, 4);
    expect(s.fire.active).toBe(false);
    expect(s.firesPutOut).toBe(1);
  });

  it("truck collects bags at the dock, sells them in the city and gets thanked", () => {
    const s = createSim();
    const bags = s.bagsAtDock;
    Object.assign(s.truck, { x: DOCK.x, z: DOCK.z, speed: 0 });
    stepTruck(s, 0.05, 0, 0);
    expect(s.truck.cargo).toBe(bags);
    expect(s.bagsAtDock).toBe(0);
    Object.assign(s.truck, { x: MARKET.x, z: MARKET.z });
    stepTruck(s, 0.05, 0, 0);
    expect(s.truck.cargo).toBe(0);
    expect(s.truck.money).toBe(bags * BAG_PRICE);
    expect(s.truck.thanks).toBeGreaterThan(0);
  });

  it("preserves the original five delivery points and suggests the next one", () => {
    expect(DELIVERY_POINTS.slice(0, 5).map((p) => p.name)).toEqual(["City Veg Market", "Farm Market", "Fertilizer Shop", "Garden Nursery", "Organic Store"]);
    const s = createSim();
    const p = DELIVERY_POINTS[3];
    if (!p) throw new Error("missing nursery");
    Object.assign(s.truck, { x: p.x, z: p.z, speed: 0, cargo: 4 });
    stepTruck(s, 0.05, 0, 0);
    expect(s.truck.cargo).toBe(0);
    expect(s.truck.money).toBe(4 * BAG_PRICE);
    expect(s.truck.thanks).toBeGreaterThan(0);
    expect(s.truck.thanksAt).toBe(3);
    expect(s.truck.target).toBe(4);
  });
});
