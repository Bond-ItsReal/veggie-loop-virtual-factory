import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { StereoEffect } from "three/examples/jsm/effects/StereoEffect.js";
import { Building } from "./scene/Building";
import { Factory } from "./scene/Factory";
import { Workers } from "./scene/Workers";
import { registerScene } from "./scene/colliderCatalog";
import { CITY, VEG_SHOP, PLAZA, RIVER, BRIDGES } from "./sim/city";
import { vehicleBox, fillVehicleBox, type Body } from "./sim/collisions";
import { stepWorkers, stepHaulers } from "./sim/agents";
import { Truck } from "./scene/Truck";
import { World } from "./scene/World";
import { stepFactory, stepTruck } from "./sim/factory";
import { stepTraffic } from "./sim/traffic";
import { input, sim, traffic, ui, useUI, world, workers, pedestrians, haulers, performanceStats } from "./state";
import { Hud } from "./ui/Hud";

const FLY_SPEED = 22;
const FLY_LIFT = 14;
const WALK_SPEED = 8;
const EYE_HEIGHT = 1.7;
const LOOK_SENSITIVITY = 0.005;
const CHASE_DISTANCE = 14;
const CHASE_HEIGHT = 6.5;
const AR_CENTER = new THREE.Vector3(40, 6, 0);
const FOG = new THREE.Fog("#cfe6ee", 200, 680);
const EVENING_FOG = new THREE.Fog("#8e859b", 230, 680);
const UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;
const key = (...codes: string[]) => (codes.some((c) => input.keys.has(c)) ? 1 : 0);

/** The one place that advances input, simulation and camera each frame. */
function Stepper({ onReady }: { onReady: () => void }) {
  const { camera, scene } = useThree();
  const registered = useRef(false);
  const registrationFrames = useRef(0);
  const player = useRef<Body>({ x: -8, y: 0.98, z: 13, hx: 0.35, hy: 0.9, hz: 0.35, id: -1 });
  const chaseBody = useRef<Body>({x:0,y:6.5,z:0,hx:0.6,hy:0.6,hz:0.6,id:-3});
  const truckBody = useRef<Body>({ ...vehicleBox(sim.truck.x, sim.truck.z, sim.truck.heading), id: -2 });
  const trafficBodies = useMemo(() => traffic.trucks.map((t, i) => ({ ...vehicleBox(t.x, t.z, t.heading, t.kind === "car" ? 4.2 : t.kind === "bus" ? 9 : 8), id: -300 - i })), []);
  const accumulator = useRef(0);
  const trafficPrevious = useMemo(() => traffic.trucks.map(t => ({ x: t.x, z: t.z, d: t.d, speed: t.speed,from:t.from,to:t.to,next:t.next })), []);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const hooks = { sim, workers, pedestrians, haulers, traffic, world, ui, stats: performanceStats,
      advance(seconds: number) { for (let t = 0; t < seconds; t += 0.05) { stepFactory(sim, 0.05); stepTraffic(traffic, 0.05, sim.truck, ui.get().quality === "low" ? 8 : traffic.trucks.length); stepHaulers(haulers, world, 0.05); stepWorkers(workers, world, 0.05, player.current); stepWorkers(pedestrians, world, 0.05, player.current); } },
      drive(seconds: number, throttle: number, steer: number) {
        for (let t = 0; t < seconds; t += 0.05) stepTruck(sim, 0.05, throttle, steer, resolveTruck);
      },
    };
    Object.assign(window, { __game: hooks });
    return () => { Reflect.deleteProperty(window, "__game"); };
  }, []);
  function resolveTruck(nx: number, nz: number, heading: number) {
    const b = truckBody.current;
    fillVehicleBox(b, sim.truck.x, sim.truck.z, heading);
    if (world.blocked(b, b.id)) {
      sim.truck.heading = previousHeading.current;
      fillVehicleBox(b, b.x, b.z, sim.truck.heading);
    }
    world.move(b, nx - b.x, 0, nz - b.z, b.id);
    return b;
  }
  const previousHeading = useRef(sim.truck.heading);
  const st = useRef({ yaw: 0, pitch: 0, mode: "", r: 150, ready: false });
  const v = useMemo(
    () => ({
      f: new THREE.Vector3(),
      r: new THREE.Vector3(),
      d: new THREE.Vector3(),
      e: new THREE.Euler(0, 0, 0, "YXZ"),
      q: new THREE.Quaternion(),
      q1: new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2),
      qz: new THREE.Quaternion(),
      z: new THREE.Vector3(0, 0, 1),
    }),
    [],
  );
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = st.current;
    const { mode, vr } = ui.get();
    if (mode !== s.mode) {
      s.mode = mode;
      if (mode === "fly") {
        const aspect = camera instanceof THREE.PerspectiveCamera ? camera.aspect : 1;
        const distance = Math.max(140, 75 / (Math.tan(Math.PI / 6) * aspect));
        camera.position.set(37 - distance * 0.45, 40, distance * 0.89);
        s.yaw = -0.47;
        s.pitch = -Math.atan2(29, distance);
        // dev only: ?cam=x,y,z,yaw,pitch places the fly camera for checks
        const c = import.meta.env.DEV ? new URLSearchParams(window.location.search).get("cam")?.split(",").map(Number) : undefined;
        if (c?.length === 5 && c.every(Number.isFinite)) {
          camera.position.set(c[0] ?? 0, c[1] ?? 0, c[2] ?? 0);
          s.yaw = c[3] ?? 0;
          s.pitch = c[4] ?? 0;
        }
      } else if (mode === "walk") {
        camera.position.set(-8, EYE_HEIGHT, 13);
        s.yaw = -1.25;
        s.pitch = 0.08;
      } else if (mode === "truck") {
        s.yaw = 0;
        camera.position.set(sim.truck.x + CHASE_DISTANCE, CHASE_HEIGHT, sim.truck.z);
      } else {
        s.yaw = 0.6;
        s.pitch = 0.45;
      }
    }
    const mx = clamp(input.mx + key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft"), -1, 1);
    const my = clamp(input.my + key("KeyW", "ArrowUp") - key("KeyS", "ArrowDown"), -1, 1);
    const lift = clamp(input.up + key("KeyE", "Space") - key("KeyQ", "ShiftLeft"), -1, 1);
    s.yaw -= input.lookDx * LOOK_SENSITIVITY;
    s.pitch = clamp(s.pitch - input.lookDy * LOOK_SENSITIVITY, mode === "ar" ? 0.08 : -1.4, 1.4);
    input.lookDx = 0;
    input.lookDy = 0;

    if (!registered.current && ++registrationFrames.current >= 3) {
      registerScene(scene, world);
      world.dynamic = [player.current, truckBody.current, ...trafficBodies, ...workers.map(w => w.body), ...pedestrians.map(w => w.body), ...haulers.map(h => h.body)];
      // Waste piles outside the shop are solid, but tiny loose belt particles are not.
      world.add({ x: VEG_SHOP.x, y: 0.7, z: VEG_SHOP.z + 10, hx: 5, hy: 0.6, hz: 1.2 });
      world.add({x:PLAZA.x,y:2,z:PLAZA.z,hx:7,hy:2,hz:7});
      // Bank barriers have open bridge gaps, keeping trucks on the crossings.
      for(const side of [-1,1]){let start=RIVER.z0;
        for(const bridge of [...BRIDGES.map(b=>b.z).sort((a,b)=>a-b),RIVER.z1+14]){
          const end=bridge-14;if(end>start)world.add({x:RIVER.x+side*RIVER.width/2,y:1,z:(start+end)/2,hx:0.3,hy:1,hz:(end-start)/2});start=bridge+14;
        }
      }
      registered.current = true;
    }
    previousHeading.current = sim.truck.heading;
    stepFactory(sim, dt);
    stepTruck(sim, dt, mode === "truck" ? my : 0, mode === "truck" ? mx : 0, resolveTruck);
    accumulator.current += dt;
    if (accumulator.current >= 0.1) {
      const tick = accumulator.current; accumulator.current = 0;
      const ox = trafficPrevious;
      traffic.trucks.forEach((t, i) => { const old = ox[i]; if (old) { old.x = t.x; old.z = t.z; old.d = t.d; old.speed = t.speed; old.from=t.from;old.to=t.to;old.next=t.next; } });
      stepTraffic(traffic, tick, sim.truck, ui.get().quality === "low" ? 8 : traffic.trucks.length);
      traffic.trucks.forEach((t, i) => {
        const b = trafficBodies[i], old = ox[i]; if (!b || !old) return;
        if (ui.get().quality === "low" && i >= 8) { t.x = old.x; t.z = old.z; t.d = old.d; t.speed = 0; b.y = -100; return; }
        const oldX = b.x, oldZ = b.z;
        fillVehicleBox(b, oldX, oldZ, t.heading, t.kind === "car" ? 4.2 : t.kind === "bus" ? 9 : 8);
        world.move(b, t.x - old.x, 0, t.z - old.z, b.id);
        if (Math.hypot(b.x - t.x, b.z - t.z) > 0.05) { t.x = old.x; t.z = old.z; t.d = old.d; t.from=old.from;t.to=old.to;t.next=old.next;t.speed = 0; b.x = t.x; b.z = t.z; }
        else { b.x = t.x; b.z = t.z; }
      });
      stepHaulers(haulers, world, tick);
      stepWorkers(workers, world, tick, mode === "truck" ? sim.truck : player.current);
      stepWorkers(pedestrians, world, tick, mode === "truck" ? sim.truck : player.current);
    }

    if (mode === "fly" || mode === "walk") {
      if (vr && input.gyro.on) {
        const g = input.gyro;
        const rad = Math.PI / 180;
        v.e.set(g.beta * rad, g.alpha * rad, -g.gamma * rad, "YXZ");
        v.q.setFromEuler(v.e).multiply(v.q1).multiply(v.qz.setFromAxisAngle(v.z, -(window.screen.orientation?.angle ?? 0) * rad));
        camera.quaternion.setFromAxisAngle(UP, s.yaw).multiply(v.q);
      } else {
        v.e.set(s.pitch, s.yaw, 0, "YXZ");
        camera.quaternion.setFromEuler(v.e);
      }
      camera.getWorldDirection(v.f);
      if (mode === "walk") v.f.setY(0).normalize();
      v.r.crossVectors(v.f, UP).normalize();
      const speed = mode === "walk" ? WALK_SPEED : FLY_SPEED;
      const b = player.current;
      b.x = camera.position.x; b.z = camera.position.z;
      b.hy = mode === "walk" ? 0.9 : 0.35;
      b.y = mode === "walk" ? camera.position.y - EYE_HEIGHT + b.hy : camera.position.y;
      const dx = (v.f.x * my + v.r.x * mx) * speed * dt;
      const dz = (v.f.z * my + v.r.z * mx) * speed * dt;
      if (mode === "walk") {
        const floor = world.floor(b.x + dx, b.z + dz, b.y - b.hy);
        b.y = floor + b.hy;
        world.move(b, dx, 0, dz, b.id);
        camera.position.y = world.floor(b.x, b.z, floor) + EYE_HEIGHT;
      } else {
        world.move(b, dx, v.f.y * my * speed * dt + lift * FLY_LIFT * dt, dz, b.id);
        camera.position.y = clamp(b.y, 0.45, 160);
      }
      camera.position.x = clamp(b.x, -150, CITY.x1 + 60);
      camera.position.z = clamp(b.z, CITY.z0 - 70, CITY.z1 + 70);
    } else if (mode === "truck") {
      const t = sim.truck;
      const a = t.heading + s.yaw;
      v.d.set(t.x - Math.cos(a) * CHASE_DISTANCE, CHASE_HEIGHT, t.z - Math.sin(a) * CHASE_DISTANCE);
      camera.position.lerp(v.d, 1 - Math.exp(-4 * dt));
      const chase=chaseBody.current;chase.x=t.x;chase.y=CHASE_HEIGHT;chase.z=t.z;
      world.move(chase,camera.position.x-t.x,camera.position.y-CHASE_HEIGHT,camera.position.z-t.z,chase.id);
      camera.position.set(chase.x,chase.y,chase.z);
      camera.lookAt(t.x, 2.5, t.z);
    } else {
      s.r = clamp(s.r - my * 70 * dt, 55, 260);
      s.yaw += mx * dt;
      camera.position.set(
        AR_CENTER.x + Math.sin(s.yaw) * Math.cos(s.pitch) * s.r,
        AR_CENTER.y + Math.sin(s.pitch) * s.r,
        AR_CENTER.z + Math.cos(s.yaw) * Math.cos(s.pitch) * s.r,
      );
      camera.lookAt(AR_CENTER);
    }
    if (mode === "truck" || mode === "ar") player.current.y = -100;
    if (!s.ready) {
      s.ready = true;
      onReady();
    }
  });
  return null;
}

/** Draws the frame: normal, or side-by-side for a VR phone headset. */
/** Only a small set of nearby factory solids cast sun shadows. */
function SunShadows() {
  const { scene } = useThree();
  const { quality } = useUI();
  useEffect(() => {
    scene.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      o.receiveShadow = mat instanceof THREE.MeshStandardMaterial && !mat.transparent;
      o.castShadow = quality === "medium" && !(o instanceof THREE.InstancedMesh) && mat instanceof THREE.MeshStandardMaterial && !mat.transparent && o.geometry.type === "BoxGeometry";
    });
  }, [scene, quality]);
  return null;
}
/** A tiny generated sky texture, not an extra scene or post-processing pass. */
function skyTexture(evening:boolean){
  const canvas=document.createElement('canvas');canvas.width=32;canvas.height=128;const ctx=canvas.getContext('2d');
  if(ctx){const gradient=ctx.createLinearGradient(0,0,0,128);gradient.addColorStop(0,evening?'#6b728f':'#87bfd7');gradient.addColorStop(0.65,evening?'#e6ab99':'#c3e1e8');gradient.addColorStop(1,evening?'#e8c29b':'#e8ecda');ctx.fillStyle=gradient;ctx.fillRect(0,0,32,128);}
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}
function Renderer() {
  const { gl, scene, camera, size } = useThree();
  const effect = useMemo(() => new StereoEffect(gl), [gl]);
  const skies = useMemo(() => [skyTexture(false),skyTexture(true)] as const, []);
  const wasVr = useRef(false);
  const frames = useRef({ seconds: 0, count: 0 });
  useFrame((_, delta) => {
    frames.current.seconds += delta; frames.current.count++;
    if (frames.current.seconds >= 1) { performanceStats.fps = Math.round(frames.current.count / frames.current.seconds); frames.current.seconds = 0; frames.current.count = 0; }
    performanceStats.calls = gl.info.render.calls; performanceStats.triangles = gl.info.render.triangles;
    const { mode, vr, evening } = ui.get();
    scene.background = mode === "ar" ? null : skies[evening?1:0];
    scene.fog = mode === "ar" ? null : evening ? EVENING_FOG : FOG;
    if (vr) {
      effect.render(scene, camera);
      wasVr.current = true;
      return;
    }
    if (wasVr.current) {
      gl.setScissorTest(false);
      gl.setViewport(0, 0, size.width, size.height);
      wasVr.current = false;
    }
    gl.render(scene, camera);
  }, 1);
  return null;
}

export function Game() {
  const { mode, vr, quality, evening } = useUI();
  const [ready, setReady] = useState(false);
  const [camState, setCamState] = useState<"off" | "on" | "blocked">("off");
  const video = useRef<HTMLVideoElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const down = (e: KeyboardEvent) => input.keys.add(e.code);
    const up = (e: KeyboardEvent) => input.keys.delete(e.code);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // VR: follow the phone's movement when the device reports it.
  useEffect(() => {
    if (!vr) return;
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      Object.assign(input.gyro, { on: true, alpha: e.alpha, beta: e.beta, gamma: e.gamma });
    };
    window.addEventListener("deviceorientation", onTilt);
    return () => {
      window.removeEventListener("deviceorientation", onTilt);
      input.gyro.on = false;
    };
  }, [vr]);

  // AR: show the phone camera behind the factory.
  useEffect(() => {
    if (mode !== "ar") return;
    let stream: MediaStream | undefined;
    let dead = false;
    const media = navigator.mediaDevices as MediaDevices | undefined;
    const start = media ? media.getUserMedia({ video: { facingMode: "environment" } }) : Promise.reject(new Error("no camera"));
    start
      .then((s) => {
        if (dead) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
        setCamState("on");
      })
      .catch(() => setCamState("blocked"));
    return () => {
      dead = true;
      stream?.getTracks().forEach((t) => t.stop());
      setCamState("off");
    };
  }, [mode]);

  return (
    <div className="fixed inset-0 overflow-hidden bg-background select-none" {...(ready ? { "data-scene-ready": "" } : {})}>
      <video ref={video} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${mode === "ar" && camState === "on" ? "" : "hidden"}`} />
      <div
        className="absolute inset-0 touch-none"
        onPointerDown={(e) => {
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          input.lookDx += e.clientX - d.x;
          input.lookDy += e.clientY - d.y;
          d.x = e.clientX;
          d.y = e.clientY;
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onPointerLeave={() => (drag.current = null)}
      >
        <Canvas shadows={quality === "medium"} dpr={[1, quality === "low" ? 1 : 1.5]} gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }} camera={{ fov: 60, near: 0.5, far: 700 }}>
          <Stepper onReady={() => setReady(true)} />
          <hemisphereLight args={["#ffffff", "#7a8f5a", evening ? 1 : quality === "low" ? 1.9 : 1.1]} />
          <directionalLight position={[60, 120, 80]} intensity={evening ? 0.9 : 2.2} color={evening ? "#ffc694" : "#fff4dc"} castShadow={quality === "medium"}
            shadow-mapSize-width={512} shadow-mapSize-height={512} shadow-camera-left={-120} shadow-camera-right={120}
            shadow-camera-top={100} shadow-camera-bottom={-100} shadow-camera-far={280} shadow-bias={-0.0005} shadow-normalBias={0.02} />
          <SunShadows />
          {/* Reflections cost a lot on phones: Low quality lights with the sky light only. */}
          {quality === "medium" && <Environment>
            <Lightformer intensity={2.5} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} color="#ffffff" />
            <Lightformer intensity={1.2} color="#bfe0f2" position={[-6, 1, 0]} rotation-y={Math.PI / 2} scale={[20, 4, 1]} />
            <Lightformer intensity={1.2} color="#ffe3b0" position={[6, 1, 0]} rotation-y={-Math.PI / 2} scale={[20, 4, 1]} />
          </Environment>}
          <World />
          <Factory />
          <Workers />
          <Building />
          <Suspense fallback={null}>
            <Truck />
          </Suspense>
          <Renderer />
        </Canvas>
      </div>
      <Hud cameraBlocked={mode === "ar" && camState === "blocked"} />
    </div>
  );
}
