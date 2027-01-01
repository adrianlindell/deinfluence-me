import { useEffect, useRef, useState } from "react";
import { env, pipeline, RawImage } from "@huggingface/transformers";
import * as StackBlur from 'stackblur-canvas';

type ObjectDetectorProps = {
    videoRef: { current: HTMLVideoElement | null };
};

type BlockMode = 'block' | 'alert' | 'blur' | 'counterargument';

// Prevent Transformers.js from checking localhost:5173/models/ first
env.allowLocalModels = false;
env.useBrowserCache = true;

// Run detection every 200ms (5 FPS)
const INFERENCE_INTERVAL_MS = 200;

const candidateLabels = [
    "a commercial advertisement promoting a product or brand",
    "a branded promotional advertisement",
    "a product advertisement with a brand logo",
    "a retail promotion advertising a product or service",
    "a sale advertisement displaying a discount or special offer",
    "a branded marketing poster",
    "a commercial advertisement with promotional text and branding",
    "a product advertisement featuring a company logo",
    "a sponsored advertisement",
    // "a human face",
];

type Detection = {
    score: number;
    label: string;
    box: {
        xmin: number;
        ymin: number;
        xmax: number;
        ymax: number;
    };
};

type OwlDetector = (
    image: RawImage,
    candidateLabels: string[],
    options?: {
        threshold?: number;
        top_k?: number;
    }
) => Detection[];

export default function ObjectDetector({ videoRef }: ObjectDetectorProps) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const detectorRef = useRef<OwlDetector | null>(null);
    const detectionsRef = useRef<Detection[] | null>(null);
    const requestRef = useRef<number | null>(null);
    const [isModelLoading, setIsModelLoading] = useState(true);
    const lastInferenceTime = useRef<number>(0);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let isMounted = true;

        // TODO: raise this into parent level for dropdown to choose mode
        let mode: BlockMode = 'blur'

        const frameCanvas = document.createElement("canvas");
        const frameContext = frameCanvas.getContext("2d");

        async function init() {
            const detector = await pipeline(
                "zero-shot-object-detection",
                "Xenova/owlvit-base-patch32",
            ) as unknown as OwlDetector;

            if (isMounted) {
                detectorRef.current = detector;
                setIsModelLoading(false);
                requestRef.current = requestAnimationFrame(detectObjects);
            }
        }

        init();

        function calculateIoU(a: Detection["box"], b: Detection["box"]) {
            const x1 = Math.max(a.xmin, b.xmin);
            const y1 = Math.max(a.ymin, b.ymin);
            const x2 = Math.min(a.xmax, b.xmax);
            const y2 = Math.min(a.ymax, b.ymax);

            const intersection = Math.max(0, x2 - x1) *
                                Math.max(0, y2 - y1);

            const areaA = (a.xmax - a.xmin) * (a.ymax - a.ymin);
            const areaB = (b.xmax - b.xmin) * (b.ymax - b.ymin);

            return intersection / (areaA + areaB - intersection);
        }


        function deduplicateObjects(objects: Detection[], threshold = 0.5) : Detection[] {
            const sorted = [...objects].sort(
                (a, b) => b.score - a.score
            );

            const kept: Detection[] = [];

            for (const detection of sorted) {
                const duplicate = kept.some(
                    existing =>
                        calculateIoU(detection.box, existing.box) >= threshold
                );

                if (!duplicate) {
                    kept.push(detection);
                }
            }

            return kept;
        }

        const labelObjects = (objects: Detection[]) => {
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
                    const { xmin, ymin, xmax, ymax } = detectedObject.box;
                    const label = `${detectedObject.label} (${Math.round(detectedObject.score * 100)}%)`;
                    const mirroredXMin = videoWidth - xmax;
                    const midpoint = (xmax - xmin) / 2 + videoWidth - xmax;
                    const width = xmax - xmin;
                    const textWidth = ctx.measureText(label).width;
                    const labelX = midpoint - textWidth / 2;
                    const height = ymax - ymin;
                    
                    switch (mode) {
                        // Blur mode
                        // TODO: as part of camera selection, enable mirror/unmirror mode
                        case 'blur':
                            const radius = 50;

                            ctx.save();

                            ctx.translate(mirroredXMin + width, 0);
                            ctx.scale(-1, 1);

                            ctx.drawImage( video,
                                xmin, ymin, xmax - xmin, height,
                                0, ymin, width, height
                            );

                            ctx.restore();

                            StackBlur.canvasRGB(
                                ctx.canvas,
                                mirroredXMin,
                                ymin,
                                width,
                                height,
                                radius
                            );
                            
                            // Draw label background
                            ctx.fillStyle = "#00FF00";
                            ctx.fillRect(labelX - 4, ymin, textWidth + 8, 22);
        
                            // Draw label text
                            ctx.fillStyle = "#000000";
                            ctx.fillText(label, labelX, ymin + 2);
                            break;
                        // Alert mode
                        // Counterargument mode
                        // Block mode
                        case 'block':
                            // Draw box
                            ctx.fillStyle = "#000000";
                            ctx.fillRect(mirroredXMin, ymin, width, height);
        
                            // Draw label background
                            ctx.fillStyle = "#00FF00";
                            ctx.fillRect(labelX - 4, ymin, textWidth + 8, 22);
        
                            // Draw label text
                            ctx.fillStyle = "#000000";
                            ctx.fillText(label, labelX, ymin + 2);
                            break;
                        default:
                            // Draw box
                            ctx.fillStyle = "#000000";
                            ctx.fillRect(mirroredXMin, ymin, width, height);
        
                            // Draw label background
                            ctx.fillStyle = "#00FF00";
                            ctx.fillRect(labelX - 4, ymin, textWidth + 8, 22);
        
                            // Draw label text
                            ctx.fillStyle = "#000000";
                            ctx.fillText(label, labelX, ymin + 2);
                    }
                });
            }
        };

        const detectObjects = async () => {
            if (
                videoRef.current &&
                canvasRef.current &&
                detectorRef.current &&
                frameContext &&
                videoRef.current.readyState === 4
            ) {
                const now = performance.now();

                if (now - lastInferenceTime.current >= INFERENCE_INTERVAL_MS) {
                    lastInferenceTime.current = now;

                    const { videoWidth, videoHeight } = videoRef.current;

                    // Set frame canvas dimensions.
                    frameCanvas.width = videoWidth;
                    frameCanvas.height = videoHeight;

                    // Capture the actual video frame.
                    frameContext.drawImage(
                        videoRef.current,
                        0,
                        0,
                        videoWidth,
                        videoHeight
                    );

                    // Convert the captured frame into a RawImage.
                    const image = RawImage.fromCanvas(frameCanvas);

                    detectionsRef.current = await detectorRef.current(
                        image,
                        candidateLabels,
                        {
                            threshold: 0.1,
                            top_k: 20
                        }
                    );

                    detectionsRef.current = deduplicateObjects(detectionsRef.current);

                    labelObjects(detectionsRef.current);
                }
            }

            requestRef.current = requestAnimationFrame(detectObjects);
        };

        return () => {
            if (requestRef.current) {
                cancelAnimationFrame(requestRef.current);
            };
            isMounted = false;
        };
    }, []);

    return (
        <div>
            <canvas
                ref={canvasRef}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
            />
            {isModelLoading ? <p>Model is loading, please wait...</p> : null}
        </div>
    );
}