import * as THREE from 'three';
import { normalizeFragmentName } from './fragmentPicking.mjs';

export const HOVER_IMPULSE = 0.5;
export const HOVER_FORCE_COOLDOWN = 80;
export const MAX_HOVER_SPEED = 1;
export const LINEAR_DAMPING = 3;
export const ANGULAR_DAMPING = 2.5;
export const RESTITUTION = 0.18;
export const FRICTION = 0.35;
export const SPRING_STRENGTH = 0.15;
export const MAX_SPRING_FORCE = 0.5;
export const INITIAL_ANGULAR_SPEED = 0.015;

export function captureFragments(scene, excludedNames = new Set()) {
  const excluded = new Set([...excludedNames].map(normalizeFragmentName));
  scene.updateWorldMatrix(true, true);
  const fragments = [];
  scene.traverseVisible(object => {
    if (!/cell/i.test(object.name)) return;
    if (excluded.has(normalizeFragmentName(object.name))) return;
    let parent = object.parent;
    while (parent && parent !== scene) {
      if (/cell/i.test(parent.name)) return;
      parent = parent.parent;
    }
    let hasMesh = false;
    object.traverseVisible(child => { if (child.isMesh) hasMesh = true; });
    if (!hasMesh) return;
    fragments.push({
      object,
      parent: object.parent,
      position: object.position.toArray(),
      quaternion: object.quaternion.toArray(),
      scale: object.scale.toArray(),
      rest: object.getWorldPosition(new THREE.Vector3()),
      worldQuaternion: object.getWorldQuaternion(new THREE.Quaternion()),
    });
  });
  return fragments;
}

export function springForce(rest, position, mass, target) {
  return target.copy(rest).sub(position).multiplyScalar(SPRING_STRENGTH * mass)
    .clampLength(0, MAX_SPRING_FORCE * mass);
}
