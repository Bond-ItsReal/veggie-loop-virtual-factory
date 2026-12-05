import { useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { canvasTex, factorySignTexture } from "./textures";

/** x, y, z, size x, size y, size z */
type Box = [number, number, number, number, number, number];

const X0 = -18;
const X1 = 92;
const Z = 18;
/** The see-through walls start on top of the painted compound wall. */
const BASE = 6;
const H = 26;
const CX = (X0 + X1) / 2;
const LEN = X1 - X0;
const MID = (BASE + H) / 2;
const TALL = H - BASE;
const BAYS = [-18, 4, 26, 48, 70, 92];

const FRAME: Box[] = [
  ...BAYS.flatMap((x): Box[] => [
    [x, MID, -Z, 0.7, TALL, 0.7],
    [x, MID, Z, 0.7, TALL, 0.7],
    [x, H, 0, 0.5, 0.7, Z * 2],
  ]),
  [CX, H, -Z, LEN, 0.7, 0.5],
  [CX, H, Z, LEN, 0.7, 0.5],
  [CX, H, 0, LEN, 0.4, 0.4],
  [CX, MID, -Z, LEN, 0.3, 0.3],
  [CX, MID, Z, LEN, 0.3, 0.3],
  [X0, MID, 0, 0.3, 0.3, Z * 2],
  [X1, MID, 0, 0.3, 0.3, Z * 2],
  // roof purlins and glazing bars
  [CX, H, -9, LEN, 0.3, 0.3],
  [CX, H, 9, LEN, 0.3, 0.3],
  ...[BASE + TALL / 4, BASE + (TALL * 3) / 4].flatMap((y): Box[] => [
    [CX, y, -Z, LEN, 0.2, 0.2],
    [CX, y, Z, LEN, 0.2, 0.2],
    [X0, y, 0, 0.2, 0.2, Z * 2],
    [X1, y, 0, 0.2, 0.2, Z * 2],
  ]),
  ...[-7, 15, 37, 59, 81].flatMap((x): Box[] => [
    [x, MID, -Z, 0.25, TALL, 0.25],
    [x, MID, Z, 0.25, TALL, 0.25],
  ]),
];
/** Yellow safety lines painted on the floor along the walkways. */
const LINES: Box[] = [
  [CX, 0.07, 8, LEN - 6, 0.02, 0.25],
  [CX, 0.07, -8, LEN - 6, 0.02, 0.25],
  ...[-15, 27, 57, 70, 89].map((x): Box => [x, 0.07, 0, 0.25, 0.02, 16]),
];
const GLASS: Box[] = [
  [CX, MID, -Z, LEN, TALL, 0.1],
  [CX, MID, Z, LEN, TALL, 0.1],
  [X0, MID, 0, 0.1, TALL, Z * 2],
  [X1, MID, 0, 0.1, TALL, Z * 2],
  [CX, H + 0.45, 0, LEN + 1, 0.15, Z * 2 + 1],
];
const LAMPS: Box[] = [-7, 15, 37, 59, 81].flatMap((x): Box[] => [
  [x, H - 0.8, -9, 7, 0.2, 1.2],
  [x, H - 0.8, 9, 7, 0.2, 1.2],
]);

/** Control panels: one beside each machine group. */
const PANELS: [number, number][] = [[-5, 7], [12, 7], [43, 10.5], [70, 10]];
const PANEL_BODIES: Box[] = PANELS.flatMap(([x, z]): Box[] => [
  [x, 0.6, z, 1.6, 1.2, 0.8],
  [x, 1.5, z, 0.2, 0.6, 0.2],
  [x, 2.1, z, 1.5, 0.9, 0.12],
]);
const PANEL_SCREENS: Box[] = PANELS.map(([x, z]): Box => [x, 2.1, z + 0.07, 1.3, 0.7, 0.02]);

/** Yellow safety railings: from x, to x, at z. */
const RAIL_RUNS: [number, number, number][] = [[-8, 10, 5.4], [-8, 25, -5.4], [44, 82, -9.6]];
const RAILS: Box[] = RAIL_RUNS.flatMap(([a, b, z]) => {
  const out: Box[] = [
    [(a + b) / 2, 1.1, z, b - a, 0.1, 0.1],
    [(a + b) / 2, 0.6, z, b - a, 0.08, 0.08],
  ];
  for (let x = a; x <= b; x += 3) out.push([x, 0.55, z, 0.12, 1.1, 0.12]);
  return out;
});

/** Warning stripes on the floor: x, z, length, 1 when running across the building. */
const STRIPES: [number, number, number, number][] = [[8.5, 4.7, 33, 0], [8.5, -4.7, 33, 0], [63, -8.9, 38, 0], [90, 0, 12, 1], [-16, 10, 8, 1]];
const STRIPE_W = 0.8;

type P = [number, number, number];
const PIPES: [P, P, string][] = [
  [[-17, 8, -17], [91, 8, -17], "#2f7fd1"],
  [[-17, 9, -17], [91, 9, -17], "#d9412b"],
  [[-17, 10, -17], [91, 10, -17], "#c9ced3"],
  [[0, 8, -17], [0, 8, -4.2], "#2f7fd1"],
  [[0, 8.3, -4.2], [0, 4.5, -4.2], "#2f7fd1"],
  [[51, 10, -17], [51, 10, -7.6], "#c9ced3"],
  // fine powder from the sieve: to the bagging machine and to the bulk bins
  [[76, 2, 2.2], [81, 3, 10.5], "#c9ced3"],
  [[74, 2, -2.2], [79, 5.5, -10], "#c9ced3"],
  [[79, 5.5, -10], [81.5, 3.6, -13.5], "#c9ced3"],
];

/** Many boxes drawn as one object. */
function Boxes({ items, children }: { items: Box[]; children: ReactNode }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    items.forEach((b, i) => {
      o.position.set(b[0], b[1], b[2]);
      o.scale.set(b[3], b[4], b[5]);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} frustumCulled={true} userData={{ solidInstances: true }}>
      <boxGeometry args={[1, 1, 1]} />
      {children}
    </instancedMesh>
  );
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);
function Pipe({ a, b, geometry, color }: { a: P; b: P; geometry: THREE.BufferGeometry; color: string }) {
  const { quaternion, length } = useMemo(() => {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    return { length: d.length(), quaternion: new THREE.Quaternion().setFromUnitVectors(Y_AXIS, d.clone().normalize()) };
  }, [a, b]);
  return (
    <mesh userData={{ decoration: true }} geometry={geometry} quaternion={quaternion} scale={[1, length, 1]} position={[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]}>
      <meshStandardMaterial color={color} roughness={0.45} metalness={0.3} />
    </mesh>
  );
}

/** The factory hall around the production line: frame, see-through walls and roof, and safety details. */
export function Building() {
  const signTex = useMemo(factorySignTexture, []);
  const pipeGeo = useMemo(() => new THREE.CylinderGeometry(0.3, 0.3, 1, 8), []);
  const stripeMat = useMemo(() => {
    const map = canvasTex(64, 32, (g, w, h) => {
      g.fillStyle = "#f2b705";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#1d2023";
      for (let x = -32; x < w; x += 32) {
        g.beginPath();
        g.moveTo(x, h);
        g.lineTo(x + 16, h);
        g.lineTo(x + 16 + h, 0);
        g.lineTo(x + h, 0);
        g.fill();
      }
    }, true);
    return new THREE.MeshBasicMaterial({ map });
  }, []);
  const stripes = useMemo(
    () =>
      STRIPES.map(([x, z, len, across]) => {
        const g = new THREE.PlaneGeometry(len, STRIPE_W);
        const uv = g.getAttribute("uv");
        for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * len) / (STRIPE_W * 2));
        return { g, x, z, across };
      }),
    [],
  );

  return (
    <group>
      <Boxes items={FRAME}>
        <meshStandardMaterial color="#6d7882" roughness={0.6} metalness={0.3} />
      </Boxes>
      <Boxes items={GLASS}>
        <meshStandardMaterial color="#cfeaf5" transparent opacity={0.16} depthWrite={false} roughness={0.2} />
      </Boxes>
      <Boxes items={LAMPS}>
        <meshBasicMaterial color="#fff6cf" />
      </Boxes>
      <Boxes items={PANEL_BODIES}>
        <meshStandardMaterial color="#46515c" roughness={0.6} />
      </Boxes>
      <Boxes items={PANEL_SCREENS}>
        <meshBasicMaterial color="#6ff0c0" />
      </Boxes>
      <Boxes items={LINES}>
        <meshBasicMaterial color="#f2c230" />
      </Boxes>
      <mesh position={[-3, 22, Z + 0.5]} userData={{ decoration: true }}>
        <planeGeometry args={[18, 6.75]} />
        <meshBasicMaterial map={signTex} />
      </mesh>
      <mesh position={[X0 - 0.5, 22, -5]} rotation={[0, -Math.PI / 2, 0]} userData={{ decoration: true }}>
        <planeGeometry args={[16, 6]} />
        <meshBasicMaterial map={signTex} />
      </mesh>
      <Boxes items={RAILS}>
        <meshStandardMaterial color="#f2b705" roughness={0.5} />
      </Boxes>
      {PIPES.map(([a, b, color], i) => (
        <Pipe key={i} a={a} b={b} geometry={pipeGeo} color={color} />
      ))}
      {stripes.map(({ g, x, z, across }, i) => (
        <group key={i} position={[x, 0.09, z]} rotation={[0, across ? Math.PI / 2 : 0, 0]}>
          <mesh geometry={g} material={stripeMat} rotation={[-Math.PI / 2, 0, 0]} />
        </group>
      ))}
    </group>
  );
}
