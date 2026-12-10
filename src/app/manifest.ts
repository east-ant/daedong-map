import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "대동여지도",
    short_name: "대동여지도",
    description: "사용자 피드백으로 함께 만드는 생활 편의 시설 지도",
    start_url: "/",
    display: "standalone",
    background_color: "#e8eee8",
    theme_color: "#047857",
    icons: [{ src: "/icons/map.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
