import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Bounds, Center, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import StarField from './StarField';

function PreviewModel({ reducedMotion }) {
  // Separate loader cache: the full explorer animates and reparents its meshes.
  const { scene } = useGLTF('/models/brain.glb?home-preview');
  const preview = useMemo(() => scene.clone(true), [scene]);
  const turn = useRef();
  const elapsed = useRef(0);

  useLayoutEffect(() => {
    const surface = new THREE.MeshPhysicalMaterial({ color: '#05437d', metalness: 0.5,
      roughness: 0.52, emissive: '#0b304d', emissiveIntensity: 0.45, side: THREE.DoubleSide });
    const outline = new THREE.LineBasicMaterial({ color: '#22d9ff', transparent: true, opacity: 0.65 });
    const edges = [];
    preview.traverse(child => {
      if (!child.isMesh) return;
      if (/^cube(?:\.\d+)?$/i.test(child.name) || /^untitled\.015$/i.test(child.name)) {
        child.visible = false;
        return;
      }
      child.material = surface;
      const lines = new THREE.LineSegments(new THREE.EdgesGeometry(child.geometry), outline);
      child.add(lines);
      edges.push(lines);
    });
    return () => {
      edges.forEach(lines => { lines.removeFromParent(); lines.geometry.dispose(); });
      surface.dispose();
      outline.dispose();
    };
  }, [preview]);

  useFrame((_, delta) => {
    if (!turn.current) return;
    if (!reducedMotion) elapsed.current += Math.min(delta, 0.05);
    turn.current.rotation.y = reducedMotion ? 0 : Math.sin(elapsed.current * 0.3) * 0.22;
  });

  return <group ref={turn}><Center><primitive object={preview} dispose={null} /></Center></group>;
}

export default function BrainPreview() {
  const container = useRef(null);
  const [visible, setVisible] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReducedMotion(preference.matches);
    preference.addEventListener('change', update);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(container.current);
    return () => { preference.removeEventListener('change', update); observer.disconnect(); };
  }, []);

  return <div ref={container} style={{ width: '100%', height: '100%' }}>
    <Canvas dpr={[1, 1.5]} frameloop={!visible ? 'never' : reducedMotion ? 'demand' : 'always'}
      camera={{ position: [7.318, 1.002, 6.56], fov: 42, near: 0.01, far: 2000 }}
      fallback={<span className="home-preview-loading">Your memories are one click away.</span>}>
      <StarField count={1000} />
      <hemisphereLight args={[0xb9adff, 0x15101f, 1.2]} />
      <directionalLight position={[4.5, 6, 7]} intensity={3} />
      <pointLight position={[-4, 2.5, 4]} intensity={3.2} color="#8f7bff" />
      <Suspense fallback={null}>
        <Bounds fit clip observe margin={1.2}>
          <PreviewModel reducedMotion={reducedMotion} />
        </Bounds>
      </Suspense>
    </Canvas>
  </div>;
}
