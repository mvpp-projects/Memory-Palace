import { Link, NavLink } from 'react-router-dom';
import './Navbar.css';
export default function Navbar({ user, onLogout }) {
  return <nav className="navbar" aria-label="Main navigation">
    <Link className="nav-wordmark" to="/"><b>Memory Palace</b> <i>neural access</i></Link>
    <div className="nav-links">
      <NavLink className="nav-link" to="/" end>Home</NavLink>
      <NavLink className="nav-link" to="/brain">Brain</NavLink>
    </div>
    <div className="nav-actions">
      {user?.email && <span className="nav-user">{user.email}</span>}
      {user ? <button type="button" className="nav-logout" onClick={onLogout}>Sign out</button>
        : <NavLink className="nav-logout" to="/login">Sign in</NavLink>}
    </div>
  </nav>;
}
