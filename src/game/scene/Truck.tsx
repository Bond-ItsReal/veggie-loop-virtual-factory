import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { TRUCK_CAPACITY } from "../sim/factory";
import { sim } from "../state";
import { Particles } from "./Particles";
import { logoTexture } from "./textures";

const WHEEL_R = 0.6;
/** Six wheels: one front axle, two rear axles. Local +z is forward. */
const WHEELS: [number, number][] = [[1.15, 2.8], [-1.15, 2.8], [1.15, -1.5], [-1.15, -1.5], [1.15, -3], [-1.15, -3]];

/** The inside of the cargo box, and the powder bags sized to fill it from the back door forwards. */
const CARGO = { w: 2.4, h: 3, floor: 1.23, back: -3.95 };
const ACROSS = 2;
const LAYERS = 5;
const GAP = 0.05;
const BAG = { w: CARGO.w / ACROSS - 0.1, h: CARGO.h / LAYERS - 0.1, l: 0.85 };
const PER_ROW = ACROSS * LAYERS;

/** One logo picture and one wheel shape shared by every truck. */
let shared: { logo: THREE.Texture; wheel: THREE.CylinderGeometry; tyre: THREE.MeshStandardMaterial } | undefined;
const getShared = () =>
  (shared ??= {
    logo: logoTexture(),
    wheel: new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.5, 12),
    tyre: new THREE.MeshStandardMaterial({ color: "#1d2023", roughness: 0.9 }),
  });

/**
 * Delivery truck built from simple shapes; `wheels` collects the wheel groups so the owner can spin them.
 * `lite` leaves out small details, for the traffic trucks.
 * `open` leaves the back of the cargo box open so the load inside shows.
 */
export function TruckModel({ color = "#2e9e4f", wheels, lite = false, open = false }: { color?: string; wheels: RefObject<(THREE.Group | null)[]>; lite?: boolean; open?: boolean }) {
  const { logo, wheel, tyre } = useMemo(getShared, []);
  return (
    <group>
      <mesh position={[0, 0.95, 0]}>
        <boxGeometry args={[2.3, 0.4, 8]} />
        <meshStandardMaterial color="#39424b" roughness={0.6} />
      </mesh>
      {/* cab */}
      <mesh position={[0, 2.25, 2.85]}>
        <boxGeometry args={[2.5, 2.3, 2.1]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
      <mesh position={[0, 2.75, 3.91]}>
        <boxGeometry args={[2.2, 0.95, 0.06]} />
        <meshStandardMaterial color="#9fd3ee" roughness={0.1} metalness={0.4} />
      </mesh>
      {!lite && [-1.26, 1.26].map((x) => (
        <mesh key={x} position={[x, 2.75, 3.05]}>
          <boxGeometry args={[0.06, 0.85, 1.2]} />
          <meshStandardMaterial color="#9fd3ee" roughness={0.1} metalness={0.4} />
        </mesh>
      ))}
      {[-0.85, 0.85].map((x) => (
        <mesh key={x} position={[x, 1.45, 3.92]}>
          <boxGeometry args={[0.5, 0.3, 0.08]} />
          <meshBasicMaterial color="#fff6c8" />
        </mesh>
      ))}
      {!lite && (
        <mesh position={[0, 0.95, 4]}>
          <boxGeometry args={[2.5, 0.35, 0.25]} />
          <meshStandardMaterial color="#1d2023" roughness={0.6} />
        </mesh>
      )}
      {/* cargo box with the AgroLoop logo on both sides */}
      {open ? (
        ([[0, 4.31, -1.3, 2.6, 0.08, 5.4], [0, 1.19, -1.3, 2.6, 0.08, 5.4], [-1.26, 2.75, -1.3, 0.08, 3.2, 5.4], [1.26, 2.75, -1.3, 0.08, 3.2, 5.4], [0, 2.75, 1.36, 2.6, 3.2, 0.08]] as const).map(
          ([x, y, z, w, h, d], i) => (
            <mesh key={i} position={[x, y, z]}>
              <boxGeometry args={[w, h, d]} />
              <meshStandardMaterial color="#f6f1e3" roughness={0.7} />
            </mesh>
          ),
        )
      ) : (
        <mesh position={[0, 2.75, -1.3]}>
          <boxGeometry args={[2.6, 3.2, 5.4]} />
          <meshStandardMaterial color="#f6f1e3" roughness={0.7} />
        </mesh>
      )}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.31, 2.75, -1.3]} rotation={[0, (s * Math.PI) / 2, 0]}>
          <planeGeometry args={[5.2, 2.6]} />
          <meshBasicMaterial map={logo} />
        </mesh>
      ))}
      {WHEELS.map(([x, z], i) => (
        <group key={i} position={[x, WHEEL_R, z]} ref={(g) => { wheels.current[i] = g; }}>
          <mesh rotation={[0, 0, Math.PI / 2]} geometry={wheel} material={tyre} />
          <mesh visible={!lite}>
            <boxGeometry args={[0.54, 0.26, 0.9]} />
            <meshStandardMaterial color="#c9ced3" roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** The one truck the player drives. */
export function Truck() {
  const group = useRef<THREE.Group>(null);
  const wheels = useRef<(THREE.Group | null)[]>([]);
  useFrame((_, delta) => {
    const t = sim.truck;
    if (group.current) {
      group.current.position.set(t.x, 0.1, t.z);
      group.current.rotation.y = Math.PI / 2 - t.heading;
    }
    const spin = (t.speed / WHEEL_R) * Math.min(delta, 0.05);
    for (const w of wheels.current) if (w) w.rotation.x += spin;
  });
  return (
    <group ref={group}>
      <TruckModel wheels={wheels} open />
      {/* powder bags stacked inside the cargo box, one per bag on board */}
      <Particles
        count={TRUCK_CAPACITY}
        update={(i, o) => {
          const row = Math.floor(i / PER_ROW);
          const layer = Math.floor(i / ACROSS) % LAYERS;
          o.position.set(
            ((i % ACROSS) - (ACROSS - 1) / 2) * (CARGO.w / ACROSS),
            CARGO.floor + GAP + BAG.h / 2 + layer * (BAG.h + GAP),
            CARGO.back + GAP + BAG.l / 2 + row * (BAG.l + GAP),
          );
          if (i >= sim.truck.cargo) o.scale.setScalar(0);
        }}
      >
        <boxGeometry args={[BAG.w, BAG.h, BAG.l]} />
        <meshStandardMaterial color="#efe3b8" roughness={0.9} />
      </Particles>
    </group>
  );
}
