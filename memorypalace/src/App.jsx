import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Center } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import MyModel from "./components/brain";
import CameraLogger from "./components/cameraLogger";

function App() {
  return (
    <div style={{ position: "fixed", inset: 0, backgroundColor: "#060912" }}>
      <Canvas
        camera={{
          position: [7.318, 1.002, 6.56],
          fov: 42,
          near: 0.01,
          far: 2000,
        }}
      >
        <color attach="background" args={["#03060f"]} />

        <hemisphereLight args={[0xb9adff, 0x15101f, 0.85]} />
        <directionalLight position={[4.5, 6, 7]} intensity={2.6} color="#ffffff" />
        <pointLight position={[-4, 2.5, 4]} intensity={3.2} distance={18} color="#8f7bff" />
        <pointLight position={[2, 3, -6]} intensity={4} distance={20} color="#22d9ff" />

        <Suspense fallback={null}>
          <Center>
            <MyModel />
          </Center>
        </Suspense>

        <EffectComposer>
          <Bloom
            intensity={1.8}
            luminanceThreshold={0.1}
            luminanceSmoothing={0.9}
            mipmapBlur
          />
        </EffectComposer>

        <CameraLogger />

        <OrbitControls makeDefault enablePan={false} />
      </Canvas>
    </div>
  );
}

export default App; 