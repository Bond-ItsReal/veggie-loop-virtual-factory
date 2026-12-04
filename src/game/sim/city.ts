// Pure city layout: roads and delivery points. No React, no three.js.
export const ROAD_WIDTH = 18;
export const SIDEWALK_WIDTH = 2.5;
export const VEG_SHOP = { x: 190, z: -70 };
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
  { x1: 126, z1: -70, x2: 126, z2: -30 },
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
];
