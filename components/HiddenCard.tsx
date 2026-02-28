
import React, { useRef, useState, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Float, useTexture } from '@react-three/drei';
import * as THREE from 'three';
// Fix: Import types to ensure JSX intrinsic elements are recognized
import '../types';

interface HiddenCardProps {
  onFound: () => void;
  position?: [number, number, number];
  memoryId: string;
}

// --- Card Reader Component ---
// Renders a simple card reader device at a specific position
const CardReader = ({ position, rotation }: { position: [number, number, number], rotation?: [number, number, number] }) => (
    <group position={position} rotation={rotation ? new THREE.Euler(...rotation) : new THREE.Euler(0,0,0)}>
        {/* Base Unit */}
        <mesh position={[0, 0, 0]}>
            <boxGeometry args={[0.6, 1.2, 0.4]} />
            <meshStandardMaterial color="#1a1a1a" metalness={0.7} roughness={0.2} />
        </mesh>
        {/* Swipe Groove */}
        <mesh position={[0.15, 0, 0.21]}>
             <boxGeometry args={[0.1, 1.0, 0.05]} />
             <meshStandardMaterial color="#000" />
        </mesh>
        {/* LED Indicator */}
        <mesh position={[0, 0.5, 0.21]}>
             <boxGeometry args={[0.2, 0.05, 0.02]} />
             <meshBasicMaterial color="#00ff00" />
        </mesh>
        <pointLight position={[0, 0.5, 0.3]} color="#00ff00" distance={0.5} intensity={1} />
    </group>
);

// --- The Magnetic Card Object with Swipe Logic ---
const MagneticCardModel = ({ 
    onClick, 
    found, 
    readerPosition 
}: { 
    onClick: () => void; 
    found: boolean; 
    readerPosition: [number, number, number] 
}) => {
  const meshRef = useRef<THREE.Group>(null);
  
  // Animation State
  const animState = useRef<'idle' | 'moving' | 'swiping' | 'done'>('idle');
  const animTime = useRef(0);

  useFrame((state, delta) => {
    if (!meshRef.current) return;

    if (found) {
        if (animState.current === 'idle') animState.current = 'moving';
        
        animTime.current += delta;
        const readerPos = new THREE.Vector3(...readerPosition);

        // STAGE 1: Fly to top of reader slot
        if (animState.current === 'moving') {
            // Target: slightly above the groove
            const startSwipePos = readerPos.clone().add(new THREE.Vector3(0.15, 0.6, 0.3)); 
            
            meshRef.current.position.lerp(startSwipePos, 0.1);
            
            // Rotate to be vertical for swipe (90 deg on X to stand up, then adjust for reader orientation)
            // Assuming reader is roughly facing Z or -Z, we orient card vertical
            const targetRot = new THREE.Euler(0, 0, Math.PI/2); 
            
            // Simple approach: Reset rotation to align with reader slot verticality
            // Ideally we match reader rotation, but for this fixed camera angle scene:
            meshRef.current.rotation.x = THREE.MathUtils.lerp(meshRef.current.rotation.x, 0, 0.1);
            meshRef.current.rotation.y = THREE.MathUtils.lerp(meshRef.current.rotation.y, 0, 0.1);
            meshRef.current.rotation.z = THREE.MathUtils.lerp(meshRef.current.rotation.z, Math.PI/2, 0.1);

            if (meshRef.current.position.distanceTo(startSwipePos) < 0.1) {
                animState.current = 'swiping';
            }
        } 
        // STAGE 2: Swipe Down
        else if (animState.current === 'swiping') {
            const endSwipePos = readerPos.clone().add(new THREE.Vector3(0.15, -0.4, 0.3)); 
            
            meshRef.current.position.lerp(endSwipePos, 0.2); // Fast swipe

            if (meshRef.current.position.distanceTo(endSwipePos) < 0.1) {
                animState.current = 'done';
            }
        }
    } else {
        // Gentle bobbing when hidden
        meshRef.current.position.y = 0.1 + Math.sin(state.clock.elapsedTime * 2) * 0.02;
    }
  });

  return (
    <group ref={meshRef}>
        {!found && (
            <mesh position={[0, 0, -0.05]} rotation={[-Math.PI/2, 0, 0]}>
                <ringGeometry args={[0.3, 0.5, 32]} />
                <meshBasicMaterial color="#00ffff" transparent opacity={0.3} side={THREE.DoubleSide} />
            </mesh>
        )}
        <mesh 
            onClick={(e) => { e.stopPropagation(); onClick(); }}
            onPointerOver={() => document.body.style.cursor = 'pointer'}
            onPointerOut={() => document.body.style.cursor = 'auto'}
            position={[0, 0.1, 0]} 
            rotation={[-Math.PI / 2, 0, 0]}
        >
            <boxGeometry args={[0.85, 0.54, 0.02]} />
            <meshStandardMaterial 
                color={found ? "#ffd700" : "#1e40af"} 
                roughness={0.3}
                metalness={0.6}
            />
            {/* Stripe */}
            <mesh position={[0, 0, 0.011]}>
                <planeGeometry args={[0.85, 0.15]} />
                <meshBasicMaterial color="#111" />
            </mesh>
             {/* Text Hint on Card */}
             <mesh position={[0, 0.1, 0.011]}>
                <planeGeometry args={[0.6, 0.1]} />
                <meshBasicMaterial color="#ffffff" opacity={0.5} transparent />
            </mesh>
        </mesh>
    </group>
  );
};

// --- Scene 1: Factory Floor (Enhanced) ---
const FactoryScene = () => (
    <group>
        {/* Floor */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]}>
            <planeGeometry args={[12, 12]} />
            <meshStandardMaterial color="#222" roughness={0.7} metalness={0.4} />
        </mesh>
        {/* Grid Overlay */}
        <gridHelper args={[12, 12, 0x444444, 0x222222]} position={[0, -0.49, 0]} />

        {/* Card Reader Unit on Pole */}
        {/* Fixed: Lifted reader y to 2.6 to sit ON TOP of the 2-unit high pole (center 1, height 2 -> top 2) + reader half-height 0.6 = 2.6 */}
        <group position={[3.5, 0, 2]}>
             <mesh position={[0, 1, 0]}>
                 <boxGeometry args={[0.2, 2, 0.2]} />
                 <meshStandardMaterial color="#555" />
             </mesh>
             <CardReader position={[0, 2.6, 0]} rotation={[0, -Math.PI/4, 0]} />
        </group>

        {/* Industrial Pipes System */}
        <group position={[-3, 2, -3]}>
             <mesh rotation={[0, 0, Math.PI/2]}>
                <cylinderGeometry args={[0.4, 0.4, 8, 16]} />
                <meshStandardMaterial color="#556677" metalness={0.6} roughness={0.3} />
            </mesh>
            <mesh position={[0, 1, 0]} rotation={[0, 0, Math.PI/2]}>
                <cylinderGeometry args={[0.2, 0.2, 8, 16]} />
                <meshStandardMaterial color="#885544" metalness={0.5} roughness={0.5} />
            </mesh>
        </group>

        {/* Large Machine Unit */}
        <group position={[2, 1, 2]}>
            <mesh position={[0, 0, 0]}>
                <boxGeometry args={[3, 3, 2]} />
                <meshStandardMaterial color="#2a3b4c" roughness={0.4} />
            </mesh>
        </group>

        {/* Conveyor Belt */}
        <group position={[0, 0, 0]}>
             <mesh position={[0, 0, 0]} rotation={[0, 0, 0]}>
                 <boxGeometry args={[8, 0.5, 1]} />
                 <meshStandardMaterial color="#1a1a1a" />
             </mesh>
             <mesh position={[0, 0.26, 0]} rotation={[-Math.PI/2, 0, 0]}>
                 <planeGeometry args={[8, 0.8]} />
                 <meshStandardMaterial color="#333" roughness={0.8} />
             </mesh>
             {/* Legs */}
             <mesh position={[-3, -1, 0]}><cylinderGeometry args={[0.1, 0.1, 2]} /><meshStandardMaterial color="#555"/></mesh>
             <mesh position={[3, -1, 0]}><cylinderGeometry args={[0.1, 0.1, 2]} /><meshStandardMaterial color="#555"/></mesh>
        </group>

        {/* Boxes on Conveyor */}
        <mesh position={[-2, 0.6, 0]} rotation={[0, 0.2, 0]}>
             <boxGeometry args={[0.8, 0.6, 0.8]} />
             <meshStandardMaterial color="#8b5a2b" />
        </mesh>
        <mesh position={[1.5, 0.6, 0.1]} rotation={[0, -0.1, 0]}>
             <boxGeometry args={[0.8, 0.6, 0.8]} />
             <meshStandardMaterial color="#8b5a2b" />
        </mesh>

        <pointLight position={[0, 4, 0]} color="#aaaaff" intensity={0.8} distance={10} />
        <pointLight position={[2, 2, 3]} color="#ffaa00" intensity={0.5} distance={5} />
    </group>
);

// --- Scene 2: Subway Station (Enhanced) ---
const SubwayScene = () => (
    <group>
        {/* Tiled Floor */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]}>
            <planeGeometry args={[12, 12]} />
            <meshStandardMaterial color="#dddddd" roughness={0.3} metalness={0.1} />
        </mesh>
        
        {/* Wall */}
        <mesh position={[0, 2, -4]}>
            <boxGeometry args={[12, 5, 0.5]} />
            <meshStandardMaterial color="#f0f0f0" />
        </mesh>

        {/* Turnstiles Row */}
        {[-2, 0, 2].map((x, i) => (
            <group key={i} position={[x, 0.5, 0]}>
                <mesh>
                    <boxGeometry args={[0.5, 1.2, 1.5]} />
                    <meshStandardMaterial color="#cccccc" metalness={0.8} roughness={0.2} />
                </mesh>
                <mesh position={[0.3, 0.2, 0.5]} rotation={[0, 0, -Math.PI/4]}>
                    <cylinderGeometry args={[0.05, 0.05, 1]} />
                    <meshStandardMaterial color="silver" />
                </mesh>
                
                {/* Add Card Reader to middle turnstile */}
                {/* Fixed: Lifted reader y to 1.2 (Turnstile box half-height 0.6 + reader half-height 0.6 = 1.2) */}
                {i === 1 && <CardReader position={[0, 1.2, 0.3]} />}
            </group>
        ))}

        {/* Bench */}
        <group position={[3, 0.2, 2]} rotation={[0, -Math.PI/4, 0]}>
             <mesh position={[0, 0.4, 0]}>
                 <boxGeometry args={[2, 0.1, 0.8]} />
                 <meshStandardMaterial color="#884422" />
             </mesh>
             <mesh position={[0, 0.8, -0.35]}>
                 <boxGeometry args={[2, 0.5, 0.1]} />
                 <meshStandardMaterial color="#884422" />
             </mesh>
             <mesh position={[-0.8, 0.2, 0]}><cylinderGeometry args={[0.05, 0.05, 0.4]}/><meshStandardMaterial color="#333"/></mesh>
             <mesh position={[0.8, 0.2, 0]}><cylinderGeometry args={[0.05, 0.05, 0.4]}/><meshStandardMaterial color="#333"/></mesh>
        </group>

        {/* Ceiling Lights */}
        <mesh position={[0, 4, 0]} rotation={[Math.PI/2, 0, 0]}>
            <planeGeometry args={[10, 8]} />
            <meshBasicMaterial color="#111" />
        </mesh>
        {[-2, 0, 2].map((x, i) => (
             <mesh key={i} position={[x, 3.9, 0]} rotation={[Math.PI/2, 0, 0]}>
                 <planeGeometry args={[0.2, 6]} />
                 <meshBasicMaterial color="#ffffff" toneMapped={false} />
             </mesh>
        ))}

        <pointLight position={[0, 3, 0]} color="#ffffff" intensity={0.8} distance={10} />
    </group>
);

// --- Scene 3: Office (Enhanced) ---
const OfficeScene = () => (
    <group>
        {/* Floor */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]}>
            <planeGeometry args={[10, 10]} />
            <meshStandardMaterial color="#5d4037" roughness={0.8} />
        </mesh>
        
        {/* Walls */}
        <group>
             <mesh position={[0, 2.5, -5]}>
                 <boxGeometry args={[10, 6, 0.2]} />
                 <meshStandardMaterial color="#e0e0e0" />
             </mesh>
             <mesh position={[-5, 2.5, 0]} rotation={[0, Math.PI/2, 0]}>
                 <boxGeometry args={[10, 6, 0.2]} />
                 <meshStandardMaterial color="#d7ccc8" />
             </mesh>
        </group>

        {/* Large Desk */}
        <group position={[0, 0.25, 0]}>
            {/* Desk Surface at y=0.5. Group is at 0.25. Abs Surface center = 0.75. Thickness 0.1. Top = 0.8 */}
            <mesh position={[0, 0.5, 0]}>
                <boxGeometry args={[2.5, 0.1, 1.2]} />
                <meshStandardMaterial color="#5d4037" roughness={0.4} />
            </mesh>
            <mesh position={[-1.1, 0, 0.5]}><cylinderGeometry args={[0.05, 0.05, 1]} /><meshStandardMaterial color="#333"/></mesh>
            <mesh position={[1.1, 0, 0.5]}><cylinderGeometry args={[0.05, 0.05, 1]} /><meshStandardMaterial color="#333"/></mesh>
            <mesh position={[-1.1, 0, -0.5]}><cylinderGeometry args={[0.05, 0.05, 1]} /><meshStandardMaterial color="#333"/></mesh>
            <mesh position={[1.1, 0, -0.5]}><cylinderGeometry args={[0.05, 0.05, 1]} /><meshStandardMaterial color="#333"/></mesh>
            
            {/* Card Reader on Desk */}
            {/* Fixed: Lifted reader y. Desk Top is 0.5 local. Reader half-height 0.6. Pos = 0.5 + 0.6 = 1.1 + extra 0.05 buffer = 1.15 */}
            <CardReader position={[0.8, 1.15, 0.3]} rotation={[0, -0.2, 0]} />
        </group>

        {/* Monitor */}
        <group position={[0, 0.8, -0.3]}>
             <mesh position={[0, 0.3, 0]}>
                 <boxGeometry args={[0.8, 0.6, 0.1]} />
                 <meshStandardMaterial color="#333" />
             </mesh>
             <mesh position={[0, 0.3, 0.06]}>
                 <planeGeometry args={[0.7, 0.5]} />
                 <meshBasicMaterial color="#112233" />
             </mesh>
             <mesh position={[0, -0.1, 0]}>
                 <cylinderGeometry args={[0.05, 0.1, 0.2]} />
                 <meshStandardMaterial color="#333" />
             </mesh>
             <mesh position={[0, -0.2, 0]}>
                 <boxGeometry args={[0.4, 0.05, 0.4]} />
                 <meshStandardMaterial color="#333" />
             </mesh>
        </group>

        {/* Bookshelf */}
        <group position={[-3, 1.5, -4]}>
             <mesh>
                 <boxGeometry args={[2, 4, 0.5]} />
                 <meshStandardMaterial color="#3e2723" />
             </mesh>
             {/* Books (Abstract) */}
             {[0.5, 1.5, 2.5, 3.5].map((y, i) => (
                 <mesh key={i} position={[0, y - 2, 0.26]}>
                     <boxGeometry args={[1.8, 0.8, 0.1]} />
                     <meshStandardMaterial color={`hsl(${i * 60}, 50%, 40%)`} />
                 </mesh>
             ))}
        </group>

        {/* Plant */}
        <group position={[3, 0, -3]}>
             <mesh position={[0, 0.4, 0]}>
                 <cylinderGeometry args={[0.4, 0.3, 0.8]} />
                 <meshStandardMaterial color="#d84315" />
             </mesh>
             <mesh position={[0, 1, 0]}>
                 <dodecahedronGeometry args={[0.6]} />
                 <meshStandardMaterial color="#2e7d32" />
             </mesh>
        </group>
        
        {/* Rug */}
        <mesh position={[0, -0.49, 1.5]} rotation={[-Math.PI/2, 0, 0]}>
            <planeGeometry args={[4, 2.5]} />
            <meshStandardMaterial color="#1a237e" roughness={1} />
        </mesh>

        <pointLight position={[0, 4, 0]} color="#fff8e1" intensity={0.8} distance={10} />
        <ambientLight intensity={0.3} color="#ffffff" />
    </group>
);

export const HiddenCard: React.FC<HiddenCardProps> = ({ onFound, position, memoryId }) => {
  const [found, setFound] = useState(false);
  
  // Determine Scene Type based on ID to be deterministic
  const sceneType = useMemo(() => {
      // Default to office for ID '2' (Intro)
      const idNum = parseInt(memoryId) || 2;
      return idNum % 3; // 0=Factory, 1=Subway, 2=Office
  }, [memoryId]);

  // Hiding spots specific to each scene
  const cardPosition = useMemo(() => {
      let spot: [number, number, number] = [0,0,0];
      if (sceneType === 0) { // Factory
          // On conveyor or behind safety rail
          const spots = [[2.5, 0.6, 2], [-1, 0.65, 0], [4, -0.4, 2.5]];
          spot = spots[Math.floor(Math.random() * spots.length)] as [number, number, number];
      } else if (sceneType === 1) { // Subway
          // Behind turnstile or on bench
          const spots = [[-2, -0.4, 0.5], [3, 0.3, 2], [0, 2.1, -3.7]];
          spot = spots[Math.floor(Math.random() * spots.length)] as [number, number, number];
      } else { // Office
          // Under desk, on shelf, behind plant
          const spots = [[0.5, -0.45, 0.5], [-3, 0.5, -3.7], [3, -0.4, -3]];
          spot = spots[Math.floor(Math.random() * spots.length)] as [number, number, number];
      }
      return spot;
  }, [sceneType]);

  // Determine Absolute Reader Position based on Scene (Calculated from scene definitions)
  const readerPosition = useMemo((): [number, number, number] => {
      // Factory: Group[3.5, 0, 2] + Local[0, 2.6, 0] = [3.5, 2.6, 2]
      if (sceneType === 0) return [3.5, 2.6, 2]; 
      
      // Subway: Group[0, 0.5, 0] + Local[0, 1.2, 0.3] = [0, 1.7, 0.3]
      if (sceneType === 1) return [0, 1.7, 0.3]; 
      
      // Office: Group[0, 0.25, 0] + Local[0.8, 1.15, 0.3] = [0.8, 1.4, 0.3]
      return [0.8, 1.4, 0.3]; 
  }, [sceneType]);

  const handleClick = () => {
    if (found) return;
    setFound(true);
    // Wait for animation to finish before calling parent onFound
    setTimeout(() => {
        onFound();
    }, 2000); // Allow time for fly + swipe
  };

  return (
    <group position={position}>
      {/* Render Specific Scene */}
      {sceneType === 0 && <FactoryScene />}
      {sceneType === 1 && <SubwayScene />}
      {sceneType === 2 && <OfficeScene />}

      {/* The Hidden Item */}
      <group position={cardPosition}>
        <MagneticCardModel onClick={handleClick} found={found} readerPosition={readerPosition.map((v, i) => v - cardPosition[i]) as [number, number, number]} />
      </group>
    </group>
  );
};
