import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { CITY, DELIVERY_POINTS, ROADS, VEG_SHOP, LAYER_Y, ROAD_MARKS, segmentDistance, deliveryBuilding, inReserved, type DeliveryPoint, type Mark } from "../sim/city";
import { DOCK, LOAD_RADIUS, SELL_RADIUS } from "../sim/factory";
import { sim, ui, useUI, pedestrians } from "../state";
import { Particles } from "./Particles";
import { Traffic } from "./Traffic";
import { citySurfaces } from "./citySurfaces";
import { CityLandmarks } from "./CityLandmarks";
import { Ring, Sign } from "./World";
import { bubbleTexture, rnd, windowTexture } from "./textures";

const BUILDING_COLORS = ["#f3c9a5", "#c9dff0", "#f2e2a0", "#d8c4e8", "#bfe3c8", "#f0b9b0", "#e9e4d8"];
const SHIRTS = ["#e03c31", "#2f7fd1", "#f2b705", "#3f8f3a", "#8e44ad", "#f08a24"];
const LEAVES = ["#3f8f3a", "#4c9a2a", "#2f7a35"];
const PER_SHOP = 8;
type Box = { x: number; z: number; w: number; d: number; h: number; angle: number };
/** District-height buildings and avenue trees are placed outside buffered road footprints. */
function layout() {
  const buildings: Box[] = [], trees: [number,number][] = [], lamps: [number,number][] = [];
  const clear=(x:number,z:number,pad:number)=>!inReserved(x,z,pad)&&!ROADS.some(r=>segmentDistance(x,z,r)<r.width/2+pad+3)
    &&!DELIVERY_POINTS.some(p=>{const b=deliveryBuilding(p);return Math.hypot(x-b.x,z-b.z)<pad+14;})
    &&!(Math.abs(x-VEG_SHOP.x)<25+pad&&Math.abs(z-VEG_SHOP.z-16)<25+pad);
  let n=0;
  for(let x=CITY.x0+18;x<CITY.x1+25;x+=24)for(let z=CITY.z0-12;z<CITY.z1+25;z+=24){
    const i=n++, px=x+(rnd(i,1)-0.5)*13,pz=z+(rnd(i,2)-0.5)*13;
    const w=11+rnd(i,3)*7,d=10+rnd(i,4)*6,pad=Math.hypot(w,d)/2;
    if(!clear(px,pz,pad))continue;
    const centre=Math.hypot(px-460,(pz-10)*0.8),h=centre<150?20+rnd(i,5)*27:centre<240?13+rnd(i,5)*15:6+rnd(i,5)*10;
    const road=ROADS.reduce((a,b)=>segmentDistance(px,pz,b)<segmentDistance(px,pz,a)?b:a,ROADS[0]??{x1:0,z1:0,x2:1,z2:0,width:18});
    buildings.push({x:px,z:pz,w,d,h,angle:Math.atan2(road.z2-road.z1,road.x2-road.x1)});
  }
  const streetClear=(x:number,z:number)=>!inReserved(x,z,1)&&!buildings.some(b=>Math.hypot(x-b.x,z-b.z)<Math.hypot(b.w,b.d)/2+2)
    &&!DELIVERY_POINTS.some(p=>{const b=deliveryBuilding(p);return Math.hypot(x-b.x,z-b.z)<13;})&&!(Math.abs(x-VEG_SHOP.x)<24&&Math.abs(z-VEG_SHOP.z-16)<20);
  for(const r of ROADS){if(r.roundabout)continue;const len=Math.hypot(r.x2-r.x1,r.z2-r.z1),dx=(r.x2-r.x1)/len,dz=(r.z2-r.z1)/len;
    for(let t=20;t<len-20;t+=24)for(const side of [-1,1]){const distance=r.width/2+1.5,x=r.x1+dx*t-dz*side*distance,z=r.z1+dz*t+dx*side*distance;
      if(streetClear(x,z)){trees.push([x,z]);lamps.push([x+dx*5,z+dz*5]);}}
  }
  return { buildings, trees, lamps };
}

const FLAT = -Math.PI / 2;
const placeMark = (list: Mark[]) => (i: number, o: THREE.Object3D) => {
  const m = list[i]; if (!m) return;
  o.position.set(m.x, LAYER_Y.marking, m.z); o.rotation.set(FLAT, 0, -m.angle); o.scale.set(m.w, m.d, 1);
};
const placeWhite = placeMark(ROAD_MARKS.white), placeYellow = placeMark(ROAD_MARKS.yellow);

const spot = (i: number) => {
  const pi = Math.floor(i / PER_SHOP);
  const p = DELIVERY_POINTS[pi];
  const k = i % PER_SHOP;
  if(!p)return{pi,x:0,z:0};
  const b=deliveryBuilding(p),along=-6+(k%4)*4,across=-4.5+Math.floor(k/4)*1.3;
  return{pi,x:b.x+Math.cos(p.angle)*along-Math.sin(p.angle)*p.side*across,z:b.z+Math.sin(p.angle)*along+Math.cos(p.angle)*p.side*across};
};
const hop = (i: number, pi: number, t: number) =>
  sim.truck.thanks > 0 && sim.truck.thanksAt === pi ? Math.abs(Math.sin(t * 6 + i)) * 0.7 : 0;
const selling = () => ui.get().mode === "truck" && sim.truck.cargo > 0;

export function City() {
  const { evening } = useUI();
  const bubbles = useRef<THREE.Group>(null);
  const beacons = useRef<(THREE.Group | null)[]>([]);
  const { buildings, trees, lamps } = useMemo(layout, []);
  const surfaces = useMemo(citySurfaces, []);
  const tex = useMemo(() => ({ windows: windowTexture(), bubble: bubbleTexture() }), []);
  // Flat asphalt everywhere; painted lines are separate decals drawn after the road.
  const windowMat=useRef<THREE.MeshStandardMaterial>(null);
  const mats = useMemo(() => {
    const paint = (color: string) => new THREE.MeshBasicMaterial({ color, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    return { road: new THREE.MeshLambertMaterial({ color: "#4a4d52" }), white: paint("#f1efe6"), yellow: paint("#f2c230"), pavement: new THREE.MeshLambertMaterial({ color: "#b9c0c4" }) };
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if(windowMat.current)windowMat.current.emissiveIntensity=ui.get().evening?0.6:0;
    const b = bubbles.current;
    const p = DELIVERY_POINTS[sim.truck.thanksAt];
    if (b && p) {
      b.visible = sim.truck.thanks > 0;
      const at=deliveryBuilding(p);
      b.position.set(at.x, Math.sin(t * 4) * 0.15, at.z);
      b.rotation.y=-p.angle;
      b.scale.z = p.side;
    }
    beacons.current.forEach((g, i) => {
      if (!g) return;
      const k = i === sim.truck.target ? 1.7 + Math.sin(t * 5) * 0.4 : 1;
      g.scale.set(k, 1, k);
    });
  });

  return (
    <group>
      <mesh geometry={surfaces.road} material={mats.road} />
      <mesh geometry={surfaces.pavement} material={mats.pavement} userData={{ walkable: true }} />
      <Particles static renderOrder={1} count={ROAD_MARKS.white.length} update={placeWhite}>
        <planeGeometry args={[1,1]} /><primitive object={mats.white} attach="material" />
      </Particles>
      <Particles static renderOrder={1} count={ROAD_MARKS.yellow.length} update={placeYellow}>
        <planeGeometry args={[1,1]} /><primitive object={mats.yellow} attach="material" />
      </Particles>
      <CityLandmarks />

      <Particles
        static maxDistance={570} count={buildings.length}
        colors={BUILDING_COLORS}
        update={(i, o) => {
          const b = buildings[i];
          if (!b) return;
          o.position.set(b.x, b.h / 2, b.z);
          o.scale.set(b.w, b.h, b.d); o.rotation.y = -b.angle;
        }}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial ref={windowMat} map={tex.windows} emissive="#ffe1a1" emissiveMap={tex.windows} emissiveIntensity={0} roughness={0.8} />
      </Particles>

      <Particles static maxDistance={570} count={buildings.length} update={(i,o)=>{const b=buildings[i];if(!b)return;
        o.position.set(b.x,b.h+0.6,b.z);o.rotation.y=-b.angle+Math.PI/4;o.scale.set(b.w*0.72,2.4,b.d*0.72);
      }}><coneGeometry args={[1,1,4]} /><meshLambertMaterial color="#647981" /></Particles>
      <Particles static maxDistance={250} count={buildings.length*2} update={(i,o)=>{const b=buildings[Math.floor(i/2)];if(!b)return;const side=i%2?-1:1;
        o.position.set(b.x-Math.sin(b.angle)*(b.d/2+0.4),b.h*(side===1?0.35:0.65),b.z+Math.cos(b.angle)*(b.d/2+0.4));o.rotation.y=-b.angle;o.scale.set(b.w*0.8,0.16,1.4);
      }}><boxGeometry args={[1,1,1]} /><meshLambertMaterial color="#e8dcc7" /></Particles>

      {/* Roof chimneys and shop awnings share one batch per part. */}
      <Particles static maxDistance={320} count={buildings.length} update={(i,o)=>{const b=buildings[i];if(!b)return;o.position.set(b.x+2,b.h+2,b.z);o.scale.set(1.4,2.8,1.4);}}>
        <boxGeometry args={[1,1,1]} /><meshLambertMaterial color="#bb9d8d" />
      </Particles>
      <Particles static maxDistance={280} count={buildings.length} colors={SHIRTS} update={(i,o)=>{const b=buildings[i];if(!b||b.h>22){o.scale.setScalar(0);return;}
        o.position.set(b.x-Math.sin(b.angle)*(b.d/2+1),3,b.z+Math.cos(b.angle)*(b.d/2+1));o.rotation.set(0.15,-b.angle,0);o.scale.set(b.w*0.85,0.12,2.3);
      }}><boxGeometry args={[1,1,1]} /><meshLambertMaterial /></Particles>
      <group userData={{dynamic:true}}>
        <Particles maxDistance={250} count={pedestrians.length} colors={SHIRTS} update={(i,o)=>{const p=pedestrians[i];if(p){o.position.set(p.x,1.2,p.z);o.rotation.y=p.heading;}}}>
          <boxGeometry args={[0.6,0.75,0.35]} /><meshLambertMaterial />
        </Particles>
        <Particles maxDistance={250} count={pedestrians.length} update={(i,o)=>{const p=pedestrians[i];if(p)o.position.set(p.x,1.85,p.z);}}>
          <sphereGeometry args={[0.25,8,6]} /><meshLambertMaterial color="#c8916d" />
        </Particles>
        <Particles maxDistance={250} count={pedestrians.length*2} update={(i,o)=>{const p=pedestrians[Math.floor(i/2)];if(!p)return;const side=i%2?1:-1;o.position.set(p.x+Math.cos(p.heading)*side*0.16,0.6,p.z-Math.sin(p.heading)*side*0.16);o.rotation.set(p.moving?Math.sin(p.phase*6)*0.4*side:0,p.heading,0);}}>
          <boxGeometry args={[0.2,0.85,0.24]} /><meshLambertMaterial color="#50565c" />
        </Particles>
      </group>

      {/* trees */}
      <Particles static maxDistance={420} count={trees.length} update={(i, o) => o.position.set(trees[i]?.[0] ?? 0, 1.2, trees[i]?.[1] ?? 0)}>
        <cylinderGeometry args={[0.3, 0.4, 2.4, 6]} />
        <meshStandardMaterial color="#6b4423" roughness={0.9} />
      </Particles>
      <Particles
        static maxDistance={420} count={trees.length}
        colors={LEAVES}
        update={(i, o) => {
          o.position.set(trees[i]?.[0] ?? 0, 4.4, trees[i]?.[1] ?? 0);
          o.scale.setScalar(0.8 + rnd(i, 9) * 0.5);
        }}
      >
        <coneGeometry args={[2, 4.6, 7]} />
        <meshStandardMaterial roughness={0.9} />
      </Particles>

      {/* street lights */}
      <Particles static maxDistance={420} count={lamps.length} update={(i, o) => o.position.set(lamps[i]?.[0] ?? 0, 3, lamps[i]?.[1] ?? 0)}>
        <cylinderGeometry args={[0.12, 0.16, 6, 6]} />
        <meshStandardMaterial color="#39424b" roughness={0.6} />
      </Particles>
      <Particles static maxDistance={420} count={lamps.length} update={(i, o) => o.position.set(lamps[i]?.[0] ?? 0, 6.1, lamps[i]?.[1] ?? 0)}>
        <boxGeometry args={[0.6, 0.25, 1.8]} />
        <meshBasicMaterial color={evening ? "#ffdb82" : "#c6c8b6"} />
      </Particles>

      {/* delivery points: a stall, a glowing beacon and a stop ring each */}
      {DELIVERY_POINTS.map((p, i) => (
        <group key={p.name}>
          <group position={[deliveryBuilding(p).x, 0, deliveryBuilding(p).z]} rotation={[0, -p.angle+(p.side === 1 ? 0 : Math.PI), 0]}>
            {p.style !== 'market' && <>
              <mesh position={[0,p.style==='hotel'?6:3,3]}>
                <boxGeometry args={[12,p.style==='hotel'?12:6,8]} /><meshLambertMaterial color={p.color} map={tex.windows} />
              </mesh>
              <mesh position={[0,p.style==='hotel'?12.6:6.6,3]} rotation={[0,Math.PI/4,0]}>
                <coneGeometry args={[8,2,4]} /><meshLambertMaterial color="#647981" />
              </mesh>
            </>}
            <mesh position={[0, 0.7, 0]}>
              <boxGeometry args={[9, 1.4, 2.4]} />
              <meshStandardMaterial color="#b9773b" roughness={0.8} />
            </mesh>
            <mesh position={[0, 3.3, 0]} rotation={[0.25, 0, 0]}>
              <boxGeometry args={[10, 0.2, 3.6]} />
              <meshStandardMaterial color={p.color} roughness={0.7} />
            </mesh>
            {[-4.4, 4.4].map((x) => (
              <mesh key={x} position={[x, 1.7, 1]}>
                <boxGeometry args={[0.2, 3.4, 0.2]} />
                <meshStandardMaterial color="#6b4423" />
              </mesh>
            ))}
            <Sign title={p.name.toUpperCase()} sub="AgroLoop delivery" w={11} position={[0, 5, -1.3]} rotation={[0, Math.PI, 0]} />
            <group ref={(g) => { beacons.current[i] = g; }} position={[0, 0, 3]}>
              <mesh position={[0, 26, 0]}>
                <cylinderGeometry args={[0.9, 0.9, 40, 10, 1, true]} />
                <meshBasicMaterial color={p.color} transparent opacity={0.45} depthWrite={false} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, 47, 0]}>
                <octahedronGeometry args={[2.2]} />
                <meshBasicMaterial color={p.color} />
              </mesh>
            </group>
          </group>
          <Ring x={p.x} z={p.z} r={SELL_RADIUS} on={selling} />
        </group>
      ))}

      {/* people at every delivery point */}
      <Particles
        count={DELIVERY_POINTS.length * PER_SHOP}
        colors={SHIRTS}
        update={(i, o, t) => {
          const s = spot(i);
          o.position.set(s.x, 0.85 + hop(i, s.pi, t), s.z);
        }}
      >
        <capsuleGeometry args={[0.36, 0.95, 4, 10]} />
        <meshStandardMaterial roughness={0.8} />
      </Particles>
      <Particles
        count={DELIVERY_POINTS.length * PER_SHOP}
        update={(i, o, t) => {
          const s = spot(i);
          o.position.set(s.x, 1.95 + hop(i, s.pi, t), s.z);
        }}
      >
        <sphereGeometry args={[0.3, 12, 10]} />
        <meshStandardMaterial color="#c68a5e" roughness={0.8} />
      </Particles>
      <group ref={bubbles} visible={false}>
        {([[-6, -8.5], [0, 7.3], [6, -8.5]] as const).map(([x, z]) => (
          <sprite key={x} position={[x, 4.2, z]} scale={[3.4, 1.7, 1]}>
            <spriteMaterial map={tex.bubble} />
          </sprite>
        ))}
      </group>

      <group position={[VEG_SHOP.x, 0, VEG_SHOP.z + 16]}>
        <mesh position={[0, 2.5, 0]}><boxGeometry args={[12, 5, 6]} /><meshStandardMaterial color="#d3e6c0" /></mesh>
        <mesh position={[0, 5.2, 0]}><boxGeometry args={[14, 0.35, 8]} /><meshStandardMaterial color="#389350" /></mesh>
        <Sign title="VEGETABLE SHOP" sub="waste collection" w={11} position={[0, 4, -3.1]} rotation={[0, Math.PI, 0]} />
        <mesh position={[0, 3.4, -4.6]} rotation={[0.14, 0, 0]}><boxGeometry args={[13, 0.18, 4]} /><meshStandardMaterial color="#389350" roughness={1} /></mesh>
        <Particles static count={6} update={(i, o) => o.position.set(-4 + (i % 3) * 4, 0.45, i < 3 ? -4 : -5.5)}>
          <boxGeometry args={[2.5, 0.9, 1.2]} /><meshStandardMaterial color="#b9773b" roughness={1} />
        </Particles>
        <Particles static count={36} colors={LEAVES} update={(i, o) => o.position.set(-4.7 + (i % 3) * 0.7 + Math.floor(i / 6) % 3 * 4, 1, -4 + Math.floor(i / 3) % 2 * 0.4 - Math.floor(i / 18) * 1.5)}>
          <dodecahedronGeometry args={[0.32, 0]} /><meshStandardMaterial roughness={1} />
        </Particles>
        <group position={[-9, 0, 0]} userData={{ decoration: true }}>
          <mesh position={[0, 20, 0]}><cylinderGeometry args={[0.65, 0.65, 36, 8, 1, true]} /><meshBasicMaterial color="#389350" transparent opacity={0.4} depthWrite={false} side={THREE.DoubleSide} /></mesh>
          <mesh position={[0, 39, 0]}><octahedronGeometry args={[2]} /><meshBasicMaterial color="#389350" /></mesh>
        </group>
        <Particles count={30} colors={LEAVES} update={(i, o) => {
          o.position.set(-4 + (i % 6) * 1.6, 0.3 + Math.floor(i / 6) * 0.15, -5 - Math.floor(i / 6) * 0.35);
        }}><dodecahedronGeometry args={[0.5, 0]} /><meshStandardMaterial roughness={1} /></Particles>
      </group>
      <group position={[VEG_SHOP.x+23,0,VEG_SHOP.z+24]}>
        <Particles static count={4} update={(i,o)=>{o.position.set((i%2)*13,1,Math.floor(i/2)*10);}}><boxGeometry args={[8,2,3]} /><meshLambertMaterial color="#b89c76" /></Particles>
        <Particles static count={4} colors={SHIRTS} update={(i,o)=>{o.position.set((i%2)*13,3.5,Math.floor(i/2)*10);o.rotation.x=0.12;}}><boxGeometry args={[9,0.15,5]} /><meshLambertMaterial /></Particles>
        <Sign title="MARCHÉ AGROLOOP" sub="fresh produce" w={15} position={[6,5,-3]} rotation={[0,Math.PI,0]} />
      </group>
      <Traffic />
      <Ring x={DOCK.x} z={DOCK.z} r={LOAD_RADIUS} on={() => ui.get().mode === "truck" && sim.truck.cargo === 0 && sim.bagsAtDock > 0} />
    </group>
  );
}
