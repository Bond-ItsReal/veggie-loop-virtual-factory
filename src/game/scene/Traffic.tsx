import { haulers, traffic, ui } from '../state';
import { Particles } from './Particles';
const COLORS = ['#d9412b', '#2f7fd1', '#f2b705', '#1f9aa5', '#8da35d', '#eeeeea'];
const TOTAL = traffic.trucks.length + haulers.length;
const at = (i: number) => i < traffic.trucks.length ? traffic.trucks[i] : haulers[i - traffic.trucks.length];
function size(i: number) {
  const t = traffic.trucks[i];
  return t?.kind === 'car' ? [2.2, 1.25, 4.2] as const : t?.kind === 'bus' ? [2.8, 3.5, 9] as const : [2.6, 3.2, 5.4] as const;
}
/** Batched vehicles: body, cab, windows and rotating wheels share shapes/materials. */
export function Traffic() {
  const visible = (i: number) => ui.get().quality !== 'low' || i < 8 || i >= traffic.trucks.length;
  return <group userData={{ dynamic: true }}>
    <Particles count={TOTAL} colors={COLORS} update={(i, o) => {
      const t = at(i); if (!t || !visible(i)) { o.scale.setScalar(0); return; }
      const s = size(i); const offset = traffic.trucks[i]?.kind === 'truck' || i >= traffic.trucks.length ? -1.3 : 0;
      o.position.set(t.x + Math.cos(t.heading) * offset, s[1] / 2 + 0.6, t.z + Math.sin(t.heading) * offset);
      o.rotation.y = Math.PI / 2 - t.heading; o.scale.set(s[0], s[1], s[2]);
    }}><boxGeometry args={[1, 1, 1]} /><meshStandardMaterial roughness={0.75} /></Particles>
    <Particles count={TOTAL} colors={COLORS} update={(i, o) => {
      const t = at(i); if (!t || !visible(i)) { o.scale.setScalar(0); return; }
      const truck = traffic.trucks[i]?.kind === 'truck' || i >= traffic.trucks.length;
      const offset = truck ? 2.85 : 0;
      o.position.set(t.x + Math.cos(t.heading) * offset, truck ? 2.25 : 2, t.z + Math.sin(t.heading) * offset);
      o.rotation.y = Math.PI / 2 - t.heading; o.scale.set(truck ? 2.5 : 1.9, truck ? 2.3 : 0.9, truck ? 2.1 : 2.4);
    }}><boxGeometry args={[1, 1, 1]} /><meshStandardMaterial roughness={0.7} /></Particles>
    <Particles count={TOTAL * 2} update={(i, o) => {
      const n = Math.floor(i / 2), t = at(n); if (!t || !visible(n)) { o.scale.setScalar(0); return; }
      const s = size(n), side = i % 2 ? 1 : -1;
      const car = traffic.trucks[n]?.kind === 'car';
      o.position.set(t.x - Math.sin(t.heading) * side * (s[0] / 2 + 0.01), car ? 2 : 2.7, t.z + Math.cos(t.heading) * side * (s[0] / 2 + 0.01));
      o.rotation.y = Math.PI / 2 - t.heading; o.scale.set(0.02, 0.75, car ? 2 : s[2] * 0.75);
    }}><boxGeometry args={[1, 1, 1]} /><meshStandardMaterial color="#a9d4de" roughness={0.8} /></Particles>
    <Particles count={TOTAL * 6} update={(i, o) => {
      const n = Math.floor(i / 6), t = at(n); if (!t || !visible(n)) { o.scale.setScalar(0); return; }
      const k = i % 6, s = size(n), side = k % 2 ? 1 : -1;
      const length = traffic.trucks[n]?.kind === 'car' ? 4.2 : 8;
      const along = k < 2 ? length * 0.35 : k < 4 ? -length * 0.2 : -length * 0.37;
      if (traffic.trucks[n]?.kind === 'car' && k >= 4) { o.scale.setScalar(0); return; }
      o.position.set(t.x + Math.cos(t.heading) * along - Math.sin(t.heading) * side * s[0] / 2, 0.6, t.z + Math.sin(t.heading) * along + Math.cos(t.heading) * side * s[0] / 2);
      o.rotation.set(0, Math.PI / 2 - t.heading, 0);
      o.rotateX(t.wheelPhase); o.rotateZ(Math.PI / 2);
    }}><cylinderGeometry args={[0.55, 0.55, 0.4, 10]} /><meshStandardMaterial color="#252b2d" roughness={1} /></Particles>
    <Particles count={haulers.length * 12} update={(i, o) => {
      const t = haulers[Math.floor(i / 12)]; if (!t || !t.loaded) { o.scale.setScalar(0); return; }
      const k = i % 12, along = -3 + Math.floor(k / 4) * 1.2, side = (k % 2 ? 1 : -1) * 0.65;
      o.position.set(t.x + Math.cos(t.heading) * along - Math.sin(t.heading) * side, 3.85 + Math.floor(k / 2) % 2 * 0.5, t.z + Math.sin(t.heading) * along + Math.cos(t.heading) * side);
    }}><dodecahedronGeometry args={[0.42, 0]} /><meshStandardMaterial color="#72a13e" /></Particles>
  </group>;
}
