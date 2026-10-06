import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from '@react-three/fiber';
import { RigidBody, useBeforePhysicsStep } from '@react-three/rapier';
import * as THREE from 'three';
import {
  HOVER_IMPULSE, HOVER_FORCE_COOLDOWN, MAX_HOVER_SPEED,
  LINEAR_DAMPING, ANGULAR_DAMPING, RESTITUTION, FRICTION,
  INITIAL_ANGULAR_SPEED, springForce,
} from './fragmentPhysics.mjs';

function PhysicsFragment({ fragment }) {
  const bodyRef = useRef(null);
  const contentRef = useRef(null);
  const force = useRef(new THREE.Vector3());
  const lastHover = useRef(-Infinity);

  useLayoutEffect(() => {
    // Reattach on StrictMode effect replay as well as the initial mount.
    contentRef.current.add(fragment.object);
    fragment.object.position.set(0, 0, 0);
    fragment.object.quaternion.identity();
    fragment.object.scale.set(1, 1, 1);
    return () => {
    // Return the original object to the GLB hierarchy on route changes / remounts.
    fragment.parent.add(fragment.object);
    fragment.object.position.copy(fragment.initial.position);
    fragment.object.quaternion.copy(fragment.initial.quaternion);
    fragment.object.scale.copy(fragment.initial.scale);
    };
  }, [fragment]);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    // Start from the exact final world pose. No guessed explosion velocity.
    body.setTranslation(fragment.rest, false);
    body.setRotation(fragment.worldQuaternion, false);
    body.setLinvel({ x: 0, y: 0, z: 0 }, false);
    body.setAngvel({ x: 0, y: INITIAL_ANGULAR_SPEED, z: 0 }, true);
  }, [fragment]);

  useBeforePhysicsStep(() => {
    const body = bodyRef.current;
    if (!body) return;
    const position = body.translation();
    const spring = springForce(fragment.rest, position, body.mass(), force.current);
    // Rapier forces persist: replace our restoring force rather than accumulating it.
    body.resetForces(false);
    body.addForce(spring, spring.lengthSq() > 0.000001);
  });

  const hover = event => {
    const body = bodyRef.current;
    if (!body || event.buttons !== 0) return;
    event.stopPropagation();
    const now = performance.now();
    if (now - lastHover.current < HOVER_FORCE_COOLDOWN) return;
    lastHover.current = now;
    const velocity = body.linvel();
    if (Math.hypot(velocity.x, velocity.y, velocity.z) >= MAX_HOVER_SPEED) return;
    const direction = force.current.copy(body.worldCom()).sub(event.point);
    if (direction.lengthSq() < 0.000001) direction.copy(event.ray.direction);
    // Mass-scaled impulses keep large and small pieces equally restrained.
    direction.normalize().multiplyScalar(HOVER_IMPULSE * body.mass());
    body.applyImpulseAtPoint(direction, event.point, true);
  };

  return createPortal(
    <RigidBody ref={bodyRef} type="dynamic" colliders="hull"
      position={fragment.position} quaternion={fragment.quaternion} scale={fragment.scale}
      linearDamping={LINEAR_DAMPING} angularDamping={ANGULAR_DAMPING}
      restitution={RESTITUTION} friction={FRICTION} canSleep
      onPointerOver={hover} onPointerMove={hover}>
      <group ref={contentRef}>
        <primitive object={fragment.object} position={[0, 0, 0]} quaternion={[0, 0, 0, 1]} scale={[1, 1, 1]} dispose={null} />
      </group>
    </RigidBody>, fragment.parent,
  );
}

export default function PhysicsFragments({ fragments }) {
  return fragments.map(fragment => <PhysicsFragment key={fragment.object.uuid} fragment={fragment} />);
}
