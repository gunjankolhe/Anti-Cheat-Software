import React, { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useThreeEnvironment } from './ThreeGuard';

function GaugeMesh({
  riskScore,
  violationRate,
}: {
  riskScore: number;
  violationRate: number;
}) {
  const ringRef = useRef<THREE.Mesh>(null);
  const coreRef = useRef<THREE.Mesh>(null);

  const colorHex = useMemo(() => {
    if (riskScore >= 65) return '#FF6F7A';
    if (riskScore >= 30) return '#FFB780';
    return '#67DCA4';
  }, [riskScore]);

  useFrame((state, delta) => {
    const pulseSpeed = 1.6 + Math.min(6, violationRate * 2.2);
    const scale = 1 + Math.sin(state.clock.elapsedTime * pulseSpeed) * 0.08;
    if (coreRef.current) {
      coreRef.current.scale.setScalar(scale);
      coreRef.current.rotation.y += delta * 0.6;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z -= delta * 0.45;
    }
  });

  const arc = Math.max(0.25, (riskScore / 100) * Math.PI * 2);

  return (
    <group>
      {/* Background track ring */}
      <mesh>
        <torusGeometry args={[1.3, 0.1, 16, 64]} />
        <meshStandardMaterial color="#4F463F" roughness={0.65} />
      </mesh>
      {/* Active risk arc */}
      <mesh ref={ringRef}>
        <torusGeometry args={[1.3, 0.12, 16, 48, arc]} />
        <meshStandardMaterial
          color={colorHex}
          emissive={colorHex}
          emissiveIntensity={0.45}
          roughness={0.3}
        />
      </mesh>
      {/* Pulsing center core */}
      <mesh ref={coreRef}>
        <octahedronGeometry args={[0.62, 0]} />
        <meshStandardMaterial
          color={colorHex}
          emissive={colorHex}
          emissiveIntensity={0.35}
          metalness={0.55}
          roughness={0.3}
        />
      </mesh>
    </group>
  );
}

export const IntegrityGaugeFallback: React.FC<{ riskScore: number }> = ({ riskScore }) => {
  const colorClass =
    riskScore >= 65
      ? 'border-error text-error-text bg-error-container'
      : riskScore >= 30
      ? 'border-warning text-warning-text bg-warning-container'
      : 'border-success text-success-text bg-success-container';
  return (
    <div
      aria-hidden="true"
      className={`grid h-28 w-28 place-items-center rounded-full border-4 font-mono text-xl font-extrabold ${colorClass}`}
    >
      {Math.round(riskScore)}
    </div>
  );
};

const IntegrityGauge3D: React.FC<{
  riskScore: number;
  violationRate: number;
}> = ({ riskScore, violationRate }) => {
  const { canRender3D, isMobile, dpr, isHidden } = useThreeEnvironment();

  if (!canRender3D) {
    return <IntegrityGaugeFallback riskScore={riskScore} />;
  }

  return (
    <div aria-hidden="true" className="h-32 w-32 shrink-0">
      <Canvas
        dpr={dpr}
        frameloop={isHidden ? 'never' : 'always'}
        camera={{ position: [0, 0, 3.8], fov: 45 }}
        gl={{ antialias: !isMobile, alpha: true }}
      >
        <ambientLight intensity={0.75} />
        <pointLight position={[3, 3, 4]} intensity={1.7} />
        <GaugeMesh riskScore={riskScore} violationRate={violationRate} />
      </Canvas>
    </div>
  );
};

export default IntegrityGauge3D;
