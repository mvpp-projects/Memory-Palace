import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { captureFragments, springForce, LINEAR_DAMPING, ANGULAR_DAMPING, RESTITUTION, FRICTION } from './fragmentPhysics.mjs';

test('captures world poses under transformed parents without touching hidden helpers', () => {
  const scene = new THREE.Group();
  scene.position.set(8, -2, 4);
  scene.rotation.set(0.2, 0.4, -0.1);
  scene.scale.setScalar(2);
  const parent = new THREE.Group();
  parent.position.set(1, 2, 3);
  parent.rotation.set(0.3, 0.1, 0.6);
  scene.add(parent);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  mesh.name = 'Brain_cell001';
  mesh.position.set(2, 3, 4);
  mesh.rotation.set(0.4, 0.2, 0.1);
  parent.add(mesh);
  const hidden = mesh.clone(); hidden.visible = false; parent.add(hidden);
  const [fragment, extra] = captureFragments(scene);
  assert.equal(extra, undefined);
  const originalWorld = mesh.matrixWorld.clone();
  const wrapper = new THREE.Group();
  wrapper.position.fromArray(fragment.position);
  wrapper.quaternion.fromArray(fragment.quaternion);
  wrapper.scale.fromArray(fragment.scale);
  parent.add(wrapper); wrapper.add(mesh);
  mesh.position.set(0, 0, 0); mesh.quaternion.identity(); mesh.scale.setScalar(1);
  scene.updateWorldMatrix(true, true);
  mesh.matrixWorld.elements.forEach((value, i) => assert.ok(Math.abs(value - originalWorld.elements[i]) < 1e-10));
  assert.ok(fragment.rest.distanceTo(mesh.getWorldPosition(new THREE.Vector3())) < 1e-10);
});

test('excludes active fragments and their children despite exported name punctuation', () => {
  const scene = new THREE.Group();
  const active = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  active.name = 'Brain_Part_04.001_cell.115';
  active.position.set(1, 2, 3);
  const child = active.clone(); child.name = 'nested_cell'; active.add(child);
  const passive = active.clone(false); passive.name = 'Brain_Part_04001_cell009';
  scene.add(active, passive);
  const records = captureFragments(scene, new Set(['Brain_Part_04001_cell115']));
  assert.deepEqual(records.map(record => record.object), [passive]);
  assert.deepEqual(active.position.toArray(), [1, 2, 3]);
  assert.equal(active.parent, scene);
});

test('restoring force points home, is mass-scaled and capped', () => {
  const force = new THREE.Vector3();
  springForce(new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 2, force);
  assert.equal(force.x, -0.3);
  springForce(new THREE.Vector3(), new THREE.Vector3(100, 0, 0), 2, force);
  assert.equal(force.length(), 1);
});

test('real GLB final pose produces valid convex hulls and finite zero-gravity simulation', async () => {
  await RAPIER.init();
  const bytes = await readFile(new URL('../../public/models/brain.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  const { scene, animations } = gltf;
  scene.position.set(3, -2, 1);
  scene.rotation.set(0.1, 0.2, 0.3);
  scene.traverse(object => { if (object.name === 'Brain_Part_04' || /^cube|^untitled/i.test(object.name)) object.visible = false; });
  const mixer = new THREE.AnimationMixer(scene);
  const action = mixer.clipAction(animations.find(clip => clip.name === 'Brain_Explosion'));
  action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; action.play();
  mixer.update(action.getClip().duration + 1 / 60);
  const records = captureFragments(scene);
  assert.ok(records.length > 100);
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  const bodies = [];
  const point = new THREE.Vector3();
  try {
    for (const record of records) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...record.rest.toArray())
        .setRotation(record.worldQuaternion).setLinearDamping(LINEAR_DAMPING).setAngularDamping(ANGULAR_DAMPING));
      const inverse = new THREE.Matrix4().compose(record.rest, record.worldQuaternion, new THREE.Vector3(1, 1, 1)).invert();
      record.object.traverseVisible(mesh => {
        if (!mesh.isMesh) return;
        const positions = mesh.geometry.attributes.position;
        const points = new Float32Array(positions.count * 3);
        for (let i = 0; i < positions.count; i++) {
          point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse).toArray(points, i * 3);
        }
        const hull = RAPIER.ColliderDesc.convexHull(points);
        assert.ok(hull, `Hull creation failed for ${mesh.name}`);
        world.createCollider(hull.setRestitution(RESTITUTION).setFriction(FRICTION), body);
      });
      bodies.push({ body, rest: record.rest });
    }
    const force = new THREE.Vector3();
    for (let step = 0; step < 180; step++) {
      for (const { body, rest } of bodies) {
        body.resetForces(false);
        body.addForce(springForce(rest, body.translation(), body.mass(), force), false);
      }
      world.step();
    }
    for (const { body, rest } of bodies) {
      const position = body.translation();
      assert.ok(Number.isFinite(position.x + position.y + position.z));
      assert.ok(rest.distanceTo(position) < 2, 'Excessive spontaneous drift');
    }
    console.log(`Validated ${records.length} exploded fragments with convex hulls over 180 physics steps.`);
  } finally { world.free(); }
});
