import { useEffect, useState } from "react";
import "./Home.css";
import StarryBackground from "./StarryBackground";

export default function Home({ onNavigate, user }) {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setIsReady(true), 450);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className={`home-page${isReady ? " is-ready" : ""}`}>
      <StarryBackground />
      {!isReady && (
        <div className="home-loader" role="status" aria-live="polite">
          <span className="loader-orbit" />
          <span>Waking the archive</span>
        </div>
      )}

      <div className="home-shell">
        <section className="home-hero home-reveal">
          <div className="hero-copy">
            <p className="home-kicker">Cognitive archive // 01</p>
            <h1 className="home-brand-title">Memory Palace</h1>
            <p className="home-intro">
              Memory Palace turns scattered fragments into a living spatial map. Enter the
              interactive brain to explore, arrange, and reconnect your ideas.
            </p>
            <div className="home-actions">
              <button type="button" className="home-primary" onClick={() => onNavigate("brain")}>
                {user ? "Open your brain" : "Enter the palace"}
              </button>
              {!user && (
                <button type="button" className="home-secondary" onClick={() => onNavigate("login")}>
                  Sign in
                </button>
              )}
            </div>
          </div>

          <div className="hero-visual" aria-hidden="true">
            <StarryBackground />
            <div className="neural-orbit neural-orbit-one" />
            <div className="neural-orbit neural-orbit-two" />
            <div className="neural-core" />
            <span className="visual-label visual-label-top">NEURAL ACCESS</span>
            <span className="visual-label visual-label-bottom">MEMORY FIELD / 001</span>
          </div>
        </section>

        <section className="home-signal home-reveal" aria-label="Memory Palace status">
          <div className="signal-status">
            <span className="signal-label">SYSTEM STATUS</span>
            <strong><i className="status-dot" />Ready for imprint</strong>
          </div>
          <div>
            <span className="signal-label">NAVIGATION</span>
            <strong>Spatial memory interface</strong>
          </div>
          <span className="signal-code">SYNC / 03.14.09</span>
        </section>

        <section className="home-identity home-reveal" aria-labelledby="home-identity-title">
          <span className="identity-index">01 — ORIGIN POINT</span>
          <h2 id="home-identity-title">Build a place for the thoughts worth keeping.</h2>
          <span className="identity-rule" aria-hidden="true" />
        </section>

        <section className="home-section home-reveal" aria-labelledby="home-section-title">
          <div className="section-heading">
            <p className="home-kicker">A map for your mind // 02</p>
            <h2 id="home-section-title">Think in connections, not tabs.</h2>
          </div>
          <div className="home-grid">
            <article className="home-feature home-feature-wide">
              <span className="feature-index">01 / Capture fragments</span>
              <h3>Give loose ideas a visible place before they disappear into the noise.</h3>
              <span className="feature-arrow" aria-hidden="true">↗</span>
            </article>
            <article className="home-feature">
              <span className="feature-index">02 / Explore in 3D</span>
              <h3>Enter the brain space and move around a living archive of your thinking.</h3>
              <span className="feature-arrow" aria-hidden="true">↗</span>
            </article>
            <article className="home-feature home-feature-accent">
              <span className="feature-index">03 / Find the thread</span>
              <h3>Return to the ideas that matter and see how they begin to connect.</h3>
              <span className="feature-arrow" aria-hidden="true">↗</span>
            </article>
          </div>
        </section>

        <section className="home-cta home-reveal">
          <div>
            <p className="home-kicker">Neural access // 03</p>
            <h2>Your next thought is waiting.</h2>
          </div>
          <button type="button" className="home-primary" onClick={() => onNavigate("brain")}>
            View the brain
          </button>
        </section>
      </div>
    </main>
  );
}
