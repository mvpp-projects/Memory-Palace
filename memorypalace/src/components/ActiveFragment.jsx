import { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import FragmentPhotoAnchor from './FragmentPhotoAnchor';
import { categories } from '../data/library'; // adjust path to match where data/photos.js actually is

// A separate material keeps the selected fragment distinct from the cyan collection.
export default function ActiveFragment({ scene, fragmentName }) {
  const materialRef = useRef(null);

  useLayoutEffect(() => {
    if (!fragmentName) return;
    const material = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: `
        varying vec3 surfaceNormal;
        varying vec3 eyeDirection;
        varying vec3 localPosition;
        void main() {
          vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
          surfaceNormal = normalize(normalMatrix * normal);
          eyeDirection = -viewPosition.xyz;
          localPosition = position;
          gl_Position = projectionMatrix * viewPosition;
        }
      `,
      fragmentShader: `
        uniform float time;
        varying vec3 surfaceNormal;
        varying vec3 eyeDirection;
        varying vec3 localPosition;
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(surfaceNormal), normalize(eyeDirection))), 2.2);
          float pulse = 0.5 + 0.5 * sin(time * 1.6);
          float bands = pow(0.5 + 0.5 * sin(localPosition.y * 14.0 - time * 1.1), 12.0);
          vec3 base = vec3(0.16, 0.10, 0.38);
          vec3 glow = vec3(0.65, 0.48, 1.0);
          vec3 color = base + glow * (rim * (1.1 + pulse * 0.25) + bands * 0.13);
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      side: THREE.DoubleSide,
    });
    const originals = [];
    const normalize = name => name.replace(/\./g, '');
    scene.traverse(mesh => {
      if (!mesh.isMesh) return;
      let ancestor = mesh;
      while (ancestor && normalize(ancestor.name) !== normalize(fragmentName)) ancestor = ancestor.parent;
      if (!ancestor) return;
      originals.push([mesh, mesh.material]);
      mesh.material = material;
    });
    materialRef.current = material;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    material.userData.reducedMotion = motion.matches;
    const onMotionChange = event => { material.userData.reducedMotion = event.matches; };
    motion.addEventListener('change', onMotionChange);
    return () => {
      motion.removeEventListener('change', onMotionChange);
      originals.forEach(([mesh, original]) => { mesh.material = original; });
      materialRef.current = null;
      material.dispose();
    };
  }, [scene, fragmentName]);

  useFrame((_, delta) => {
    const material = materialRef.current;
    if (material && !material.userData.reducedMotion) material.uniforms.time.value += delta;
  });
  return null;
}
