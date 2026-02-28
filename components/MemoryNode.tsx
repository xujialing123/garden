
import React, { useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Image, Text } from '@react-three/drei';
import { MemoryItem } from '../types';

const FALLBACK_NODE_IMAGE = 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?q=80&w=1000&auto=format&fit=crop';

interface MemoryNodeProps {
  item: MemoryItem;
  isSelected: boolean;
  onSelect: (item: MemoryItem) => void;
  isLightMode?: boolean;
}

interface ErrorBoundaryProps {
  children?: React.ReactNode;
  key?: React.Key;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ImageErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };
  props: ErrorBoundaryProps;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.props = props;
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: any) {
      console.warn("MemoryNode Image Load Error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <mesh scale={[3, 2, 1]}>
          <planeGeometry />
          <meshBasicMaterial color="#333" transparent opacity={0.6} />
          <group position={[0, 0, 0.01]}>
             <mesh>
               <ringGeometry args={[0.3, 0.35, 32]} />
               <meshBasicMaterial color="#555" />
             </mesh>
          </group>
        </mesh>
      );
    }
    return this.props.children;
  }
}

export const MemoryNode: React.FC<MemoryNodeProps> = ({ item, isSelected, onSelect, isLightMode }) => {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  
  const driftSeed = useMemo(() => ({
    x: Math.random() * 10,
    y: Math.random() * 10,
    z: Math.random() * 10,
    speed: 0.2 + Math.random() * 0.3
  }), []);

  const timeOffset = useMemo(() => Math.random() * 100, []);
  const currentScale = useRef(1);
  const targetScale = hovered && !isSelected ? 1.1 : 1;

  const thumbnail = useMemo(() => {
    if (item.imageUrls && item.imageUrls.length > 0) {
      return item.imageUrls[0];
    }
    return FALLBACK_NODE_IMAGE;
  }, [item.imageUrls]);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    
    const t = state.clock.getElapsedTime() + timeOffset;
    
    if (isSelected && item.position) {
       groupRef.current.position.lerp(new THREE.Vector3(...item.position), 0.1);
       
       const targetQuaternion = new THREE.Quaternion();
       const eye = state.camera.position;
       const target = groupRef.current.position;
       const dummy = new THREE.Object3D();
       dummy.position.copy(target);
       dummy.lookAt(eye); 
       targetQuaternion.copy(dummy.quaternion);
       groupRef.current.quaternion.slerp(targetQuaternion, 0.1);

    } else if (item.position) {
       const driftX = Math.sin(t * driftSeed.speed + driftSeed.x) * 0.5;
       const driftY = Math.cos(t * driftSeed.speed + driftSeed.y) * 0.5;
       const driftZ = Math.sin(t * driftSeed.speed * 0.5 + driftSeed.z) * 0.5;

       groupRef.current.position.x = item.position[0] + driftX;
       groupRef.current.position.y = item.position[1] + driftY;
       groupRef.current.position.z = item.position[2] + driftZ;

       const targetQuaternion = new THREE.Quaternion();
       const eye = state.camera.position;
       const target = groupRef.current.position;
       const dummy = new THREE.Object3D();
       dummy.position.copy(target);
       dummy.lookAt(eye); 
       targetQuaternion.copy(dummy.quaternion);
       groupRef.current.quaternion.slerp(targetQuaternion, 0.05);
    }

    currentScale.current = THREE.MathUtils.lerp(currentScale.current, targetScale, delta * 8);
    groupRef.current.scale.setScalar(currentScale.current);
  });

  return (
    <group 
      ref={groupRef} 
      position={new THREE.Vector3(...(item.position || [0, 0, 0]))} 
    >
      <group
        onPointerOver={(e) => { 
            if (isSelected) return;
            e.stopPropagation();
            document.body.style.cursor = 'pointer'; 
            setHovered(true); 
        }}
        onPointerOut={(e) => { 
            if (isSelected) return;
            document.body.style.cursor = 'auto'; 
            setHovered(false); 
        }}
        onClick={(e) => {
            e.stopPropagation();
            if (!isSelected) onSelect(item);
        }}
      >
        <mesh position={[0, 0, -0.01]}>
          <planeGeometry args={[3.1, 2.1]} />
          <meshBasicMaterial 
            color={isLightMode ? "#ffffff" : "#111111"} 
            transparent 
            opacity={isSelected ? 0 : (hovered ? 0.9 : 0.5)} 
          />
        </mesh>

        <ImageErrorBoundary key={thumbnail}>
          {thumbnail && (
            <Image 
              url={thumbnail} 
              scale={[3, 2]} 
              toneMapped={false}
              transparent
              opacity={isSelected ? 0 : (hovered ? 1 : 0.8)} 
            />
          )}
        </ImageErrorBoundary>
        
        {!isSelected && hovered && (
          <Text
            position={[0, -1.3, 0.1]}
            fontSize={0.2}
            color={isLightMode ? "#333333" : "white"}
            anchorX="center"
            anchorY="middle"
            outlineWidth={isLightMode ? 0 : 0.01}
            outlineColor="#000"
          >
            {item.title}
          </Text>
        )}
      </group>
    </group>
  );
};
