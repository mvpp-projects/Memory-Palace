import "./Navbar.css";

export default function Navbar({ active, onNavigate, user, onLogout }) {
  const links = [
    { id: "home", label: "Home" },
    { id: "brain", label: "Brain" },
  ];

  return (
    <nav className="navbar">
      <button
        type="button"
        className="nav-wordmark"
        onClick={() => onNavigate?.("home")}
      >
        <b>Memory Palace</b> <i>neural access</i>
      </button>

      <div className="nav-links">
        {links.map((link) => (
          <button
            key={link.id}
            type="button"
            className={`nav-link${active === link.id ? " active" : ""}`}
            onClick={() => onNavigate?.(link.id)}
          >
            {link.label}
          </button>
        ))}
      </div>

      <div className="nav-actions">
        {user?.email && <span className="nav-user">{user.email}</span>}
        <button
          type="button"
          className="nav-logout"
          onClick={() => (user ? onLogout?.() : onNavigate?.("login"))}
        >
          {user ? "Sign out" : "Sign in"}
        </button>
      </div>
    </nav>
  );
}