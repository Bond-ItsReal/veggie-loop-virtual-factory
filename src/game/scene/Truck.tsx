import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import truckModel from "@/assets/models/truck.glb.asset.json";
import { sim } from "../state";

const TRUCK_LENGTH = 7;

export function Truck() {
  const { scene } = useGLTF(truckModel.url);
  const group = useRef<THREE.Group>(null);
  const cargo = useRef<THREE.Group>(null);
  const model = useMemo(() => {
    const m = scene.clone(true);
    const box = new THREE.Box3().setFromObject(m);
    const size = box.getSize(new THREE.Vector3());
    m.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    const g = new THREE.Group();
    g.add(m);
    g.scale.setScalar(TRUCK_LENGTH / Math.max(size.x, size.z));
    return g;
  }, [scene]);
  useFrame(() => {
    const t = sim.truck;
    group.current?.position.set(t.x, 0.1, t.z);
    if (group.current) group.current.rotation.y = Math.PI / 2 - t.heading;
    if (cargo.current) cargo.current.visible = t.cargo > 0;
  });
  return (
    <group ref={group}>
      <primitive object={model} />
      <group ref={cargo} position={[0, 2.1, -1.9]}>
        {[-0.7, 0.7].map((x) =>
          [0, 0.5].map((y) => (
            <mesh key={`${x}-${y}`} position={[x, y, 0]}>
              <boxGeometry args={[1.2, 0.45, 1.6]} />
              <meshStandardMaterial color="#efe3b8" roughness={0.9} />
            </mesh>
          )),
        )}
      </group>
    </group>
  );
}
