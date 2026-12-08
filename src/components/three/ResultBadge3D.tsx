import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useThreeEnvironment } from './ThreeGuard';

function ScoreBadgeMesh({ colorHex }: { colorHex: string }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (ref.current) {
      ref.current.rotation.y += delta * 0.85;
    }
  });
  return (
    <group ref={ref}>
      <mesh>
        <dodecahedronGeometry args={[0.95, 0]} />
        <meshStandardMaterial
          color={colorHex}
          emissive={colorHex}
          emissiveIntensity={0.45}
          metalness={0.75}
          roughness={0.2}
        />
      </mesh>
      <mesh rotation={[Math.PI / 2.2, 0, 0]}>
        <torusGeometry args={[1.38, 0.05, 12, 48]} />
        <meshBasicMaterial color="#e0e7ff" transparent opacity={0.75} />
      </mesh>
    </group>
  );
}

function OneTimeBurst({ count, colorHex }: { count: number; colorHex: string }) {
  const pointsRef = useRef<THREE.Points>(null);
  const progressRef = useRef(0);

  const { origins, velocities } = useMemo(() => {
    const o = new Float32Array(count * 3);
    const v = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.4 + Math.random() * 2.2;
      v[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
      v[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * speed;
      v[i * 3 + 2] = Math.cos(phi) * speed;
    }
    return { origins: o, velocities: v };
  }, [count]);

  useEffect(() => {
    return () => {
      pointsRef.current?.geometry.dispose();
    };
  }, []);

  useFrame((_, delta) => {
    if (!pointsRef.current || progressRef.current >= 1.6) return;
    progressRef.current += delta;
    const pos = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < count * 3; i++) {
      arr[i] += velocities[i] * delta;
    }
    pos.needsUpdate = true;
    const mat = pointsRef.current.material as THREE.PointsMaterial;
    mat.opacity = Math.max(0, 1 - progressRef.current / 1.6);
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[origins, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.08} color={colorHex} transparent opacity={1} sizeAttenuation />
    </points>
  );
}

export const ResultBadgeFallback: React.FC<{ pct: number }> = ({ pct }) => (
  <div
    aria-hidden="true"
    className="mx-auto mb-3 grid h-20 w-20 place-items-center rounded-full border-2 border-indigo-400/50 bg-indigo-500/15 font-mono text-xl font-extrabold text-indigo-200"
  >
    {pct}%
  </div>
);

const ResultBadge3D: React.FC<{ pct: number; locked: boolean }> = ({ pct, locked }) => {
  const { canRender3D, isMobile, dpr, isHidden } = useThreeEnvironment();

  if (!canRender3D) {
    return <ResultBadgeFallback pct={pct} />;
  }

  const colorHex = locked ? '#ef4444' : pct >= 70 ? '#10b981' : '#6366f1';

  return (
    <div aria-hidden="true" className="mx-auto mb-2 h-28 w-28">
      <Canvas
        dpr={dpr}
        frameloop={isHidden ? 'never' : 'always'}
        camera={{ position: [0, 0, 3.8], fov: 45 }}
        gl={{ antialias: !isMobile, alpha: true }}
      >
        <ambientLight intensity={0.8} />
        <pointLight position={[3, 3, 4]} intensity={2} />
        <ScoreBadgeMesh colorHex={colorHex} />
        {!locked && <OneTimeBurst count={isMobile ? 28 : 65} colorHex={colorHex} />}
      </Canvas>
    </div>
  );
};

export default ResultBadge3D;

