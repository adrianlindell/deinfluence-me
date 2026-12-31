import type { Route } from "./+types/home";
import { Camera } from "../components/Camera";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Deinfluence Me" },
    { name: "description", content: "Deinfluence Me" },
  ];
}

export default function Home() {
  return (
    <div className="Home">
      <Camera />
    </div>
  )
}