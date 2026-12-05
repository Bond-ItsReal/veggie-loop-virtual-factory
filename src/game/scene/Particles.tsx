import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { world } from "../state";

/** Instanced bits whose transform is recomputed every frame by `update`. */
export function Particles({
  count,
  colors,
  update,
  children,
  static: fixed = false,
  maxDistance = Infinity,
  renderOrder = 0,
}: {
  renderOrder?: number;
  count: number;
  static?: boolean;
  maxDistance?: number;
  colors?: readonly string[];
  update: (i: number, o: THREE.Object3D, t: number) => void;
  children: ReactNode;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    const m = ref.current;
    if (!m || !colors) return;
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) m.setColorAt(i, c.set(colors[i % colors.length] ?? "#fff"));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [colors, count]);
  const drawn = useRef(false);
  const last = useRef(-1);
  const frame = useRef(0);
  const centre = useMemo(() => new THREE.Vector3(), []);
  const { camera } = useThree();
  useFrame(({ clock }) => {
    if (fixed && drawn.current && (!Number.isFinite(maxDistance) || clock.elapsedTime - last.current < 0.5)) return;
    last.current = clock.elapsedTime;
    drawn.current = true;
    const m = ref.current;
    if (!m) return;
    // Moving bits far from the camera only refresh every fourth frame.
    const n = ++frame.current;
    if (!fixed && m.boundingSphere && n % 4 !== 0 &&
      centre.copy(m.boundingSphere.center).applyMatrix4(m.matrixWorld).distanceToSquared(camera.position) > 200 * 200) return;
    for (let i = 0; i < count; i++) {
      o.scale.setScalar(1);
      o.rotation.set(0, 0, 0);
      update(i, o, clock.elapsedTime);
      if (world.boxes.length > 0 && o.position.distanceToSquared(camera.position) > maxDistance * maxDistance) o.scale.setScalar(0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    if (fixed || !m.boundingSphere || n % 30 === 0) m.computeBoundingSphere();
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={true} renderOrder={renderOrder} userData={{ solidInstances: fixed }}>
      {children}
    </instancedMesh>
  );
}
