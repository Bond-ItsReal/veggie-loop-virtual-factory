import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { AVENUES_Z, CITY, DELIVERY_POINTS, ROADS, ROAD_WIDTH, STREETS_X, VEG_SHOP, SIDEWALK_WIDTH, type DeliveryPoint, type Road } from "../sim/city";
import { DOCK, LOAD_RADIUS, SELL_RADIUS } from "../sim/factory";
import { sim, ui } from "../state";
import { Particles } from "./Particles";
import { Traffic } from "./Traffic";
import { Ring, Sign } from "./World";
import { bubbleTexture, rnd, roadTexture, windowTexture } from "./textures";

const BUILDING_COLORS = ["#f3c9a5", "#c9dff0", "#f2e2a0", "#d8c4e8", "#bfe3c8", "#f0b9b0", "#e9e4d8"];
const SHIRTS = ["#e03c31", "#2f7fd1", "#f2b705", "#3f8f3a", "#8e44ad", "#f08a24"];
const LEAVES = ["#3f8f3a", "#4c9a2a", "#2f7a35"];
const PER_SHOP = 8;
const STALL_OFFSET = 14;
const HALF = ROAD_WIDTH / 2;
const stallZ = (p: DeliveryPoint) => p.z + p.side * STALL_OFFSET;

type Box = { x: number; z: number; w: number; d: number; h: number };

/** Buildings, trees and street lights, placed once around the road grid. */
function layout() {
  const buildings: Box[] = [];
  const trees: [number, number][] = [];
  const lamps: [number, number][] = [];
  let n = 0;
  const add = (x: number, z: number) => {
    n++;
    if (Math.abs(x - VEG_SHOP.x) < 18 && Math.abs(z - (VEG_SHOP.z + 16)) < 18) return;
    if (DELIVERY_POINTS.some((p) => Math.abs(x - p.x) < 16 && Math.abs(z - stallZ(p)) < 14)) return;
    buildings.push({ x, z, w: 10 + rnd(n, 3) * 3.5, d: 10 + rnd(n, 4) * 3.5, h: 8 + rnd(n, 2) * 22 });
  };
  for (let c = 0; c < STREETS_X.length - 1; c++)
    for (let r = 0; r < AVENUES_Z.length - 1; r++) {
      const cx = ((STREETS_X[c] ?? 0) + (STREETS_X[c + 1] ?? 0)) / 2;
      const cz = ((AVENUES_Z[r] ?? 0) + (AVENUES_Z[r + 1] ?? 0)) / 2;
      for (const sx of [-8, 8]) {
        for (const sz of [-17, 0, 17]) add(cx + sx, cz + sz);
        for (const s of [-1, 1]) {
          trees.push([cx + sx * 1.35, cz + s * 23]);
          lamps.push([cx + sx * 1.5, cz + s * 23]);
        }
      }
    }
  for (let x = CITY.x0 + 8; x < CITY.x1; x += 14) {
    add(x, CITY.z0 - 22);
    add(x, CITY.z1 + 22);
  }
  for (let z = CITY.z0 + 8; z < CITY.z1; z += 14) add(CITY.x1 + 22, z);
  for (let x = 114; x < 160; x += 12) trees.push([x, -11], [x, 11]);
  return { buildings, trees, lamps };
}

/** What is drawn: avenues in full, streets only between avenues so nothing overlaps. */
const STRIPS: Road[] = [
  ...ROADS.filter((r) => r.z1 === r.z2),
  ...STREETS_X.flatMap((x) =>
    AVENUES_Z.slice(0, -1).map((z, i) => ({ x1: x, z1: z + HALF, x2: x, z2: (AVENUES_Z[i + 1] ?? z) - HALF })),
  ),
];

function RoadStrip({ r, material }: { r: Road; material: THREE.Material }) {
  const len = Math.hypot(r.x2 - r.x1, r.z2 - r.z1);
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(len, ROAD_WIDTH);
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * len) / ROAD_WIDTH);
    return g;
  }, [len]);
  return (
    <group position={[(r.x1 + r.x2) / 2, 0.08, (r.z1 + r.z2) / 2]} rotation={[0, -Math.atan2(r.z2 - r.z1, r.x2 - r.x1), 0]}>
      <mesh geometry={geo} material={material} rotation={[-Math.PI / 2, 0, 0]} />
      {[-1, 1].map((s) => <mesh key={s} userData={{ walkable: true }} position={[0, 0.07, s * (ROAD_WIDTH + SIDEWALK_WIDTH) / 2]}>
        <boxGeometry args={[len, 0.14, SIDEWALK_WIDTH]} />
        <meshStandardMaterial color="#b9c0c4" roughness={1} />
      </mesh>)}
    </group>
  );
}

const spot = (i: number) => {
  const pi = Math.floor(i / PER_SHOP);
  const p = DELIVERY_POINTS[pi];
  const k = i % PER_SHOP;
  return p ? { pi, x: p.x - 9 + (k % 4) * 6, z: p.z + (k < 4 ? -8.5 : 7.3) * p.side } : { pi, x: 0, z: 0 };
};
const hop = (i: number, pi: number, t: number) =>
  sim.truck.thanks > 0 && sim.truck.thanksAt === pi ? Math.abs(Math.sin(t * 6 + i)) * 0.7 : 0;
const selling = () => ui.get().mode === "truck" && sim.truck.cargo > 0;

export function City() {
  const bubbles = useRef<THREE.Group>(null);
  const beacons = useRef<(THREE.Group | null)[]>([]);
  const { buildings, trees, lamps } = useMemo(layout, []);
  const tex = useMemo(() => ({ windows: windowTexture(), bubble: bubbleTexture() }), []);
  const roadMat = useMemo(() => new THREE.MeshStandardMaterial({ map: roadTexture(), roughness: 0.9 }), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const b = bubbles.current;
    const p = DELIVERY_POINTS[sim.truck.thanksAt];
    if (b && p) {
      b.visible = sim.truck.thanks > 0;
      b.position.set(p.x, Math.sin(t * 4) * 0.15, p.z);
      b.scale.z = p.side;
    }
    beacons.current.forEach((g, i) => {
      if (!g) return;
      const k = i === sim.truck.target ? 1.7 + Math.sin(t * 5) * 0.4 : 1;
      g.scale.set(k, 1, k);
    });
  });

  return (
    <group>
      {STRIPS.map((r, i) => (
        <RoadStrip key={i} r={r} material={roadMat} />
      ))}

      <Particles
        static maxDistance={420} count={buildings.length}
        colors={BUILDING_COLORS}
        update={(i, o) => {
          const b = buildings[i];
          if (!b) return;
          o.position.set(b.x, b.h / 2, b.z);
          o.scale.set(b.w, b.h, b.d);
        }}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={tex.windows} roughness={0.8} />
      </Particles>

      {/* trees */}
      <Particles static maxDistance={420} count={trees.length} update={(i, o) => o.position.set(trees[i]?.[0] ?? 0, 1.2, trees[i]?.[1] ?? 0)}>
        <cylinderGeometry args={[0.3, 0.4, 2.4, 6]} />
        <meshStandardMaterial color="#6b4423" roughness={0.9} />
      </Particles>
      <Particles
        static maxDistance={420} count={trees.length}
        colors={LEAVES}
        update={(i, o) => {
          o.position.set(trees[i]?.[0] ?? 0, 4.4, trees[i]?.[1] ?? 0);
          o.scale.setScalar(0.8 + rnd(i, 9) * 0.5);
        }}
      >
        <coneGeometry args={[2, 4.6, 7]} />
        <meshStandardMaterial roughness={0.9} />
      </Particles>

      {/* street lights */}
      <Particles static maxDistance={420} count={lamps.length} update={(i, o) => o.position.set(lamps[i]?.[0] ?? 0, 3, lamps[i]?.[1] ?? 0)}>
        <cylinderGeometry args={[0.12, 0.16, 6, 6]} />
        <meshStandardMaterial color="#39424b" roughness={0.6} />
      </Particles>
      <Particles static maxDistance={420} count={lamps.length} update={(i, o) => o.position.set(lamps[i]?.[0] ?? 0, 6.1, lamps[i]?.[1] ?? 0)}>
        <boxGeometry args={[0.6, 0.25, 1.8]} />
        <meshBasicMaterial color="#fff2b0" />
      </Particles>

      {/* delivery points: a stall, a glowing beacon and a stop ring each */}
      {DELIVERY_POINTS.map((p, i) => (
        <group key={p.name}>
          <group position={[p.x, 0, stallZ(p)]} rotation={[0, p.side === 1 ? 0 : Math.PI, 0]}>
            <mesh position={[0, 0.7, 0]}>
              <boxGeometry args={[9, 1.4, 2.4]} />
              <meshStandardMaterial color="#b9773b" roughness={0.8} />
            </mesh>
            <mesh position={[0, 3.3, 0]} rotation={[0.25, 0, 0]}>
              <boxGeometry args={[10, 0.2, 3.6]} />
              <meshStandardMaterial color={p.color} roughness={0.7} />
            </mesh>
            {[-4.4, 4.4].map((x) => (
              <mesh key={x} position={[x, 1.7, 1]}>
                <boxGeometry args={[0.2, 3.4, 0.2]} />
                <meshStandardMaterial color="#6b4423" />
              </mesh>
            ))}
            <Sign title={p.name.toUpperCase()} sub="We buy AgroLoop powder" w={9} position={[0, 5, 0]} rotation={[0, Math.PI, 0]} />
            <group ref={(g) => { beacons.current[i] = g; }} position={[0, 0, 3]}>
              <mesh position={[0, 26, 0]}>
                <cylinderGeometry args={[0.9, 0.9, 40, 10, 1, true]} />
                <meshBasicMaterial color={p.color} transparent opacity={0.45} depthWrite={false} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, 47, 0]}>
                <octahedronGeometry args={[2.2]} />
                <meshBasicMaterial color={p.color} />
              </mesh>
            </group>
          </group>
          <Ring x={p.x} z={p.z} r={SELL_RADIUS} on={selling} />
        </group>
      ))}

      {/* people at every delivery point */}
      <Particles
        count={DELIVERY_POINTS.length * PER_SHOP}
        colors={SHIRTS}
        update={(i, o, t) => {
          const s = spot(i);
          o.position.set(s.x, 0.85 + hop(i, s.pi, t), s.z);
        }}
      >
        <capsuleGeometry args={[0.36, 0.95, 4, 10]} />
        <meshStandardMaterial roughness={0.8} />
      </Particles>
      <Particles
        count={DELIVERY_POINTS.length * PER_SHOP}
        update={(i, o, t) => {
          const s = spot(i);
          o.position.set(s.x, 1.95 + hop(i, s.pi, t), s.z);
        }}
      >
        <sphereGeometry args={[0.3, 12, 10]} />
        <meshStandardMaterial color="#c68a5e" roughness={0.8} />
      </Particles>
      <group ref={bubbles} visible={false}>
        {([[-6, -8.5], [0, 7.3], [6, -8.5]] as const).map(([x, z]) => (
          <sprite key={x} position={[x, 4.2, z]} scale={[3.4, 1.7, 1]}>
            <spriteMaterial map={tex.bubble} />
          </sprite>
        ))}
      </group>

      <group position={[VEG_SHOP.x, 0, VEG_SHOP.z + 16]}>
        <mesh position={[0, 2.5, 0]}><boxGeometry args={[12, 5, 6]} /><meshStandardMaterial color="#d3e6c0" /></mesh>
        <mesh position={[0, 5.2, 0]}><boxGeometry args={[14, 0.35, 8]} /><meshStandardMaterial color="#389350" /></mesh>
        <Sign title="VEGETABLE SHOP" sub="waste collection" w={11} position={[0, 4, -3.1]} rotation={[0, Math.PI, 0]} />
        <Particles count={30} colors={LEAVES} update={(i, o) => {
          o.position.set(-4 + (i % 6) * 1.6, 0.3 + Math.floor(i / 6) * 0.15, -5 - Math.floor(i / 6) * 0.35);
        }}><dodecahedronGeometry args={[0.5, 0]} /><meshStandardMaterial roughness={1} /></Particles>
      </group>
      <Traffic />
      <Ring x={DOCK.x} z={DOCK.z} r={LOAD_RADIUS} on={() => ui.get().mode === "truck" && sim.truck.cargo === 0 && sim.bagsAtDock > 0} />
    </group>
  );
}
