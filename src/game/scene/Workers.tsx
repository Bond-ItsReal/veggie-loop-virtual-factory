import { workers } from '../state';
import { Particles } from './Particles';
/** Small low-poly factory crew, instanced by part. */
export function Workers() {
  return <group userData={{ dynamic: true }}>
    <Particles count={workers.length} update={(i, o) => {
      const w = workers[i]; if (!w) return;
      o.position.set(w.x, 1.15, w.z); o.rotation.y = w.heading;
    }}><boxGeometry args={[0.58, 0.7, 0.35]} /><meshStandardMaterial color="#cbe439" /></Particles>
    <Particles count={workers.length} update={(i, o) => {
      const w = workers[i]; if (!w) return;
      o.position.set(w.x, 1.21, w.z); o.rotation.y = w.heading;
    }}><boxGeometry args={[0.59, 0.08, 0.36]} /><meshStandardMaterial color="#f5f6f4" /></Particles>
    <Particles count={workers.length} update={(i, o) => {
      const w = workers[i]; if (!w) return; o.position.set(w.x, 1.68, w.z);
    }}><sphereGeometry args={[0.22, 8, 6]} /><meshStandardMaterial color="#bf8967" /></Particles>
    <Particles count={workers.length} update={(i, o) => {
      const w = workers[i]; if (!w) return; o.position.set(w.x, 1.88, w.z);
    }}><sphereGeometry args={[0.28, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#f2c230" /></Particles>
    <Particles count={workers.length * 2} update={(i, o) => {
      const w = workers[Math.floor(i / 2)]; if (!w) return;
      const s = i % 2 ? 1 : -1;
      const a = w.moving ? Math.sin(w.phase * 7) * 0.45 * s : 0;
      o.position.set(w.x + Math.cos(w.heading) * s * 0.15, 0.45, w.z - Math.sin(w.heading) * s * 0.15);
      o.rotation.set(a, w.heading, 0);
    }}><boxGeometry args={[0.2, 0.8, 0.23]} /><meshStandardMaterial color="#39454e" /></Particles>
    <Particles count={workers.length * 2} update={(i, o) => {
      const w = workers[Math.floor(i / 2)]; if (!w) return;
      const s = i % 2 ? 1 : -1;
      o.position.set(w.x + Math.cos(w.heading) * s * 0.38, 1.1, w.z - Math.sin(w.heading) * s * 0.38);
      o.rotation.set(w.moving ? -Math.sin(w.phase * 7) * 0.4 * s : Math.sin(w.phase * 1.5) * 0.2 + 0.5, w.heading, 0);
    }}><boxGeometry args={[0.15, 0.6, 0.18]} /><meshStandardMaterial color="#cbe439" /></Particles>
  </group>;
}
