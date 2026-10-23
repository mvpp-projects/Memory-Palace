import { useMemo } from 'react';
import { createPortal } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import FragmentPhotoUploader from './FragmentPhotoUploader';
import { normalizeFragmentName } from './fragmentPicking.mjs';

export default function FragmentPhotoAnchor({ scene, fragmentName, categoryId, label }) {
  const fragment = useMemo(() => {
    if (!scene || !fragmentName) return null;
    let found = null;
    scene.traverse(object => {
      if (!found && normalizeFragmentName(object.name) === normalizeFragmentName(fragmentName)) found = object;
    });
    return found;
  }, [scene, fragmentName]);

  // Parenting the HTML to the fragment follows animation and ancestor transforms.
  if (!fragment || !categoryId) return null;
  return createPortal(
    <Html center occlude={false} zIndexRange={[20, 0]}>
      <FragmentPhotoUploader key={categoryId} categoryId={categoryId} label={label} />
    </Html>, fragment,
  );
}
