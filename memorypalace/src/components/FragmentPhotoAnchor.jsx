import { useEffect, useState } from 'react';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import FragmentPhotoUploader from './FragmentPhotoUploader';

const normalize = (name) => name.replace(/\./g, '');

/*
  Locates the currently selected fragment's world position and renders
  the photo uploader anchored right there in 3D space. Must be rendered
  INSIDE the <Canvas> tree (drei's <Html> requires the r3f context) —
  see integration snippet for where to add it in Brain.jsx.
*/
export default function FragmentPhotoAnchor({ scene, fragmentName, categoryId, label }) {
  const [position, setPosition] = useState(null);

  useEffect(() => {
    if (!fragmentName || !scene) {
      setPosition(null);
      return;
    }
    let found = null;
    scene.traverse((mesh) => {
      if (found || !mesh.isMesh) return;
      if (normalize(mesh.name) === normalize(fragmentName)) found = mesh;
    });
    if (!found) {
      setPosition(null);
      return;
    }
    const worldPos = new THREE.Vector3();
    found.getWorldPosition(worldPos);
    setPosition(worldPos);
  }, [scene, fragmentName]);

  if (!position || !categoryId) return null;

  return (
    <Html position={position} center distanceFactor={8} occlude={false}>
      <FragmentPhotoUploader categoryId={categoryId} label={label} />
    </Html>
  );
}