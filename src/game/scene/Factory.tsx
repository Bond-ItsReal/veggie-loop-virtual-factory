import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { AMBIENT_TEMP, HEAT_TEMP, SAFE_RPM, WET_MOISTURE, DRY_MOISTURE, lineActive, resetEstop, tripEstop } from "../sim/factory";
import { sim } from "../state";
import { Particles } from "./Particles";
import { Sign } from "./World";
import { beltTexture, canvasTex, gridTexture, rnd } from "./textures";

const VEG = ["#4c9a2a", "#7cb342", "#e67e22", "#c0392b", "#8e44ad", "#d4ac0d"] as const;
const PLASTIC = ["#3aa0ff", "#ffffff", "#ff5fa2", "#9be7ff"] as const;
const lerp = THREE.MathUtils.lerp;
const DRY_X = 51;
const GRIND_X = 63;
const SIEVE_X = 75;
const FILL_H = 14;
/** The drying chamber is a glass cylinder standing on a green steel deck. */
const DRY_R = 5;
const DECK_Y = 4;
const DECK = 6;
const DRY_BASE = DECK_Y + 0.3;
const TRAYS = [6.5, 9, 11.5, 14, 16.5];
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;
/** Optical sensors over the belt, then the robot arm that lifts plastics into their bin. */
const SENSORS = [11.5, 15, 18.5];
const ARM_X = 22.5;
const ARM_Z = 2.9;
const ARM_REACH = 2.4;
const PICK_M = 1.6;
const PLASTICS = 6;
const BINS: [string, string][] = [["ORGANIC", "#3f8f3a"], ["PLASTIC", "#2f7fd1"], ["METAL", "#f08a24"]];
/** Automatic extinguisher towers on every side of the compound. */
const EXTINGUISHERS: [number, number][] = [
  [-16, 16], [10, 16], [37, 16], [64, 16], [90, 16],
  [-16, -16], [10, -16], [37, -16], [64, -16], [90, -16],
  [-16, 0], [90, -8],
];

// One continuous mat: flat through the washer and separator, then straight up the hill.
const BELT_SPEED = 1.2;
const LIFT = 0.42;
const FLAT_START = -11;
const HILL_A: [number, number] = [25.2, 1.4];
const HILL_B: [number, number] = [47.6, 22.3];
const FLAT_LEN = HILL_A[0] - FLAT_START;
const HILL_LEN = Math.hypot(HILL_B[0] - HILL_A[0], HILL_B[1] - HILL_A[1]);
const HILL_ANGLE = Math.atan2(HILL_B[1] - HILL_A[1], HILL_B[0] - HILL_A[0]);
const DROP_LEN = 3;
const PATH_LEN = FLAT_LEN + HILL_LEN + DROP_LEN;
const HOPPER_X = 49.8;
const PLASTIC_LOOP = 44;
// Return belt: from the oversize collector at the sieve's low end up to the inlet on the powdering chamber.
const RET_A: [number, number] = [81.9, 2.4];
const RET_B: [number, number] = [68.4, 20.9];
const RET_INLET_X = 66.9;
// Keep the return lane beside the drum, not through its rotating screen.
const RET_Z = 4.8;

/** Places an item `d` metres along the mat: flat run, hill climb, then the tip into the top hopper. */
function placeOnMat(d: number, z: number, o: THREE.Object3D) {
  if (d < FLAT_LEN) o.position.set(FLAT_START + d, HILL_A[1] + LIFT, z);
  else if (d < FLAT_LEN + HILL_LEN) {
    const f = (d - FLAT_LEN) / HILL_LEN;
    // ease the corner so items roll onto the slope instead of jumping
    const k = Math.min(1, (d - FLAT_LEN) / 1.2);
    o.position.set(lerp(HILL_A[0], HILL_B[0], f) - Math.sin(HILL_ANGLE) * LIFT * k, lerp(HILL_A[1], HILL_B[1], f) + lerp(LIFT, Math.cos(HILL_ANGLE) * LIFT, k), z);
  } else {
    const f = (d - FLAT_LEN - HILL_LEN) / DROP_LEN;
    o.position.set(HILL_B[0] + f * (HOPPER_X - HILL_B[0]), HILL_B[1] + LIFT + f * 0.8 - f * f * 2.4, z * (1 - f * 0.6));
    o.scale.multiplyScalar(1 - f * 0.5);
  }
}

const Steel = () => <meshStandardMaterial color="#8d99a6" metalness={0.7} roughness={0.35} />;
const Yellow = () => <meshStandardMaterial color="#f2b705" metalness={0.3} roughness={0.55} />;
const Green = () => <meshStandardMaterial color="#1f8a45" metalness={0.3} roughness={0.55} />;
const Dark = () => <meshStandardMaterial color="#39424b" metalness={0.5} roughness={0.6} />;

function Shell({ x, l, h, w }: { x: number; l: number; h: number; w: number }) {
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;
  return (
    <group position={[x, 0, 0]}>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[l, h, w]} />
        <meshStandardMaterial color="#cfeaf5" transparent opacity={0.14} depthWrite={false} roughness={0.05} metalness={0.2} side={THREE.DoubleSide} />
      </mesh>
      {corners.map(([sx, sz], i) => (
        <mesh key={i} position={[(sx * l) / 2, h / 2, (sz * w) / 2]}>
          <boxGeometry args={[0.35, h, 0.35]} />
          <Yellow />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[0, h, (s * w) / 2]}>
            <boxGeometry args={[l, 0.35, 0.35]} />
            <Yellow />
          </mesh>
          <mesh position={[(s * l) / 2, h, 0]}>
            <boxGeometry args={[0.35, 0.35, w]} />
            <Yellow />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.2, 0]}>
        <boxGeometry args={[l, 0.3, w]} />
        <Dark />
      </mesh>
    </group>
  );
}

function Belt({ a, b, z = 0, width = 3, phase }: { a: [number, number]; b: [number, number]; z?: number; width?: number; phase: () => number }) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const tex = useMemo(() => {
    const t = beltTexture();
    t.repeat.set(L / 2, 1);
    return t;
  }, [L]);
  useFrame(() => {
    const p = phase() * 0.6;
    tex.offset.x = -(p - Math.floor(p));
  });
  return (
    <group position={[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z]} rotation={[0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])]}>
      <mesh>
        <boxGeometry args={[L, 0.3, width]} />
        <meshStandardMaterial map={tex} roughness={0.9} />
      </mesh>
      {[-L / 2, L / 2].map((x) => (
        <mesh key={x} position={[x, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.24, 0.24, width + 0.3, 14]} />
          <Dark />
        </mesh>
      ))}
    </group>
  );
}

function WashAndSort() {
  const lights = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const arm = useRef<THREE.Group>(null);
  /** Metres past the robot arm for plastic piece i (negative: still riding towards it). */
  const pastArm = (i: number) => {
    const d = (i * PLASTIC_LOOP) / PLASTICS + sim.beltPhase * BELT_SPEED;
    return (d % PLASTIC_LOOP) - (ARM_X - FLAT_START);
  };
  useFrame(({ clock }, delta) => {
    let swing = 0;
    const seen = SENSORS.map(() => false);
    for (let i = 0; i < PLASTICS; i++) {
      const e = pastArm(i);
      if (e >= 0 && e < PICK_M) swing = (e / PICK_M) * Math.PI;
      SENSORS.forEach((x, k) => {
        if (Math.abs(ARM_X + e - x) < 1.2) seen[k] = true;
      });
    }
    SENSORS.forEach((_, k) => {
      const blink = Math.sin(clock.elapsedTime * 7 + k * 2.1) > 0;
      lights.current[k]?.color.set(seen[k] ? "#ff2a2a" : blink ? "#b98cff" : "#4b3a78");
    });
    if (arm.current) arm.current.rotation.y = swing > 0 ? swing : arm.current.rotation.y * Math.exp(-5 * Math.min(delta, 0.05));
  });
  return (
    <group>
      {/* intake hopper */}
      <mesh position={[-11, 3.6, 0]} rotation={[Math.PI, Math.PI / 4, 0]}>
        <cylinderGeometry args={[1.1, 3.6, 3, 4, 1, true]} />
        <meshStandardMaterial color="#8d99a6" metalness={0.7} roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[-11, 8.4, 0]}>
        <cylinderGeometry args={[1, 1, 2.4, 14, 1, true]} />
        <meshStandardMaterial color="#8d99a6" metalness={0.7} roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[-13.2, 9.3, 0]}>
        <boxGeometry args={[4.6, 0.4, 0.4]} />
        <Dark />
      </mesh>
      <mesh position={[-15.3, 4.75, 0]}>
        <boxGeometry args={[0.4, 9.5, 0.4]} />
        <Dark />
      </mesh>
      {/* raw waste drops from the feed pipe through the hopper onto the mat */}
      <Particles
        count={16}
        colors={VEG}
        update={(i, o) => {
          const s = i / 16 + sim.beltPhase * 0.7;
          const f = s - Math.floor(s);
          const spread = 1 - f * 0.6;
          o.position.set(-11 + (rnd(i, 2) - 0.5) * 1.4 * spread, lerp(8.2, HILL_A[1] + LIFT, f * f), (rnd(i, 4) - 0.5) * 1.4 * spread);
          o.rotation.set(rnd(i, 5) * 6 + f * 5, rnd(i, 6) * 6, 0);
          o.scale.setScalar(lineActive(sim) ? 0.7 + rnd(i, 7) * 0.7 : 0);
        }}
      >
        <dodecahedronGeometry args={[0.3]} />
        <meshStandardMaterial roughness={0.8} />
      </Particles>
      <Belt a={[-12.5, 1.4]} b={[HILL_A[0] + 0.1, 1.4]} phase={() => sim.beltPhase} />
      {[-10, 0, 10, 20].map((x) => (
        <mesh key={x} position={[x, 0.7, 0]}>
          <boxGeometry args={[0.5, 1.2, 3.2]} />
          <Dark />
        </mesh>
      ))}

      {/* 1 · washing unit: 15 x 5 x 7.5 m */}
      <Shell x={0} l={15} h={5} w={7.5} />
      <mesh position={[0, 4.4, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.22, 0.22, 14, 10]} />
        <meshStandardMaterial color="#2f7fd1" metalness={0.5} roughness={0.4} />
      </mesh>
      {Array.from({ length: 8 }, (_, k) => (
        <mesh key={k} position={[-6.1 + k * 1.75, 4, 0]}>
          <coneGeometry args={[0.35, 0.6, 10]} />
          <Steel />
        </mesh>
      ))}
      <Particles
        count={160}
        update={(i, o, t) => {
          const f = rnd(i, 1) + t * 1.4;
          o.position.set(-6.8 + rnd(i, 2) * 13.6, 3.8 - (f - Math.floor(f)) * 2.3, (rnd(i, 3) - 0.5) * 3.2);
          o.scale.set(1, 3, 1).multiplyScalar(lineActive(sim) ? 1 : 0);
        }}
      >
        <sphereGeometry args={[0.06, 5, 4]} />
        <meshBasicMaterial color="#9fdcff" transparent opacity={0.8} />
      </Particles>
      <Sign n={1} title="VEGETABLE WASTE HOPPER & WASHING" sub="15 m × 5 m × 7.5 m · high-pressure sprayers" position={[0, 6.2, 3.8]} />

      {/* 2 · plastic detection: 3 optical sensors, a robot arm and 3 sorted bins */}
      {SENSORS.map((x, k) => (
        <group key={k} position={[x, 0, 0]}>
          {[-2, 2].map((z) => (
            <mesh key={z} position={[0, 2, z]}>
              <boxGeometry args={[0.25, 4, 0.25]} />
              <Dark />
            </mesh>
          ))}
          <mesh position={[0, 3.9, 0]}>
            <boxGeometry args={[1.6, 1.4, 4.2]} />
            <meshStandardMaterial color="#e8edf0" roughness={0.5} />
          </mesh>
          <mesh position={[0, 3.9, 2.12]}>
            <boxGeometry args={[1.1, 0.5, 0.05]} />
            <meshBasicMaterial color="#16212b" />
          </mesh>
          <mesh position={[0, 4.8, 1.4]}>
            <sphereGeometry args={[0.24, 10, 8]} />
            <meshBasicMaterial ref={(m) => { lights.current[k] = m; }} color="#b98cff" />
          </mesh>
          <mesh position={[0, 2.5, 0]}>
            <boxGeometry args={[0.05, 1.4, 3]} />
            <meshBasicMaterial color="#9a6cff" transparent opacity={0.25} depthWrite={false} />
          </mesh>
        </group>
      ))}
      <mesh position={[ARM_X, 0.85, ARM_Z]}>
        <cylinderGeometry args={[0.55, 0.7, 1.7, 12]} />
        <Yellow />
      </mesh>
      <group ref={arm} position={[ARM_X, 1.7, ARM_Z]}>
        <mesh position={[0, 0.8, 0]}>
          <boxGeometry args={[0.45, 1.6, 0.45]} />
          <Yellow />
        </mesh>
        <mesh position={[0, 1.6, -ARM_REACH / 2]}>
          <boxGeometry args={[0.35, 0.35, ARM_REACH + 0.4]} />
          <Yellow />
        </mesh>
        <mesh position={[0, 1.05, -ARM_REACH]}>
          <boxGeometry args={[0.2, 1, 0.2]} />
          <Dark />
        </mesh>
        <mesh position={[0, 0.5, -ARM_REACH]}>
          <boxGeometry args={[0.7, 0.14, 0.35]} />
          <Dark />
        </mesh>
      </group>
      {BINS.map(([name, color], k) => (
        <group key={name} position={[ARM_X + (k - 1) * 2.6, 0, ARM_Z + ARM_REACH]}>
          <mesh position={[0, 0.8, 0]}>
            <boxGeometry args={[2.2, 1.6, 2]} />
            <meshStandardMaterial color={color} roughness={0.6} />
          </mesh>
          <Sign title={name} sub="sorted bin" w={2.2} position={[0, 0.85, 1.02]} />
        </group>
      ))}
      <Sign n={2} title="PLASTIC DETECTION & ROBOTIC SEPARATION" sub="3 optical sensors · robot arm · sorted bins" position={[15, 6.2, 2.3]} />
      <Sign n={3} title="INCLINED CONVEYOR" sub="lifts sorted waste up to the drying chamber" position={[35, 15.5, 1.9]} />

      {/* vegetable waste rides the mat, climbs the hill and tips into the top hopper */}
      <Particles
        count={84}
        colors={VEG}
        update={(i, o) => {
          const d = ((i / 84) * PATH_LEN + sim.beltPhase * BELT_SPEED) % PATH_LEN;
          o.rotation.set(rnd(i, 5) * 6, rnd(i, 6) * 6, 0);
          o.scale.setScalar(0.7 + rnd(i, 7) * 0.7);
          placeOnMat(d, (rnd(i, 4) - 0.5) * 2.2, o);
        }}
      >
        <dodecahedronGeometry args={[0.3]} />
        <meshStandardMaterial roughness={0.8} />
      </Particles>
      {/* plastics ride to the robot arm, which swings them into the plastic bin */}
      <Particles
        count={PLASTICS}
        colors={PLASTIC}
        update={(i, o) => {
          const e = pastArm(i);
          if (e < 0) o.position.set(ARM_X + e, HILL_A[1] + LIFT - 0.1, ARM_Z - ARM_REACH);
          else if (e < PICK_M) {
            const a = (e / PICK_M) * Math.PI;
            o.position.set(ARM_X - Math.sin(a) * ARM_REACH, 2.1, ARM_Z - Math.cos(a) * ARM_REACH);
          } else if (e < PICK_M + 0.8) o.position.set(ARM_X, 2.1 - (e - PICK_M) * 1.2, ARM_Z + ARM_REACH);
          else o.scale.setScalar(0);
        }}
      >
        <boxGeometry args={[0.45, 0.12, 0.35]} />
        <meshStandardMaterial roughness={0.4} />
      </Particles>

      {/* the hill: escalator mat up to the hopper on top of the drying chamber */}
      <Belt a={HILL_A} b={HILL_B} phase={() => sim.beltPhase} />
      {[-1.6, 1.6].map((z) => (
        <mesh key={z} position={[(HILL_A[0] + HILL_B[0]) / 2, (HILL_A[1] + HILL_B[1]) / 2 + 0.25, z]} rotation={[0, 0, HILL_ANGLE]}>
          <boxGeometry args={[HILL_LEN, 0.7, 0.12]} />
          <Yellow />
        </mesh>
      ))}
      {[0.3, 0.6, 0.9].map((f) => {
        const top = lerp(HILL_A[1], HILL_B[1], f) - 0.2;
        return (
          <mesh key={f} position={[lerp(HILL_A[0], HILL_B[0], f), top / 2, 0]}>
            <boxGeometry args={[0.4, top, 3.4]} />
            <Dark />
          </mesh>
        );
      })}
      <mesh position={[HOPPER_X, 21.3, 0]} rotation={[Math.PI, Math.PI / 4, 0]}>
        <cylinderGeometry args={[0.8, 2.5, 2.4, 4, 1, true]} />
        <meshStandardMaterial color="#8d99a6" metalness={0.7} roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      {/* the hopper pours from above whenever the line is running */}
      <Particles
        count={30}
        colors={VEG}
        update={(i, o) => {
          const s = i / 30 + sim.beltPhase * 0.5;
          const f = s - Math.floor(s);
          const top = DRY_BASE + sim.dryerFill * FILL_H;
          o.position.set(HOPPER_X + (rnd(i, 2) - 0.5) * 5 * f, lerp(20.1, top, f * f), (rnd(i, 4) - 0.5) * 6 * f);
          o.scale.setScalar(lineActive(sim) ? 0.7 + rnd(i, 7) * 0.7 : 0);
        }}
      >
        <dodecahedronGeometry args={[0.3]} />
        <meshStandardMaterial roughness={0.8} />
      </Particles>
    </group>
  );
}

const WET = new THREE.Color("#5d7a2c");
const DRIED = new THREE.Color("#8a6a3a");
const POWDER = new THREE.Color("#ead9a4");

function Dryer() {
  const fill = useRef<THREE.Mesh>(null);
  const fillMat = useRef<THREE.MeshStandardMaterial>(null);
  const lumps = useRef<THREE.Group>(null);
  const rake = useRef<THREE.Mesh>(null);
  const trayMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#b5531a", emissive: "#ff6a12", emissiveIntensity: 0.8 }), []);
  useFrame(() => {
    const hgt = Math.max(0.01, sim.dryerFill * FILL_H);
    const top = DRY_BASE + hgt;
    if (fill.current) {
      fill.current.scale.y = hgt;
      fill.current.position.y = DRY_BASE + hgt / 2;
    }
    const dry = (WET_MOISTURE - sim.moisture) / (WET_MOISTURE - DRY_MOISTURE);
    fillMat.current?.color.copy(WET).lerp(DRIED, dry);
    if (lumps.current) {
      lumps.current.position.y = top;
      lumps.current.scale.y = Math.max(0.001, (1 - sim.levelled) * Math.min(1, sim.dryerFill * 3));
      lumps.current.visible = sim.stage === "filling" || sim.stage === "levelling";
    }
    if (rake.current) {
      const on = sim.stage === "levelling";
      rake.current.position.y = on ? top + 0.5 : 19.2;
      if (on) rake.current.rotation.y = sim.t * 2.2;
    }
    // the trays always glow a little, and brightly while heating
    trayMat.emissiveIntensity = 0.8 + ((sim.temp - AMBIENT_TEMP) / (HEAT_TEMP - AMBIENT_TEMP)) * 3;
  });
  return (
    <group position={[DRY_X, 0, 0]}>
      {/* green steel platform with yellow safety railings */}
      <mesh position={[0, DECK_Y - 0.15, 0]}>
        <boxGeometry args={[DECK * 2, 0.3, DECK * 2]} />
        <Green />
      </mesh>
      {CORNERS.map(([sx, sz], i) => (
        <group key={i}>
          <mesh position={[sx * (DECK - 0.3), (DECK_Y - 0.3) / 2, sz * (DECK - 0.3)]}>
            <boxGeometry args={[0.5, DECK_Y - 0.3, 0.5]} />
            <Green />
          </mesh>
          <mesh position={[sx * DECK, DECK_Y + 0.55, sz * DECK]}>
            <boxGeometry args={[0.14, 1.1, 0.14]} />
            <Yellow />
          </mesh>
        </group>
      ))}
      {[-1, 1].map((s) =>
        [1.1, 0.55].map((y) => (
          <group key={`${s}-${y}`}>
            <mesh position={[0, DECK_Y + y, s * DECK]}>
              <boxGeometry args={[DECK * 2, 0.1, 0.1]} />
              <Yellow />
            </mesh>
            <mesh position={[s * DECK, DECK_Y + y, 0]}>
              <boxGeometry args={[0.1, 0.1, DECK * 2]} />
              <Yellow />
            </mesh>
          </group>
        )),
      )}
      {/* the glass cylinder with its glowing trays */}
      <mesh position={[0, (DRY_BASE + 20) / 2, 0]}>
        <cylinderGeometry args={[DRY_R, DRY_R, 20 - DRY_BASE, 28, 1, true]} />
        <meshStandardMaterial color="#cfeaf5" transparent opacity={0.28} depthWrite={false} roughness={0.65} side={THREE.DoubleSide} />
      </mesh>
      {CORNERS.map(([sx, sz]) => (
        <mesh key={`${sx}-${sz}`} position={[sx * DRY_R / Math.SQRT2, (DRY_BASE + 20) / 2, sz * DRY_R / Math.SQRT2]}>
          <boxGeometry args={[0.18, 20 - DRY_BASE, 0.18]} />
          <Steel />
        </mesh>
      ))}
      <mesh position={[0, 20, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[DRY_R, 0.22, 6, 28]} />
        <Steel />
      </mesh>
      <mesh position={[0, DRY_BASE - 0.15, 0]}>
        <cylinderGeometry args={[DRY_R + 0.15, DRY_R + 0.15, 0.3, 28]} />
        <Steel />
      </mesh>
      {TRAYS.map((y) => (
        <mesh key={y} position={[0, y, 0]} material={trayMat}>
          <cylinderGeometry args={[DRY_R - 0.25, DRY_R - 0.25, 0.25, 28]} />
        </mesh>
      ))}
      <mesh ref={fill}>
        <cylinderGeometry args={[DRY_R - 0.6, DRY_R - 0.6, 1, 24]} />
        <meshStandardMaterial ref={fillMat} roughness={1} />
      </mesh>
      <group ref={lumps}>
        {Array.from({ length: 6 }, (_, i) => (
          <mesh key={i} position={[(rnd(i, 1) - 0.5) * 4.5, 0.9, (rnd(i, 2) - 0.5) * 4.5]}>
            <coneGeometry args={[1.2 + rnd(i, 3), 1.8, 7]} />
            <meshStandardMaterial color="#5d7a2c" roughness={1} />
          </mesh>
        ))}
      </group>
      <mesh ref={rake} position={[0, 19.2, 0]}>
        <boxGeometry args={[DRY_R * 2 - 1.4, 0.35, 0.5]} />
        <Yellow />
      </mesh>
      <Particles
        count={40}
        update={(i, o, t) => {
          const f = rnd(i, 1) + t * 0.22;
          const u = f - Math.floor(f);
          o.position.set((rnd(i, 2) - 0.5) * 7, 20 + u * 5, (rnd(i, 3) - 0.5) * 7);
          o.scale.setScalar(sim.stage === "heating" ? 0.6 + u * 2 : 0);
        }}
      >
        <sphereGeometry args={[0.6, 8, 6]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.3} depthWrite={false} />
      </Particles>
    </group>
  );
}

function Grinder() {
  const rotor = useRef<THREE.Group>(null);
  const fill = useRef<THREE.Mesh>(null);
  const fillMat = useRef<THREE.MeshStandardMaterial>(null);
  useFrame((_, delta) => {
    if (rotor.current) rotor.current.rotation.y += (sim.rpm / SAFE_RPM) * 16 * Math.min(delta, 0.05);
    const hgt = Math.max(0.01, sim.grinderFill * 12);
    if (fill.current) {
      fill.current.scale.y = hgt;
      fill.current.position.y = 0.4 + hgt / 2;
    }
    fillMat.current?.color.copy(DRIED).lerp(POWDER, sim.fineness);
  });
  return (
    <group position={[GRIND_X, 0, 0]}>
      <mesh ref={fill}>
        <boxGeometry args={[9.3, 1, 14.3]} />
        <meshStandardMaterial ref={fillMat} roughness={1} transparent opacity={0.82} />
      </mesh>
      <group ref={rotor}>
        <mesh position={[0, 10, 0]}>
          <cylinderGeometry args={[0.5, 0.5, 19.5, 12]} />
          <Dark />
        </mesh>
        {[2.5, 6, 9.5, 13].map((y, k) => (
          <group key={y} position={[0, y, 0]} rotation={[0, k * 0.5, 0]}>
            {[0, Math.PI / 2].map((r) => (
              <mesh key={r} rotation={[0.25, r, 0]}>
                <boxGeometry args={[8.6, 0.12, 1.1]} />
                <meshStandardMaterial color="#dfe7ee" metalness={0.95} roughness={0.15} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      <mesh position={[0, 20.15, 0]}>
        <boxGeometry args={[10, 0.3, 15]} />
        <Dark />
      </mesh>
      {[-3.5, 3.5].map((z) => (
        <group key={z} position={[0, 21.8, z]}>
          <mesh>
            <cylinderGeometry args={[1.8, 1.8, 3, 16]} />
            <Green />
          </mesh>
          <mesh>
            <cylinderGeometry args={[1.86, 1.86, 0.5, 16]} />
            <Yellow />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Sieve() {
  const drum = useRef<THREE.Group>(null);
  const pile = useRef<THREE.Mesh>(null);
  const grid = useMemo(gridTexture, []);
  const sieving = () => sim.stage === "sieving";
  useFrame((_, delta) => {
    if (drum.current && sieving() && lineActive(sim)) drum.current.rotation.x += 2.5 * Math.min(delta, 0.05);
    pile.current?.scale.setScalar(0.25 + sim.powderPile * 0.75);
  });
  return (
    <group>
      <group position={[SIEVE_X, 0, 0]}>
        {/* rotary sieve drum, tilted so oversize pieces roll to the low end */}
        <group position={[0, 4.7, 0]} rotation={[0, 0, -0.12]}>
          <group ref={drum}>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[2.4, 2.4, 10, 20, 1, true]} />
              <meshStandardMaterial map={grid} transparent alphaTest={0.3} side={THREE.DoubleSide} metalness={0.6} roughness={0.4} />
            </mesh>
            {[-3.5, 0, 3.5].map((x) => (
              <mesh key={x} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
                <torusGeometry args={[2.45, 0.14, 6, 24]} />
                <Yellow />
              </mesh>
            ))}
          </group>
        </group>
        {/* fine-powder bin under the drum */}
        <mesh position={[-1, 0.8, 0]}>
          <boxGeometry args={[5, 1.6, 4.4]} />
          <Steel />
        </mesh>
        <Sign title="FINE POWDER" sub="to inspection" w={3} position={[-1, 0.85, 2.22]} />
        {[[-4.8, -3], [4.8, -3], [-4.8, 3], [4.8, 3]].map(([x, z], i) => (
          <mesh key={i} position={[x ?? 0, 2.2, z ?? 0]}>
            <boxGeometry args={[0.35, 4.4, 0.35]} />
            <Green />
          </mesh>
        ))}
        <mesh ref={pile} position={[-1, 2, 0]}>
          <coneGeometry args={[2.1, 1.6, 16]} />
          <meshStandardMaterial color="#ead9a4" roughness={1} />
        </mesh>
        <Particles
          count={90}
          update={(i, o, t) => {
            const f = rnd(i, 1) + t * 0.9;
            o.position.set((rnd(i, 2) - 0.5) * 8, 4 - (f - Math.floor(f)) * 3.4, (rnd(i, 3) - 0.5) * 5);
            o.scale.setScalar(sieving() && lineActive(sim) ? 1 : 0);
          }}
        >
          <sphereGeometry args={[0.07, 5, 4]} />
          <meshBasicMaterial color="#f1e2b0" />
        </Particles>
      </group>
      {/* feed pipes: dryer -> grinder -> sieve */}
      <mesh position={[57, 5.6, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[1.2, 1.2, 2.4, 14]} />
        <Steel />
      </mesh>
      <mesh position={[69.2, 3.8, 0]} rotation={[0, 0, Math.PI / 2 - 0.5]}>
        <cylinderGeometry args={[0.8, 0.8, 3.6, 14]} />
        <Steel />
      </mesh>
      {/* oversize pieces go back up into the powdering chamber */}
      <mesh position={[81.3, 1.6, RET_Z]}>
        <boxGeometry args={[1.6, 2.6, 3]} />
        <meshStandardMaterial color="#b5651d" roughness={0.6} />
      </mesh>
      <Sign title="OVERSIZE" sub="back to re-grind" w={3} position={[81.3, 1.6, RET_Z + 1.52]} />
      {/* A short chute takes oversize out of the drum into the separate return lane. */}
      <group position={[80.95, 3.25, RET_Z / 2]} rotation={[0, -Math.atan2(RET_Z, 1.9), -Math.atan2(1.7, Math.hypot(1.9, RET_Z))]}>
        <mesh>
          <boxGeometry args={[Math.hypot(1.9, RET_Z, 1.7), 0.16, 1.1]} />
          <Steel />
        </mesh>
      </group>
      <Belt a={RET_A} b={RET_B} z={RET_Z} width={2} phase={() => sim.sievePhase} />
      {/* gantry straddling the sieve so nothing stands in the screen */}
      {[-3.6, 3.6].map((z) => (
        <mesh key={z} position={[75, 5.65, z]}>
          <boxGeometry args={[0.4, 11.3, 0.4]} />
          <Dark />
        </mesh>
      ))}
      <mesh position={[75, 11.3, 0]}>
        <boxGeometry args={[0.4, 0.4, 7.6]} />
        <Dark />
      </mesh>
      <mesh position={[RET_INLET_X, 20.9, RET_Z]} rotation={[Math.PI, Math.PI / 4, 0]}>
        <cylinderGeometry args={[0.6, 1.3, 1.2, 4, 1, true]} />
        <meshStandardMaterial color="#8d99a6" metalness={0.7} roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      <Particles
        count={14}
        update={(i, o) => {
          const s = i / 14 + sim.sievePhase * 0.09;
          const u = s - Math.floor(s);
          const z = (rnd(i, 2) - 0.5) * 1.4;
          if (u < 0.12) o.position.set(lerp(80, RET_A[0], u / 0.12), lerp(4.1, RET_A[1] + 0.4, u / 0.12), lerp(0, RET_Z, u / 0.12) + z);
          else if (u < 0.88) {
            const f = (u - 0.12) / 0.76;
            o.position.set(lerp(RET_A[0], RET_B[0], f) + 0.3, lerp(RET_A[1], RET_B[1], f) + 0.4, RET_Z + z);
          } else {
            const f = (u - 0.88) / 0.12;
            o.position.set(lerp(RET_B[0] + 0.3, RET_INLET_X, f), RET_B[1] + 0.4 + f * 0.5 - f * f * 1.3, RET_Z + z * (1 - f * 0.6));
          }
          o.scale.setScalar(sieving() ? 1 : 0);
        }}
      >
        <dodecahedronGeometry args={[0.35]} />
        <meshStandardMaterial color="#7a5a30" roughness={0.9} />
      </Particles>

      {/* bagging line out to the truck bay */}
      <mesh position={[81, 1.5, 12]}>
        <boxGeometry args={[3, 3, 3]} />
        <Steel />
      </mesh>
      <Belt a={[82.5, 1.2]} b={[97, 1.2]} z={12} width={2} phase={() => sim.beltPhase} />
      <Particles
        count={5}
        update={(i, o) => {
          const u = i / 5 + sim.sievePhase * 0.08;
          o.position.set(lerp(83, 97, u - Math.floor(u)), 1.6, 12);
          o.scale.setScalar(sieving() ? 1 : 0);
        }}
      >
        <boxGeometry args={[1.25, 0.48, 0.9]} />
        <meshStandardMaterial color="#efe3b8" roughness={0.95} />
      </Particles>
      <mesh position={[101, 0.5, 12]}>
        <boxGeometry args={[9, 1, 8]} />
        <meshStandardMaterial color="#b9b4a8" roughness={0.9} />
      </mesh>
      <Particles
        count={36}
        update={(i, o) => {
          o.position.set(98 + (i % 4) * 1.5, 1.27 + Math.floor(i / 12) * 0.52, 9.8 + (Math.floor(i / 4) % 3) * 1.7);
          o.scale.setScalar(i < sim.bagsAtDock ? 1 : 0);
        }}
      >
        <boxGeometry args={[1.25, 0.48, 0.9]} />
        <meshStandardMaterial color="#efe3b8" roughness={0.95} />
      </Particles>
    </group>
  );
}

/** Speed display board and emergency stop beside the powdering chamber. */
function SafetyStation() {
  const tex = useMemo(() => canvasTex(512, 256, () => {}), []);
  const last = useRef(-1);
  const button = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (button.current) button.current.position.y = sim.estop ? 1.42 : 1.55;
    if (clock.elapsedTime - last.current < 0.2) return;
    last.current = clock.elapsedTime;
    const g = (tex.image as HTMLCanvasElement).getContext("2d");
    if (!g) return;
    const font = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';
    g.fillStyle = "#07140c";
    g.fillRect(0, 0, 512, 256);
    g.strokeStyle = "#f2b705";
    g.lineWidth = 8;
    g.strokeRect(4, 4, 504, 248);
    g.textAlign = "center";
    g.fillStyle = "#f2c94c";
    g.font = `700 34px ${font}`;
    g.fillText("GRINDER SPEED", 256, 44);
    const hot = sim.estop || sim.rpm > SAFE_RPM * 0.93;
    g.fillStyle = hot ? "#ff4b3a" : "#6dfc8b";
    g.font = `700 104px ${font}`;
    g.fillText(`${Math.round(sim.rpm)} RPM`, 256, 140);
    g.fillStyle = "#ffffff";
    g.font = `600 30px ${font}`;
    g.fillText(`SET ${sim.targetRpm}  ·  SAFE LIMIT ${SAFE_RPM}`, 256, 184);
    const left = Math.round(sim.grindMinutesLeft * 60);
    const status = sim.estop
      ? `EMERGENCY STOP${sim.estopReason === "overspeed" ? " — OVERSPEED" : ""}`
      : sim.stage === "grinding"
        ? `RUNNING  ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} LEFT OF 10:00`
        : "STANDBY";
    g.fillStyle = sim.estop ? "#ff4b3a" : "#9fdcff";
    g.fillText(status, 256, 228);
    tex.needsUpdate = true;
  });
  return (
    <group position={[GRIND_X, 0, 9.6]}>
      <mesh position={[0, 4.2, 0]}>
        <planeGeometry args={[7, 3.5]} />
        <meshBasicMaterial map={tex} side={THREE.DoubleSide} />
      </mesh>
      {[-3, 3].map((x) => (
        <mesh key={x} position={[x, 1.25, -0.1]}>
          <boxGeometry args={[0.25, 2.5, 0.25]} />
          <Dark />
        </mesh>
      ))}
      <group
        position={[-5.6, 0, 0.6]}
        onClick={(e) => {
          e.stopPropagation();
          if (sim.estop) resetEstop(sim);
          else tripEstop(sim, "manual");
        }}
      >
        <mesh position={[0, 0.7, 0]}>
          <boxGeometry args={[1.1, 1.4, 1.1]} />
          <Yellow />
        </mesh>
        <mesh ref={button} position={[0, 1.55, 0]}>
          <cylinderGeometry args={[0.5, 0.5, 0.35, 20]} />
          <meshStandardMaterial color="#e01b1b" emissive="#7a0000" roughness={0.4} />
        </mesh>
        <Sign title="EMERGENCY STOP" sub="tap the red button" w={3.6} position={[0, 2.8, 0]} />
      </group>
    </group>
  );
}

function FireSafety() {
  const fire = useRef<THREE.Group>(null);
  const beacon = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const f = sim.fire;
    if (fire.current) {
      fire.current.visible = f.active;
      fire.current.position.set(f.x, 0, f.z);
      fire.current.scale.setScalar((0.3 + f.intensity) * (1 + Math.sin(clock.elapsedTime * 18) * 0.12));
    }
    beacon.current?.color.set(f.active && Math.sin(clock.elapsedTime * 12) > 0 ? "#ff2a2a" : "#35e06a");
  });
  return (
    <group>
      {EXTINGUISHERS.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, 3, 0]}>
            <cylinderGeometry args={[0.14, 0.14, 6, 8]} />
            <Dark />
          </mesh>
          <mesh position={[0, 6.6, 0]}>
            <cylinderGeometry args={[0.5, 0.5, 1.6, 14]} />
            <meshStandardMaterial color="#d81e1e" metalness={0.4} roughness={0.35} />
          </mesh>
          <mesh position={[0, 7.6, 0]}>
            <sphereGeometry args={[0.22, 10, 8]} />
            <meshBasicMaterial {...(i === 0 ? { ref: beacon } : {})} color="#35e06a" />
          </mesh>
        </group>
      ))}
      <Particles
        count={180}
        update={(i, o, t) => {
          const [x, z] = EXTINGUISHERS[i % EXTINGUISHERS.length] ?? [0, 0];
          const f = rnd(i, 1) + t * 0.9;
          const p = f - Math.floor(f);
          o.position.set(lerp(x, sim.fire.x, p) + (rnd(i, 2) - 0.5) * 2 * p, lerp(6.8, 0.6, p) + Math.sin(p * Math.PI) * 7, lerp(z, sim.fire.z, p) + (rnd(i, 3) - 0.5) * 2 * p);
          o.scale.setScalar(sim.fire.active ? 1 : 0);
        }}
      >
        <sphereGeometry args={[0.28, 6, 5]} />
        <meshBasicMaterial color="#f4fbff" transparent opacity={0.85} />
      </Particles>
      <group ref={fire} visible={false}>
        {[[0, 0, 2.6], [1.2, 0.6, 1.8], [-1.1, 0.4, 2], [0.3, -1.1, 1.6]].map(([x, z, h], i) => (
          <mesh key={i} position={[x ?? 0, (h ?? 1) / 2, z ?? 0]}>
            <coneGeometry args={[0.9, h ?? 1, 8]} />
            <meshBasicMaterial color={i % 2 ? "#ffb21f" : "#ff5a12"} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** 7 · final inspection on the bagging belt, and 8 · the bulk collection bins. */
function Finishing() {
  return (
    <group>
      <group position={[86, 0, 12]}>
        {[-1.3, 1.3].map((z) => (
          <mesh key={z} position={[0, 1.6, z]}>
            <boxGeometry args={[0.25, 3.2, 0.25]} />
            <Dark />
          </mesh>
        ))}
        <mesh position={[0, 3.2, 0]}>
          <boxGeometry args={[1.4, 0.5, 3]} />
          <Steel />
        </mesh>
        <mesh position={[0, 2.9, 0]}>
          <boxGeometry args={[0.9, 0.1, 2]} />
          <meshBasicMaterial color="#59b7ff" />
        </mesh>
        <mesh position={[0, 2.2, 0]}>
          <boxGeometry args={[0.7, 1.3, 1.9]} />
          <meshBasicMaterial color="#59b7ff" transparent opacity={0.18} depthWrite={false} />
        </mesh>
        {/* operator desk with a pass screen and a signal tower */}
        <mesh position={[0, 0.6, 2.9]}>
          <boxGeometry args={[1.8, 1.2, 0.8]} />
          <Dark />
        </mesh>
        <mesh position={[0, 1.75, 2.9]}>
          <boxGeometry args={[1.3, 0.9, 0.1]} />
          <meshBasicMaterial color="#35e06a" />
        </mesh>
        {["#35e06a", "#f2c230", "#e01b1b"].map((c, k) => (
          <mesh key={c} position={[1.5, 2 + k * 0.32, 2.9]}>
            <cylinderGeometry args={[0.16, 0.16, 0.3, 10]} />
            {k === 0 ? <meshBasicMaterial color={c} /> : <meshStandardMaterial color={c} roughness={0.6} />}
          </mesh>
        ))}
        <mesh position={[1.5, 0.95, 2.9]}>
          <cylinderGeometry args={[0.06, 0.06, 1.9, 6]} />
          <Dark />
        </mesh>
        <Sign n={7} title="FINAL INSPECTION" sub="every bag checked before dispatch" w={6} position={[0, 4.6, 1.4]} />
      </group>
      {[76.5, 81.5, 86.5].map((x) => (
        <group key={x} position={[x, 0, -13.5]}>
          <mesh position={[0, 1.3, 0]}>
            <boxGeometry args={[4.4, 2.6, 4.6]} />
            <Steel />
          </mesh>
          <mesh position={[0, 1.3, 2.32]}>
            <boxGeometry args={[4.4, 0.7, 0.05]} />
            <Green />
          </mesh>
          <mesh position={[0, 3.1, 0]} rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[2.9, 1.3, 4]} />
            <meshStandardMaterial color="#7a5230" roughness={1} />
          </mesh>
        </group>
      ))}
      <Sign n={8} title="ORGANIC FERTILIZER" sub="bulk collection bins" position={[81.5, 5.6, -11.1]} />
    </group>
  );
}

/** Glass control room with a big screen showing the live plant readings. */
function ControlRoom() {
  const tex = useMemo(() => canvasTex(512, 256, () => {}), []);
  const last = useRef(-1);
  useFrame(({ clock }) => {
    if (clock.elapsedTime - last.current < 0.5) return;
    last.current = clock.elapsedTime;
    const g = (tex.image as HTMLCanvasElement).getContext("2d");
    if (!g) return;
    const font = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';
    const on = lineActive(sim);
    const heat = (sim.temp - AMBIENT_TEMP) / (HEAT_TEMP - AMBIENT_TEMP);
    const rows: [string, string][] = [
      ["Temp (°C)", sim.temp.toFixed(0)],
      ["Moisture (%)", sim.moisture.toFixed(1)],
      ["Throughput (t/h)", on ? "2.5" : "0.0"],
      ["Power (kW)", (on ? 60 + heat * 180 + (sim.rpm / SAFE_RPM) * 240 : 15).toFixed(0)],
    ];
    g.fillStyle = "#06231a";
    g.fillRect(0, 0, 512, 256);
    g.strokeStyle = "#35e06a";
    g.lineWidth = 6;
    g.strokeRect(3, 3, 506, 250);
    g.textAlign = "center";
    g.fillStyle = "#6dfc8b";
    g.font = `700 34px ${font}`;
    g.fillText("PLANT CONTROL & MONITORING", 256, 42);
    g.font = `600 34px ${font}`;
    rows.forEach(([name, value], i) => {
      const y = 92 + i * 44;
      g.textAlign = "left";
      g.fillStyle = "#cfeedd";
      g.fillText(name, 40, y);
      g.textAlign = "right";
      g.fillStyle = on ? "#ffffff" : "#ff8a7a";
      g.fillText(value, 472, y);
    });
    tex.needsUpdate = true;
  });
  return (
    <group position={[22, 0, -15]}>
      <mesh position={[0, 2.5, -2.4]}>
        <boxGeometry args={[12, 5, 0.2]} />
        <meshStandardMaterial color="#dfe6ea" roughness={0.8} />
      </mesh>
      {[-6, 6].map((x) => (
        <mesh key={x} position={[x, 2.5, 0]}>
          <boxGeometry args={[0.2, 5, 5]} />
          <meshStandardMaterial color="#dfe6ea" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0, 5.1, 0]}>
        <boxGeometry args={[12.4, 0.2, 5.4]} />
        <Dark />
      </mesh>
      <mesh position={[0, 2.5, 2.5]}>
        <boxGeometry args={[12, 5, 0.1]} />
        <meshStandardMaterial color="#cfeaf5" transparent opacity={0.2} depthWrite={false} roughness={0.1} />
      </mesh>
      <mesh position={[0, 0.5, -1]}>
        <boxGeometry args={[8, 1, 1.2]} />
        <Dark />
      </mesh>
      {[-2.6, 0, 2.6].map((x) => (
        <mesh key={x} position={[x, 1.5, -1.2]}>
          <boxGeometry args={[1.6, 0.9, 0.1]} />
          <meshBasicMaterial color="#4aa8ff" />
        </mesh>
      ))}
      <mesh position={[0, 7.6, 2.5]}>
        <planeGeometry args={[9, 4.5]} />
        <meshBasicMaterial map={tex} />
      </mesh>
      <mesh position={[0, 7.6, 2.4]}>
        <boxGeometry args={[9.4, 4.9, 0.15]} />
        <Dark />
      </mesh>
      <Sign title="CONTROL ROOM" sub="live plant monitoring" w={5} position={[0, 4.2, 2.58]} />
    </group>
  );
}

export function Factory() {
  return (
    <group>
      <WashAndSort />
      <Dryer />
      <Sign n={4} title="DRYING CHAMBER" sub="20 m tall · levelled, then heated on glowing trays" position={[DRY_X, 6.4, DECK + 0.2]} />
      <Shell x={GRIND_X} l={10} h={20} w={15} />
      <Grinder />
      <Sign n={5} title="POWDERING CHAMBER" sub="green mega motors · ultra-sharp blades · 10 min" position={[GRIND_X, 10, 7.7]} />
      <Sieve />
      <Sign n={6} title="ROTARY SIEVE DRUM" sub="fine powder down · oversize goes back" position={[SIEVE_X, 8.6, 3.2]} />
      <Finishing />
      <ControlRoom />
      <Sign title="COLLECTION" sub="powder bags for the truck" w={6} position={[101, 4.6, 16.2]} />
      <SafetyStation />
      <FireSafety />
    </group>
  );
}
