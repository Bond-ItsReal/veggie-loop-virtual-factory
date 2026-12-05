import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { AVENUES_Z, CITY, DELIVERY_POINTS, ROAD_STRIPS, ROAD_WIDTH, STREETS_X, VEG_SHOP, SIDEWALK_WIDTH, STRAIGHT_ROADS, INTERSECTIONS, LAYER_Y, ROAD_MARKS, type DeliveryPoint, type Mark } from "../sim/city";
import { DOCK, LOAD_RADIUS, SELL_RADIUS } from "../sim/factory";
import { sim, ui } from "../state";
import { Particles } from "./Particles";
import { Traffic } from "./Traffic";
import { Ring, Sign } from "./World";
import { bubbleTexture, rnd, windowTexture } from "./textures";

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
    const w = 10 + rnd(n, 3) * 3.5, d = 10 + rnd(n, 4) * 3.5;
    if (Math.abs(x - VEG_SHOP.x) < 20 && Math.abs(z - (VEG_SHOP.z + 16)) < 20) return;
    if (DELIVERY_POINTS.some((p) => Math.abs(x - p.x) < 16 + w / 2 && Math.abs(z - stallZ(p)) < 5 + d / 2)) return;
    if (INTERSECTIONS.some(p => Math.abs(x - p.x) < HALF + 4 + w / 2 && Math.abs(z - p.z) < HALF + 4 + d / 2)) return;
    buildings.push({ x, z, w, d, h: 8 + rnd(n, 2) * 22 });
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
  const clear = ([x, z]: [number, number]) => !INTERSECTIONS.some(p => Math.abs(x - p.x) < HALF + 7 && Math.abs(z - p.z) < HALF + 7)
    && !DELIVERY_POINTS.some(p => Math.abs(x - p.x) < 13 && Math.abs(z - stallZ(p)) < 7)
    && !(Math.abs(x - VEG_SHOP.x) < 20 && Math.abs(z - VEG_SHOP.z - 16) < 20);
  return { buildings, trees: trees.filter(clear), lamps: lamps.filter(clear) };
}

const FLAT = -Math.PI / 2;
const placeMark = (list: Mark[]) => (i: number, o: THREE.Object3D) => {
  const m = list[i]; if (!m) return;
  o.position.set(m.x, LAYER_Y.marking, m.z); o.rotation.x = FLAT; o.scale.set(m.w, m.d, 1);
};
const placeWhite = placeMark(ROAD_MARKS.white), placeYellow = placeMark(ROAD_MARKS.yellow);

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
  // Flat asphalt everywhere; painted lines are separate decals drawn after the road.
  const mats = useMemo(() => {
    const paint = (color: string) => new THREE.MeshBasicMaterial({ color, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    return { road: new THREE.MeshLambertMaterial({ color: "#4a4d52" }), white: paint("#f1efe6"), yellow: paint("#f2c230"), pavement: new THREE.MeshLambertMaterial({ color: "#b9c0c4" }) };
  }, []);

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
      <Particles static count={ROAD_STRIPS.length} update={(i, o) => {
        const r = ROAD_STRIPS[i]; if (!r) return;
        const horizontal = r.z1 === r.z2;
        o.position.set((r.x1 + r.x2) / 2, LAYER_Y.road, (r.z1 + r.z2) / 2); o.rotation.x = FLAT;
        o.scale.set(horizontal ? r.x2 - r.x1 : ROAD_WIDTH, horizontal ? ROAD_WIDTH : r.z2 - r.z1, 1);
      }}><planeGeometry args={[1, 1]} /><primitive object={mats.road} attach="material" /></Particles>
      <Particles static count={INTERSECTIONS.length} update={(i, o) => {
        const p = INTERSECTIONS[i]; if (!p) return;
        o.position.set(p.x, LAYER_Y.junction, p.z); o.rotation.x = FLAT;
      }}><planeGeometry args={[ROAD_WIDTH, ROAD_WIDTH]} /><primitive object={mats.road} attach="material" /></Particles>
      <Particles static renderOrder={1} count={ROAD_MARKS.white.length} update={placeWhite}>
        <planeGeometry args={[1, 1]} /><primitive object={mats.white} attach="material" />
      </Particles>
      <Particles static renderOrder={1} count={ROAD_MARKS.yellow.length} update={placeYellow}>
        <planeGeometry args={[1, 1]} /><primitive object={mats.yellow} attach="material" />
      </Particles>
      {/* Raised pavement slabs on straight sections only; they end exactly where the corner pieces begin. */}
      <group userData={{ walkable: true }}>
        <Particles static count={STRAIGHT_ROADS.length * 2} update={(i, o) => {
          const r = STRAIGHT_ROADS[Math.floor(i / 2)]; if (!r) return;
          const side = i % 2 ? 1 : -1, horizontal = r.z1 === r.z2;
          o.position.set((r.x1 + r.x2) / 2 + (horizontal ? 0 : side * (HALF + SIDEWALK_WIDTH / 2)), LAYER_Y.pavement / 2,
            (r.z1 + r.z2) / 2 + (horizontal ? side * (HALF + SIDEWALK_WIDTH / 2) : 0));
          const length = Math.hypot(r.x2 - r.x1, r.z2 - r.z1);
          o.scale.set(horizontal ? length : SIDEWALK_WIDTH, LAYER_Y.pavement, horizontal ? SIDEWALK_WIDTH : length);
        }}><boxGeometry args={[1, 1, 1]} /><primitive object={mats.pavement} attach="material" /></Particles>
        <Particles static count={INTERSECTIONS.length * 4} update={(i, o) => {
          const p = INTERSECTIONS[Math.floor(i / 4)]; if (!p) return;
          const k = i % 4, sx = k < 2 ? 1 : -1, sz = k % 2 ? -1 : 1;
          o.position.set(p.x + sx * (HALF + SIDEWALK_WIDTH), LAYER_Y.pavement / 2, p.z + sz * (HALF + SIDEWALK_WIDTH));
          o.rotation.y = sx === 1 ? (sz === 1 ? Math.PI : -Math.PI / 2) : sz === 1 ? Math.PI / 2 : 0;
        }}><cylinderGeometry args={[SIDEWALK_WIDTH, SIDEWALK_WIDTH, LAYER_Y.pavement, 6, 1, false, 0, Math.PI / 2]} /><primitive object={mats.pavement} attach="material" /></Particles>
      </group>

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
        <mesh position={[0, 3.4, -4.6]} rotation={[0.14, 0, 0]}><boxGeometry args={[13, 0.18, 4]} /><meshStandardMaterial color="#389350" roughness={1} /></mesh>
        <Particles static count={6} update={(i, o) => o.position.set(-4 + (i % 3) * 4, 0.45, i < 3 ? -4 : -5.5)}>
          <boxGeometry args={[2.5, 0.9, 1.2]} /><meshStandardMaterial color="#b9773b" roughness={1} />
        </Particles>
        <Particles static count={36} colors={LEAVES} update={(i, o) => o.position.set(-4.7 + (i % 3) * 0.7 + Math.floor(i / 6) % 3 * 4, 1, -4 + Math.floor(i / 3) % 2 * 0.4 - Math.floor(i / 18) * 1.5)}>
          <dodecahedronGeometry args={[0.32, 0]} /><meshStandardMaterial roughness={1} />
        </Particles>
        <group position={[-9, 0, 0]} userData={{ decoration: true }}>
          <mesh position={[0, 20, 0]}><cylinderGeometry args={[0.65, 0.65, 36, 8, 1, true]} /><meshBasicMaterial color="#389350" transparent opacity={0.4} depthWrite={false} side={THREE.DoubleSide} /></mesh>
          <mesh position={[0, 39, 0]}><octahedronGeometry args={[2]} /><meshBasicMaterial color="#389350" /></mesh>
        </group>
        <Particles count={30} colors={LEAVES} update={(i, o) => {
          o.position.set(-4 + (i % 6) * 1.6, 0.3 + Math.floor(i / 6) * 0.15, -5 - Math.floor(i / 6) * 0.35);
        }}><dodecahedronGeometry args={[0.5, 0]} /><meshStandardMaterial roughness={1} /></Particles>
      </group>
      <Traffic />
      <Ring x={DOCK.x} z={DOCK.z} r={LOAD_RADIUS} on={() => ui.get().mode === "truck" && sim.truck.cargo === 0 && sim.bagsAtDock > 0} />
    </group>
  );
}
