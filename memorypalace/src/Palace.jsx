import { Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Center } from "@react-three/drei";
import { EffectComposer, Bloom } from "@react-three/postprocessing";
import { Physics } from '@react-three/rapier';
import MyModel from "./components/brain";
import StarField from "./components/StarField";
import PhotoLibrary from "./components/PhotoLibrary";
import { subscribeCategories, getCategories } from './services/categories.mjs';
import { assignCategoryFragments, categoryForView, categoryViewIndex, OVERVIEW_INDEX } from './components/categoryFragments.mjs';
import "./index.css";
import "./Palace.css";

function Palace({ active = true }) {
  const categories = useSyncExternalStore(subscribeCategories, getCategories, getCategories);
  const [categoryState, setCategoryState] = useState(() => ({ categories, slots: assignCategoryFragments([], categories) }));
  const [view, setView] = useState({ index: -1, name: 'Your memory, in fragments', total: 14, exploded: false });
  const [categoryId, setCategoryId] = useState('all');
  const [requestedView, setRequestedView] = useState(null);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [revealId, setRevealId] = useState(0);
  const sidebarRef = useRef(null);
  if (categoryState.categories !== categories) {
    setCategoryState({ categories, slots: assignCategoryFragments(categoryState.slots, categories) });
    if (categoryId !== 'all' && !categories.some(category => category.id === categoryId)) {
      setCategoryId('all');
      setRequestedView({ index: OVERVIEW_INDEX, categoryId: 'all' });
    }
  }
  const slots = categoryState.slots;
  const selectedCategory = categories.find(category => category.id === categoryId);
  useEffect(() => {
    sidebarRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [categoryId]);
  const openCollection = useCallback(() => {
    setCollectionOpen(true);
    setRevealId(id => id + 1);
  }, []);
  const handleViewChange = useCallback((nextView) => {
    setView(nextView);
    setCategoryId(categoryForView(nextView, slots, categories));
  }, [categories, slots]);
  const handleCategoryChange = (id) => {
    setCategoryId(id);
    setRequestedView({ index: categoryViewIndex(id, slots), categoryId: id });
    openCollection();
  };
  return (
    <main className={`palace-layout palace-explorer${collectionOpen ? ' collection-is-open' : ''}`}>
      <section className="palace-scene" aria-label="Interactive memory palace">
      <div className="scene-heading"><span className="eyebrow">YOUR MEMORY PALACE</span><h2>{view.exploded ? selectedCategory?.name ?? 'All memories' : 'Every fragment holds a story.'}</h2><p>{view.exploded ? 'Choose a category or click a fragment to explore. Drag to orbit.' : 'Click the brain to reveal your fragments.'}</p></div>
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
            <MyModel onViewChange={handleViewChange} onFragmentSelect={openCollection} requestedView={requestedView} selectedIndex={categoryViewIndex(categoryId, slots)} />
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
      {view.exploded && <nav className="fragment-sidebar" aria-label="Categories" ref={sidebarRef}>
        <p className="eyebrow">CATEGORIES</p>
        <div className="fragment-sidebar__list">
          {categories.map((category, index) => <button type="button" key={category.id}
            aria-current={categoryId === category.id ? 'true' : undefined}
            onClick={() => handleCategoryChange(category.id)}>
            <span>{String(index + 1).padStart(2, '0')}</span>{category.name}
          </button>)}
          <button type="button" aria-current={categoryId === 'all' ? 'true' : undefined}
            onClick={() => handleCategoryChange('all')}>All memories</button>
        </div>
      </nav>}
      <PhotoLibrary active={active} categories={categories} categoryId={categoryId} onCategoryChange={handleCategoryChange} open={collectionOpen} revealId={revealId} onOpen={openCollection} onClose={() => setCollectionOpen(false)} />
    </main>
  );
}

export default Palace;
