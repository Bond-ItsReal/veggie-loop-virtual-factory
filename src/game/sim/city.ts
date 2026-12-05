// Pure city layout: roads and delivery points. No React, no three.js.
export const ROAD_WIDTH = 18;
export const SIDEWALK_WIDTH = 2.5;
export const VEG_SHOP = { x: 145, z: -140 };
export const MARKET = { x: 240, z: 0 };
/** Avenues run along x, streets along z; together they form the city grid. */
export const AVENUES_Z = [-280, -210, -140, -70, 0, 70, 140, 210, 280] as const;
export const STREETS_X = [165, 215, 265, 315, 365, 415, 465, 515, 565, 615, 665, 715, 765] as const;
export const CITY = { x0: 165, x1: 765, z0: -280, z1: 280 };

export interface Road {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}
export const ROADS: Road[] = [
  { x1: -33, z1: -30, x2: 126, z2: -30 },
  { x1: -28.5, z1: -30, x2: -28.5, z2: 10 },
  { x1: 126, z1: -140, x2: 126, z2: 0 },
  { x1: 126, z1: -140, x2: 165, z2: -140 },
  { x1: 126, z1: -70, x2: 165, z2: -70 },
  { x1: 92, z1: 0, x2: CITY.x0, z2: 0 },
  ...AVENUES_Z.map((z) => ({ x1: CITY.x0, z1: z, x2: CITY.x1, z2: z })),
  ...STREETS_X.map((x) => ({ x1: x, z1: CITY.z0, x2: x, z2: CITY.z1 })),
];

export interface DeliveryPoint {
  name: string;
  x: number;
  z: number;
  color: string;
  /** Which side of the road the shop stands on (+1 = towards +z). */
  side: 1 | -1;
}
export const DELIVERY_POINTS: DeliveryPoint[] = [
  { name: "City Veg Market", ...MARKET, color: "#e03c31", side: 1 },
  { name: "Farm Market", x: 190, z: -140, color: "#3f8f3a", side: 1 },
  { name: "Fertilizer Shop", x: 290, z: 140, color: "#8e44ad", side: -1 },
  { name: "Garden Nursery", x: 440, z: -70, color: "#f08a24", side: 1 },
  { name: "Organic Store", x: 390, z: 70, color: "#2f7fd1", side: -1 },
  { name: "Hotel", x: 190, z: -280, color: "#b7496c", side: -1 },
  { name: "Hospital Kitchen", x: 740, z: -280, color: "#149b9a", side: -1 },
  { name: "School Canteen", x: 740, z: 280, color: "#d29a16", side: 1 },
  { name: "Restaurant Row", x: 190, z: 280, color: "#d75b32", side: 1 },
  { name: "Community Garden", x: 740, z: 0, color: "#389350", side: 1 },
  { name: "Supermarket", x: 490, z: 210, color: "#3979bd", side: 1 },
];

/** Cut every road at cross streets, including the factory/shop links. */
export const INTERSECTIONS = ROADS.flatMap((a) => a.z1 === a.z2 ? ROADS.flatMap((b) =>
  b.x1 === b.x2 && b.x1 >= a.x1 && b.x1 <= a.x2 && a.z1 >= b.z1 && a.z1 <= b.z2
    ? [{ x: b.x1, z: a.z1 }] : []) : []);
/** Road surfaces end at each junction edge, avoiding overlapping coplanar mats. */
export const ROAD_STRIPS: Road[] = ROADS.flatMap((r) => {
  const horizontal = r.z1 === r.z2;
  const start = horizontal ? r.x1 : r.z1, end = horizontal ? r.x2 : r.z2;
  const cuts = INTERSECTIONS.filter(p => horizontal ? p.z === r.z1 && p.x >= start && p.x <= end : p.x === r.x1 && p.z >= start && p.z <= end)
    .map(p => horizontal ? p.x : p.z).sort((a, b) => a - b);
  const out: Road[] = [];
  let cursor = start;
  const add = (a: number, b: number) => { if (b > a) out.push(horizontal ? { x1: a, z1: r.z1, x2: b, z2: r.z2 } : { x1: r.x1, z1: a, x2: r.x2, z2: b }); };
  for (const cut of cuts) { add(cursor, Math.max(start, cut - ROAD_WIDTH / 2)); cursor = Math.max(cursor, cut + ROAD_WIDTH / 2); }
  add(cursor, end);
  return out;
});
export const STRAIGHT_ROADS: Road[] = ROADS.flatMap((r) => {
  const horizontal = r.z1 === r.z2;
  const start = horizontal ? r.x1 : r.z1, end = horizontal ? r.x2 : r.z2;
  const cuts = INTERSECTIONS.filter(p => horizontal ? p.z === r.z1 && p.x >= start && p.x <= end : p.x === r.x1 && p.z >= start && p.z <= end)
    .map(p => horizontal ? p.x : p.z).sort((a, b) => a - b);
  const out: Road[] = [];
  let cursor = start;
  const add = (a: number, b: number) => { if (b > a) out.push(horizontal ? { x1: a, z1: r.z1, x2: b, z2: r.z2 } : { x1: r.x1, z1: a, x2: r.x2, z2: b }); };
  for (const cut of cuts) { add(cursor, Math.max(start, cut - ROAD_WIDTH / 2 - SIDEWALK_WIDTH)); cursor = Math.max(cursor, cut + ROAD_WIDTH / 2 + SIDEWALK_WIDTH); }
  add(cursor, end);
  return out;
});
export const onRoad = (x: number, z: number) => ROADS.some(r => r.z1 === r.z2
  ? x >= r.x1 - ROAD_WIDTH / 2 && x <= r.x2 + ROAD_WIDTH / 2 && Math.abs(z - r.z1) <= ROAD_WIDTH / 2
  : z >= r.z1 - ROAD_WIDTH / 2 && z <= r.z2 + ROAD_WIDTH / 2 && Math.abs(x - r.x1) <= ROAD_WIDTH / 2);
