import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Float } from '@react-three/drei';
import * as THREE from 'three';

interface Palette {
  gold: string;
  goldDeep: string;
  emerald: string;
  amber: string;
  track: string;
  particle: string;
}

function getPalette(isDark: boolean): Palette {
  return isDark
    ? {
        gold: '#E6C188',
        goldDeep: '#7B591C',
        emerald: '#75DAA8',
        amber: '#FFB780',
        track: '#4F463F',
        particle: '#E6C188',
      }
    : {
        gold: '#7B591C',
        goldDeep: '#543C0E',
        emerald: '#006D48',
        amber: '#924C00',
        track: '#BDB0A6',
        particle: '#7B591C',
      };
}

function OrbitingNode({
  radius,
  speed,
  offset,
  tilt,
  color,
  size,
}: {
  radius: number;
  speed: number;
  offset: number;
  tilt: [number, number, number];
  color: string;
  size: number;
}) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime * speed + offset;
    const x = Math.cos(t) * radius;
    const y = Math.sin(t) * radius * 0.12;
    const z = Math.sin(t) * radius;
    const v = new THREE.Vector3(x, y, z).applyEuler(new THREE.Euler(...tilt));
    ref.current.position.copy(v);
  });

  return (
    <mesh ref={ref}>
      <sphereGeometry args={[size, 14, 14]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.65}
        roughness={0.2}
      />
    </mesh>
  );
}

function AnalyticsRingBars({ palette }: { palette: Palette }) {
  const count = 16;
  const barRefs = useRef<(THREE.Mesh | null)[]>([]);

  const specs = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2;
        const r = 2.55;
        return {
          angle,
          x: Math.cos(angle) * r,
          z: Math.sin(angle) * r,
          phase: i * 0.45,
          isHighlight: i % 4 === 0,
          isAmber: i === 5 || i === 13,
        };
      }),
    []
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const m = barRefs.current[i];
      if (!m) continue;
      const h = 0.25 + (Math.sin(t * 1.4 + specs[i].phase) * 0.5 + 0.5) * 0.72;
      m.scale.y = h;
      m.position.y = -1.35 + h * 0.25;
    }
  });

  return (
    <group>
      {specs.map((s, i) => {
        const color = s.isAmber
          ? palette.amber
          : s.isHighlight
          ? palette.emerald
          : palette.gold;
        return (
          <mesh
            key={i}
            ref={(el) => {
              barRefs.current[i] = el;
            }}
            position={[s.x, -1.35, s.z]}
            rotation={[0, -s.angle, 0]}
          >
            <boxGeometry args={[0.14, 0.55, 0.14]} />
            <meshStandardMaterial
              color={color}
              emissive={color}
              emissiveIntensity={0.28}
              roughness={0.35}
              metalness={0.6}
            />
          </mesh>
        );
      })}
    </group>
  );
}

function CommandOrrery({ palette }: { palette: Palette }) {
  const rootRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const shellRef = useRef<THREE.Mesh>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);
  const ringCRef = useRef<THREE.Mesh>(null);
  const { pointer } = useThree();

  useFrame((_, delta) => {
    if (rootRef.current) {
      rootRef.current.rotation.y = THREE.MathUtils.lerp(
        rootRef.current.rotation.y,
        pointer.x * 0.55,
        0.05
      );
      rootRef.current.rotation.x = THREE.MathUtils.lerp(
        rootRef.current.rotation.x,
        -pointer.y * 0.28 + 0.18,
        0.05
      );
    }
    if (coreRef.current) {
      coreRef.current.rotation.y += delta * 0.38;
      coreRef.current.rotation.x += delta * 0.14;
    }
    if (shellRef.current) {
      shellRef.current.rotation.y -= delta * 0.22;
    }
    if (ringARef.current) ringARef.current.rotation.z += delta * 0.32;
    if (ringBRef.current) ringBRef.current.rotation.z -= delta * 0.24;
    if (ringCRef.current) ringCRef.current.rotation.z += delta * 0.18;
  });

  const tiltA: [number, number, number] = [Math.PI * 0.34, 0.2, 0];
  const tiltB: [number, number, number] = [-Math.PI * 0.28, 0.45, 0.3];
  const tiltC: [number, number, number] = [Math.PI * 0.48, -0.15, 0.5];

  return (
    <group ref={rootRef}>
      <Float speed={1.4} rotationIntensity={0.18} floatIntensity={0.28}>
        <group position={[0, 0.15, 0]}>
          {/* Inner faceted academic integrity core */}
          <mesh ref={coreRef}>
            <dodecahedronGeometry args={[0.92, 0]} />
            <meshStandardMaterial
              color={palette.gold}
              emissive={palette.goldDeep}
              emissiveIntensity={0.45}
              metalness={0.78}
              roughness={0.24}
              flatShading
            />
          </mesh>

          {/* Protective sage-emerald geodesic shell */}
          <mesh ref={shellRef} scale={1.26}>
            <icosahedronGeometry args={[1.05, 1]} />
            <meshBasicMaterial
              color={palette.emerald}
              wireframe
              transparent
              opacity={0.38}
            />
          </mesh>

          {/* Three tilted gyroscopic monitoring rings */}
          <mesh ref={ringARef} rotation={tiltA}>
            <torusGeometry args={[1.75, 0.022, 12, 80]} />
            <meshBasicMaterial color={palette.gold} transparent opacity={0.68} />
          </mesh>
          <mesh ref={ringBRef} rotation={tiltB}>
            <torusGeometry args={[2.08, 0.018, 12, 80]} />
            <meshBasicMaterial color={palette.emerald} transparent opacity={0.55} />
          </mesh>
          <mesh ref={ringCRef} rotation={tiltC}>
            <torusGeometry args={[2.35, 0.014, 12, 80]} />
            <meshBasicMaterial color={palette.track} transparent opacity={0.6} />
          </mesh>

          {/* Orbiting student session dots */}
          <OrbitingNode radius={1.75} speed={0.85} offset={0.0} tilt={tiltA} color={palette.emerald} size={0.085} />
          <OrbitingNode radius={1.75} speed={0.85} offset={2.1} tilt={tiltA} color={palette.gold} size={0.075} />
          <OrbitingNode radius={1.75} speed={0.85} offset={4.2} tilt={tiltA} color={palette.emerald} size={0.08} />
          <OrbitingNode radius={2.08} speed={-0.6} offset={1.1} tilt={tiltB} color={palette.amber} size={0.075} />
          <OrbitingNode radius={2.08} speed={-0.6} offset={4.2} tilt={tiltB} color={palette.emerald} size={0.08} />
          <OrbitingNode radius={2.35} speed={0.45} offset={0.7} tilt={tiltC} color={palette.gold} size={0.065} />
          <OrbitingNode radius={2.35} speed={0.45} offset={3.8} tilt={tiltC} color={palette.emerald} size={0.07} />
        </group>
      </Float>

      {/* Subtle circular base track & live pulsing analytics bars */}
      <mesh position={[0, -1.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.55, 0.015, 10, 80]} />
        <meshBasicMaterial color={palette.track} transparent opacity={0.55} />
      </mesh>
      <AnalyticsRingBars palette={palette} />
    </group>
  );
}

function AmbientDust({ color }: { color: string }) {
  const ref = useRef<THREE.Points>(null);
  const count = 80;

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 9;
      arr[i * 3 + 1] = (Math.random() - 0.5) * 5.5;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 4.5 - 0.8;
    }
    return arr;
  }, []);

  useEffect(() => {
    return () => {
      ref.current?.geometry.dispose();
    };
  }, []);

  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.03;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.045} color={color} transparent opacity={0.5} sizeAttenuation />
    </points>
  );
}

export const InstructorSceneFallback: React.FC = () => (
  <div
    aria-hidden="true"
    className="relative grid h-full w-full place-items-center overflow-hidden rounded-2xl border border-hairline bg-surface-low"
  >
    <svg
      className="h-44 w-44"
      viewBox="0 0 200 200"
      fill="none"
    >
      <circle cx="100" cy="100" r="78" stroke="var(--border)" strokeWidth="1" strokeDasharray="4 4" />
      <ellipse cx="100" cy="100" rx="74" ry="28" stroke="var(--primary)" strokeWidth="1.5" transform="rotate(-18 100 100)" />
      <ellipse cx="100" cy="100" rx="64" ry="24" stroke="var(--secondary)" strokeWidth="1.5" transform="rotate(24 100 100)" />
      <polygon points="100,58 134,78 134,122 100,142 66,122 66,78" stroke="var(--primary)" strokeWidth="2" />
      <circle cx="100" cy="100" r="14" stroke="var(--secondary)" strokeWidth="2" />
      <circle cx="168" cy="82" r="5" fill="var(--secondary)" />
      <circle cx="42" cy="126" r="4.5" fill="var(--primary)" />
    </svg>
  </div>
);

function canUseWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (c.getContext('webgl2') || c.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

const InstructorScene3D: React.FC<{ isDark?: boolean }> = ({ isDark = true }) => {
  const [supported, setSupported] = useState(true);
  const [isHidden, setIsHidden] = useState(
    typeof document !== 'undefined' ? document.hidden : false
  );

  useEffect(() => {
    setSupported(canUseWebGL());
    const onVis = () => setIsHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  if (!supported) {
    return <InstructorSceneFallback />;
  }

  const palette = getPalette(isDark);

  return (
    <div
      aria-label="Interactive 3D classroom monitoring globe"
      className="relative h-full w-full overflow-hidden rounded-2xl border border-hairline bg-surface-low"
    >
      <Canvas
        dpr={[1, 2]}
        frameloop={isHidden ? 'never' : 'always'}
        camera={{ position: [0, 0.25, 6.2], fov: 44 }}
        gl={{ antialias: true, powerPreference: 'high-performance', alpha: true }}
      >
        <ambientLight intensity={isDark ? 0.8 : 1.05} />
        <pointLight position={[5, 5, 6]} intensity={2.2} color={palette.gold} />
        <pointLight position={[-5, -2, 4]} intensity={1.6} color={palette.emerald} />
        <CommandOrrery palette={palette} />
        <AmbientDust color={palette.particle} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] font-mono text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-success animate-pulse" />
          LIVE CLASSROOM TELEMETRY
        </span>
        <span>MOVE CURSOR TO TILT</span>
      </div>
    </div>
  );
};

export default InstructorScene3D;
