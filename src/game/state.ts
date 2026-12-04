import { useSyncExternalStore } from "react";
import { createSim } from "./sim/factory";
import { createTraffic } from "./sim/traffic";

export type Mode = "fly" | "walk" | "truck" | "ar";
type UI = { mode: Mode; vr: boolean };

/** Live simulation state, written only by the stepper. */
export const sim = createSim();

/** Self-driving traffic trucks, written only by the stepper. */
export const traffic = createTraffic();

/** Raw player input, written by the HUD and DOM listeners, read by the stepper. */
export const input = {
  mx: 0,
  my: 0,
  up: 0,
  lookDx: 0,
  lookDy: 0,
  keys: new Set<string>(),
  gyro: { on: false, alpha: 0, beta: 0, gamma: 0 },
};

let state: UI = { mode: "fly", vr: false };
const subs = new Set<() => void>();
export const ui = {
  get: () => state,
  set: (p: Partial<UI>) => {
    state = { ...state, ...p };
    subs.forEach((f) => f());
  },
  subscribe: (f: () => void) => {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
};
export const useUI = () => useSyncExternalStore(ui.subscribe, ui.get, ui.get);

export const FIRE_SPOTS: [number, number][] = [
  [8, 11],
  [40, -12],
  [72, 12],
  [30, 12],
];
