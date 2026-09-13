import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Center } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import { Physics } from '@react-three/rapier';
import MyModel from "./components/brain";
import StarField from "./components/StarField";
import PhotoLibrary from "./components/PhotoLibrary";
import { categories } from "./data/library";
import "./index.css";
import "./Palace.css";

function Palace({ active = true }) {
  const [view, setView] = useState({ index: -1, name: 'Your memory, in fragments', total: 14, exploded: false });
  const [categoryId, setCategoryId] = useState('all');
  const [requestedView, setRequestedView] = useState(null);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [revealId, setRevealId] = useState(0);
  const sidebarRef = useRef(null);
  useEffect(() => {
    sidebarRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [categoryId]);
  const openCollection = useCallback(() => {
    setCollectionOpen(true);
    setRevealId(id => id + 1);
  }, []);
  const handleViewChange = useCallback((nextView) => {
    const category = categories[nextView.index];
    setView({ ...nextView, name: category?.name ?? 'All memories' });
    setCategoryId(category?.id ?? 'all');
  }, []);
  const handleCategoryChange = (id) => {
    setCategoryId(id);
    setRequestedView({ index: id === 'all' ? categories.length : categories.find(c => c.id === id).index });
    openCollection();
  };
  return (
    <main className={`palace-layout palace-explorer${collectionOpen ? ' collection-is-open' : ''}`}>
      <section className="palace-scene" aria-label="Interactive memory palace">
      <div className="scene-heading"><span className="eyebrow">YOUR MEMORY PALACE</span><h2>{view.exploded ? view.name : 'Every fragment holds a story.'}</h2><p>{view.exploded ? 'Click a glowing fragment to open its memories. Drag to orbit.' : 'Click the brain to reveal your fragments.'}</p></div>
      <Canvas
        frameloop={active ? 'always' : 'never'}
        camera={{
          position: [7.318, 1.002, 6.56],
          fov: 42,
          near: 0.01,
          far: 2000,
        }}
      >
        <color attach="background" args={["#03060f"]} />
        <StarField />

        <hemisphereLight args={[0xb9adff, 0x15101f, 0.85]} />
        <directionalLight position={[4.5, 6, 7]} intensity={2.6} color="#ffffff" />
        <pointLight position={[-4, 2.5, 4]} intensity={3.2} distance={18} color="#8f7bff" />
        <pointLight position={[2, 3, -6]} intensity={4} distance={20} color="#22d9ff" />

        <Suspense fallback={null}>
          <Physics gravity={[0, 0, 0]} timeStep={1 / 60} paused={!active}>
          <Center>
            <MyModel onViewChange={handleViewChange} onFragmentSelect={openCollection} requestedView={requestedView} selectedIndex={view.index} />
          </Center>
          </Physics>
        </Suspense>

        <EffectComposer>
          <Bloom
            intensity={1.8}
            luminanceThreshold={0.1}
            luminanceSmoothing={0.9}
            mipmapBlur
          />
        </EffectComposer>

        <OrbitControls makeDefault enablePan={false} enableZoom={false}/>
      </Canvas>
      </section>
      {view.exploded && <nav className="fragment-sidebar" aria-label="Fragments" ref={sidebarRef}>
        <p className="eyebrow">FRAGMENTS</p>
        <div className="fragment-sidebar__list">
          {categories.map(category => <button type="button" key={category.id}
            aria-current={categoryId === category.id ? 'true' : undefined}
            onClick={() => handleCategoryChange(category.id)}>
            <span>{String(category.index + 1).padStart(2, '0')}</span>{category.name}
          </button>)}
          <button type="button" aria-current={categoryId === 'all' ? 'true' : undefined}
            onClick={() => handleCategoryChange('all')}>All memories</button>
        </div>
      </nav>}
      <PhotoLibrary categoryId={categoryId} onCategoryChange={handleCategoryChange} open={collectionOpen} revealId={revealId} onOpen={openCollection} onClose={() => setCollectionOpen(false)} />
    </main>
  );
}

export default Palace;
