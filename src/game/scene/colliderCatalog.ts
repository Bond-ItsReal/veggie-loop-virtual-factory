import * as THREE from 'three';
import { CollisionWorld } from '../sim/collisions';
/** One-time geometry registration; the pure world then owns all movement checks. */
export function registerScene(root: THREE.Object3D, world: CollisionWorld) {
  world.clear();
  root.updateWorldMatrix(true, true);
  const bounds = new THREE.Box3();
  const matrix = new THREE.Matrix4();
  const transform = new THREE.Matrix4();
  const centre = new THREE.Vector3();
  const size = new THREE.Vector3();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    let parent: THREE.Object3D | null = o;
    while (parent) { if (parent.userData['dynamic'] || parent.userData['walkable'] || parent.userData['decoration']) return; parent = parent.parent; }
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!mat || mat instanceof THREE.MeshBasicMaterial || o.geometry.type === 'PlaneGeometry') return;
    // Tiny trim, pipes and decor are not solid. City trunks and poles remain solid.
    const g = o.geometry;
    if (!['BoxGeometry', 'CylinderGeometry', 'ConeGeometry'].includes(g.type)) return;
    if (o instanceof THREE.InstancedMesh && !o.userData['solidInstances']) return;
    const count = o instanceof THREE.InstancedMesh ? o.count : 1;
    g.computeBoundingBox();
    for (let i = 0; i < count; i++) {
      if (!g.boundingBox) continue;
      if (o instanceof THREE.InstancedMesh) { o.getMatrixAt(i, matrix); transform.multiplyMatrices(o.matrixWorld, matrix); }
      else transform.copy(o.matrixWorld);
      bounds.copy(g.boundingBox).applyMatrix4(transform);
      bounds.getCenter(centre); bounds.getSize(size);
      if (size.length() < 0.4) continue;
      // Belt surfaces remain walkable; their supports and side frames are solid.
      if (g instanceof THREE.BoxGeometry && g.parameters.height <= 0.31 && g.parameters.width > 8 && g.parameters.depth >= 2 && g.parameters.depth <= 3) {
        const a = new THREE.Vector3(-g.parameters.width / 2, 0.16, 0).applyMatrix4(transform);
        const b = new THREE.Vector3(g.parameters.width / 2, 0.16, 0).applyMatrix4(transform);
        world.ramps.push({ x0: a.x, x1: b.x, y0: a.y, y1: b.y, z: centre.z, halfWidth: g.parameters.depth / 2 });
        continue;
      }
      // Flat platforms are walkable from above and solid on the sides.
      if (size.y < 0.4 && size.x > 2 && size.z > 2) world.ramps.push({ x0: bounds.min.x, x1: bounds.max.x, y0: bounds.max.y, y1: bounds.max.y, z: centre.z, halfWidth: size.z / 2 });
      // Glass machine shells are hollow rather than giant solid boxes.
      if (mat instanceof THREE.MeshStandardMaterial && mat.transparent && g instanceof THREE.BoxGeometry && size.x > 3 && size.z > 3 && size.y > 3) {
        world.add({ x: bounds.min.x, y: centre.y, z: centre.z, hx: 0.1, hy: size.y / 2, hz: size.z / 2 });
        world.add({ x: bounds.max.x, y: centre.y, z: centre.z, hx: 0.1, hy: size.y / 2, hz: size.z / 2 });
        world.add({ x: centre.x, y: centre.y, z: bounds.min.z, hx: size.x / 2, hy: size.y / 2, hz: 0.1 });
        world.add({ x: centre.x, y: centre.y, z: bounds.max.z, hx: size.x / 2, hy: size.y / 2, hz: 0.1 });
        continue;
      }
      world.add({ x: centre.x, y: centre.y, z: centre.z, hx: Math.max(0.05, size.x / 2), hy: size.y / 2, hz: Math.max(0.05, size.z / 2) });
    }
  });
}
