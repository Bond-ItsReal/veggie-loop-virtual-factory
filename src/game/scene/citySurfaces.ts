import * as THREE from 'three';
import polygonClipping, { type MultiPolygon, type Polygon } from 'polygon-clipping';
import { ROADS, ROAD_NODES, type Road, LAYER_Y } from '../sim/city';
/** Union the road footprint once. A single triangulated mesh has no coplanar road seams. */
function footprint(r:Road, extra:number):Polygon {
  const dx=r.x2-r.x1,dz=r.z2-r.z1,len=Math.hypot(dx,dz),w=r.width/2+extra;
  const nx=-dz/len*w,nz=dx/len*w,ex=dx/len*0.02,ez=dz/len*0.02;
  return [[[r.x1+nx-ex,r.z1+nz-ez],[r.x2+nx+ex,r.z2+nz+ez],[r.x2-nx+ex,r.z2-nz+ez],[r.x1-nx-ex,r.z1-nz-ez],[r.x1+nx-ex,r.z1+nz-ez]]];
}
function geom(polygons:MultiPolygon,height:number){
  const shapes=polygons.map(poly=>{
    const ring=poly[0]??[];const shape=new THREE.Shape(ring.map(p=>new THREE.Vector2(p[0],-p[1])));
    for(const hole of poly.slice(1))shape.holes.push(new THREE.Path(hole.map(p=>new THREE.Vector2(p[0],-p[1]))));
    return shape;
  });
  const g=new THREE.ShapeGeometry(shapes);g.rotateX(-Math.PI/2);g.translate(0,height,0);return g;
}
export function citySurfaces(){
  const roadPolys=ROADS.map(r=>footprint(r,0)), edgePolys=ROADS.map(r=>footprint(r,2.5));
  for(const node of ROAD_NODES){const w=Math.max(...ROADS.filter(r=>Math.hypot(r.x1-node.x,r.z1-node.z)<0.01||Math.hypot(r.x2-node.x,r.z2-node.z)<0.01).map(r=>r.width/2));
    for(const [list,extra] of [[roadPolys,0],[edgePolys,2.5]] as const){const ring=Array.from({length:17},(_,i)=>[node.x+Math.cos(i*Math.PI/8)*(w+extra),node.z+Math.sin(i*Math.PI/8)*(w+extra)] as [number,number]);list.push([ring]);}}
  // Quantize once and close rings exactly; nearly coincident floating-point vertices upset clipping.
  for(const poly of [...roadPolys,...edgePolys])for(const ring of poly){
    for(const p of ring){p[0]=Math.round(p[0]*1000)/1000;p[1]=Math.round(p[1]*1000)/1000;}
    const first=ring[0];if(first)ring[ring.length-1]=[first[0],first[1]];
  }
  const first=roadPolys[0],wide=edgePolys[0];if(!first||!wide)return {road:new THREE.BufferGeometry(),pavement:new THREE.BufferGeometry()};
  const road=polygonClipping.union(first,...roadPolys.slice(1));
  const pavement=polygonClipping.difference(polygonClipping.union(wide,...edgePolys.slice(1)),road);
  return {road:geom(road,LAYER_Y.road),pavement:geom(pavement,LAYER_Y.pavement)};
}
