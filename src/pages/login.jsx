
import { useState } from "react";
import { Activity, HardHat, Leaf, Shield, ShieldCheck } from "lucide-react";
import { api } from "../api";

export default function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const result = await api("auth.login", {
        username,
        password,
      });

      onLogin(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-art">
        <div className="brand">
          <div className="brand-mark"><HardHat size={25} /></div>
          <span>HSE<span className="brand-light"> V2</span></span>
        </div>

        <div className="art-body">
          <div className="art-copy">
            <span className="eyebrow"><i /> HSE OPERATIONS CENTER</span>
            <h1>Keselamatan<br /><em>dimulai dari</em><br />setiap tindakan.</h1>
            <p>
              Satu ruang kendali untuk menjaga kesehatan, keselamatan,
              dan lingkungan kerja tetap terpantau.
            </p>
            <div className="login-values">
              <span><Activity size={14} /> Kesehatan</span>
              <span><ShieldCheck size={14} /> Keselamatan</span>
              <span><Leaf size={14} /> Lingkungan</span>
            </div>
          </div>

          <div className="safety-visual" aria-hidden="true">
            <div className="visual-orbit orbit-outer" />
            <div className="visual-orbit orbit-inner" />
            <div className="visual-crosshair" />
            <div className="visual-card">
              <div className="visual-card-top">
                <span>HSE MONITORING</span>
                <span className="visual-live"><i /> LIVE</span>
              </div>
              <div className="visual-emblem">
                <HardHat size={47} strokeWidth={1.6} />
                <b>HSE</b>
                <small>SAFETY FIRST</small>
              </div>
              <div className="visual-signal">
                <span>WORKPLACE SAFETY</span>
                <strong>ACTIVE</strong>
              </div>
              <div className="visual-bars"><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
            </div>
            <div className="visual-note">
              <ShieldCheck size={16} />
              <span>Built around safer work</span>
            </div>
          </div>
        </div>

        <div className="art-foot">
          <span>HSE / 01</span>
          <span>HEALTH · SAFETY · ENVIRONMENT</span>
        </div>
      </section>

      <section className="login-panel">
        <form className="login-form" onSubmit={handleSubmit}>
          <div className="mobile-brand">
            <HardHat /> HSE V2
          </div>

          <div className="login-access">
            <span className="eyebrow red">SECURE ACCESS</span>
            <span className="login-online"><i /> HSE PORTAL</span>
          </div>
          <h2>Masuk ke akun</h2>
          <p className="muted">
            Gunakan akun yang diberikan oleh Administrator.
          </p>

          <label>
            Username
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              placeholder="Masukkan username"
              required
            />
          </label>

          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="Masukkan password"
              required
            />
          </label>

          {error && <div className="error-box">{error}</div>}

          <button className="primary-btn" disabled={busy}>
            {busy ? "Memeriksa..." : "Login ke HSE V2"}
          </button>

          <div className="login-note">
            <Shield size={15} />
            Akses sistem tercatat untuk kebutuhan audit.
          </div>
        </form>
      </section>
    </main>
  );
}
