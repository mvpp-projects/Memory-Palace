import { useRef, useLayoutEffect, useMemo } from 'react'
import { useGLTF, useAnimations } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

export function Brain(props) {
  const group = useRef()

  const hasExploded = useRef(false)
  const meshRotations = useRef([])

  const pointerDownPos = useRef({ x: 0, y: 0 })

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
    'Brain_Part_04001_cell148'
  ]), [])

  const { scene, animations } = useGLTF('/models/brain.glb')
  const { names, mixer } = useAnimations(animations, group)

  // --------------------------------------------------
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
  }), [])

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
  }), [])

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
  }), [])

  // Much weaker edges for passive fragments
  const passiveGlowMaterial = useMemo(() => new THREE.LineBasicMaterial({
    color: '#295869',

    transparent: true,
    opacity: 0.18,

    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }), [])


  // --------------------------------------------------
  // INITIALIZE BRAIN
  // --------------------------------------------------

  useLayoutEffect(() => {

    scene.traverse((child) => {

      if (!child.isMesh) return

      // Hide unwanted objects
      if (
        /^cube(?:\.\d+)?$/i.test(child.name) ||
        /^untitled\.015$/i.test(child.name)
      ) {
        child.visible = false
        return
      }

      // Initially everything is passive
      child.material = passive

      // Check whether glow edges already exist
      const existingEdges = child.getObjectByName(
        `${child.name}_GlowEdges`
      )

      if (!existingEdges) {

        const edges = new THREE.EdgesGeometry(
          child.geometry
        )

        const edgeLines = new THREE.LineSegments(
          edges,
          activeGlowMaterial
        )

        edgeLines.name = `${child.name}_GlowEdges`

        child.add(edgeLines)
      }

    })


    // Cleanup generated edge geometry
    return () => {

      scene.traverse((child) => {

        if (!child.isMesh) return

        const edgeLines = child.getObjectByName(
          `${child.name}_GlowEdges`
        )

        if (edgeLines) {

          child.remove(edgeLines)

          if (edgeLines.geometry) {
            edgeLines.geometry.dispose()
          }

        }

      })

    }

  }, [
    scene,
    passive,
    passiveGlowMaterial
  ])


  // --------------------------------------------------
  // ACTIVE FRAGMENTS
  // --------------------------------------------------

  const renderActiveFragments = () => {

    scene.traverse((child) => {

      if (!child.isMesh) return

      if (activeFragments.has(child.name)) {

        // Bright mesh
        child.material = active

        // Bright edges
        const edgeLines = child.getObjectByName(
          `${child.name}_GlowEdges`
        )

        if (edgeLines) {
          edgeLines.material = activeGlowMaterial
        }

      }

    })

  }


  // --------------------------------------------------
  // PASSIVE FRAGMENTS
  // --------------------------------------------------

  const renderPassiveFragments = () => {

    scene.traverse((child) => {

      if (!child.isMesh) return

      if (!activeFragments.has(child.name)) {

        // Dark mesh
        child.material = passive

        // Weak glow
        const edgeLines = child.getObjectByName(
          `${child.name}_GlowEdges`
        )

        if (edgeLines) {
          edgeLines.material = passiveGlowMaterial
        }

      }

    })

  }
 


  // --------------------------------------------------
  // ROTATION AFTER EXPLOSION
  // --------------------------------------------------

  useFrame((state, delta) => {

    if (hasExploded.current) {

      meshRotations.current.forEach(({ mesh, speed }) => {

        mesh.rotation.x += speed.x * delta
        mesh.rotation.y += speed.y * delta
        mesh.rotation.z += speed.z * delta

      })

    }

  })


  // --------------------------------------------------
  // POINTER DOWN
  // --------------------------------------------------

  const handlePointerDown = (e) => {

    pointerDownPos.current = {
      x: e.clientX,
      y: e.clientY
    }

  }


  // --------------------------------------------------
  // CLICK / EXPLOSION
  // --------------------------------------------------

  const handleClick = (e) => {

    e.stopPropagation()

    // Don't trigger twice
    if (hasExploded.current || !animations.length) {
      return
    }


    // --------------------------------------------------
    // Prevent click when dragging
    // --------------------------------------------------

    const moveDistance = Math.hypot(
      e.clientX - pointerDownPos.current.x,
      e.clientY - pointerDownPos.current.y
    )

    if (moveDistance > 5) {
      return
    }


    // --------------------------------------------------
    // Hide Brain_Part_04
    // --------------------------------------------------

    scene.traverse((child) => {

      if (
        child.isMesh &&
        child.name === 'Brain_Part_04'
      ) {
        child.visible = false
      }

    })


    // --------------------------------------------------
    // Store random rotation speeds
    // --------------------------------------------------

    const rotationTargets = []

    scene.traverse((child) => {

      if (
        child.isMesh &&
        child.visible
      ) {

        rotationTargets.push({

          mesh: child,

          speed: {
            x: (Math.random() - 0.5) * -0.5,
            y: (Math.random() - 0.5) * -0.5,
            z: (Math.random() - 0.5) * -0.5,
          }

        })

      }

    })

    meshRotations.current = rotationTargets


    // --------------------------------------------------
    // FIND EXPLOSION ANIMATION
    // --------------------------------------------------

    const clipName = names.includes('Brain_Explosion')
      ? 'Brain_Explosion'
      : names[0]

    const clip =
      THREE.AnimationClip.findByName(
        animations,
        clipName
      ) || animations[0]


    // --------------------------------------------------
    // PLAY EXPLOSION
    // --------------------------------------------------

    if (clip) {

      const action = mixer.clipAction(clip)

      action.reset()

      action.setEffectiveTimeScale(3.65)

      action.setLoop(
        THREE.LoopOnce,
        1
      )

      action.clampWhenFinished = true

      action.play()

      hasExploded.current = true

    }


    // --------------------------------------------------
    // APPLY MATERIALS
    // --------------------------------------------------

    renderActiveFragments()

    renderPassiveFragments()


    // --------------------------------------------------
    // MOVE CAMERA FORWARD
    // --------------------------------------------------

    const forwardDirection =
      new THREE.Vector3()

    e.camera.getWorldDirection(
      forwardDirection
    )

    e.camera.position.addScaledVector(
      forwardDirection,
      1.3
    )

  }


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
        onClick={handleClick}
        onPointerDown={handlePointerDown}
      />

    </group>
  )

}


useGLTF.preload('/models/brain.glb')

export default Brain