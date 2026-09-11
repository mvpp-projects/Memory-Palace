export default function FragmentPanel({ view }) {
  return (
    <section className="fragment-panel" aria-live="polite" aria-atomic="true">
      <div className="fragment-panel__eyebrow">
        <span className="fragment-panel__light" /> MEMORY PALACE
        <span>{view.index < 0 ? 'READY TO EXPLORE' : `${String(view.index + 1).padStart(2, '0')} / ${view.total}`}</span>
      </div>
      <h1>{view.name}</h1>
      <p>{view.exploded ? 'Scroll to explore · Drag to look around' : 'Click the brain to reveal your fragments'}</p>
    </section>
  );
}
