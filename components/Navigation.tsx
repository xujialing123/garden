
import React, { useRef, useEffect, useState } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

const useKeyboardControls = () => {
  const keys = useRef(new Set<string>());

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => keys.current.add(e.code);
    const handleKeyUp = (e: KeyboardEvent) => keys.current.delete(e.code);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  return keys;
};

interface NavigationProps {
  targetPosition?: [number, number, number] | null;
  startDiveAnimation?: boolean;
}

export const Navigation: React.FC<NavigationProps> = ({ targetPosition, startDiveAnimation }) => {
  const { camera } = useThree();
  const controlsRef = useRef<any>(null);
  const keys = useKeyboardControls();
  const speed = 0.15;
  const isTransitioning = useRef(false);
  const [isDiving, setIsDiving] = useState(false);
  const lastTargetRef = useRef<THREE.Vector3 | null>(null);

  // Trigger Dive Animation when entering garden
  useEffect(() => {
    if (startDiveAnimation) {
      setIsDiving(true);
      camera.position.set(0, 100, 30); 
      camera.lookAt(0, 0, 0);
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 0, 0);
      }
    }
  }, [startDiveAnimation, camera]);

  // Handle Inspection target changes
  useEffect(() => {
    if (targetPosition) {
      const newTarget = new THREE.Vector3(...targetPosition);
      if (!lastTargetRef.current || !lastTargetRef.current.equals(newTarget)) {
        isTransitioning.current = true;
        lastTargetRef.current = newTarget;
      }
    } else {
      isTransitioning.current = false;
      lastTargetRef.current = null;
    }
  }, [targetPosition]);

  useFrame((state, delta) => {
    if (!controlsRef.current) return;

    // Cinematic DIVE Animation
    if (isDiving) {
      const targetCamPos = new THREE.Vector3(0, 4, 25);
      camera.position.lerp(targetCamPos, delta * 1.8);
      controlsRef.current.target.lerp(new THREE.Vector3(0, 0, 0), delta * 1.8);
      
      if (camera.position.distanceTo(targetCamPos) < 0.2) {
        setIsDiving(false);
      }
      controlsRef.current.update();
      return;
    }

    // Inspection Mode: Glide to the item
    if (targetPosition && Array.isArray(targetPosition) && isTransitioning.current) {
      const targetVec = new THREE.Vector3(...targetPosition);
      
      // Target the object
      controlsRef.current.target.lerp(targetVec, delta * 3.5);
      
      // Move camera to a comfortable viewing distance
      const offset = new THREE.Vector3(0, 0, 8).applyQuaternion(camera.quaternion);
      const desiredCamPos = targetVec.clone().add(offset);
      camera.position.lerp(desiredCamPos, delta * 3.5);
      
      // Once we are close enough, hand over control back to the user/OrbitControls
      // This prevents the "jitter/convulsion" by not fighting the controlsRef.current update
      if (camera.position.distanceTo(desiredCamPos) < 0.05) {
          isTransitioning.current = false;
      }
      controlsRef.current.update();
      return; 
    }

    // Free Flight Mode (WASD)
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    camera.getWorldDirection(forward);
    forward.normalize();
    right.crossVectors(forward, camera.up).normalize();

    const moveVector = new THREE.Vector3(0, 0, 0);
    if (keys.current.has('KeyW') || keys.current.has('ArrowUp')) moveVector.add(forward);
    if (keys.current.has('KeyS') || keys.current.has('ArrowDown')) moveVector.sub(forward);
    if (keys.current.has('KeyA') || keys.current.has('ArrowLeft')) moveVector.sub(right);
    if (keys.current.has('KeyD') || keys.current.has('ArrowRight')) moveVector.add(right);
    if (keys.current.has('Space')) moveVector.add(up);
    if (keys.current.has('ShiftLeft')) moveVector.sub(up);

    if (moveVector.length() > 0) {
      // If moving, we definitely aren't "transitioning" to a specific point anymore
      isTransitioning.current = false;
      moveVector.normalize().multiplyScalar(speed);
      camera.position.add(moveVector);
      controlsRef.current.target.add(moveVector);
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.6}
      zoomSpeed={0.6}
      minDistance={2}
      maxDistance={150}
      onStart={() => {
        // Stop auto-transition if user manually drags
        isTransitioning.current = false;
      }}
    />
  );
};
