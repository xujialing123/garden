
import React, { Suspense, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { EffectComposer, Bloom, Vignette, Noise } from '@react-three/postprocessing';
import { Stars } from '@react-three/drei';
import * as THREE from 'three';
import { AuroraBackground } from './Aurora';
import { MemoryNode } from './MemoryNode';
import { Navigation } from './Navigation';
import { SwipeInteraction } from './SwipeInteraction';
import { ParticleImage } from './ParticleImage';
import { TimeTunnel } from './TimeTunnel';
import { InteractiveScene } from './InteractiveScene';
import { MemoryItem, GardenConfig, InteractiveMode } from '../types';

interface WorldProps {
  showIntro: boolean;
  showSplash: boolean;
  isTransitioning: boolean;
  isLoading: boolean;
  onSelect: (item: MemoryItem) => void;
  selectedItem: MemoryItem | null;
  audioRef: React.MutableRefObject<number>;
  visualizerImage: string | null;
  memories: MemoryItem[];
  gardenConfig: GardenConfig | null;
  pinchData: { x: number; y: number; z: number; isPinching: boolean };
  onSwipeSuccess: () => void;
  isInteracting: boolean;
  interactiveMode: InteractiveMode;
  audioLevel: number;
  isChatOpen: boolean;
}

export const World = React.memo(({
  showIntro,
  showSplash,
  isTransitioning,
  onSelect,
  selectedItem,
  audioRef,
  visualizerImage,
  memories,
  gardenConfig,
  pinchData,
  onSwipeSuccess,
  isInteracting,
  interactiveMode,
  audioLevel,
  isChatOpen
}: WorldProps) => {
  const isGardenActive = !showIntro && !isTransitioning;
  const bgColor = isInteracting ? '#000000' : '#000005';

  const cameraTargetPosition = useMemo((): [number, number, number] | undefined => {
    if (isChatOpen) return [0, 0, 0];
    return selectedItem?.position || undefined;
  }, [selectedItem, isChatOpen]);

  const particlePosition = useMemo((): [number, number, number] => {
    if (isChatOpen) return [0, 0, -10]; 
    if (selectedItem && selectedItem.position) return [selectedItem.position[0], selectedItem.position[1] + 4.5, selectedItem.position[2] - 1.5];
    return [0, 8, -5];
  }, [selectedItem, isChatOpen]);

  // Ensure we have a valid image URL for the particle system
  const activeParticleUrl = visualizerImage || selectedItem?.imageUrls[0];

  return (
    <Canvas
      shadows
      camera={{ position: [0, 2, 25], fov: 45 }}
      gl={{ antialias: true, stencil: false, depth: true, toneMappingExposure: 1.0 }}
    >
      <color attach="background" args={[bgColor]} />
      
      {!isInteracting && <Stars radius={100} depth={50} count={6000} factor={4} saturation={0} fade speed={1.5} />}
      {!isInteracting && (
        <AuroraBackground 
          color1={gardenConfig?.auroraColors.color1 || '#010103'}
          color2={gardenConfig?.auroraColors.color2 || '#001a1a'}
          color3={gardenConfig?.auroraColors.color3 || '#00ffaa'}
        />
      )}

      <ambientLight intensity={(isGardenActive || isChatOpen) ? 1.5 : 0.6} />
      <pointLight position={[10, 10, 10]} intensity={(isGardenActive || isChatOpen) ? 3 : 1} />
      
      {isTransitioning ? (
        <Suspense fallback={null}><TimeTunnel /></Suspense>
      ) : showIntro ? (
        <Suspense fallback={null}><SwipeInteraction pinchData={pinchData} onSuccess={onSwipeSuccess} /></Suspense>
      ) : isInteracting && selectedItem && selectedItem.imageUrls[0] ? (
        <Suspense fallback={null}>
          <group position={[0, 0, 0]}>
            <InteractiveScene 
              imageUrl={selectedItem.imageUrls[0]} 
              mode={interactiveMode} 
              audioLevel={audioLevel} 
            />
          </group>
        </Suspense>
      ) : (
        <>
          <Navigation targetPosition={cameraTargetPosition} startDiveAnimation={isGardenActive && showSplash} />
          {!isChatOpen && memories.map((item) => (
            <Suspense key={item.id} fallback={null}>
              <MemoryNode item={item} isSelected={selectedItem?.id === item.id} onSelect={onSelect} isLightMode={false} />
            </Suspense>
          ))}
          {(activeParticleUrl || isChatOpen) && activeParticleUrl && (
            <Suspense fallback={null}>
              <ParticleImage 
                imageUrl={activeParticleUrl} 
                audioRef={audioRef} 
                position={particlePosition} 
              />
            </Suspense>
          )}
        </>
      )}

      <EffectComposer>
        <Bloom luminanceThreshold={0.8} mipmapBlur intensity={isTransitioning ? 3.5 : 0.4} radius={0.2} />
        <Vignette offset={0.3} darkness={0.8} />
        <Noise opacity={0.03} />
      </EffectComposer>
    </Canvas>
  );
});
