import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get('next') || location.state?.from || '/';

  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const loggedInUser = await login(loginForm.email, loginForm.password);
      if (loggedInUser.role === 'admin') {
        navigate('/admin', { replace: true });
        return;
      }
      navigate(`/confirm-details${nextPath && nextPath !== '/' ? `?next=${encodeURIComponent(nextPath)}` : ''}`, {
        replace: true,
      });
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container mt-3" style={{ maxWidth: 520 }}>
      <div className="mb-2">
        <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--navy)' }}>
          Sign In to BulkSetu
        </h1>
        <p className="mut" style={{ fontSize: 12.5 }}>
          Log in to your B2B buyer account to review bulk pricing, confirm details, and place orders.
        </p>
      </div>

      {error && (
        <div className="alert alert-err" role="alert">
          {error}
        </div>
      )}

      <div className="panel" style={{ borderColor: 'var(--navy)', boxShadow: 'var(--shadow-md)' }}>
        <div className="between mb-2">
          <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--navy)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <LogIn size={18} /> Buyer Login
          </h2>
          <span className="chip chip-navy">Existing account</span>
        </div>

        <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label className="label">Business Email</label>
            <input
              type="email"
              className="input"
              required
              autoComplete="email"
              placeholder="orders@yourbusiness.in"
              value={loginForm.email}
              onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Password</label>
            <input
              type="password"
              className="input"
              required
              autoComplete="current-password"
              placeholder="••••••••"
              value={loginForm.password}
              onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
            />
          </div>
          <button type="submit" className="btn btn-navy btn-block btn-lg" disabled={busy}>
            {busy ? 'Signing in...' : 'Login to BulkSetu'}
          </button>
        </form>

        <div
          className="between mt-3"
          style={{ paddingTop: 14, borderTop: '1px solid var(--line)', fontSize: 13, flexWrap: 'wrap', gap: 8 }}
        >
          <span className="mut flex" style={{ gap: 5 }}>
            <Lock size={13} /> Secured B2B session
          </span>
          <span>
            New to BulkSetu?{' '}
            <Link
              to={`/register${nextPath && nextPath !== '/' ? `?next=${encodeURIComponent(nextPath)}` : ''}`}
              style={{ color: 'var(--org-d)', fontWeight: 700, textDecoration: 'underline' }}
            >
              Create Buyer Account →
            </Link>
          </span>
        </div>
      </div>
    </div>
  );
}
