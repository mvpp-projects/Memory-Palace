import { Suspense, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Center } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import MyModel from "./components/brain";
import CameraLogger from "./components/cameraLogger";
import Login from "./components/Login";
import Home from "./components/Home";
import Navbar from "./components/Navbar";
import "./App.css";

function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState("home");

  function navigate(nextView) {
    setView(nextView);
  }

  function handleLogin(nextUser) {
    setUser(nextUser);
    setView("brain");
  }

  function handleLogout() {
    setUser(null);
    setView("home");
  }

  if (view === "login") {
    return (
      <div className="app-shell">
        <Navbar active="login" onNavigate={navigate} onLogout={handleLogout} />
        <Login onLogin={handleLogin} />
      </div>
    );
  }

  if (view === "home") {
    return (
      <div className="app-shell">
        <Navbar active="home" onNavigate={navigate} user={user} onLogout={handleLogout} />
        <Home onNavigate={navigate} user={user} />
      </div>
    );
  }

  return (
    <div className="brain-page">
      <Navbar active="brain" onNavigate={navigate} user={user} onLogout={handleLogout} />
      <Canvas
        camera={{
          position: [7.318, 1.002, 6.56],
          fov: 42,
          near: 0.01,
          far: 2000,
        }}
      >
        <color attach="background" args={["#060912"]} />

        <hemisphereLight args={[0xb9adff, 0x15101f, 1.45]} />
        <directionalLight position={[6, 8, 7]} intensity={2.2} color="#ffffff" />
        <pointLight position={[-8, -3, -5]} intensity={4.2} distance={80} color="#8f7bff" />
        <pointLight position={[8, 2, 4]} intensity={2.8} distance={70} color="#22d9ff" />

        <Suspense fallback={<BrainLoader />}>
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

function BrainLoader() {
  return (
    <div className="brain-loader" role="status" aria-live="polite">
      <span className="loader-orbit" aria-hidden="true" />
      <span>Loading neural space</span>
    </div>
  );
}

export default App;