import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";

/** Instanced bits whose transform is recomputed every frame by `update`. */
export function Particles({
  count,
  colors,
  update,
  children,
}: {
  count: number;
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
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    for (let i = 0; i < count; i++) {
      o.scale.setScalar(1);
      o.rotation.set(0, 0, 0);
      update(i, o, clock.elapsedTime);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      {children}
    </instancedMesh>
  );
}
