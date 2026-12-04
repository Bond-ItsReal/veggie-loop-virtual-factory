// Lightweight swept AABBs with a spatial grid; no rendering or physics dependency.
export type Box = { x: number; y: number; z: number; hx: number; hy: number; hz: number };
export type Body = Box & { id: number };
export type Ramp = { x0: number; x1: number; y0: number; y1: number; z: number; halfWidth: number };
const CELL = 24;
const EPS = 0.002;
export class CollisionWorld {
  boxes: Body[] = [];
  dynamic: Body[] = [];
  ramps: Ramp[] = [];
  private grid = new Map<string, Body[]>();
  private seen: number[] = [];
  private stamp = 0;
  add(box: Box) {
    const b = { ...box, id: this.boxes.length };
    this.boxes.push(b);
    for (let x = Math.floor((b.x - b.hx) / CELL); x <= Math.floor((b.x + b.hx) / CELL); x++)
      for (let z = Math.floor((b.z - b.hz) / CELL); z <= Math.floor((b.z + b.hz) / CELL); z++) {
        const key = `${x},${z}`;
        const list = this.grid.get(key);
        if (list) list.push(b); else this.grid.set(key, [b]);
      }
  }
  clear() { this.boxes.length = 0; this.grid.clear(); this.ramps.length = 0; }
  blocked(b: Box, skip = -1) {
    let hit = false;
    this.near(b, b.x, b.z, (o) => { if (o.id !== skip && overlaps(b, o)) hit = true; });
    return hit;
  }
  private near(b: Box, nx: number, nz: number, visit: (o: Body) => void) {
    const stamp = ++this.stamp;
    for (let x = Math.floor((Math.min(b.x, nx) - b.hx) / CELL); x <= Math.floor((Math.max(b.x, nx) + b.hx) / CELL); x++)
      for (let z = Math.floor((Math.min(b.z, nz) - b.hz) / CELL); z <= Math.floor((Math.max(b.z, nz) + b.hz) / CELL); z++) {
        const list = this.grid.get(`${x},${z}`);
        if (!list) continue;
        for (const o of list) if (this.seen[o.id] !== stamp) { this.seen[o.id] = stamp; visit(o); }
      }
    for (const o of this.dynamic) if (Math.abs(o.x - b.x) < b.hx + o.hx + Math.abs(nx - b.x) + 2 && Math.abs(o.z - b.z) < b.hz + o.hz + Math.abs(nz - b.z) + 2) visit(o);
  }
  /** Sweep each axis separately: no tunnelling, free tangential movement. */
  move(b: Box, dx: number, dy: number, dz: number, skip = -1) {
    for (const axis of ['x', 'z', 'y'] as const) {
      let delta = axis === 'x' ? dx : axis === 'z' ? dz : dy;
      const half = axis === 'x' ? 'hx' : axis === 'z' ? 'hz' : 'hy';
      const other1 = axis === 'x' ? 'z' : 'x';
      const other2 = axis === 'y' ? 'z' : 'y';
      const h1 = other1 === 'x' ? 'hx' : 'hz';
      const h2 = other2 === 'z' ? 'hz' : 'hy';
      this.near(b, b.x + (axis === 'x' ? delta : 0), b.z + (axis === 'z' ? delta : 0), (o) => {
        if (o.id === skip || Math.abs(b[other1] - o[other1]) >= b[h1] + o[h1] - EPS || Math.abs(b[other2] - o[other2]) >= b[h2] + o[h2] - EPS) return;
        const gap = delta > 0 ? o[axis] - o[half] - (b[axis] + b[half]) : o[axis] + o[half] - (b[axis] - b[half]);
        if (delta > 0 && gap >= -EPS && delta >= gap) delta = Math.max(0, gap - EPS);
        else if (delta < 0 && gap <= EPS && delta <= gap) delta = Math.min(0, gap + EPS);
      });
      b[axis] += delta;
    }
    b.y = Math.max(b.hy + 0.08, b.y);
  }
  floor(x: number, z: number, previous: number) {
    let y = 0.08;
    for (const r of this.ramps) {
      const f = (x - r.x0) / (r.x1 - r.x0);
      if (f < 0 || f > 1 || Math.abs(z - r.z) > r.halfWidth) continue;
      const height = r.y0 + f * (r.y1 - r.y0);
      if (height <= previous + 0.65) y = Math.max(y, height);
    }
    return y;
  }
}
export function overlaps(a: Box, b: Box) {
  return Math.abs(a.x - b.x) < a.hx + b.hx && Math.abs(a.y - b.y) < a.hy + b.hy && Math.abs(a.z - b.z) < a.hz + b.hz;
}
export function vehicleBox(x: number, z: number, heading: number, length = 8, width = 2.7): Box {
  return fillVehicleBox({ x, z, y: 2.25, hx: 0, hz: 0, hy: 2.15 }, x, z, heading, length, width);
}
export function fillVehicleBox(b: Box, x: number, z: number, heading: number, length = 8, width = 2.7) {
  b.x = x; b.z = z; b.y = 2.25; b.hy = 2.15;
  b.hx = Math.abs(Math.cos(heading)) * length / 2 + Math.abs(Math.sin(heading)) * width / 2; b.hz = Math.abs(Math.sin(heading)) * length / 2 + Math.abs(Math.cos(heading)) * width / 2; return b;
}
