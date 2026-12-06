import { Suspense, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import fountainAsset from '@/assets/models/plaza-fountain.glb.asset.json';
import * as THREE from 'three';
import { BRIDGES, PARKS, PLAZA, RIVER, ROUNDABOUTS } from '../sim/city';
import { Particles } from './Particles';
import { Sign } from './World';
const GREEN=['#499154','#73a66b','#8bb775'];
const parkTrees = PARKS.flatMap(p=>Array.from({length:12},(_,i)=>({x:p.x+Math.cos(i*Math.PI/6)*(p.radius-6),z:p.z+Math.sin(i*Math.PI/6)*(p.radius-6)})));
const riverTrees=Array.from({length:38},(_,i)=>({x:RIVER.x+(i%2?1:-1)*(RIVER.width/2+6),z:-300+Math.floor(i/2)*33})).filter(p=>!BRIDGES.some(b=>Math.abs(p.z-b.z)<20));
const trees=[...parkTrees,...riverTrees];
const benches=PARKS.flatMap(p=>Array.from({length:4},(_,i)=>({x:p.x+Math.cos(i*Math.PI/2)*(p.radius-10),z:p.z+Math.sin(i*Math.PI/2)*(p.radius-10),angle:i*Math.PI/2})));
/** Normalize the licensed fountain once; its explicit simple collider does not depend on loading. */
function PlazaFountain(){
  const {scene}=useGLTF(fountainAsset.url);
  const object=useMemo(()=>{const clone=scene.clone(true);const bounds=new THREE.Box3().setFromObject(clone),size=bounds.getSize(new THREE.Vector3()),centre=bounds.getCenter(new THREE.Vector3());
    const scale=14/Math.max(size.x,size.z);clone.scale.setScalar(scale);clone.position.set(-centre.x*scale,-bounds.min.y*scale,-centre.z*scale);return clone;},[scene]);
  return <group position={[PLAZA.x,0,PLAZA.z]} userData={{decoration:true}}><primitive object={object} /></group>;
}
/** Low-poly landmark silhouettes, open parks and a river; no reflective water or local shadow lights. */
export function CityLandmarks(){
  const water=useMemo(()=>new THREE.MeshLambertMaterial({color:'#69b9bd',side:THREE.DoubleSide}),[]);
  return <group>
    <mesh position={[RIVER.x,-0.12,0]} rotation={[-Math.PI/2,0,0]} material={water}>
      <planeGeometry args={[RIVER.width,660]} />
    </mesh>
    {[-1,1].map(side=><mesh key={side} position={[RIVER.x+side*(RIVER.width/2+1.5),0.015,0]} rotation={[-Math.PI/2,0,0]} userData={{walkable:true}}>
      <planeGeometry args={[3,660]} /><meshLambertMaterial color="#b8c5b3" />
    </mesh>)}
    {BRIDGES.map((b,i)=><group key={i}>
      <mesh position={[b.x,-0.18,b.z]} userData={{walkable:true}}><boxGeometry args={[RIVER.width+8,0.34,22]} /><meshLambertMaterial color="#c2c3b8" /></mesh>
      {[-1,1].map(side=><group key={side}>
        <mesh position={[b.x,0.65,b.z+side*12.5]}><boxGeometry args={[RIVER.width+8,1.3,0.5]} /><meshStandardMaterial color="#d3cdbc" roughness={1} /></mesh>
        {[-14,0,14].map(x=><mesh key={x} position={[b.x+x,0.9,b.z+side*12.5]}><boxGeometry args={[1,1.8,1]} /><meshStandardMaterial color="#ded8c6" /></mesh>)}
      </group>)}
    </group>)}
    {ROUNDABOUTS.map((c,i)=><group key={i} position={[c.x,0,c.z]}>
      <mesh position={[0,0.18,0]}><cylinderGeometry args={[c.radius-11,c.radius-11,0.36,24]} /><meshStandardMaterial color="#698c55" roughness={1} /></mesh>
      <mesh position={[0,0.4,0]}><cylinderGeometry args={[4,4.6,0.4,16]} /><meshStandardMaterial color="#c9c5b2" /></mesh>
      <mesh position={[0,2.8,0]}><cylinderGeometry args={[0.8,1.6,5,8]} /><meshStandardMaterial color="#c8c7bb" /></mesh>
      <mesh position={[0,5.8,0]}><sphereGeometry args={[1.7,8,6]} /><meshLambertMaterial color="#cfb35b" /></mesh>
      <Particles static count={8} colors={GREEN} update={(k,o)=>{const a=k*Math.PI/4;o.position.set(Math.cos(a)*(c.radius-15),1,Math.sin(a)*(c.radius-15));}}>
        <dodecahedronGeometry args={[1.8,0]} /><meshLambertMaterial />
      </Particles>
    </group>)}
    {PARKS.map((p,i)=><group key={i} position={[p.x,0,p.z]} userData={{walkable:true}}>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.01,0]}><circleGeometry args={[p.radius,32]} /><meshLambertMaterial color="#83aa61" /></mesh>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.025,0]}><ringGeometry args={[p.radius-12,p.radius-9,32]} /><meshLambertMaterial color="#d7cbb7" /></mesh>
      <mesh position={[0,0.026,0]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[3,p.radius*2]} /><meshLambertMaterial color="#d7cbb7" /></mesh>
    </group>)}
    <mesh position={[PLAZA.x,0.018,PLAZA.z]} rotation={[-Math.PI/2,0,0]} userData={{walkable:true}}>
      <circleGeometry args={[PLAZA.radius,32]} /><meshLambertMaterial color="#d8cbbb" />
    </mesh>
    <Suspense fallback={null}><PlazaFountain /></Suspense>
    {/* The tall steel tower has a tapered silhouette and open legs. */}
    <group position={[390,0,155]}>
      {[-1,1].flatMap(sx=>[-1,1].map(sz=><mesh key={`${sx},${sz}`} position={[sx*5,25,sz*5]} rotation={[sz*0.14,0,-sx*0.14]}>
        <boxGeometry args={[1.4,51,1.4]} /><meshStandardMaterial color="#627c7a" roughness={0.75} />
      </mesh>))}
      {[14,30,46].map((y,i)=><mesh key={y} position={[0,y,0]}><boxGeometry args={[18-i*5,1,18-i*5]} /><meshStandardMaterial color="#78918b" /></mesh>)}
      <mesh position={[0,55,0]}><coneGeometry args={[3,17,4]} /><meshStandardMaterial color="#627c7a" /></mesh>
      <Sign title="TOUR DES JARDINS" sub="" w={13} position={[0,5,11]} />
    </group>
    <group position={[PLAZA.x+14,0,PLAZA.z-10]}>
      <mesh position={[0,12,0]}><boxGeometry args={[7,24,7]} /><meshStandardMaterial color="#dfcfb5" roughness={0.9} /></mesh>
      <mesh position={[0,26,0]} rotation={[0,Math.PI/4,0]}><coneGeometry args={[6,6,4]} /><meshLambertMaterial color="#66868a" /></mesh>
      <mesh position={[0,20,3.55]}><circleGeometry args={[2.4,16]} /><meshBasicMaterial color="#fff2cc" /></mesh>
      <mesh position={[0,20.6,3.57]}><boxGeometry args={[0.12,1.2,0.03]} /><meshBasicMaterial color="#394f51" /></mesh>
      <mesh position={[0.6,20,3.58]}><boxGeometry args={[1.2,0.12,0.03]} /><meshBasicMaterial color="#394f51" /></mesh>
    </group>
    <group position={[575,0,-10]}>
      <mesh position={[0,5,0]}><boxGeometry args={[25,10,20]} /><meshStandardMaterial color="#e0d4bc" /></mesh>
      <mesh position={[0,11,0]}><cylinderGeometry args={[10,10,2,20]} /><meshStandardMaterial color="#d6d0b9" /></mesh>
      <mesh position={[0,12,0]}><sphereGeometry args={[10,20,10,0,Math.PI*2,0,Math.PI/2]} /><meshStandardMaterial color="#8daf9f" roughness={0.8} /></mesh>
      <Sign title="PALAIS BOTANIQUE" sub="" w={20} position={[0,7,10.1]} />
    </group>
    <group position={[590,0,-48]}>
      <mesh position={[0,4,0]}><boxGeometry args={[34,8,14]} /><meshStandardMaterial color="#d9bba5" /></mesh>
      <mesh position={[0,9,0]} rotation={[0,Math.PI/4,0]}><coneGeometry args={[22,5,4]} /><meshLambertMaterial color="#607a80" /></mesh>
      <Particles static count={6} update={(i,o)=>o.position.set(-13+i*5,3.6,7.1)}><boxGeometry args={[3,5,0.15]} /><meshLambertMaterial color="#577d87" /></Particles>
      <Sign title="GARE AGROLOOP" sub="" w={20} position={[0,7,7.2]} />
      <mesh position={[0,0.04,-15]} rotation={[-Math.PI/2,0,0]} userData={{walkable:true}}><planeGeometry args={[44,10]} /><meshLambertMaterial color="#b5b6ae" /></mesh>
    </group>
    <group userData={{decoration:true}}>
      <Particles static count={18} update={(i,o)=>{o.position.set(210+(i%6)*105,100+(i%3)*8,-225+Math.floor(i/6)*210);o.scale.set(14+(i%3)*4,3.5,6);}}>
        <sphereGeometry args={[1,8,5]} /><meshLambertMaterial color="#f5f1e5" />
      </Particles>
      <Particles static maxDistance={350} count={PARKS.length*12} colors={['#db6d73','#efce53','#b58bc9']} update={(i,o)=>{const p=PARKS[Math.floor(i/12)];if(!p)return;const a=i*Math.PI/6;o.position.set(p.x+Math.cos(a)*6,0.45,p.z+Math.sin(a)*6);}}>
        <dodecahedronGeometry args={[0.8,0]} /><meshLambertMaterial />
      </Particles>
    </group>
    {[{x:538,z:-205,name:'Jardin Nord'},{x:328,z:157,name:'Avenue des Jardins'},{x:600,z:-110,name:'Gare Centrale'}].map(p=><group key={p.name} position={[p.x,0,p.z]}>
      <mesh position={[0,1.7,0]}><boxGeometry args={[6,3.4,0.25]} /><meshStandardMaterial color="#7b9c9b" /></mesh>
      <mesh position={[0,3.5,-1]}><boxGeometry args={[7,0.2,3]} /><meshStandardMaterial color="#5b747a" /></mesh>
      <mesh position={[0,0.6,-1]}><boxGeometry args={[4,0.25,1]} /><meshStandardMaterial color="#bd9878" /></mesh>
      <Sign title="BUS" sub={p.name} w={3} position={[4,3,0]} />
    </group>)}
    <group position={[230,0,-174]}>
      <mesh position={[0,2.1,0]}><boxGeometry args={[5,4.2,4]} /><meshStandardMaterial color="#bdcdb5" /></mesh>
      <mesh position={[0,4.5,0]}><coneGeometry args={[4,1.8,4]} /><meshLambertMaterial color="#7b9597" /></mesh>
      <Sign title="KIOSQUE" sub="" w={4} position={[0,3,2.1]} />
    </group>
    <group position={[210,0,-12]}>
      <mesh position={[0,4,0]}><boxGeometry args={[0.3,8,0.3]} /><meshStandardMaterial color="#637b7d" /></mesh>
      <Sign title="AGROLOOP" sub="A greener city" w={13} position={[0,7,0.2]} />
    </group>
    {/* Repeated bank trees and park benches are batched, not individual meshes. */}
    <Particles static maxDistance={500} count={trees.length} update={(i,o)=>{const p=trees[i];if(p)o.position.set(p.x,1.6,p.z);}}>
      <cylinderGeometry args={[0.3,0.4,3.2,6]} /><meshStandardMaterial color="#81715a" />
    </Particles>
    <Particles static maxDistance={500} count={trees.length} colors={GREEN} update={(i,o)=>{const p=trees[i];if(p)o.position.set(p.x,5,p.z);}}>
      <dodecahedronGeometry args={[2.4,0]} /><meshLambertMaterial />
    </Particles>
    <Particles static maxDistance={350} count={benches.length} update={(i,o)=>{const p=benches[i];if(!p)return;o.position.set(p.x,0.7,p.z);o.rotation.y=p.angle;}}>
      <boxGeometry args={[4,0.22,1.2]} /><meshStandardMaterial color="#ad8d68" />
    </Particles>
    <Particles static maxDistance={350} count={benches.length} update={(i,o)=>{const p=benches[i];if(!p)return;o.position.set(p.x,1.3,p.z);o.rotation.y=p.angle;}}>
      <boxGeometry args={[4,1.1,0.2]} /><meshStandardMaterial color="#ad8d68" />
    </Particles>
  </group>;
}
