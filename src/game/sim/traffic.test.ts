import { describe, expect, it } from "vitest";
import { AVENUES_Z, ROAD_WIDTH, STREETS_X } from "./city";
import { TRAFFIC_COUNT, TURN_SPEED, createTraffic, stepTraffic } from "./traffic";

const DT = 0.05;
const near = (v: number, list: readonly number[]) => list.some((r) => Math.abs(v - r) <= ROAD_WIDTH / 2);

describe("traffic trucks", () => {
  it("has 8 trucks that keep moving and stay on the roads", () => {
    const t = createTraffic();
    expect(t.trucks).toHaveLength(8);
    const start = t.trucks.map((tr) => ({ x: tr.x, z: tr.z }));
    const moved = new Array<number>(TRAFFIC_COUNT).fill(0);
    for (let i = 0; i < 600 / DT; i++) {
      stepTraffic(t, DT);
      t.trucks.forEach((tr, k) => {
        expect(near(tr.x, STREETS_X) || near(tr.z, AVENUES_Z)).toBe(true);
        moved[k] = Math.max(moved[k] ?? 0, Math.hypot(tr.x - (start[k]?.x ?? 0), tr.z - (start[k]?.z ?? 0)));
      });
    }
    for (const m of moved) expect(m).toBeGreaterThan(60);
  });

  it("slows down to take a turn", () => {
    const t = createTraffic();
    let turns = 0;
    for (let i = 0; i < 300 / DT; i++) {
      const before = t.trucks.map((tr) => tr.to);
      stepTraffic(t, DT);
      t.trucks.forEach((tr, k) => {
        if (tr.to === before[k] || !tr.turned) return;
        turns++;
        expect(tr.speed).toBeLessThanOrEqual(TURN_SPEED + 0.01);
      });
    }
    expect(turns).toBeGreaterThan(10);
  });

  it("never drives into another truck", () => {
    const t = createTraffic();
    let closest = Infinity;
    for (let i = 0; i < 900 / DT; i++) {
      stepTraffic(t, DT);
      for (let a = 0; a < TRAFFIC_COUNT; a++)
        for (let b = a + 1; b < TRAFFIC_COUNT; b++) {
          const p = t.trucks[a]!;
          const q = t.trucks[b]!;
          closest = Math.min(closest, Math.hypot(p.x - q.x, p.z - q.z));
        }
    }
    expect(closest).toBeGreaterThan(4.5);
  });

  it("brakes behind the player's truck", () => {
    const t = createTraffic();
    const tr = t.trucks[0]!;
    const player = { x: tr.x + Math.cos(tr.heading) * 10, z: tr.z + Math.sin(tr.heading) * 10 };
    for (let i = 0; i < 40; i++) stepTraffic(t, DT, player);
    expect(tr.speed).toBe(0);
    expect(Math.hypot(tr.x - player.x, tr.z - player.z)).toBeGreaterThan(4);
  });
});
