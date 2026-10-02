import { lazy, Suspense } from 'react';
import './Home.css';

const BrainPreview = lazy(() => import('./BrainPreview'));

export default function Home({ onNavigate }) {
  return (
    <main className="home-page">
      <section className="home-preview" aria-labelledby="home-title">
        <div className="home-preview-heading">
          <p className="home-kicker">YOUR MEMORY PALACE</p>
          <h1 id="home-title">Every fragment holds a story.</h1>
          <p>A place to explore the moments that make you, you.</p>
        </div>
        <div className="home-preview-scene" aria-hidden="true">
          <Suspense fallback={<span className="home-preview-loading">Opening a window into your memories...</span>}>
            <BrainPreview />
          </Suspense>
        </div>
        <div className="home-preview-action">
          <button type="button" className="home-preview-enter" onClick={() => onNavigate('brain')}>
            Enter the palace <span aria-hidden="true">↗</span>
          </button>
          <small>Click to explore your memories</small>
        </div>
        <a className="home-scroll" href="#about-palace">Discover Memory Palace <span aria-hidden="true">↓</span></a>
        <span className="home-preview-caption" aria-hidden="true">13 fragments. A world of memories.</span>
      </section>

      <section className="home-about" id="about-palace" aria-labelledby="home-about-title">
        <p className="home-kicker">A LITTLE ABOUT THE PALACE</p>
        <div className="home-about-intro">
          <h2 id="home-about-title">Your memories,<br />with a place to belong.</h2>
          <p>Memory Palace turns a photo collection into a space you can explore. An interactive brain opens into glowing fragments, each holding a category of memories — from familiar faces to places you never want to forget.</p>
        </div>
        <div className="home-about-steps">
          <article><span>01</span><h3>Open your world</h3><p>Enter the brain and watch it unfold into fragments of your life.</p></article>
          <article><span>02</span><h3>Follow a memory</h3><p>Choose a glowing fragment to browse moments from travel, family, everyday life, and more.</p></article>
          <article><span>03</span><h3>Make it yours</h3><p>Add photos to a fragment, find a familiar moment, and keep your favorites close.</p></article>
        </div>
        
        <footer className="home-footer">
          <p>A new way to revisit what matters.<small>A working preview. Added photos stay until you refresh.</small></p>
          <button onClick={() => onNavigate('brain')}>Explore the brain <span aria-hidden="true">↗</span></button>
        </footer>
      </section>
    </main>
  );
}
