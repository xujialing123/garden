
import React, { Component, useRef, useMemo, useState, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame, extend } from '@react-three/fiber';
import { shaderMaterial, useTexture } from '@react-three/drei';
import '../types';

// --- Shader Definition ---

const ParticleMaterial = shaderMaterial(
  {
    uTime: 0,
    uAudio: 0,
    uOpacity: 0,
    uTexture: new THREE.Texture(),
  },
  // Vertex Shader
  `
    uniform float uTime;
    uniform float uAudio;
    uniform float uOpacity;
    uniform sampler2D uTexture;
    varying vec2 vUv;
    varying float vDisplacement;
    varying vec3 vColor;

    vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
    float snoise(vec2 v){
      const vec4 C = vec4(0.211324865405187, 0.366025403784439,
               -0.577350269189626, 0.024390243902439);
      vec2 i  = floor(v + dot(v, C.yy) );
      vec2 x0 = v -   i + dot(i, C.xx);
      vec2 i1;
      i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
      vec4 x12 = x0.xyxy + C.xxzz;
      x12.xy -= i1;
      i = mod(i, 289.0);
      vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 ))
      + i.x + vec3(0.0, i1.x, 1.0 ));
      vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
      m = m*m ;
      m = m*m ;
      vec3 x = 2.0 * fract(p * C.www) - 1.0;
      vec3 h = abs(x) - 0.5;
      vec3 ox = floor(x + 0.5);
      vec3 a0 = x - ox;
      m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
      vec3 g;
      g.x  = a0.x  * x0.x  + h.x  * x0.y;
      g.yz = a0.yz * x12.xz + h.yz * x12.yw;
      return 130.0 * dot(m, g);
    }

    void main() {
      vUv = uv;
      vec3 pos = position;
      
      vec4 texColor = texture2D(uTexture, uv);
      float luminance = dot(texColor.rgb, vec3(0.299, 0.587, 0.114));
      vColor = texColor.rgb;

      float audioFactor = uAudio * 2.5; 
      
      float wave = sin(uv.y * 5.0 + uTime * 0.8) * 0.08;
      float noise = snoise(uv * 4.0 + uTime * 0.2) * 0.05;
      
      // DISPLACEMENT
      pos.z += (luminance * 2.0) + wave + noise + (audioFactor * 2.0 * (1.0 - luminance));

      vDisplacement = audioFactor;

      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      
      float size = (3.0 + (audioFactor * 8.0) + (luminance * 2.5)) * uOpacity;
      gl_PointSize = size * (60.0 / -gl_Position.z);
    }
  `,
  // Fragment Shader
  `
    uniform sampler2D uTexture;
    uniform float uAudio;
    uniform float uOpacity;
    varying vec2 vUv;
    varying float vDisplacement;
    varying vec3 vColor;

    void main() {
      vec4 texColor = texture2D(uTexture, vUv);
      if (texColor.a < 0.05) discard;
      
      vec2 coord = gl_PointCoord - vec2(0.5);
      float dist = length(coord);
      if(dist > 0.5) discard;
      
      vec3 color = vColor;
      color = smoothstep(0.0, 1.0, color);
      
      float gray = dot(color, vec3(0.299, 0.587, 0.114));
      color = mix(vec3(gray), color, 1.4);

      vec3 glow = vec3(0.3, 0.9, 1.0) * vDisplacement * 1.5;
      float rim = 1.0 - smoothstep(0.2, 0.5, dist);
      color += glow * rim;

      gl_FragColor = vec4(color, uOpacity);
    }
  `
);

extend({ ParticleMaterial });

interface ParticleImageProps {
  imageUrl: string;
  audioRef: React.MutableRefObject<number>;
  position: [number, number, number];
}

interface ErrorBoundaryProps {
  children?: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ParticleErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };
  props: ErrorBoundaryProps;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.props = props;
  }

  static getDerivedStateFromError() { return { hasError: true }; }
  
  componentDidCatch(error: any) {
      console.warn("ParticleImage Texture Load Error:", error);
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

const ParticleImageContent: React.FC<ParticleImageProps> = ({ imageUrl, audioRef }) => {
  const materialRef = useRef<any>(null);
  const texture = useTexture(imageUrl);
  const [opacity, setOpacity] = useState(0);
  
  const geometry = useMemo(() => {
    return new THREE.PlaneGeometry(8, 5.3, 400, 260);
  }, []);

  useEffect(() => {
    // Reset opacity on image change
    setOpacity(0);
  }, [imageUrl]);

  useFrame((state, delta) => {
    if (materialRef.current) {
      const targetAudio = audioRef.current;
      materialRef.current.uAudio = THREE.MathUtils.lerp(materialRef.current.uAudio, targetAudio, 0.15);
      materialRef.current.uTime += delta;
      materialRef.current.uTexture = texture;
      
      // Smooth fade in
      if (opacity < 1) {
        const nextOpacity = Math.min(1, opacity + delta * 1.5);
        setOpacity(nextOpacity);
        materialRef.current.uOpacity = nextOpacity;
      }
    }
  });

  return (
    <points geometry={geometry}>
      {/* @ts-ignore */}
      <particleMaterial
          ref={materialRef}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending} 
      />
    </points>
  );
};

export const ParticleImage: React.FC<ParticleImageProps> = (props) => {
  return (
    <ParticleErrorBoundary>
        <group position={props.position}>
             <ParticleImageContent key={props.imageUrl} {...props} />
        </group>
    </ParticleErrorBoundary>
  );
};
