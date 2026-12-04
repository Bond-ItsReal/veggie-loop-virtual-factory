import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { StereoEffect } from "three/examples/jsm/effects/StereoEffect.js";
import { Building } from "./scene/Building";
import { Factory } from "./scene/Factory";
import { Truck } from "./scene/Truck";
import { World } from "./scene/World";
import { stepFactory, stepTruck } from "./sim/factory";
import { stepTraffic } from "./sim/traffic";
import { input, sim, traffic, ui, useUI } from "./state";
import { Hud } from "./ui/Hud";

const FLY_SPEED = 22;
const FLY_LIFT = 14;
const WALK_SPEED = 8;
const EYE_HEIGHT = 1.7;
const LOOK_SENSITIVITY = 0.005;
const CHASE_DISTANCE = 14;
const CHASE_HEIGHT = 6.5;
const AR_CENTER = new THREE.Vector3(40, 6, 0);
const SKY = new THREE.Color("#bfe0f2");
const FOG = new THREE.Fog("#cfe6ee", 160, 620);
const UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;
const key = (...codes: string[]) => (codes.some((c) => input.keys.has(c)) ? 1 : 0);

/** The one place that advances input, simulation and camera each frame. */
function Stepper({ onReady }: { onReady: () => void }) {
  const { camera } = useThree();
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
        camera.position.set(-30, 24, 60);
        s.yaw = -0.95;
        s.pitch = -0.28;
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

    stepFactory(sim, dt);
    stepTruck(sim, dt, mode === "truck" ? my : 0, mode === "truck" ? mx : 0);
    stepTraffic(traffic, dt, sim.truck);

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
      camera.position.addScaledVector(v.f, my * speed * dt).addScaledVector(v.r, mx * speed * dt);
      camera.position.x = clamp(camera.position.x, -150, 540);
      camera.position.z = clamp(camera.position.z, -260, 260);
      camera.position.y = mode === "walk" ? EYE_HEIGHT : clamp(camera.position.y + lift * FLY_LIFT * dt, 1.5, 160);
    } else if (mode === "truck") {
      const t = sim.truck;
      const a = t.heading + s.yaw;
      v.d.set(t.x - Math.cos(a) * CHASE_DISTANCE, CHASE_HEIGHT, t.z - Math.sin(a) * CHASE_DISTANCE);
      camera.position.lerp(v.d, 1 - Math.exp(-4 * dt));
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
    if (!s.ready) {
      s.ready = true;
      onReady();
    }
  });
  return null;
}

/** Draws the frame: normal, or side-by-side for a VR phone headset. */
function Renderer() {
  const { gl, scene, camera, size } = useThree();
  const effect = useMemo(() => new StereoEffect(gl), [gl]);
  const wasVr = useRef(false);
  useFrame(() => {
    const { mode, vr } = ui.get();
    scene.background = mode === "ar" ? null : SKY;
    scene.fog = mode === "ar" ? null : FOG;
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
  const { mode, vr } = useUI();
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
        <Canvas dpr={[1, 1.5]} gl={{ alpha: true, antialias: true }} camera={{ fov: 60, near: 0.3, far: 900 }}>
          <Stepper onReady={() => setReady(true)} />
          <hemisphereLight args={["#ffffff", "#7a8f5a", 1.1]} />
          <directionalLight position={[60, 120, 80]} intensity={2.2} color="#fff4dc" />
          <Environment>
            <Lightformer intensity={2.5} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} color="#ffffff" />
            <Lightformer intensity={1.2} color="#bfe0f2" position={[-6, 1, 0]} rotation-y={Math.PI / 2} scale={[20, 4, 1]} />
            <Lightformer intensity={1.2} color="#ffe3b0" position={[6, 1, 0]} rotation-y={-Math.PI / 2} scale={[20, 4, 1]} />
          </Environment>
          <World />
          <Factory />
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
