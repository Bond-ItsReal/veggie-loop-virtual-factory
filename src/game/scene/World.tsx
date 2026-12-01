import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { DOCK, LOAD_RADIUS, MARKET, SELL_RADIUS } from "../sim/factory";
import { sim, ui } from "../state";
import { Particles } from "./Particles";
import {
  bubbleTexture, concreteTexture, grassTexture, muralTexture, rnd, roadTexture, signTexture, windowTexture,
} from "./textures";

const WALL_H = 6;
const WALLS: [number, number, number, number][] = [
  [37, 18, 110, 0.5],
  [37, -18, 110, 0.5],
  [-18, 0, 0.5, 36],
  [92, -12, 0.5, 12],
  [92, 8.25, 0.5, 4.5],
  [92, 15.75, 0.5, 4.5],
];
const BUILDING_COLORS = ["#f3c9a5", "#c9dff0", "#f2e2a0", "#d8c4e8", "#bfe3c8", "#f0b9b0", "#e9e4d8"];
const SHIRTS = ["#e03c31", "#2f7fd1", "#f2b705", "#3f8f3a", "#8e44ad", "#f08a24"];
const PEOPLE = 12;
const person = (i: number): [number, number] => [MARKET.x - 9 + (i % 6) * 3.6, i < 6 ? -8.5 : 7.3];

export function Sign({ title, sub, w = 8, ...props }: {
  title: string;
  sub: string;
  w?: number;
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  const tex = useMemo(() => signTexture(title, sub), [title, sub]);
  return (
    <mesh {...props}>
      <planeGeometry args={[w, w / 4]} />
      <meshBasicMaterial map={tex} side={THREE.DoubleSide} />
    </mesh>
  );
}

function Ring({ x, z, r, on }: { x: number; z: number; r: number; on: () => boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.visible = on();
    ref.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.04);
  });
  return (
    <mesh ref={ref} position={[x, 0.2, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[r - 0.7, r, 48]} />
      <meshBasicMaterial color="#ffd21f" transparent opacity={0.85} />
    </mesh>
  );
}

export function World() {
  const outdoor = useRef<THREE.Group>(null);
  const bubbles = useRef<THREE.Group>(null);
  const tex = useMemo(() => {
    const grass = grassTexture();
    grass.repeat.set(140, 140);
    const concrete = concreteTexture();
    concrete.repeat.set(28, 9);
    const road = roadTexture();
    road.repeat.set(18, 1);
    return { grass, concrete, road, windows: windowTexture(), bubble: bubbleTexture(), murals: [0, 1, 2, 3].map(muralTexture) };
  }, []);

  useFrame(({ clock }) => {
    if (outdoor.current) outdoor.current.visible = ui.get().mode !== "ar";
    const b = bubbles.current;
    if (b) {
      b.visible = sim.truck.thanks > 0;
      b.position.y = Math.sin(clock.elapsedTime * 4) * 0.15;
    }
  });

  const jump = (i: number, t: number) => (sim.truck.thanks > 0 ? Math.abs(Math.sin(t * 6 + i)) * 0.7 : 0);

  return (
    <group>
      {/* compound floor and walls */}
      <mesh position={[37, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[110, 36]} />
        <meshStandardMaterial map={tex.concrete} roughness={0.95} />
      </mesh>
      {WALLS.map(([x, z, lx, lz], i) => (
        <mesh key={i} position={[x, WALL_H / 2, z]}>
          <boxGeometry args={[lx, WALL_H, lz]} />
          <meshStandardMaterial color="#efe6cf" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[92, 4.3, 12]}>
        <boxGeometry args={[0.5, 3.4, 3]} />
        <meshStandardMaterial color="#efe6cf" roughness={0.9} />
      </mesh>
      <mesh position={[92, 7.2, 0]}>
        <boxGeometry args={[0.8, 1, 13]} />
        <meshStandardMaterial color="#f2b705" roughness={0.6} />
      </mesh>
      <Sign title="EXIT · TRUCK BAY" sub="AgroLoop powder dispatch" w={10} position={[92.5, 9, 0]} rotation={[0, Math.PI / 2, 0]} />

      {/* AgroLoop paintings on the outside of the walls */}
      {tex.murals.map((m, i) => (
        <group key={i}>
          <mesh position={[-4 + i * 27.5, 3.1, 18.3]}>
            <planeGeometry args={[22, 5.5]} />
            <meshBasicMaterial map={m} />
          </mesh>
          <mesh position={[78.5 - i * 27.5, 3.1, -18.3]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[22, 5.5]} />
            <meshBasicMaterial map={m} />
          </mesh>
        </group>
      ))}
      {tex.murals[0] && (
        <mesh position={[-18.3, 3.1, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[22, 5.5]} />
          <meshBasicMaterial map={tex.murals[0]} />
        </mesh>
      )}

      <group ref={outdoor}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[100, 0, 0]}>
          <planeGeometry args={[1200, 1200]} />
          <meshStandardMaterial map={tex.grass} roughness={1} envMapIntensity={0.25} color="#cfd8c4" />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[200, 0.08, 0]}>
          <planeGeometry args={[216, 12]} />
          <meshStandardMaterial map={tex.road} roughness={0.9} />
        </mesh>

        {/* city */}
        <Particles
          count={44}
          colors={BUILDING_COLORS}
          update={(i, o) => {
            const h = 8 + rnd(i, 2) * 22;
            const d = 8 + rnd(i, 3) * 6;
            o.position.set(152 + Math.floor(i / 2) * 6.6, h / 2, (i % 2 ? 1 : -1) * (14 + d / 2));
            o.scale.set(5.6, h, d);
          }}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial map={tex.windows} roughness={0.8} />
        </Particles>

        {/* market stall */}
        <group position={[MARKET.x, 0, 10]}>
          <mesh position={[0, 0.7, 0]}>
            <boxGeometry args={[9, 1.4, 2.4]} />
            <meshStandardMaterial color="#b9773b" roughness={0.8} />
          </mesh>
          <mesh position={[0, 3.3, 0]} rotation={[0.25, 0, 0]}>
            <boxGeometry args={[10, 0.2, 3.6]} />
            <meshStandardMaterial color="#e03c31" roughness={0.7} />
          </mesh>
          {[-4.4, 4.4].map((x) => (
            <mesh key={x} position={[x, 1.7, 1]}>
              <boxGeometry args={[0.2, 3.4, 0.2]} />
              <meshStandardMaterial color="#6b4423" />
            </mesh>
          ))}
          <Sign title="CITY VEG MARKET" sub="We buy AgroLoop powder" w={9} position={[0, 5, 0]} rotation={[0, Math.PI, 0]} />
        </group>

        {/* people */}
        <Particles
          count={PEOPLE}
          colors={SHIRTS}
          update={(i, o, t) => {
            const [x, z] = person(i);
            o.position.set(x, 0.85 + jump(i, t), z);
          }}
        >
          <capsuleGeometry args={[0.36, 0.95, 4, 10]} />
          <meshStandardMaterial roughness={0.8} />
        </Particles>
        <Particles
          count={PEOPLE}
          update={(i, o, t) => {
            const [x, z] = person(i);
            o.position.set(x, 1.95 + jump(i, t), z);
          }}
        >
          <sphereGeometry args={[0.3, 12, 10]} />
          <meshStandardMaterial color="#c68a5e" roughness={0.8} />
        </Particles>
        <group ref={bubbles} visible={false}>
          {[0, 3, 5, 7, 10].map((i) => {
            const [x, z] = person(i);
            return (
              <sprite key={i} position={[x, 4, z]} scale={[3.4, 1.7, 1]}>
                <spriteMaterial map={tex.bubble} />
              </sprite>
            );
          })}
        </group>

        <Ring x={DOCK.x} z={DOCK.z} r={LOAD_RADIUS} on={() => ui.get().mode === "truck" && sim.truck.cargo === 0 && sim.bagsAtDock > 0} />
        <Ring x={MARKET.x} z={MARKET.z} r={SELL_RADIUS} on={() => ui.get().mode === "truck" && sim.truck.cargo > 0} />
      </group>
    </group>
  );
}
