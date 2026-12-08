import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Float } from '@react-three/drei';
import * as THREE from 'three';
import { useThreeEnvironment } from './ThreeGuard';

function FloatingShieldMesh({ isMobile }: { isMobile: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const { pointer } = useThree();

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    groupRef.current.rotation.y += delta * 0.28;
    groupRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.5) * 0.14;
    if (!isMobile) {
      groupRef.current.position.x = THREE.MathUtils.lerp(
        groupRef.current.position.x,
        pointer.x * 0.35,
        0.05
      );
      groupRef.current.position.y = THREE.MathUtils.lerp(
        groupRef.current.position.y,
        pointer.y * 0.25,
        0.05
      );
    }
  });

  return (
    <Float speed={1.6} rotationIntensity={0.3} floatIntensity={0.45}>
      <group ref={groupRef}>
        {/* Inner glowing icosahedron */}
        <mesh>
          <icosahedronGeometry args={[1.35, 1]} />
          <meshStandardMaterial
            color="#4f46e5"
            emissive="#6366f1"
            emissiveIntensity={0.65}
            roughness={0.22}
            metalness={0.75}
            flatShading
          />
        </mesh>
        {/* Outer wireframe shield */}
        <mesh scale={1.22}>
          <icosahedronGeometry args={[1.35, 1]} />
          <meshBasicMaterial
            color="#22d3ee"
            wireframe
            transparent
            opacity={isMobile ? 0.28 : 0.42}
          />
        </mesh>
        {/* Orbital ring */}
        {!isMobile && (
          <mesh rotation={[Math.PI / 3, 0.4, 0]}>
            <torusGeometry args={[2.05, 0.025, 12, 64]} />
            <meshBasicMaterial color="#818cf8" transparent opacity={0.55} />
          </mesh>
        )}
      </group>
    </Float>
  );
}

function ParticleField({ count }: { count: number }) {
  const pointsRef = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 9;
      arr[i * 3 + 1] = (Math.random() - 0.5) * 6;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 5;
    }
    return arr;
  }, [count]);

  useEffect(() => {
    return () => {
      pointsRef.current?.geometry.dispose();
    };
  }, []);

  useFrame((_, delta) => {
    if (pointsRef.current) {
      pointsRef.current.rotation.y += delta * 0.04;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.045}
        color="#38bdf8"
        transparent
        opacity={0.7}
        sizeAttenuation
      />
    </points>
  );
}

export const HeroFallback: React.FC = () => (
  <div
    aria-hidden="true"
    className="relative grid h-full w-full place-items-center overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-indigo-950/60 via-[#0b1222] to-cyan-950/40"
  >
    <div className="h-36 w-36 rounded-full bg-gradient-to-tr from-indigo-500/35 to-cyan-400/35 blur-xl" />
    <svg
      className="absolute h-28 w-28 text-indigo-400/75"
      viewBox="0 0 100 100"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <polygon points="50,6 90,28 90,72 50,94 10,72 10,28" />
      <polygon points="50,18 78,34 78,66 50,82 22,66 22,34" stroke="#22d3ee" />
    </svg>
  </div>
);

const HeroScene: React.FC = () => {
  const { canRender3D, isMobile, dpr, isHidden } = useThreeEnvironment();

  if (!canRender3D) {
    return <HeroFallback />;
  }

  return (
    <div
      aria-hidden="true"
      className="relative h-full w-full overflow-hidden rounded-2xl border border-white/10 bg-[#080d1a]"
    >
      <Canvas
        dpr={dpr}
        frameloop={isHidden ? 'never' : 'always'}
        camera={{ position: [0, 0, 5.2], fov: 45 }}
        gl={{ antialias: !isMobile, powerPreference: 'high-performance', alpha: true }}
      >
        <ambientLight intensity={0.65} />
        <pointLight position={[4, 4, 5]} intensity={2.2} color="#818cf8" />
        <pointLight position={[-4, -3, 3]} intensity={1.4} color="#22d3ee" />
        <FloatingShieldMesh isMobile={isMobile} />
        <ParticleField count={isMobile ? 45 : 150} />
      </Canvas>
      {/* Subtle contrast vignette overlay */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070b14]/75 via-transparent to-transparent" />
    </div>
  );
};

export default HeroScene;

