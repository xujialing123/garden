
import React, { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Text, Float, MeshDistortMaterial } from '@react-three/drei';
import '../types';

interface SwipeInteractionProps {
  pinchData: { x: number; y: number; z: number; isPinching: boolean; raw?: { thumb: any, index: any } };
  onSuccess: () => void;
}

export const SwipeInteraction: React.FC<SwipeInteractionProps> = ({ pinchData, onSuccess }) => {
  const cardRef = useRef<THREE.Group>(null);
  const arrowRef = useRef<THREE.Mesh>(null);
  const slotLightRef = useRef<THREE.Mesh>(null);
  
  const [isPicked, setIsPicked] = useState(false);
  const [isSwiped, setIsSwiped] = useState(false);
  const [swipeProgress, setSwipeProgress] = useState(0);

  const initialCardPos = new THREE.Vector3(4, -1, 2);
  const readerPos = new THREE.Vector3(-4, 0, 2);
  const slotX = readerPos.x + 1.25; 

  useFrame((state, delta) => {
    if (arrowRef.current) {
      arrowRef.current.position.y = Math.sin(state.clock.elapsedTime * 5) * 0.4;
    }

    if (!cardRef.current || isSwiped) return;

    const handPos = new THREE.Vector3(pinchData.x, pinchData.y, pinchData.z);

    if (pinchData.isPinching) {
      if (!isPicked) {
        const dist = cardRef.current.position.distanceTo(handPos);
        if (dist < 15) setIsPicked(true);
      }
    } else {
      setIsPicked(false);
      setSwipeProgress(0);
    }

    if (isPicked) {
      const isNearReader = handPos.x < 0; 

      if (isNearReader) {
        const targetPos = new THREE.Vector3(slotX, handPos.y, readerPos.z);
        cardRef.current.position.lerp(targetPos, 0.4);
        cardRef.current.rotation.set(0, 0, Math.PI / 2);
        const progress = THREE.MathUtils.clamp((3 - cardRef.current.position.y) / 6, 0, 1);
        setSwipeProgress(progress);
        if (progress > 0.85) {
          setIsSwiped(true);
          onSuccess();
        }
      } else {
        const tetheredHandPos = new THREE.Vector3(handPos.x, handPos.y, readerPos.z);
        cardRef.current.position.lerp(tetheredHandPos, 0.3);
        cardRef.current.rotation.z = THREE.MathUtils.lerp(cardRef.current.rotation.z, Math.PI / 2, 0.1);
        setSwipeProgress(0);
      }
    } else {
      cardRef.current.position.lerp(initialCardPos, 0.1);
      cardRef.current.rotation.set(-0.3, 0, 0);
      setSwipeProgress(0);
    }

    if (slotLightRef.current) {
        slotLightRef.current.position.y = 3.5 - (swipeProgress * 7);
        slotLightRef.current.scale.setScalar(isPicked ? 2.0 : 1.0);
    }
  });

  return (
    <group>
      {/* High Intensity Lighting */}
      <ambientLight intensity={2.5} />
      <pointLight position={[10, 10, 10]} intensity={5} color="#ffffff" />
      <pointLight position={[-10, 5, 10]} intensity={4} color="#00ffff" />
      <spotLight position={[0, 25, 10]} angle={0.6} penumbra={1} intensity={10} castShadow />
      
      {/* Visual Guide Rail */}
      {isPicked && (
        <mesh position={[slotX, 0, readerPos.z - 0.1]}>
          <planeGeometry args={[0.3, 15]} />
          <meshBasicMaterial color="#00ffff" transparent opacity={0.5} />
        </mesh>
      )}

      {/* Brighter Stage */}
      <mesh position={[0, -6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[200, 200]} />
        <MeshDistortMaterial speed={0.5} distort={0.01} color="#002244" transparent opacity={0.9} emissive="#004488" emissiveIntensity={1.2} />
      </mesh>

      {/* Hand Interaction Marker */}
      <group position={[pinchData.x, pinchData.y, pinchData.z]}>
        <mesh>
          <sphereGeometry args={[0.8, 32, 32]} />
          <meshBasicMaterial color={pinchData.isPinching ? "#00ffff" : "#ffffff"} />
        </mesh>
        <pointLight intensity={pinchData.isPinching ? 60 : 20} color="#00ffff" distance={25} />
      </group>

      {/* High-Contrast Reader Unit */}
      <group position={readerPos.toArray()}>
        <mesh>
          <boxGeometry args={[3, 9, 3]} />
          <meshStandardMaterial color="#1a1a1a" metalness={1} roughness={0.1} />
        </mesh>
        
        <mesh position={[1.51, 0, 0]}>
          <boxGeometry args={[0.2, 8, 1.2]} />
          <meshBasicMaterial color="#000000" />
        </mesh>

        <mesh ref={slotLightRef} position={[1.55, 0, 0]}>
           <boxGeometry args={[0.5, 0.4, 1.5]} />
           <meshBasicMaterial color={isSwiped ? "#00ff88" : "#00ffff"} toneMapped={false} />
        </mesh>

        <mesh position={[0.5, 3.5, 1.51]}>
           <planeGeometry args={[2.4, 1.2]} />
           <meshBasicMaterial color="#003366" />
           <Text position={[0, 0, 0.05]} fontSize={0.25} color={isSwiped ? "#00ff88" : "#00ffff"}>
             {isSwiped ? "ACCESS GRANTED" : "INSERT CARD"}
           </Text>
        </mesh>
      </group>

      {/* Card Object */}
      <group ref={cardRef} position={initialCardPos.toArray()}>
        <Float speed={5} rotationIntensity={0.3} floatIntensity={0.5}>
          <group>
            <mesh>
              <boxGeometry args={[4.5, 2.8, 0.25]} />
              <meshStandardMaterial 
                color={isPicked ? "#00ccff" : "#0099ff"} 
                emissive={isPicked ? "#00ffff" : "#0066cc"}
                emissiveIntensity={isPicked ? 3.0 : 1.0}
              />
            </mesh>
            <mesh position={[0, 0.8, 0.14]}>
              <planeGeometry args={[4.5, 0.7]} />
              <meshBasicMaterial color="#000000" />
            </mesh>
            <mesh position={[-1.6, -0.6, 0.14]}>
               <planeGeometry args={[0.8, 0.6]} />
               <meshStandardMaterial color="#ffcc00" metalness={1} roughness={0.1} emissive="#ff9900" emissiveIntensity={0.5} />
            </mesh>
          </group>
        </Float>
      </group>

      {/* Removed all 3D floating text instruction groups to avoid overlap with UI hint box */}
    </group>
  );
};

