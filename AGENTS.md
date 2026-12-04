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
- City layout (roads, delivery points) lives in `src/game/sim/city.ts`; the 3D city, the mini-map and traffic all read it. Why: one map, no drift.
- Trucks are drawn with `TruckModel` in `src/game/scene/Truck.tsx`; only `sim.truck` is player-driven. Why: traffic reuses the model without touching deliveries.
- Traffic rules live in `src/game/sim/traffic.ts` and take only the traffic state (plus a read-only player position); `Traffic.tsx` draws them with `TruckModel lite`. Why: traffic can never change deliveries.
- Static factory-hall parts go in `src/game/scene/Building.tsx` as instanced `Boxes` lists. Why: few draw calls on phones.
