import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const BUYER_TYPES = ['Retailer / Kirana', 'Wholesaler', 'Distributor', 'HoReCa', 'Institution'];

export default function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'register' ? 'register' : 'login';

  const [mobileTab, setMobileTab] = useState(initialTab);
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [regForm, setRegForm] = useState({
    businessName: '',
    ownerName: '',
    email: '',
    phone: '',
    gstin: '',
    buyerType: 'Retailer / Kirana',
    password: '',
    acceptedTerms: false,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'register' || t === 'login') setMobileTab(t);
  }, [searchParams]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await login(loginForm.email, loginForm.password);
      navigate(user.role === 'admin' ? '/admin' : '/');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!regForm.acceptedTerms) {
      setError('You must accept the Terms & Conditions, Privacy Policy, and Refund Policy to register.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await register(regForm);
      navigate('/');
    } catch (err) {
      const details = err.response?.data?.details;
      setError(details ? details.map((d) => d.message).join(' | ') : err.response?.data?.error || 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container mt-3">
      <div className="between mb-2">
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--navy)' }}>
            BulkSetu B2B Buyer Account
          </h1>
          <p className="mut" style={{ fontSize: 12.5 }}>
            Sign in or register your business account to place bulk wholesale orders with GST invoicing.
          </p>
        </div>
        <div className="flex">
          <button
            type="button"
            className={`btn btn-sm ${mobileTab === 'login' ? 'btn-navy' : ''}`}
            onClick={() => setMobileTab('login')}
          >
            Login
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mobileTab === 'register' ? 'btn-navy' : ''}`}
            onClick={() => setMobileTab('register')}
          >
            Register
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-err" role="alert">
          {error}
        </div>
      )}

      <div className="grid-2" style={{ alignItems: 'stretch' }}>
        {/* Login Card */}
        <div
          className="panel"
          style={{
            borderColor: mobileTab === 'login' ? 'var(--navy)' : 'var(--line)',
            boxShadow: mobileTab === 'login' ? 'var(--shadow-md)' : 'var(--shadow-sm)',
          }}
        >
          <div className="between mb-2">
            <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--navy)' }}>Buyer / Admin Login</h2>
            <span className="chip chip-navy">Existing account</span>
          </div>
          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label className="label">Business Email</label>
              <input
                type="email"
                className="input"
                required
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
                placeholder="••••••••"
                value={loginForm.password}
                onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
              />
            </div>
            <button type="submit" className="btn btn-navy btn-block btn-lg" disabled={busy}>
              {busy ? 'Signing in...' : 'Login to BulkSetu'}
            </button>
          </form>
        </div>

        {/* Register Card */}
        <div
          className="panel"
          style={{
            borderColor: mobileTab === 'register' ? 'var(--org)' : 'var(--line)',
            boxShadow: mobileTab === 'register' ? 'var(--shadow-md)' : 'var(--shadow-sm)',
          }}
        >
          <div className="between mb-2">
            <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--navy)' }}>
              New to BulkSetu? Register as Buyer
            </h2>
            <span className="chip chip-org">Free · 2 min</span>
          </div>
          <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            <div className="grid-2" style={{ gap: 10 }}>
              <div>
                <label className="label">Business Name</label>
                <input
                  className="input"
                  required
                  placeholder="Your Enterprise / Mart"
                  value={regForm.businessName}
                  onChange={(e) => setRegForm({ ...regForm, businessName: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Owner / Contact Name</label>
                <input
                  className="input"
                  required
                  placeholder="Full Name"
                  value={regForm.ownerName}
                  onChange={(e) => setRegForm({ ...regForm, ownerName: e.target.value })}
                />
              </div>
            </div>

            <div className="grid-2" style={{ gap: 10 }}>
              <div>
                <label className="label">Business Email</label>
                <input
                  type="email"
                  className="input"
                  required
                  placeholder="buyer@company.in"
                  value={regForm.email}
                  onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Mobile (for SMS alerts)</label>
                <input
                  className="input"
                  required
                  placeholder="+91 98XXXXXXXX"
                  value={regForm.phone}
                  onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="label">GSTIN (optional — for B2B input tax credit)</label>
              <input
                className="input"
                maxLength={15}
                placeholder="09AABCU9603R1ZM"
                value={regForm.gstin}
                onChange={(e) => setRegForm({ ...regForm, gstin: e.target.value.toUpperCase() })}
              />
            </div>

            <div>
              <label className="label">I buy as</label>
              <div className="flex" style={{ flexWrap: 'wrap' }}>
                {BUYER_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`btn btn-sm ${regForm.buyerType === t ? 'btn-navy' : ''}`}
                    onClick={() => setRegForm({ ...regForm, buyerType: t })}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="label">Password (min 8 chars, 1 uppercase, 1 number)</label>
              <input
                type="password"
                className="input"
                required
                minLength={8}
                placeholder="Create strong password"
                value={regForm.password}
                onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
              />
            </div>

            <label className="consent-box">
              <input
                type="checkbox"
                required
                checked={regForm.acceptedTerms}
                onChange={(e) => setRegForm({ ...regForm, acceptedTerms: e.target.checked })}
              />
              <span>
                I agree to BulkSetu Private Limited&apos;s{' '}
                <Link to="/terms" target="_blank">Terms &amp; Conditions</Link>,{' '}
                <Link to="/privacy-policy" target="_blank">Privacy Policy (DPDP Act 2023)</Link>, and{' '}
                <Link to="/refund-policy" target="_blank">Refund &amp; Cancellation Policy</Link>, and consent to the processing of my business &amp; contact data.
              </span>
            </label>

            <button type="submit" className="btn btn-org btn-block btn-lg" disabled={busy}>
              {busy ? 'Creating Account...' : 'Create Buyer Account → Start Buying'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
