import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return { name: "CPC Academy", short_name: "CPC Academy", description: "A local-first 30-day CPC examination preparation academy.", start_url: "/dashboard", display: "standalone", background_color: "#f7f5ef", theme_color: "#173f3b", categories: ["education","medical"], icons: [] };
}
