
import React, { useEffect, useRef, useState } from 'react';
import { HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

interface HandTrackerProps {
  onPinch: (data: { x: number; y: number; z: number; isPinching: boolean }) => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onStatusChange?: (status: 'loading' | 'ready' | 'error') => void;
}

// Pre-load the vision tasks and model as early as possible
const VISION_WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

let visionPromise: Promise<any> | null = null;
let landmarkerPromise: Promise<HandLandmarker> | null = null;

const getVision = () => {
  if (!visionPromise) {
    visionPromise = FilesetResolver.forVisionTasks(VISION_WASM_URL);
  }
  return visionPromise;
};

const getLandmarker = async () => {
  if (!landmarkerPromise) {
    const vision = await getVision();
    landmarkerPromise = HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MODEL_URL,
        delegate: "GPU"
      },
      runningMode: "VIDEO",
      numHands: 1,
      minHandDetectionConfidence: 0.4,
      minHandPresenceConfidence: 0.4,
      minTrackingConfidence: 0.4
    });
  }
  return landmarkerPromise;
};

// Start pre-fetching immediately when the module is loaded
if (typeof window !== 'undefined') {
  getLandmarker().catch(() => { /* Silent pre-fetch fail */ });
}

export const HandTracker: React.FC<HandTrackerProps> = ({ onPinch, videoRef, onStatusChange }) => {
  const [isLoaded, setIsLoaded] = useState(false);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const requestRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;

    async function setup() {
      onStatusChange?.('loading');

      try {
        const landmarker = await getLandmarker();
        
        if (!active) return;

        landmarkerRef.current = landmarker;
        setIsLoaded(true);
        onStatusChange?.('ready');
      } catch (error) {
        console.error("MediaPipe HandLandmarker initialization failed:", error);
        onStatusChange?.('error');
      }
    }

    setup();

    return () => {
      active = false;
      if (requestRef.current) {
        cancelAnimationFrame(requestRef.current);
        requestRef.current = null;
      }
      // Note: We don't close the landmarker here because it's a singleton now
      // This makes subsequent mounts instant.
    };
  }, []);

  useEffect(() => {
    if (!isLoaded || !videoRef.current) return;

    const predict = () => {
      const video = videoRef.current;
      
      if (
        video && 
        landmarkerRef.current && 
        video.readyState >= 2 && 
        !video.paused &&
        video.videoWidth > 0 
      ) {
        try {
          const startTimeMs = performance.now();
          const results = landmarkerRef.current.detectForVideo(video, startTimeMs);
          
          if (results.landmarks && results.landmarks.length > 0) {
            const landmarks = results.landmarks[0];
            const thumbTip = landmarks[4];
            const indexTip = landmarks[8];
            
            // 欧式距离
            const distance = Math.sqrt(
              Math.pow(thumbTip.x - indexTip.x, 2) +
              Math.pow(thumbTip.y - indexTip.y, 2) +
              Math.pow(thumbTip.z - indexTip.z, 2)
            );

            // Pinch 判定：更宽松的阈值 (0.12)
            const isPinching = distance < 0.12;
            
            const centerX = (thumbTip.x + indexTip.x) / 2;
            const centerY = (thumbTip.y + indexTip.y) / 2;

            onPinch({
              x: (0.5 - centerX) * 45, 
              y: (0.5 - centerY) * 35, 
              z: 2, 
              isPinching
            });
          } else {
            // 没有检测到手时重置
            onPinch({ x: 0, y: 0, z: 2, isPinching: false });
          }
        } catch (error) {
          // 静默处理检测异常
        }
      }
      requestRef.current = requestAnimationFrame(predict);
    };

    predict();

    return () => {
      if (requestRef.current) {
        cancelAnimationFrame(requestRef.current);
        requestRef.current = null;
      }
    };
  }, [isLoaded, videoRef, onPinch]);

  return null;
};
