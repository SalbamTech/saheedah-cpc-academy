import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Saheedah Mustapha’s CPC Academy",
    short_name: "Saheedah CPC",
    description:
      "Saheedah Mustapha’s browser-based 30-day CPC examination preparation academy.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f7f5ef",
    theme_color: "#173f3b",
    categories: ["education", "medical"],
    icons: [],
  };
}
