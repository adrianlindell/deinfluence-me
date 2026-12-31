import { useRef } from "react";
import type { Route } from "./+types/home";
import Camera from "../components/Camera";
import ObjectDetector from "../components/ObjectDetector";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "Deinfluence Me" },
    { name: "description", content: "Deinfluence Me" },
  ];
}

export default function Home() {
  const videoRef = useRef<HTMLVideoElement>(null);

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center p-4">
      <div className="relative w-full max-w-md">
        <Camera videoRef={videoRef} />
        <ObjectDetector videoRef={videoRef} />
      </div>
    </div>
  )
}