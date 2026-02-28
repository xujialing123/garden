
import React, { useRef, useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import { InteractiveMode } from '../types';

interface InteractiveSceneProps {
  imageUrl: string;
  mode: InteractiveMode;
  audioLevel: number;
}

// --- FLUX: Magnetic Flux ---
const MagneticFlux = ({ texture, audioLevel }: { texture: THREE.Texture, audioLevel: number }) => {
  const shader = useMemo(() => ({
    uniforms: { uTexture: { value: texture }, uTime: { value: 0 }, uAudio: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform sampler2D uTexture; uniform float uTime; uniform float uAudio; varying vec2 vUv;
      void main() {
        vec4 texColor = texture2D(uTexture, vUv);
        float activation = smoothstep(0.0, 0.45, uAudio * 1.8);
        vec3 inactiveColor = vec3(0.9, 0.95, 1.0);
        vec3 finalColor = mix(inactiveColor, texColor.rgb, activation);
        float edge = pow(smoothstep(0.35, 0.5, abs(vUv.x - 0.5)) + smoothstep(0.35, 0.5, abs(vUv.y - 0.5)), 2.0);
        finalColor += vec3(0.0, 0.8, 1.0) * edge * uAudio * 5.0;
        gl_FragColor = vec4(finalColor, 1.0);
      }
    `
  }), [texture]);
  useFrame((state) => {
    shader.uniforms.uAudio.value = THREE.MathUtils.lerp(shader.uniforms.uAudio.value, audioLevel, 0.2);
    shader.uniforms.uTime.value = state.clock.getElapsedTime();
  });
  return <mesh><planeGeometry args={[14, 9]} /><shaderMaterial args={[shader]} /></mesh>;
};

// --- PARTICLES: Dark Transit Tunnel ---
const ParticlesTunnel = ({ texture, audioLevel }: { texture: THREE.Texture, audioLevel: number }) => {
  const pointsRef = useRef<THREE.Points>(null);
  const count = 60000;
  
  const particles = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      pos[i * 3] = (u - 0.5) * 14;
      pos[i * 3 + 1] = (v - 0.5) * 9;
      pos[i * 3 + 2] = 0;
      uvs[i * 2] = u;
      uvs[i * 2 + 1] = v;
    }
    return { pos, uvs };
  }, [count]);

  const shader = useMemo(() => ({
    uniforms: {
      uTexture: { value: texture },
      uTime: { value: 0 },
      uAudio: { value: 0 }
    },
    vertexShader: `
      uniform float uTime;
      uniform float uAudio;
      varying vec2 vUv;
      varying float vBrightness;

      vec3 P(float z) { return vec3( 12.0 * cos( z * vec2(0.1, 0.12) ), z); }
      float A(float F, float H, float K, vec3 p) { return abs(dot( sin(F * p * K), vec3(H) )) / K; }

      void main() {
        vUv = uv;
        vec3 pos = position;
        float audio = clamp(uAudio, 0.0, 1.0);
        float transition = smoothstep(0.02, 0.45, audio);
        float T = uTime * 4.0 + 5.0 + 5.0 * sin(uTime * 0.3);
        float depth = (uv.y * 60.0) - 30.0;
        vec3 path = P(depth + T);
        float angle = uv.x * 6.28318;
        float radius = cos((depth + T) * 0.6) * 2.0 + 5.0;
        vec3 p3 = vec3(cos(angle), sin(angle), depth);
        float noise = A(4.0, 0.25, 0.1, p3) + A(T + 8.0, 0.22, 2.0, p3);
        radius += (noise * 3.0 - 2.0) * transition;
        vec3 tunnelPos = vec3(path.x + cos(angle) * radius, path.y + sin(angle) * radius, path.z - T);
        vec3 finalPos = mix(pos, tunnelPos, transition);
        vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
        vBrightness = 1.0 + transition * 2.0 + audio * 5.0;
        gl_PointSize = (1.8 + audio * 12.0) * (50.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTexture;
      uniform float uAudio;
      varying vec2 vUv;
      varying float vBrightness;
      void main() {
        vec4 texColor = texture2D(uTexture, vUv);
        if (texColor.a < 0.1) discard;
        if (length(gl_PointCoord - 0.5) > 0.5) discard;
        vec3 color = texColor.rgb * vBrightness + vec3(0.1, 0.4, 1.0) * clamp(uAudio, 0.0, 1.0) * 4.0;
        color = (color * color) * 1.5;
        gl_FragColor = vec4(clamp(color, 0.0, 1.5), texColor.a);
      }
    `
  }), [texture]);

  useFrame((state) => {
    if (pointsRef.current) {
      const mat = pointsRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uTime.value = state.clock.getElapsedTime();
      mat.uniforms.uAudio.value = THREE.MathUtils.lerp(mat.uniforms.uAudio.value, audioLevel, 0.1);
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={particles.pos} itemSize={3} />
        <bufferAttribute attach="attributes-uv" count={count} array={particles.uvs} itemSize={2} />
      </bufferGeometry>
      <shaderMaterial args={[shader]} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
};

// --- TURBULENCE: Abstract Vortex System ---
const TurbulenceVortex = ({ texture, audioLevel }: { texture: THREE.Texture, audioLevel: number }) => {
  const pointsRef = useRef<THREE.Points>(null);
  const count = 60000;
  
  const particles = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      pos[i * 3] = (u - 0.5) * 14;
      pos[i * 3 + 1] = (v - 0.5) * 9;
      pos[i * 3 + 2] = 0;
      uvs[i * 2] = u;
      uvs[i * 2 + 1] = v;
    }
    return { pos, uvs };
  }, [count]);

  const shader = useMemo(() => ({
    uniforms: { uTexture: { value: texture }, uTime: { value: 0 }, uAudio: { value: 0 } },
    vertexShader: `
      uniform float uTime;
      uniform float uAudio;
      varying vec2 vUv;
      varying vec3 vVortexColor;
      varying float vGlow;
      vec2 r(vec2 v, float t){ float s = sin(t), c = cos(t); return mat2(c, -s, s, c) * v; }
      float n(vec3 p) {
        const float PHI = 1.618033988;
        const mat3 GOLD = mat3(-0.571464913, +0.814921382, +0.096597072, -0.278044873, -0.303026659, +0.911518454, +0.772087367, +0.494042493, +0.399753815);
        return dot(cos(GOLD * p), sin(PHI * p * GOLD));
      }
      void main() {
        vUv = uv;
        vec3 pos = position;
        float audio = clamp(uAudio, 0.0, 1.0);
        float transition = smoothstep(0.05, 0.5, audio);
        vec2 rotatedXY = r(sin(pos.xy * 0.5), uTime * 0.5 + audio * 5.0 + pos.z);
        float noiseVal = n(vec3(pos.xy, uTime * 0.2)) * transition;
        vec3 vortexPos = mix(pos, vec3(rotatedXY * 8.0, pos.z + noiseVal * 5.0 + transition * 2.0), transition);
        vec4 mvPosition = modelViewMatrix * vec4(vortexPos, 1.0);
        vVortexColor = (1.0 + sin(audio * 10.0 + length(pos.xy * 0.1) + vec3(3.0, 1.5, 1.0))) / 1.0;
        vGlow = transition;
        gl_PointSize = (2.2 + audio * 15.0) * (40.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTexture;
      uniform float uAudio;
      varying vec2 vUv;
      varying vec3 vVortexColor;
      varying float vGlow;
      void main() {
        vec4 texColor = texture2D(uTexture, vUv);
        if (texColor.a < 0.1) discard;
        if (length(gl_PointCoord - 0.5) > 0.5) discard;
        vec3 color = mix(texColor.rgb, texColor.rgb * (1.0 + vVortexColor * 0.1 * uAudio), vGlow);
        gl_FragColor = vec4(color, texColor.a);
      }
    `
  }), [texture]);

  useFrame((state) => {
    if (pointsRef.current) {
      const mat = pointsRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uTime.value = state.clock.getElapsedTime();
      mat.uniforms.uAudio.value = THREE.MathUtils.lerp(mat.uniforms.uAudio.value, audioLevel, 0.15);
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={particles.pos} itemSize={3} />
        <bufferAttribute attach="attributes-uv" count={count} array={particles.uvs} itemSize={2} />
      </bufferGeometry>
      <shaderMaterial args={[shader]} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
};

// --- WAVE: Balatro-Inspired Wave/Vortex System ---
const WaveVortex = ({ texture, audioLevel }: { texture: THREE.Texture, audioLevel: number }) => {
  const pointsRef = useRef<THREE.Points>(null);
  const count = 60000;

  const particles = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      pos[i * 3] = (u - 0.5) * 14;
      pos[i * 3 + 1] = (v - 0.5) * 9;
      pos[i * 3 + 2] = 0;
      uvs[i * 2] = u;
      uvs[i * 2 + 1] = v;
    }
    return { pos, uvs };
  }, [count]);

  const shader = useMemo(() => ({
    uniforms: {
      uTexture: { value: texture },
      uTime: { value: 0 },
      uAudio: { value: 0 }
    },
    vertexShader: `
      uniform float uTime;
      uniform float uAudio;
      varying vec2 vUv;
      varying vec4 vBalatroColor;

      #define SPIN_ROTATION -2.0
      #define SPIN_SPEED 7.0
      #define COLOUR_1 vec4(0.871, 0.267, 0.231, 1.0)
      #define COLOUR_2 vec4(0.0, 0.42, 0.706, 1.0)
      #define COLOUR_3 vec4(0.086, 0.137, 0.145, 1.0)
      #define CONTRAST 3.5
      #define LIGTHING 0.4
      #define SPIN_AMOUNT 0.25
      #define SPIN_EASE 1.0

      void main() {
        vUv = uv;
        float audio = clamp(uAudio, 0.0, 1.0);
        float transition = smoothstep(0.05, 0.45, audio);
        
        vec2 pUv = (uv - 0.5) * vec2(2.0, 1.4);
        float uv_len = length(pUv);
        float speed = (SPIN_ROTATION * SPIN_EASE * 0.2) + 302.2;
        float new_pixel_angle = atan(pUv.y, pUv.x) + speed - SPIN_EASE * 20.0 * (SPIN_AMOUNT * uv_len + (1.0 - SPIN_AMOUNT));
        
        vec2 mid = vec2(0.5);
        vec2 distortedUv = vec2(uv_len * cos(new_pixel_angle), uv_len * sin(new_pixel_angle));
        
        distortedUv *= 30.0;
        float loopSpeed = uTime * SPIN_SPEED;
        vec2 uv2 = distortedUv + distortedUv.yx;
        
        for(int i=0; i < 5; i++) {
            uv2 += sin(max(distortedUv.x, distortedUv.y)) + distortedUv;
            distortedUv += 0.5 * vec2(cos(5.1123314 + 0.353 * uv2.y + loopSpeed * 0.131121), sin(uv2.x - 0.113 * loopSpeed));
            distortedUv -= 1.0 * cos(distortedUv.x + distortedUv.y) - 1.0 * sin(distortedUv.x * 0.711 - distortedUv.y);
        }

        float contrast_mod = (0.25 * CONTRAST + 0.5 * SPIN_AMOUNT + 1.2);
        float paint_res = min(2.0, max(0.0, length(distortedUv) * (0.035) * contrast_mod));
        float c1p = max(0.0, 1.0 - contrast_mod * abs(1.0 - paint_res));
        float c2p = max(0.0, 1.0 - contrast_mod * abs(paint_res));
        float c3p = 1.0 - min(1.0, c1p + c2p);
        float light = (LIGTHING - 0.2) * max(c1p * 5.0 - 4.0, 0.0) + LIGTHING * max(c2p * 5.0 - 4.0, 0.0);
        vBalatroColor = (0.3 / CONTRAST) * COLOUR_1 + (1.0 - 0.3 / CONTRAST) * (COLOUR_1 * c1p + COLOUR_2 * c2p + vec4(c3p * COLOUR_3.rgb, c3p * COLOUR_1.a)) + light;

        vec3 targetPos = vec3(position.xy, position.z + length(distortedUv) * 0.02);
        targetPos.xy += (distortedUv / 30.0) * transition * 2.0;
        targetPos.z += audio * 5.0 * transition;

        vec4 mvPosition = modelViewMatrix * vec4(targetPos, 1.0);
        gl_PointSize = (2.0 + audio * 8.0) * (40.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTexture;
      uniform float uAudio;
      varying vec2 vUv;
      varying vec4 vBalatroColor;
      void main() {
        vec4 texColor = texture2D(uTexture, vUv);
        if (texColor.a < 0.1) discard;
        if (length(gl_PointCoord - 0.5) > 0.5) discard;
        float audio = clamp(uAudio, 0.0, 1.0);
        vec3 color = mix(texColor.rgb, vBalatroColor.rgb * texColor.rgb * 2.0 + vBalatroColor.rgb * 0.5, smoothstep(0.1, 0.5, audio));
        gl_FragColor = vec4(color, texColor.a);
      }
    `
  }), [texture]);

  useFrame((state) => {
    if (pointsRef.current) {
      const mat = pointsRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uTime.value = state.clock.getElapsedTime();
      mat.uniforms.uAudio.value = THREE.MathUtils.lerp(mat.uniforms.uAudio.value, audioLevel, 0.1);
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={particles.pos} itemSize={3} />
        <bufferAttribute attach="attributes-uv" count={count} array={particles.uvs} itemSize={2} />
      </bufferGeometry>
      <shaderMaterial args={[shader]} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
};

// --- SHINING: Kishimisu Inspired Shader ---
const ShiningKishimisu = ({ texture, audioLevel }: { texture: THREE.Texture, audioLevel: number }) => {
  const pointsRef = useRef<THREE.Points>(null);
  const count = 45000;
  const particles = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      pos[i * 3] = (u - 0.5) * 14;
      pos[i * 3 + 1] = (v - 0.5) * 9;
      pos[i * 3 + 2] = 0;
      uvs[i * 2] = u;
      uvs[i * 2 + 1] = v;
    }
    return { pos, uvs };
  }, [count]);
  const shader = useMemo(() => ({
    uniforms: { uTexture: { value: texture }, uTime: { value: 0 }, uAudio: { value: 0 } },
    vertexShader: `
      uniform float uTime; uniform float uAudio; varying vec2 vUv; varying vec3 vShineColor;
      vec3 palette( float t ) { return vec3(0.5) + vec3(0.5)*cos( 6.28318*(vec3(1.0)*t+vec3(0.263,0.416,0.557)) ); }
      void main() {
        vUv = uv;
        vec3 pos = position;
        float audio = clamp(uAudio, 0.0, 1.0);
        float transition = smoothstep(0.02, 0.5, audio);
        vec2 pUv = (uv * 2.0 - 1.0) * vec2(1.5, 1.0);
        vec2 uv0 = pUv;
        vec3 shineAccum = vec3(0.0);
        for (float i = 0.0; i < 2.0; i++) {
            pUv = fract(pUv * 1.5) - 0.5;
            float d = length(pUv) * exp(-length(uv0));
            vec3 col = palette(length(uv0) + i * 0.4 + uTime * 0.4);
            d = abs(sin(d * 8.0 + uTime * 0.4) / 8.0);
            d = pow(0.015 / d, 1.1);
            shineAccum += col * d;
        }
        vShineColor = clamp(shineAccum, 0.0, 4.0);
        float glowFactor = length(vShineColor) * transition * 0.25;
        pos.z += glowFactor * 2.0;
        pos.xy += (uv - 0.5) * glowFactor * 0.3;
        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = (2.2 + audio * 6.0 + glowFactor * 2.0) * (45.0 / -mvPosition.z);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTexture;
      uniform float uAudio;
      varying vec2 vUv;
      varying vec3 vShineColor;
      void main() {
        vec4 texColor = texture2D(uTexture, vUv);
        if (texColor.a < 0.1) discard;
        if (length(gl_PointCoord - 0.5) > 0.5) discard;
        vec3 finalColor = mix(texColor.rgb, texColor.rgb * (1.0 + vShineColor * 0.3) + vShineColor * 0.1, smoothstep(0.02, 0.4, clamp(uAudio, 0.0, 1.0)));
        gl_FragColor = vec4(clamp(finalColor, 0.0, 1.2), texColor.a);
      }
    `
  }), [texture]);
  useFrame((state) => {
    if (pointsRef.current) {
      const mat = pointsRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.uTime.value = state.clock.getElapsedTime();
      mat.uniforms.uAudio.value = THREE.MathUtils.lerp(mat.uniforms.uAudio.value, audioLevel, 0.12);
    }
  });
  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={particles.pos} itemSize={3} />
        <bufferAttribute attach="attributes-uv" count={count} array={particles.uvs} itemSize={2} />
      </bufferGeometry>
      <shaderMaterial args={[shader]} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
};

export const InteractiveScene: React.FC<InteractiveSceneProps> = ({ imageUrl, mode, audioLevel }) => {
  const texture = useTexture(imageUrl);
  const { camera } = useThree();
  useEffect(() => { camera.position.set(0, 0, 15); camera.lookAt(0, 0, 0); }, [camera]);
  return (
    <group>
      {mode === 'particle' && <MagneticFlux texture={texture} audioLevel={audioLevel} />}
      {mode === 'particles' && <ParticlesTunnel texture={texture} audioLevel={audioLevel} />}
      {mode === 'turbulence' && <TurbulenceVortex texture={texture} audioLevel={audioLevel} />}
      {mode === 'kaleidoscope' && <WaveVortex texture={texture} audioLevel={audioLevel} />}
      {mode === 'shining' && <ShiningKishimisu texture={texture} audioLevel={audioLevel} />}
      <pointLight position={[0, 5, 10]} intensity={1} color="#00ffff" />
      <ambientLight intensity={0.4} />
    </group>
  );
};
