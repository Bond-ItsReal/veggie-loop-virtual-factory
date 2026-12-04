import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type * as THREE from "three";
import { traffic } from "../state";
import { TruckModel } from "./Truck";

const WHEEL_R = 0.6;
const COLORS = ["#d9412b", "#2f7fd1", "#f2b705", "#8e44ad", "#f08a24", "#1f9aa5", "#7a8791", "#c2577a"];

/** The self-driving traffic trucks: drawn only, never driven by the player. */
export function Traffic() {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const wheels = useMemo(() => traffic.trucks.map(() => ({ current: [] as (THREE.Group | null)[] })), []);
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    traffic.trucks.forEach((t, i) => {
      const g = groups.current[i];
      if (!g) return;
      g.position.set(t.x, 0.1, t.z);
      g.rotation.y = Math.PI / 2 - t.heading;
      for (const w of wheels[i]?.current ?? []) if (w) w.rotation.x += (t.speed / WHEEL_R) * dt;
    });
  });
  return (
    <group>
      {wheels.map((w, i) => (
        <group key={i} ref={(g) => { groups.current[i] = g; }}>
          <TruckModel lite color={COLORS[i % COLORS.length] ?? "#7a8791"} wheels={w} />
        </group>
      ))}
    </group>
  );
}
