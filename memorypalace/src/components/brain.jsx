import { useRef, useLayoutEffect, useMemo, useEffect, useCallback, useState } from 'react';
import { useGLTF, useAnimations } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import ActiveFragment from './ActiveFragment';
import PhysicsFragments from './PhysicsFragments';
import { captureFragments } from './fragmentPhysics.mjs';
import { fragmentIndex, normalizeFragmentName } from './fragmentPicking.mjs';

export function Brain({ onViewChange, onFragmentSelect, requestedView, selectedIndex = -1, ...props }) {
  const group = useRef();

  const hasExploded = useRef(false);
  const [physicsFragments, setPhysicsFragments] = useState([]);
  const explosionAction = useRef(null);
  const handoffPending = useRef(false);

  const pointerPress = useRef(null);

  const cameraViewIndex = useRef(-1);
  const wheelAccumulator = useRef(0);
  const lastRequestedView = useRef(null);

  const borderFade = useRef({
    active: false,
    elapsed: 0,
  });

  const BORDER_FADE_DURATION = 2.5;

  const cameraMove = useRef({
    active: false,
    elapsed: 0,
    duration: 1.5,

    startPosition: new THREE.Vector3(),
    targetPosition: new THREE.Vector3(),

    startQuaternion: new THREE.Quaternion(),
    targetQuaternion: new THREE.Quaternion(),

    targetLookAt: new THREE.Vector3(),
    startZoom: 1,
    targetZoom: 1,
  });

  // Fragments that should remain highlighted after explosion
  const activeFragments = useMemo(() => new Set([
    'Brain_Part_04001_cell009',
    'Brain_Part_04001_cell042',
    'Brain_Part_04001_cell116',
    'Brain_Part_04001_cell113',
    'Brain_Part_04001_cell059',
    'Brain_Part_04001_cell033',
    'Brain_Part_04001_cell089',
    'Brain_Part_04001_cell017',
    'Brain_Part_04001_cell148',
    'Brain_Part_04.001_cell115',
    'Brain_Part_04.001_cell010',
    'Brain_Part_04_cell056',
    'Brain_Part_04_cell037',
  ].map(normalizeFragmentName)), []);

  const cameraViews = useMemo(() => [
    {
      name: 'Brain_Part_04_cell056',
      offset: [0, 0, 5],
      zoom: 1,
      duration: 1.2,
    },
    {
      name: 'Brain_Part_04001_cell009',
      camera: [-7.260, -3.507, -10.751],
      target: [-3.571, -1.321, -4.245],
      zoom: 1,
      duration: 1.2,
    },
    {
      name: 'Brain_Part_04001_cell042',
      camera: [-0.356, -8.277, -0.212],
      target: [-2.391, -0.878, 1.157],
      zoom: 1,
      duration: 1.2,
    },
    {
      name: 'Brain_Part_04001_cell116',
      camera: [-8.100, 12.070, 8.547],
      target: [-3.551, 7.705, 3.964],
      zoom: 1,
      duration: 1.2,
    },
    {
      name: 'Brain_Part_04001_cell113',
      camera: [-7.761, -5.683, -10.629],
      target: [-4.368, -2.287, -4.488],
      zoom: 1,
      duration: 1.2,
    },
    {
      name: 'Brain_Part_04001_cell059',
      camera: [-18.732, 2.855, 6.609],
      target: [-11.315, 2.186, 4.307],
      zoom: 1,
      duration: 1.2,
    },
    {
      name: 'Brain_Part_04001_cell033',
      camera: [-5.573, 5.573, -7.012],
      target: [-3.691, 3.546, 4.172],
      zoom: 1,
      duration: 1.2,
    },
    {
      name: 'Brain_Part_04001_cell089',
      camera: [2.790, -10.362, 7.073],
      target: [0.415, -4.018, 3.217],
      zoom: 1,
      duration: 1.2,
    },
    {
      name: 'Brain_Part_04001_cell017',
      camera: [-6.706, 1.395, -5.763],
      target: [-1.524, -0.070, -0.127],
      zoom: 1,
      duration: 1.2,
    },
    {
      name: 'Brain_Part_04001_cell148',
      camera: [-7.880, -18.011, -4.641],
      target: [-4.593, -11.246, -2.592],
      zoom: 1,
      duration: 1.2,
    },
    {
      name: 'Brain_Part_04.001_cell115',
      offset: [0, 0, 5],
      zoom: 1,
      duration: 1.2,
    },
    {
      name: 'Brain_Part_04.001_cell010',
      offset: [0, 0, 5],
      zoom: 1,
      duration: 1.2,
    },
    {
      name: 'Brain_Part_04_cell037',
      offset: [0, 0, 5],
      zoom: 1,
      duration: 1.2,
    },
    {
      name: 'Overview',
      camera: [7.935, -5.964, 3.151],
      target: [-3.074, -2.325, -0.228],
      zoom: 1,
      duration: 1.4,
    },
  ], []);

  const { scene, animations } = useGLTF('/models/brain.glb');
  const initialPoses = useMemo(() => {
    const poses = new Map();
    scene.traverse(object => poses.set(object, {
      position: object.position.clone(), quaternion: object.quaternion.clone(),
      scale: object.scale.clone(), visible: object.visible,
    }));
    return poses;
  }, [scene]);
  const { names, mixer } = useAnimations(animations, group);
  const { camera, gl, controls } = useThree();

  // --------------------------------------------------
  // Physics waits for the actual clip completion, not an estimated timeout.
  useEffect(() => {
    const finished = event => {
      if (event.action === explosionAction.current) handoffPending.current = true;
    };
    mixer.addEventListener('finished', finished);
    return () => mixer.removeEventListener('finished', finished);
  }, [mixer]);
  // MATERIALS
  // --------------------------------------------------

  // Active fragment material
  const active = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#22d9ff'),

    roughness: 0.52,
    metalness: 0.2,

    emissive: new THREE.Color('#7a99e2'),
    emissiveIntensity: 0.4,

    blending: THREE.AdditiveBlending,

    clearcoat: 0.12,
    clearcoatRoughness: 0.55,

    side: THREE.DoubleSide,
  }), []);

  // Passive fragment material
  const passive = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#05437d'),

    roughness: 0.52,
    metalness: 0.8,

    emissive: new THREE.Color('#080b12'),
    emissiveIntensity: 0.03,

    clearcoat: 0.12,
    clearcoatRoughness: 0.55,

    side: THREE.DoubleSide,
  }), []);

  // --------------------------------------------------
  // EDGE MATERIALS
  // --------------------------------------------------

  // Bright edges for active fragments
  const activeGlowMaterial = useMemo(() => new THREE.LineBasicMaterial({
    color: '#22d9ff',

    transparent: true,
    opacity: 1,

    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }), []);

  const fadingGlowMaterial = useMemo(() => new THREE.LineBasicMaterial({
    color: '#22d9ff',

    transparent: true,
    opacity: 1,

    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }), []);

  // Much weaker edges for passive fragments
  const passiveGlowMaterial = useMemo(() => new THREE.LineBasicMaterial({
    color: '#295869',

    transparent: true,
    opacity: 0.18,

    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }), []);

  const activeEdgeColor = useMemo(
    () => new THREE.Color('#22d9ff'),
    []
  );

  const passiveEdgeColor = useMemo(
    () => new THREE.Color('#295869'),
    []
  );

  const isInsideActiveFragment = (object) => {
    let current = object;

    while (current) {
      if (activeFragments.has(normalizeFragmentName(current.name))) {
        return true;
      }

      current = current.parent;
    }

    return false;
  };

  // --------------------------------------------------
  // INITIALIZE BRAIN
  // --------------------------------------------------

  useLayoutEffect(() => {
    scene.traverse((child) => {
      if (!child.isMesh) return;

      // Hide unwanted objects
      if (
        /^cube(?:\.\d+)?$/i.test(child.name) ||
        /^untitled\.015$/i.test(child.name)
      ) {
        child.visible = false;
        return;
      }

      // Initially everything is passive
      child.material = passive;

      // Check whether glow edges already exist
      const existingEdges = child.getObjectByName(
        `${child.name}_GlowEdges`
      );

      if (!existingEdges) {
        const edges = new THREE.EdgesGeometry(
          child.geometry
        );

        const edgeLines = new THREE.LineSegments(
          edges,
          activeGlowMaterial
        );

        edgeLines.name = `${child.name}_GlowEdges`;
        // Decorative outlines must not intercept clicks intended for a mesh.
        edgeLines.raycast = () => {};

        child.add(edgeLines);
      }
    });

    // Cleanup generated edge geometry
    return () => {
      initialPoses.forEach((pose, object) => {
        object.position.copy(pose.position);
        object.quaternion.copy(pose.quaternion);
        object.scale.copy(pose.scale);
        object.visible = pose.visible;
      });
      scene.traverse((child) => {
        if (!child.isMesh) return;

        const edgeLines = child.getObjectByName(
          `${child.name}_GlowEdges`
        );

        if (edgeLines) {
          child.remove(edgeLines);

          if (edgeLines.geometry) {
            edgeLines.geometry.dispose();
          }
        }
      });
    };
  }, [
    scene,
    passive,
    activeGlowMaterial,
    initialPoses,
  ]);
  /* eslint-disable */
  // --------------------------------------------------
  // ACTIVE FRAGMENTS
  // --------------------------------------------------

  const renderActiveFragments = () => {
    scene.traverse((child) => {
      if (!child.isMesh) return;

      if (isInsideActiveFragment(child)) {
        // Bright mesh
        child.material = active;

        // Bright edges
        const edgeLines = child.getObjectByName(
          `${child.name}_GlowEdges`
        );

        if (edgeLines) {
          edgeLines.material = activeGlowMaterial;
        }
      }
    });
  };

  // --------------------------------------------------
  // PASSIVE FRAGMENTS
  // --------------------------------------------------

  const renderPassiveFragments = () => {
    scene.traverse((child) => {
      if (!child.isMesh) return;

      if (!isInsideActiveFragment(child)) {
        // Dark mesh
        child.material = passive;

        // Weak glow
        const edgeLines = child.getObjectByName(
          `${child.name}_GlowEdges`
        );

        if (edgeLines) {
          edgeLines.material = fadingGlowMaterial;
        }
      }
    });
  };

  // --------------------------------------------------
  // CAMERA MOVE
  // --------------------------------------------------
  // eslint-disable-next-line
  const moveCameraToView = useCallback((cam, viewIndex, explosionDuration = 0, categoryId) => {
    const view = cameraViews[viewIndex];
    if (!view) return false;

    const position = new THREE.Vector3();
    const target = new THREE.Vector3();
    let trackedFragment = null;

    if (view.camera && view.target) {
      position.fromArray(view.camera);
      target.fromArray(view.target);
    } else if (view.offset) {
      const normalizeName = (name) => name.replace(/\./g, '');
      let fragment;
      scene.traverse((child) => {
        if (normalizeName(child.name) === normalizeName(view.name)) {
          fragment = child;
        }
      });
      if (!fragment) return false;

      trackedFragment = fragment;
      fragment.getWorldPosition(target);
      position.copy(target).add(new THREE.Vector3(...view.offset));
    } else {
      return false;
    }

    const move = cameraMove.current;
    move.active = true;
    move.elapsed = 0;
    move.duration = Math.max(view.duration ?? 1.5, explosionDuration);
    move.immediate = explosionDuration > 0;
    move.trackedFragment = trackedFragment;
    move.offset = view.offset ? new THREE.Vector3(...view.offset) : null;
    move.startPosition.copy(cam.position);
    move.targetPosition.copy(position);
    move.startQuaternion.copy(cam.quaternion);
    move.targetQuaternion.setFromRotationMatrix(
      new THREE.Matrix4().lookAt(position, target, cam.up)
    );
    move.targetLookAt.copy(target);
    move.startZoom = cam.zoom;
    move.targetZoom = view.zoom ?? cam.zoom;
    cameraViewIndex.current = viewIndex;
    onViewChange?.({ index: viewIndex, name: view.name, total: cameraViews.length, exploded: true, categoryId });

    // Let the transition own the camera until its destination is reached.

    if (controls) controls.enabled = false;
    return true;
  }, [cameraViews, scene, controls, onViewChange]);
// eslint-disable-next-line
  useEffect(() => {
    if (!requestedView || requestedView === lastRequestedView.current) return;
    lastRequestedView.current = requestedView;
    if (hasExploded.current) moveCameraToView(camera, requestedView.index, 0, requestedView.categoryId);
  }, [requestedView, camera, moveCameraToView]);

  // --------------------------------------------------
  // ANIMATION HANDOFF / CAMERA / WIREFRAME FADE
  // --------------------------------------------------
// eslint-disable-next-line
  useFrame((state, delta) => {
    if (handoffPending.current) {
      handoffPending.current = false;
      // The mixer finished event fires before final bindings are applied. This
      // callback runs after useAnimations, so the final pose is now available.
      const poses = [];
      scene.traverse(object => poses.push({ object, position: object.position.clone(), quaternion: object.quaternion.clone(), scale: object.scale.clone() }));
      mixer.stopAllAction();
      // Stopping actions restores their original bindings; retain the final pose.
      poses.forEach(({ object, position, quaternion, scale }) => {
        object.position.copy(position);
        object.quaternion.copy(quaternion);
        object.scale.copy(scale);
      });
      // Highlighted fragments retain their baked pose; only passive pieces get bodies.
      setPhysicsFragments(captureFragments(scene, activeFragments).map(fragment => ({ ...fragment, initial: initialPoses.get(fragment.object) })));
    }


    if (cameraMove.current.active) {
    const move = cameraMove.current;
    if (move.trackedFragment) {
      move.trackedFragment.getWorldPosition(move.targetLookAt);
      move.targetPosition.copy(move.targetLookAt).add(move.offset);
      move.targetQuaternion.setFromRotationMatrix(
        new THREE.Matrix4().lookAt(move.targetPosition, move.targetLookAt, state.camera.up)
      );
    }
    cameraMove.current.elapsed += delta;

    const progress = THREE.MathUtils.clamp(
      cameraMove.current.elapsed /
        cameraMove.current.duration,
      0,
      1
    );

    const easedProgress =
      cameraMove.current.immediate
        ? 1 - Math.pow(1 - progress, 3)
        : progress < 0.5
        ? 4 * progress * progress * progress
        : 1 - Math.pow(-2 * progress + 2, 3) / 2;

    state.camera.position.lerpVectors(
      cameraMove.current.startPosition,
      cameraMove.current.targetPosition,
      easedProgress
    );

    state.camera.quaternion.slerpQuaternions(
      cameraMove.current.startQuaternion,
      cameraMove.current.targetQuaternion,
      easedProgress
    );

    state.camera.zoom = THREE.MathUtils.lerp(
      cameraMove.current.startZoom,
      cameraMove.current.targetZoom,
      easedProgress
    );

    state.camera.updateProjectionMatrix();

    if (progress >= 1) {
      state.camera.position.copy(
        cameraMove.current.targetPosition
      );

      state.camera.quaternion.copy(
        cameraMove.current.targetQuaternion
      );

      state.camera.zoom =
        cameraMove.current.targetZoom;

      state.camera.updateProjectionMatrix();

      cameraMove.current.active = false;
      if (controls) {
        controls.target.copy(cameraMove.current.targetLookAt);
        // Clear any remaining drag damping before returning camera control.
        const damping = controls.enableDamping;
        controls.enableDamping = false;
        controls.update();
        controls.enableDamping = damping;
        state.camera.position.copy(cameraMove.current.targetPosition);
        state.camera.quaternion.copy(cameraMove.current.targetQuaternion);
        controls.enabled = true;
      }
    }
  }


    if (borderFade.current.active) {
      borderFade.current.elapsed += delta;

      const progress = THREE.MathUtils.clamp(
        borderFade.current.elapsed / BORDER_FADE_DURATION,
        0,
        1
      );

      const easedProgress =
        1 - Math.pow(1 - progress, 3);

      fadingGlowMaterial.color
        .copy(activeEdgeColor)
        .lerp(passiveEdgeColor, easedProgress);

      fadingGlowMaterial.opacity = THREE.MathUtils.lerp(
        1,
        passiveGlowMaterial.opacity,
        easedProgress
      );

      if (progress >= 1) {
        borderFade.current.active = false;

        scene.traverse((child) => {
          if (!child.isMesh) return;

          const edgeLines = child.getObjectByName(
            `${child.name}_GlowEdges`
          );

          if (edgeLines) {
            edgeLines.material = isInsideActiveFragment(child)
              ? activeGlowMaterial
              : passiveGlowMaterial;
          }
        });
      }
    }
  });

  // --------------------------------------------------
  // POINTER DOWN
  // --------------------------------------------------

  const handlePointerDown = (e) => {
    if (e.button !== 0 || pointerPress.current) return;
    const index = fragmentIndex(e.object, cameraViews.slice(0, -1));
    if (hasExploded.current && index < 0) return;
    e.stopPropagation();
    pointerPress.current = {
      x: e.clientX,
      y: e.clientY,
      pointerId: e.pointerId,
      index,
      dragged: false,
    };
    e.target.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e) => {
    const press = pointerPress.current;
    if (!press || press.pointerId !== e.pointerId) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) press.dragged = true;
  };

  const cancelPointer = () => { pointerPress.current = null; };

  // --------------------------------------------------
  // CLICK / EXPLOSION
  // --------------------------------------------------

  const handleClick = (e) => {
    const press = pointerPress.current;
    if (!press || press.pointerId !== e.pointerId) return;
    pointerPress.current = null;
    e.target.releasePointerCapture(e.pointerId);
    e.stopPropagation();

    // --------------------------------------------------
    // Prevent click when dragging
    // --------------------------------------------------

    const moveDistance = Math.hypot(
      e.clientX - press.x,
      e.clientY - press.y
    );

    if (press.dragged || moveDistance > 5) {
      return;
    }

    if (hasExploded.current) {
      const index = press.index;
      if (index >= 0) {
        moveCameraToView(camera, index);
        onFragmentSelect?.(index);
      }
      return;
    }
    if (!animations.length) return;

    // --------------------------------------------------
    // Hide Brain_Part_04
    // --------------------------------------------------

    scene.traverse((child) => {
      if (
        child.isMesh &&
        child.name === 'Brain_Part_04'
      ) {
        child.visible = false;
      }
    });

    // --------------------------------------------------
    // FIND EXPLOSION ANIMATION
    // --------------------------------------------------

    const clipName = names.includes('Brain_Explosion')
      ? 'Brain_Explosion'
      : names[0];

    const clip =
      THREE.AnimationClip.findByName(
        animations,
        clipName
      ) || animations[0];

    // --------------------------------------------------
    // PLAY EXPLOSION
    // --------------------------------------------------

    if (clip) {
      const action = mixer.clipAction(clip);

      action.reset();

      action.setEffectiveTimeScale(3.65);

      action.setLoop(
        THREE.LoopOnce,
        1
      );

      action.clampWhenFinished = true;

      explosionAction.current = action;
      action.play();

      hasExploded.current = true;
      moveCameraToView(camera, requestedView?.index ?? 0, clip.duration / action.getEffectiveTimeScale(), requestedView?.categoryId);
    }

    // --------------------------------------------------
    // APPLY MATERIALS
    // --------------------------------------------------

    activeGlowMaterial.color.copy(activeEdgeColor);
    activeGlowMaterial.opacity = 1;

    fadingGlowMaterial.color.copy(activeEdgeColor);
    fadingGlowMaterial.opacity = 1;

    renderActiveFragments();

    renderPassiveFragments();

    borderFade.current.elapsed = 0;
    borderFade.current.active = true;

  };

  // --------------------------------------------------
  // WHEEL SCROLL
  // --------------------------------------------------

  useEffect(() => {
    const domElement = gl.domElement;

    const handleWheel = (event) => {
      if (!hasExploded.current) {
        return;
      }

      event.preventDefault();

      // A trackpad gesture can emit many events during a single transition.
      if (cameraMove.current.active) return;

      let delta = event.deltaY;

      if (event.deltaMode === 1) {
        delta *= 16;
      } else if (event.deltaMode === 2) {
        delta *= window.innerHeight;
      }

      wheelAccumulator.current += delta;

      if (Math.abs(wheelAccumulator.current) < 45) {
        return;
      }

      const direction = Math.sign(
        wheelAccumulator.current
      );

      wheelAccumulator.current = 0;

      const nextIndex = cameraViewIndex.current < 0
        ? (direction > 0 ? 0 : cameraViews.length - 1)
        : THREE.MathUtils.euclideanModulo(
          cameraViewIndex.current + direction,
          cameraViews.length
        );

      if (nextIndex === cameraViewIndex.current) {
        return;
      }

      moveCameraToView(
        camera,
        nextIndex
      );
    };

    domElement.addEventListener(
      'wheel',
      handleWheel,
      { passive: false }
    );

    return () => {
      domElement.removeEventListener(
        'wheel',
        handleWheel
      );
    };
  }, [
    camera,
    gl,
    cameraViews,
    moveCameraToView,
  ]);

  /* eslint-disable */

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <group
      ref={group}
      {...props}
      dispose={null}
    >
      <primitive
        object={scene}
        onPointerUp={handleClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerCancel={cancelPointer}
        onLostPointerCapture={cancelPointer}
      />
      <PhysicsFragments fragments={physicsFragments} />
      <ActiveFragment scene={scene} fragmentName={selectedIndex >= 0 && selectedIndex < cameraViews.length - 1 ? cameraViews[selectedIndex].name : null} />
    </group>
  );
}

useGLTF.preload('/models/brain.glb');

export default Brain;
