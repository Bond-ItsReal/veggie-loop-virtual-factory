// One connected road graph for drawing, traffic, delivery placement and the mini-map.
export const ROAD_WIDTH = 18;
export const SIDEWALK_WIDTH = 2.5;
export const VEG_SHOP = { x: 145, z: -140 };
export const CITY = { x0: 165, x1: 765, z0: -280, z1: 280 };
export type Point = { x: number; z: number };
export interface Road { x1: number; z1: number; x2: number; z2: number; width: number; roundabout?: boolean }
export const RIVER = { x: 698, width: 34, z0: -330, z1: 330 };
export const ROUNDABOUTS = [{ x: 290, z: -100, radius: 26 }, { x: 460, z: 10, radius: 32 }, { x: 600, z: 140, radius: 25 }];
export const PARKS = [{ x: 450, z: 115, radius: 35 }, { x: 555, z: -145, radius: 28 }, { x: 530, z: 215, radius: 22 }];
export const PLAZA = { x: 490, z: -110, radius: 30 };
export const LANDMARKS = [
  { name: 'Tour des Jardins', kind: 'tower', x: 390, z: 155, radius: 15 },
  { name: 'Place de l’Horloge', kind: 'clock', x: PLAZA.x, z: PLAZA.z, radius: 9 },
  { name: 'Palais Botanique', kind: 'dome', x: 575, z: -10, radius: 19 },
  { name: 'Gare AgroLoop', kind: 'station', x: 590, z: -48, radius: 20 },
] as const;
export const BRIDGES = [{ x: RIVER.x, z: -240 }, { x: RIVER.x, z: 240 }];
type XY = readonly [number, number];
const raw: Road[] = [];
const entrances = ROUNDABOUTS.map(() => [] as number[]);
const point = (p: XY): Point => ({ x: p[0], z: p[1] });
const make = (a: Point, b: Point, width: number, roundabout = false): Road => ({ x1: a.x, z1: a.z, x2: b.x, z2: b.z, width, ...(roundabout ? { roundabout: true } : {}) });
/** Clip the three avenues around the green roundabout islands, never through them. */
function addLine(a: Point, b: Point, width: number) {
  let pieces = [make(a, b, width)];
  ROUNDABOUTS.forEach((c, index) => {
    const out: Road[] = [];
    for (const r of pieces) {
      const dx = r.x2 - r.x1, dz = r.z2 - r.z1, qx = r.x1 - c.x, qz = r.z1 - c.z;
      const A = dx * dx + dz * dz, B = 2 * (qx * dx + qz * dz), C = qx * qx + qz * qz - c.radius * c.radius;
      const discriminant = B * B - 4 * A * C;
      if (discriminant <= 0) { out.push(r); continue; }
      const lo = (-B - Math.sqrt(discriminant)) / (2 * A), hi = (-B + Math.sqrt(discriminant)) / (2 * A);
      if (hi <= 0 || lo >= 1) { out.push(r); continue; }
      for (const t of [lo, hi]) if (t >= 0 && t <= 1) entrances[index]?.push(Math.atan2(r.z1 + t * dz - c.z, r.x1 + t * dx - c.x));
      if (lo > 0) out.push(make({ x: r.x1, z: r.z1 }, { x: r.x1 + lo * dx, z: r.z1 + lo * dz }, width));
      if (hi < 1) out.push(make({ x: r.x1 + hi * dx, z: r.z1 + hi * dz }, { x: r.x2, z: r.z2 }, width));
    }
    pieces = out;
  });
  raw.push(...pieces);
}
function path(points: readonly XY[], width: number) { for (let i = 1; i < points.length; i++) { const a = points[i - 1], b = points[i]; if (a && b) addLine(point(a), point(b), width); } }
// Factory and market roads keep the existing waste-buying truck loop intact.
path([[-33,-30],[126,-30],[126,-140],[185,-140]],18);
path([[-28.5,10],[-28.5,-30]],18);
path([[92,0],[126,0],[185,0],[185,80]],18);
path([[126,-30],[126,0]],18);
path([[126,-70],[185,-70]],18);
path([[185,-140],[185,0]],18);
// Outer boulevard, including both river bridges. No dead ends in the city.
path([[185,-240],[380,-270],[650,-240],[745,-240],[765,-80],[745,240],[640,240],[420,280],[200,240],[185,80],[185,-240]],22);
// Three sweeping diagonal avenues, not an orthogonal grid.
path([[185,80],[290,-100],[650,-240]],24);
path([[220,-245.4],[460,10],[640,240]],24);
path([[200,240],[460,10],[650,-180],[660,-240]],22);
// Angled neighbourhood streets and a gently bending park avenue.
path([[185,-140],[290,-100],[420,-180],[540,-230]],16);
path([[185,80],[280,45],[350,65],[460,10]],14);
path([[185,80],[320,185],[400,205],[480,175],[600,140],[640,240]],18);
path([[650,-240],[620,-95],[640,-30],[600,140]],16);
path([[460,10],[525,25],[600,140]],14);
path([[290,-100],[350,-25],[460,10]],12);
path([[380,-270],[420,-180],[460,10]],14);
path([[200,240],[330,220],[420,280]],12);
// Roundabout rings use short chords and explicit entry nodes, so AI follows the same asphalt.
ROUNDABOUTS.forEach((c, index) => {
  const angles = [...Array.from({length:24},(_,i)=>i*Math.PI/12), ...(entrances[index] ?? [])]
    .map(a=>(a+Math.PI*2)%(Math.PI*2)).sort((a,b)=>a-b).filter((a,i,all)=>i===0 || Math.abs(a-(all[i-1]??0))>0.00001);
  angles.forEach((a,i)=>{ const b = angles[(i+1)%angles.length]; if(b===undefined)return;
    raw.push(make({x:c.x+Math.cos(a)*c.radius,z:c.z+Math.sin(a)*c.radius},{x:c.x+Math.cos(b)*c.radius,z:c.z+Math.sin(b)*c.radius},16,true));
  });
});
const cross = (ax:number,az:number,bx:number,bz:number) => ax*bz-az*bx;
const cuts = raw.map(()=>[0,1]);
for(let i=0;i<raw.length;i++)for(let j=i+1;j<raw.length;j++){
  const a=raw[i],b=raw[j]; if(!a||!b)continue;
  const ax=a.x2-a.x1,az=a.z2-a.z1,bx=b.x2-b.x1,bz=b.z2-b.z1,d=cross(ax,az,bx,bz);
  if(Math.abs(d)<0.000001)continue;
  const t=cross(b.x1-a.x1,b.z1-a.z1,bx,bz)/d,u=cross(b.x1-a.x1,b.z1-a.z1,ax,az)/d;
  if(t>=-0.000001&&t<=1.000001&&u>=-0.000001&&u<=1.000001){cuts[i]?.push(Math.max(0,Math.min(1,t)));cuts[j]?.push(Math.max(0,Math.min(1,u)));}
}
export const ROADS: Road[] = raw.flatMap((r,i)=>{
  const ts=(cuts[i]??[0,1]).sort((a,b)=>a-b).filter((t,k,a)=>k===0||t-(a[k-1]??0)>0.00001);
  return ts.slice(1).flatMap((t,k)=>{const s=ts[k]??0; if(Math.hypot(r.x2-r.x1,r.z2-r.z1)*(t-s)<0.1)return[];
    return [make({x:r.x1+(r.x2-r.x1)*s,z:r.z1+(r.z2-r.z1)*s},{x:r.x1+(r.x2-r.x1)*t,z:r.z1+(r.z2-r.z1)*t},r.width,r.roundabout)];});
});
export const ROAD_NODES: (Point & { neighbours:number[]; roundabout:boolean })[]=[];
const ids=new Map<string,number>();
function node(x:number,z:number,roundabout:boolean){const key=`${x.toFixed(3)},${z.toFixed(3)}`;const old=ids.get(key);if(old!==undefined)return old;
  const id=ROAD_NODES.length;ROAD_NODES.push({x,z,neighbours:[],roundabout});ids.set(key,id);return id;}
export const ROAD_EDGES=ROADS.map(r=>{const a=node(r.x1,r.z1,!!r.roundabout),b=node(r.x2,r.z2,!!r.roundabout);
  if(!ROAD_NODES[a]?.neighbours.includes(b))ROAD_NODES[a]?.neighbours.push(b);
  if(!ROAD_NODES[b]?.neighbours.includes(a))ROAD_NODES[b]?.neighbours.push(a);
  return {a,b,length:Math.hypot(r.x2-r.x1,r.z2-r.z1),width:r.width,roundabout:!!r.roundabout};});
export const INTERSECTIONS = ROAD_NODES.filter(n=>n.neighbours.length>2&&!n.roundabout);
export const ROAD_STRIPS = ROADS;
export const STRAIGHT_ROADS = ROADS.filter(r=>!r.roundabout);
export const segmentDistance = (x:number,z:number,r:Road) => {const dx=r.x2-r.x1,dz=r.z2-r.z1;const t=Math.max(0,Math.min(1,((x-r.x1)*dx+(z-r.z1)*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-r.x1-dx*t,z-r.z1-dz*t);};
export const onRoad=(x:number,z:number)=>ROADS.some(r=>segmentDistance(x,z,r)<=r.width/2);
export const inRiver=(x:number,z:number)=>Math.abs(x-RIVER.x)<RIVER.width/2&&z>RIVER.z0&&z<RIVER.z1&&!BRIDGES.some(b=>Math.abs(z-b.z)<11);
export const inReserved=(x:number,z:number,pad=0)=>inRiver(x,z)||ROUNDABOUTS.some(c=>Math.hypot(x-c.x,z-c.z)<c.radius-9+pad)||PARKS.some(p=>Math.hypot(x-p.x,z-p.z)<p.radius+pad)||Math.hypot(x-PLAZA.x,z-PLAZA.z)<PLAZA.radius+pad||LANDMARKS.some(p=>Math.hypot(x-p.x,z-p.z)<p.radius+pad);
export interface DeliveryPoint extends Point { name:string; color:string; side:1|-1; angle:number; width:number; style:'market'|'hotel'|'hospital'|'cafe'|'university'|'station'|'garden' }
function stop(name:string,x:number,z:number,color:string,side:1|-1=1,style:DeliveryPoint['style']='market'):DeliveryPoint{
  const r=ROADS.reduce((best,r)=>segmentDistance(x,z,r)<segmentDistance(x,z,best)?r:best,ROADS[0]??{x1:0,z1:0,x2:1,z2:0,width:18});
  const dx=r.x2-r.x1,dz=r.z2-r.z1,t=Math.max(0.15,Math.min(0.85,((x-r.x1)*dx+(z-r.z1)*dz)/(dx*dx+dz*dz)));
  return {name,x:r.x1+dx*t,z:r.z1+dz*t,color,side,style,angle:Math.atan2(dz,dx),width:r.width};
}
export const DELIVERY_POINTS:DeliveryPoint[]=[
  stop('City Veg Market',240,40,'#e03c31',1),stop('Farm Market',220,-140,'#3f8f3a',1),
  stop('Fertilizer Shop',300,160,'#8e44ad',1),stop('Garden Nursery',545,-190,'#f08a24',1,'garden'),
  stop('Organic Store',370,78,'#2f7fd1',1),stop('Hotel',280,-255,'#b7496c',-1,'hotel'),
  stop('Hospital Kitchen',746,-178,'#149b9a',1,'hospital'),stop('School Canteen',747,150,'#d29a16',-1,'university'),
  stop('Restaurant Row',285,254,'#d75b32',-1,'cafe'),stop('Community Garden',628,191,'#389350',-1,'garden'),
  stop('Supermarket',493,185,'#3979bd',1),
  stop('Cafe Terrace',397,-5,'#dd5c6b',1,'cafe'),stop('Riverside Hotel',655,240,'#338eab',1,'hotel'),
  stop('City Hospital Kitchen',465,273,'#22a794',1,'hospital'),stop('University Canteen',335,-147,'#c09d2c',-1,'university'),
  stop('Train Station Kiosk',628,-88,'#dc783f',-1,'station'),
];
export const MARKET=DELIVERY_POINTS[0]??{x:240,z:40};
export function deliveryBuilding(p:DeliveryPoint){const distance=p.width/2+9;return{x:p.x-Math.sin(p.angle)*p.side*distance,z:p.z+Math.cos(p.angle)*p.side*distance};}
export const LAYER_Y={ground:0,grass:0.01,road:0.03,junction:0.05,marking:0.07,pavement:0.22,water:-0.12} as const;
export interface Mark { x:number;z:number;w:number;d:number;angle:number }
export const ROAD_MARKS=(()=>{const white:Mark[]=[],yellow:Mark[]=[];
  for(const r of ROADS){if(r.roundabout)continue;const dx=r.x2-r.x1,dz=r.z2-r.z1,len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len,angle=Math.atan2(dz,dx);
    const put=(list:Mark[],t:number,side:number,w:number,d:number)=>list.push({x:r.x1+ux*t-uz*side,z:r.z1+uz*t+ux*side,w,d,angle});
    const safe=(t:number)=>!ROAD_NODES.some(n=>n.neighbours.length>2&&Math.hypot(r.x1+ux*t-n.x,r.z1+uz*t-n.z)<18)&&!ROUNDABOUTS.some(c=>Math.hypot(r.x1+ux*t-c.x,r.z1+uz*t-c.z)<c.radius+14);
    for(let t=18;t<len-18;t+=12)if(safe(t))put(yellow,t,0,4,0.3);
    for(const end of [0,len]){const x=r.x1+ux*end,z=r.z1+uz*end;if(!INTERSECTIONS.some(n=>Math.hypot(n.x-x,n.z-z)<0.01))continue;
      const t=end===0?15:len-15;if(t<6||t>len-6)continue;for(let k=-r.width/2+2;k<r.width/2-1;k+=2)put(white,t,k,3,1);}
  }return{white:white.filter(m=>!INTERSECTIONS.some(n=>Math.hypot(n.x-m.x,n.z-m.z)<12)),yellow};})();
