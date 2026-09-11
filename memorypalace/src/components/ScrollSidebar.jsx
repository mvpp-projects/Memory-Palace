export default function ScrollSidebar({ view }) {
  return (
    <aside className="scroll-sidebar" aria-label="Current brain view">
      <span className="scroll-sidebar__label">EXPLORE</span>
      <div className="scroll-sidebar__track" role="progressbar"
        aria-label="Fragment position" aria-valuemin={0} aria-valuemax={view.total}
        aria-valuenow={view.index + 1}
        aria-valuetext={view.index < 0 ? 'Scroll to begin exploring' : `${view.name}, view ${view.index + 1} of ${view.total}`}>
        {Array.from({ length: view.total }, (_, index) => (
          <span key={index} className={`scroll-sidebar__tick${index === view.index ? ' is-current' : ''}`} />
        ))}
      </div>
      <span className="scroll-sidebar__count">{String(view.index + 1).padStart(2, '0')}<small>/{view.total}</small></span>
    </aside>
  );
}
