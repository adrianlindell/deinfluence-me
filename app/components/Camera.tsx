import { useEffect, useRef, useState } from "react";
import * as tf from '@tensorflow/tfjs';
import * as cocoSsd from '@tensorflow-models/coco-ssd';

export default function Camera() {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const modelRef = useRef<cocoSsd.ObjectDetection | null>(null);
    const requestRef = useRef<number | null>(null);
    // const [detectedObjects, setDetectedObjects] = useState<cocoSsd.DetectedObject[]>([]);
    const [isModelLoading, setIsModelLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let stream: MediaStream | null = null;
        let isMounted = true;

        async function startTensorflow() {
            await tf.ready(); // Ensures WebGL/WASM backend is ready
            const loadedModel = await cocoSsd.load();
            
            if (isMounted) {
                modelRef.current = loadedModel;
                setIsModelLoading(false);
                requestRef.current = requestAnimationFrame(detectObjects);
            }
        }

        async function startCamera() {
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: true,
                    audio: false,
                });

                if (!isMounted) {
                    stream.getTracks().forEach(track => track.stop());
                    return;
                }

                if (videoRef.current) {
                    videoRef.current.srcObject = stream;

                    await videoRef.current.play();

                    await startTensorflow();

                }
            } catch (err) {
                setError("Camera access denied or unavailable.");
                console.error(err);
            }
        }

        startCamera();

        const labelObjects = (objects: cocoSsd.DetectedObject[]) => {
            console.log("Running label:", new Date().toLocaleTimeString());
            const ctx = canvasRef.current?.getContext("2d");
            const video = videoRef.current;
            const canvas = canvasRef.current;

            if (ctx && video && canvas) {
                const { videoWidth, videoHeight } = video;
                canvas.width = videoWidth;
                canvas.height = videoHeight;
                ctx.clearRect(0, 0, videoWidth, videoHeight);
                ctx.font = "16px sans-serif";
                ctx.textBaseline = "top";

                objects.forEach((detectedObject) => {
                    const [x, y, width, height] = detectedObject.bbox;
                    const label = `${detectedObject.class} (${Math.round(detectedObject.score * 100)}%)`;

                    // Draw box
                    ctx.strokeStyle = "#00FF00";
                    ctx.lineWidth = 3;
                    const mirroredX = videoWidth - x;
                    const mirroredWidth = -width;
                    ctx.strokeRect(mirroredX, y, mirroredWidth, height);

                    // Draw label background
                    ctx.fillStyle = "#00FF00";
                    const textWidth = ctx.measureText(label).width;
                    ctx.fillRect(mirroredX, y, textWidth + 8, 22);

                    // Draw label text
                    ctx.fillStyle = "#000000";
                    ctx.fillText(label, mirroredX + 4, y + 2);
                });
            }
        };

        const detectObjects = async () => {
            console.log("Running detection:", new Date().toLocaleTimeString());
            if (
                modelRef.current &&
                videoRef.current &&
                canvasRef.current &&
                videoRef.current.readyState === 4
            ) {
                const results = await modelRef.current.detect(videoRef.current);
                // setDetectedObjects(results);
                labelObjects(results);
            }

            console.log({
                modelExists: !!modelRef.current,
                videoExists: !!videoRef.current,
                canvasExists: !!canvasRef.current,
                videoReadyState: videoRef.current?.readyState,
                videoReady: videoRef.current?.readyState === 4,
            });
            requestRef.current = requestAnimationFrame(detectObjects);
        };

        return () => {
            if (stream) {
                stream.getTracks().forEach((track) => track.stop());
            }
            if (requestRef.current) {
                cancelAnimationFrame(requestRef.current);
            };
            isMounted = false;
        };
    }, []);

    return (
        <main className="relative flex min-h-screen w-full items-center justify-center p-4">
            <div className="relative w-full max-w-md">
                {isModelLoading ? <p>Model is loading, please wait...</p> : null}
                
                {error ? (
                <p className="text-red-500">{error}</p>
                ) : (
                <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full rounded-lg bg-black"
                    style={{
                        transform: "scaleX(-1)",
                    }}
                />
                )}

                <canvas
                    ref={canvasRef}
                    className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                />
            </div>
        </main>
    );
}