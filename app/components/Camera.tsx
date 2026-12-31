import { useEffect, useRef, useState } from "react";
import * as tf from '@tensorflow/tfjs';
import * as cocoSsd from '@tensorflow-models/coco-ssd';

export function Camera() {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const modelRef = useRef<cocoSsd.ObjectDetection | null>(null);
    const [detectedObjects, setDetectedObjects] = useState<cocoSsd.DetectedObject[]>([]);
    const [isModelLoading, setIsModelLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let stream: MediaStream | null = null;
        let isMounted = true;

        async function startCamera() {
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: true,
                    audio: false,
                });
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                }
            } catch (err) {
                setError("Camera access denied or unavailable.");
                console.error(err);
            }
        }

        startCamera();

        async function startTensorflow() {
            await tf.ready(); // Ensures WebGL/WASM backend is ready
            const loadedModel = await cocoSsd.load();
            
            if (isMounted) {
                modelRef.current = loadedModel;
                setIsModelLoading(false);
            }
        }

        startTensorflow();

        return () => {
            if (stream) {
                stream.getTracks().forEach((track) => track.stop());
            }
            isMounted = false;
        };
    }, []);

    const detectFrame = async () => {
        if (
            modelRef.current &&
            videoRef.current &&
            videoRef.current.readyState === 4
        ) {
            const results = await modelRef.current.detect(videoRef.current);
            setDetectedObjects(results);
        }
    };

    return (
        <main className="flex min-h-screen flex-col items-center justify-center p-4">
            <div>
                {isModelLoading ? <p>Model is loading, please wait...</p> : null}
                
                {error ? (
                <p className="text-red-500">{error}</p>
                ) : (
                <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full max-w-md rounded-lg bg-black"
                    style={{
                        transform: "scaleX(-1)",
                        width: "100%",
                        height: "100%",
                    }}
                />
                )}
            </div>

            <div>
                <button onClick={detectFrame} disabled={isModelLoading}>
                    Detect Objects!
                </button>

                <ul>
                    {detectedObjects.map((obj, idx) => (
                        <li key={idx}>
                            {obj.class} ({Math.round(obj.score * 100)}%)
                        </li>
                    ))}
                </ul>
            </div>

        </main>
    );
}