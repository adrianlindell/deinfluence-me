import { useEffect, useRef, useState } from "react";

type CameraProps = {
    videoRef: React.RefObject<HTMLVideoElement | null>;
};

export default function Camera({ videoRef } : CameraProps) {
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

                if (!isMounted) {
                    stream.getTracks().forEach(track => track.stop());
                    return;
                }

                if (videoRef.current) {
                    videoRef.current.srcObject = stream;

                    await videoRef.current.play();
                }
            } catch (err) {
                setError("Camera access denied or unavailable.");
                console.error(err);
            }
        }

        startCamera();

        return () => {
            if (stream) {
                stream.getTracks().forEach((track) => track.stop());
            }
            isMounted = false;
        };
    }, []);

    return (
        <div>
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
        </div>
    );
}