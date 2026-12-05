import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { ui } from "../state";
import { RIVER, LAYER_Y } from "../sim/city";
import { City } from "./City";
import { concreteTexture, grassTexture, muralTexture, signTexture } from "./textures";

const WALL_H = 6;
const WALLS: [number, number, number, number][] = [
  [37, 18, 110, 0.5],
  [37, -18, 110, 0.5],
  [-18, -6, 0.5, 24],
  [-18, 16, 0.5, 4],
  [92, -12, 0.5, 12],
  [92, 8.25, 0.5, 4.5],
  [92, 15.75, 0.5, 4.5],
];

export function Sign({ title, sub, w = 8, n, ...props }: {
  title: string;
  sub: string;
  w?: number;
  /** Process step number: makes a green numbered label. */
  n?: number;
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  const tex = useMemo(() => signTexture(title, sub, n), [title, sub, n]);
  return (
    <mesh {...props}>
      <planeGeometry args={[w, w / 4]} />
      <meshBasicMaterial map={tex} side={THREE.DoubleSide} />
    </mesh>
  );
}

export function Ring({ x, z, r, on }: { x: number; z: number; r: number; on: () => boolean }) {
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
  const tex = useMemo(() => {
    const grass = grassTexture();
    grass.repeat.set(140, 140);
    const concrete = concreteTexture();
    concrete.repeat.set(28, 9);
    return { grass, concrete, murals: [0, 1, 2, 3].map(muralTexture) };
  }, []);

  useFrame(() => {
    if (outdoor.current) outdoor.current.visible = ui.get().mode !== "ar";
  });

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
      {/* entrance door in the west wall */}
      <mesh position={[-18, 7.2, 10]}>
        <boxGeometry args={[0.8, 1, 9]} />
        <meshStandardMaterial color="#f2b705" roughness={0.6} />
      </mesh>
      <Sign title="ENTRANCE" sub="AgroLoop vegetable waste intake" w={8} position={[-18.5, 9, 10]} rotation={[0, -Math.PI / 2, 0]} />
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
        <mesh position={[-18.3, 3.1, -6.5]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[22, 5.5]} />
          <meshBasicMaterial map={tex.murals[0]} />
        </mesh>
      )}

      <group ref={outdoor}>
        {/* Leave the river footprint open instead of drawing grass over its water. */}
        {[
          {x:(-500+RIVER.x-RIVER.width/2)/2,z:0,w:RIVER.x-RIVER.width/2+500,d:1200},
          {x:(RIVER.x+RIVER.width/2+1300)/2,z:0,w:1300-RIVER.x-RIVER.width/2,d:1200},
          {x:RIVER.x,z:-465,w:RIVER.width,d:270}, {x:RIVER.x,z:465,w:RIVER.width,d:270},
        ].map((p,i)=><mesh key={i} rotation={[-Math.PI/2,0,0]} position={[p.x,LAYER_Y.ground,p.z]}>
          <planeGeometry args={[p.w,p.d]} /><meshStandardMaterial map={tex.grass} roughness={1} envMapIntensity={0.25} color="#cfd8c4" />
        </mesh>)}
        <City />
      </group>
    </group>
  );
}
