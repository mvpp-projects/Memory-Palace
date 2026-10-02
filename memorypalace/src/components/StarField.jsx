import { useMemo } from 'react';
import * as THREE from 'three';

export default function StarField({ count = 2200, seed = 42 }) {
  const positions = useMemo(() => {
    // A seeded distribution keeps the sky stable across React renders.
    let value = seed >>> 0;
    const random = () => {
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      return value / 4294967296;
    };
    const points = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const z = random() * 2 - 1;
      const angle = random() * Math.PI * 2;
      const radius = 100 + random() * 180;
      const ring = Math.sqrt(1 - z * z);
      points.set([
        radius * ring * Math.cos(angle),
        radius * z,
        radius * ring * Math.sin(angle),
      ], i * 3);
    }
    return points;
  }, [count, seed]);

  return (
    <points raycast={() => null}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#b5d9f4" size={0.22} transparent opacity={0.65}
        depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </points>
  );
}
