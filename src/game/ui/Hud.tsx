import { Button } from "@/components/ui/button";
import { Camera, Flame, Footprints, Glasses, Minus, OctagonAlert, Plane, Plus, Truck, Settings2, X, Sun, Moon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CITY, DELIVERY_POINTS, ROADS, VEG_SHOP, RIVER, ROUNDABOUTS, PARKS, LANDMARKS } from "../sim/city";
import { SAFE_RPM, resetEstop, setTargetRpm, startFire, tripEstop, type Stage } from "../sim/factory";
import { FIRE_SPOTS, input, sim, ui, useUI, performanceStats, type Mode } from "../state";

const STAGE_LABEL: Record<Stage, string> = {
  filling: "Pouring waste into the drying chamber",
  levelling: "Levelling the surface",
  heating: "Heating to remove moisture",
  transfer: "Moving dried waste to the powdering chamber",
  grinding: "Powdering (10-minute run)",
  sieving: "Sieving — large pieces go back",
};

const snapshot = () => ({
  stage: sim.stage,
  moisture: Math.round(sim.moisture),
  temp: Math.round(sim.temp),
  rpm: Math.round(sim.rpm),
  target: sim.targetRpm,
  minutesLeft: sim.grindMinutesLeft,
  estop: sim.estop,
  reason: sim.estopReason,
  fire: sim.fire.active,
  bags: sim.bagsAtDock,
  cargo: sim.truck.cargo,
  money: sim.truck.money,
  thanks: sim.truck.thanks > 0,
  dest: sim.truck.target,
  thanksAt: sim.truck.thanksAt,
  speed: Math.round(Math.abs(sim.truck.speed) * 3.6),
});

function Joystick() {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
    let y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
    input.mx = x;
    input.my = -y;
    setKnob({ x, y });
  };
  const end = () => {
    input.mx = 0;
    input.my = 0;
    setKnob({ x: 0, y: 0 });
  };
  return (
    <div
      aria-label="Move"
      className="pointer-events-auto relative h-28 w-28 touch-none rounded-full border-2 border-primary/70 bg-card/60 backdrop-blur-sm"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div
        className="absolute top-1/2 left-1/2 h-12 w-12 rounded-full bg-primary shadow-lg"
        style={{ transform: `translate(calc(-50% + ${knob.x * 32}px), calc(-50% + ${knob.y * 32}px))` }}
      />
    </div>
  );
}

function HoldButton({ dir, children }: { dir: 1 | -1; children: ReactNode }) {
  const stop = () => (input.up = 0);
  return (
    <Button
      type="button"
      aria-label={dir > 0 ? "Fly up" : "Fly down"}
      className="pointer-events-auto flex h-12 w-12 touch-none items-center justify-center rounded-full border-2 border-primary/70 bg-card/70 font-display text-xl text-foreground backdrop-blur-sm"
      onPointerDown={() => (input.up = dir)}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
    >
      {children}
    </Button>
  );
}

/** Top-down map for truck mode: roads, delivery points and the player's truck as a turning arrow. */
function Minimap({ target }: { target: number }) {
  const arrow = useRef<SVGGElement>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => {
      const t = sim.truck;
      arrow.current?.setAttribute("transform", `translate(${t.x.toFixed(1)} ${t.z.toFixed(1)}) rotate(${((t.heading * 180) / Math.PI).toFixed(1)})`);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div aria-label="Mini-map" className="w-48 rounded-xl border border-border bg-card/80 p-1 backdrop-blur-sm sm:w-64">
      <svg viewBox={`-46 ${CITY.z0 - 40} ${CITY.x1 + 94} ${CITY.z1 - CITY.z0 + 80}`} className="block w-full">
        <rect x={RIVER.x-RIVER.width/2} y={RIVER.z0} width={RIVER.width} height={RIVER.z1-RIVER.z0} className="fill-primary/30" />
        {PARKS.map((p,i)=><circle key={`park-${i}`} cx={p.x} cy={p.z} r={p.radius} className="fill-primary/20" />)}
        {ROADS.map((r, i) => (
          <line key={i} x1={r.x1} y1={r.z1} x2={r.x2} y2={r.z2} strokeWidth={r.width*0.5} strokeLinecap="round" className="stroke-muted-foreground" />
        ))}
        {ROUNDABOUTS.map((p,i)=><circle key={`round-${i}`} cx={p.x} cy={p.z} r={p.radius-10} className="fill-primary/40" />)}
        {LANDMARKS.map(p=><rect key={p.name} x={p.x-4} y={p.z-4} width={8} height={8} className="fill-foreground" />)}
        <rect x={86} y={-16} width={7} height={32} className="fill-foreground" />
        <text x={96} y={-12} fontSize={17} fontWeight={700} className="fill-foreground">Factory</text>
        <g aria-label="Vegetable shop">
          <path d={`M${VEG_SHOP.x - 8},${VEG_SHOP.z - 3} l8,-9 8,9 v11 h-16 z`} className="fill-primary stroke-card" strokeWidth={2} />
          <text x={VEG_SHOP.x - 12} y={VEG_SHOP.z + 27} fontSize={17} textAnchor="end" className="fill-primary">Veg Shop</text>
        </g>
        {DELIVERY_POINTS.map((p, i) => (
          <g key={p.name}>
            {i === target && (
              <circle cx={p.x} cy={p.z} r={9} fill="none" stroke={p.color} strokeWidth={3}>
                <animate attributeName="r" values="8;16;8" dur="1.2s" repeatCount="indefinite" />
              </circle>
            )}
            <circle cx={p.x} cy={p.z} r={i === target ? 7 : 5} fill={p.color} strokeWidth={1.5} className="stroke-card" />
            <text x={p.x} y={p.z + (p.z < 0 ? 21 : -11)} fontSize={17} fontWeight={700} textAnchor="middle" className={i === target ? "fill-primary" : "fill-foreground"}>
              {p.name === "City Veg Market" ? "Veg Market" : p.name}
            </text>
          </g>
        ))}
        <g ref={arrow}>
          <polygon points="12,0 -8,-7 -4,0 -8,7" strokeWidth={1.5} className="fill-primary stroke-primary-foreground" />
        </g>
      </svg>
    </div>
  );
}

const MODES: { id: Mode; label: string; icon: ReactNode }[] = [
  { id: "fly", label: "Fly", icon: <Plane className="h-4 w-4" /> },
  { id: "walk", label: "Walk", icon: <Footprints className="h-4 w-4" /> },
  { id: "truck", label: "Truck", icon: <Truck className="h-4 w-4" /> },
  { id: "ar", label: "AR", icon: <Camera className="h-4 w-4" /> },
];

export function Hud({ cameraBlocked }: { cameraBlocked: boolean }) {
  const { mode, vr, quality, showFps, evening } = useUI();
  const [settings, setSettings] = useState(false);
  const [s, setS] = useState(snapshot);
  const fireIndex = useRef(0);
  useEffect(() => {
    const id = window.setInterval(() => setS(snapshot()), 250);
    return () => window.clearInterval(id);
  }, []);

  const toggleVr = () => {
    const D = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
    if (!vr && D?.requestPermission) void D.requestPermission().catch(() => undefined);
    ui.set({ vr: !vr });
  };
  const fireTest = () => {
    const spot = FIRE_SPOTS[fireIndex.current++ % FIRE_SPOTS.length];
    if (spot) startFire(sim, spot[0], spot[1]);
  };

  const detail =
    s.stage === "heating"
      ? `${s.temp}°C · moisture ${s.moisture}%`
      : s.stage === "grinding"
        ? `${s.rpm} rpm · ${Math.floor(s.minutesLeft)}:${String(Math.round((s.minutesLeft % 1) * 60) % 60).padStart(2, "0")} left`
        : `${s.bags} powder bags ready`;
  const status = s.fire
    ? "Fire detected — extinguishers spraying, line paused"
    : s.estop
      ? s.reason === "overspeed"
        ? `Emergency stop: motor passed ${SAFE_RPM} rpm`
        : "Emergency stop pressed — line halted"
      : STAGE_LABEL[s.stage];
  const truckHint = s.thanks
    ? `Sold! The people at ${DELIVERY_POINTS[s.thanksAt]?.name ?? "the market"} say: Thank you!`
    : s.cargo > 0
      ? `Next delivery: ${DELIVERY_POINTS[s.dest]?.name ?? "the market"} — follow the mini-map and stop in the yellow ring`
      : s.bags > 0
        ? "Drive into the yellow ring at the truck bay and stop to collect the bags"
        : "No bags ready yet — the factory is making more";

  const chip = "pointer-events-auto flex items-center gap-1 rounded-full border px-3 py-1.5 font-display text-sm font-semibold uppercase tracking-wide backdrop-blur-sm";
  const off = "border-border bg-card/70 text-foreground";
  const on = "border-primary bg-primary text-primary-foreground";

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 text-foreground">
      <div className="flex flex-col gap-2">
        <div className={`flex flex-wrap gap-1.5 ${vr ? "justify-center" : ""}`}>
          {!vr &&
            MODES.map((m) => (
              <Button key={m.id} type="button" className={`${chip} ${mode === m.id ? on : off}`} onClick={() => ui.set({ mode: m.id })}>
                {m.icon}
                {m.label}
              </Button>
            ))}
          {!vr && <Button aria-label="Settings" title="Settings" type="button" className={`${chip} ${off}`} onClick={() => setSettings(!settings)}><Settings2 className="h-4 w-4" /></Button>}
          {mode !== "ar" && (
            <Button type="button" className={`${chip} ${vr ? on : off}`} onClick={toggleVr}>
              <Glasses className="h-4 w-4" />
              {vr ? "Exit VR" : "VR split"}
            </Button>
          )}
        </div>
        {settings && !vr && <div className="pointer-events-auto w-56 rounded-lg border border-border bg-card p-3">
          <div className="mb-3 flex items-center justify-between font-display font-bold">Settings <Button aria-label="Close settings" onClick={() => setSettings(false)}><X className="h-4 w-4" /></Button></div>
          <label className="flex items-center justify-between text-sm">FPS <input type="checkbox" checked={showFps} onChange={e => ui.set({ showFps: e.target.checked })} /></label>
          <div className="mt-3 flex gap-2">
            <Button size="sm" variant={evening?'outline':'default'} onClick={()=>ui.set({evening:false})}><Sun className="h-4 w-4" />Day</Button>
            <Button size="sm" variant={evening?'default':'outline'} onClick={()=>ui.set({evening:true})}><Moon className="h-4 w-4" />Evening</Button>
          </div>
          <fieldset className="mt-3"><legend className="mb-1 text-sm">Quality</legend>
            <div className="flex gap-4">{(["low", "medium"] as const).map(q => <label key={q} className="flex items-center gap-1 text-sm capitalize"><input type="radio" name="quality" value={q} checked={q === quality} onChange={() => ui.set({ quality: q })} />{q}</label>)}</div>
          </fieldset>
        </div>}
        {showFps && !vr && <div className="self-start rounded border border-border bg-card px-2 py-1 font-mono text-xs">{performanceStats.fps} FPS · {quality}</div>}
        {!vr && (
          <div className="max-w-sm rounded-xl border border-border bg-card/75 px-3 py-2 backdrop-blur-sm">
            <h1 className="font-display text-lg leading-none font-bold tracking-wider text-primary uppercase">AgroLoop factory</h1>
            <p className={`mt-1 text-sm leading-snug font-medium ${s.estop || s.fire ? "text-destructive" : ""}`}>{status}</p>
            <p className="text-xs text-muted-foreground">{mode === "truck" ? `Load ${s.cargo} bags · ₹${s.money} earned · ${s.speed} km/h` : detail}</p>
            {mode === "truck" && <p className="mt-1 text-xs font-medium text-primary">{truckHint}</p>}
            {mode === "ar" && (
              <p className="mt-1 text-xs text-muted-foreground">
                {cameraBlocked ? "Camera is not available here. Open the app in its own tab and allow the camera." : "Drag to turn the factory, use the stick to zoom."}
              </p>
            )}
          </div>
        )}
        {s.thanks && !vr && (
          <div className="mx-auto rounded-full bg-primary px-5 py-2 font-display text-2xl font-bold text-primary-foreground shadow-lg">Thank you! ♥</div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        {!vr && mode !== "truck" && (
          <div className="pointer-events-auto mx-auto flex items-center gap-2 rounded-full border border-border bg-card/75 px-2 py-1.5 backdrop-blur-sm">
            <Button type="button" aria-label="Slower" className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-secondary-foreground" onClick={() => setTargetRpm(sim, sim.targetRpm - 200)}>
              <Minus className="h-4 w-4" />
            </Button>
            <div className="w-16 text-center font-display leading-none">
              <div className={`text-lg font-bold ${s.target > SAFE_RPM ? "text-destructive" : ""}`}>{s.target}</div>
              <div className="text-[10px] text-muted-foreground uppercase">set rpm</div>
            </div>
            <Button type="button" aria-label="Faster" className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-secondary-foreground" onClick={() => setTargetRpm(sim, sim.targetRpm + 200)}>
              <Plus className="h-4 w-4" />
            </Button>
            <Button type="button" className="flex h-9 items-center gap-1 rounded-full bg-secondary px-3 font-display text-sm font-semibold text-secondary-foreground uppercase" onClick={fireTest}>
              <Flame className="h-4 w-4" />
              Fire test
            </Button>
            <Button
              type="button"
              className={`flex h-9 items-center gap-1 rounded-full px-3 font-display text-sm font-bold uppercase ${s.estop ? "bg-primary text-primary-foreground" : "bg-destructive text-destructive-foreground"}`}
              onClick={() => (sim.estop ? resetEstop(sim) : tripEstop(sim, "manual"))}
            >
              <OctagonAlert className="h-4 w-4" />
              {s.estop ? "Reset" : "E-Stop"}
            </Button>
          </div>
        )}
        <div className="flex items-end justify-between">
          <Joystick />
          {mode === "truck" && !vr && <Minimap target={s.dest} />}
          {mode === "fly" && (
            <div className="flex flex-col gap-2">
              <HoldButton dir={1}>▲</HoldButton>
              <HoldButton dir={-1}>▼</HoldButton>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
