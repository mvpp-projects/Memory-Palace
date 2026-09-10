import { useRef, useLayoutEffect } from 'react'
import { useGLTF, useAnimations } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

export function Brain(props) {
  const group = useRef();

  const hasExploded = useRef(false); 

  const meshRotations = useRef([])

  const pointerDownPos = useRef({ x: 0, y: 0 });

  const { scene, animations } = useGLTF('/models/brain.glb');
  const { names, mixer } = useAnimations(animations, group);

  useLayoutEffect(() => {
    const demoMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#03396c'),
      roughness: 0.52,
      metalness: 0.05,
      emissive: 0x080b12,
      emissiveIntensity: 0.08,
      clearcoat: 0.12,
      clearcoatRoughness: 0.55,
      side: THREE.DoubleSide,
    });

    const holoWireframeMaterial = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#22d9ff").multiplyScalar(1), // HDR boost for selective bloom
    wireframe: true,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    polygonOffset: true, // Prevents Z-fighting with underlying solid mesh
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

    scene.traverse((child) => {
      if (child.isMesh) {
        if (/^cube(?:\.\d+)?$/i.test(child.name) || /^untitled\.015$/i.test(child.name)) {
          child.visible = false
        } else {
          child.material = demoMaterial
        }
        if(child.name === "Brain_Part_04") {
          const wireframeOverlay = new THREE.Mesh(child.geometry, holoWireframeMaterial);
          wireframeOverlay.scale.setScalar(1.002);
          child.add(wireframeOverlay);
        }
      }
    });
  }, [scene]);

  useFrame((state, delta) => {
    if (hasExploded.current) {
      meshRotations.current.forEach(({ mesh, speed }) => {
        mesh.rotation.x += speed.x * delta;
        mesh.rotation.y += speed.y * delta;
        mesh.rotation.z += speed.z * delta;
      })
    }
  })

  const handlePointerDown = (e) => {
    pointerDownPos.current = { x: e.clientX, y: e.clientY }
  }

  const handleClick = (e) => {
    e.stopPropagation();
    if(hasExploded.current || !animations.length) return;

    const moveDistance = Math.hypot(
      e.clientX - pointerDownPos.current.x,
      e.clientY - pointerDownPos.current.y
    )

    if (moveDistance > 5) return

    scene.traverse((child) => {
      if (child.isMesh && child.name == "Brain_Part_04") {
        child.visible = false;
      }
    })

    if (!animations.length) return;

    const rotationTargets = []
    scene.traverse((child) => {
      if (child.isMesh && child.visible) {
        rotationTargets.push({
          mesh: child,
          speed: {
            x: (Math.random() - 0.5) * -0.5,
            y: (Math.random() - 0.5) * -0.5,
            z: (Math.random() - 0.5) * -0.5,
          },
        })
      }
    })
    meshRotations.current = rotationTargets

    const clipName = names.includes('Brain_Explosion') ? 'Brain_Explosion' : names[0]
    const clip = THREE.AnimationClip.findByName(animations, clipName) || animations[0]

    if (clip) {
      const action = mixer.clipAction(clip);
      action.reset().play();
      action.setEffectiveTimeScale(3.65);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      hasExploded.current = true;
    }
    const forwardDirection = new THREE.Vector3();
    e.camera.getWorldDirection(forwardDirection);
    e.camera.position.addScaledVector(forwardDirection, 1.3);
  };

  return (
    <group ref={group} {...props} dispose={null}>
      <primitive object={scene} onClick={handleClick} onPointerDown={handlePointerDown}/>
    </group>
  );
}

useGLTF.preload('/models/brain.glb');

export default Brain;