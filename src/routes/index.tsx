import { createFileRoute } from "@tanstack/react-router";
import { Game } from "@/game/Game";

const title = "AgroLoop — 3D Vegetable Waste Factory Simulation";
const description =
  "Fly, walk, ride in VR or drive the truck through the AgroLoop plant that washes, sorts, dries and powders vegetable waste.";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Game,
});
