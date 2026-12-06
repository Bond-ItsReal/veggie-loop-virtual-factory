<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Simulation rules live in `src/game/sim/` as plain TypeScript (no React/three imports) with tests beside them; scene components only draw `sim` from `src/game/state.ts`. Why: rules stay testable without a GPU.
- One stepper (`Stepper` in `src/game/Game.tsx`) advances input, sim and camera; other `useFrame`s only read. Why: fixed update order.
- The 3D route is `ssr: false`; canvas textures are created inside components, never at module scope. Why: the server has no DOM.
- GLB models load through `src/assets/models/*.asset.json` pointers, credited in `CREDITS.md` there. Why: licences stay traceable.
- Dev-only `?cam=x,y,z,yaw,pitch` places the fly camera (in `Stepper`); use it with `/tmp/verify.py` for screenshots. Why: checks need a fixed view.
- City layout and its split road graph live in `src/game/sim/city.ts`; the 3D city, mini-map, traffic and delivery placement share it. Why: angled routes and roundabout entries must stay connected without map drift.
- Trucks use local +z forward and local x wheel axles; batched AI wheels compose truck yaw, x spin, then cylinder z tilt, matching TruckModel. Why: a world-axis spin tips AI wheels sideways.
- Traffic rules live in `src/game/sim/traffic.ts` and take only traffic state (plus a read-only player position); `Traffic.tsx` batches vehicle geometry. Why: traffic can never change deliveries and shares draw calls.
- Static factory-hall parts go in `src/game/scene/Building.tsx` as instanced `Boxes` lists. Why: few draw calls on phones.

- CollisionWorld in src/game/sim/collisions.ts resolves axis-swept AABBs using a static spatial grid and a small dynamic shortlist; colliderCatalog registers scene solids once before distance culling. Why: collision rules stay GPU-independent and distant city objects remain solid.
- Workers and waste haulers use independent waypoint state in src/game/sim/agents.ts, advanced only by Stepper; batched Traffic and Workers draw their state. Why: NPCs cannot write player deliveries.
- Dev-only window.__game exposes sim, workers, haulers, traffic, world, ui, advance(seconds), and drive(seconds,throttle,steer). Why: browser checks can reach live state without slow software-GPU waiting.
- Cargo dimensions and cargoPosition live in src/game/sim/cargo.ts and are containment-tested. Why: rendered bags fit the cargo shell as capacity changes.
- Road geometry is unioned once in citySurfaces.ts with coordinates quantized to millimetres; pavement is the widened footprint minus the road. Why: diagonals and roundabout joins need seam-free, non-overlapping surfaces.
- Road strips, junction squares and painted marks (`ROAD_MARKS`) come from city.ts; each flat layer takes its own height from `LAYER_Y`, and marks are flat-colour decals drawn after the road. Why: coplanar surfaces shimmer and lane lines must stop at junctions.
- Low quality renders without the Environment or extra point lights; Medium adds them. Why: reflections and per-pixel lights are the main phone cost.

- CityLandmarks draws reserved parks, river crossings and landmark silhouettes; loaded plaza fountains receive explicit box colliders in Stepper. Why: asynchronous model loading must not leave solids unprotected.

- City residents reuse pure waypoint worker rules, advance only in Stepper, and render as instanced parts; lighting uses the UI evening flag and emissive windows rather than individual street lights. Why: street life must not add many draw calls or per-pixel lights.
