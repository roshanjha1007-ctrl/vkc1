import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const BUYER_TYPES = ['Retailer / Kirana', 'Wholesaler', 'Distributor', 'HoReCa', 'Institution'];

export default function RegisterPage() {
  const { register, confirmDetails } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get('next') || '/';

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

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!regForm.acceptedTerms) {
      setError('You must accept the Terms & Conditions, Privacy Policy, and Refund Policy to register.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const user = await register(regForm);
      confirmDetails(user);
      navigate(nextPath, { replace: true });
    } catch (err) {
      const details = err.response?.data?.details;
      setError(details ? details.map((d) => d.message).join(' | ') : err.response?.data?.error || 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container mt-3" style={{ maxWidth: 680 }}>
      <div className="mb-2">
        <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--navy)' }}>
          Register Your B2B Buyer Account
        </h1>
        <p className="mut" style={{ fontSize: 12.5 }}>
          Create your business account on BulkSetu to access tiered wholesale slab pricing and GST tax invoices.
        </p>
      </div>

      {error && (
        <div className="alert alert-err" role="alert">
          {error}
        </div>
      )}

      <div className="panel" style={{ borderColor: 'var(--org)', boxShadow: 'var(--shadow-md)' }}>
        <div className="between mb-2">
          <h2 style={{ fontSize: 18, fontWeight: 800, color: 'var(--navy)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <UserPlus size={18} /> New Business Registration
          </h2>
          <span className="chip chip-org">Free B2B Onboarding</span>
        </div>

        <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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
                autoComplete="email"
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
              autoComplete="new-password"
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

        <div
          className="between mt-3"
          style={{ paddingTop: 14, borderTop: '1px solid var(--line)', fontSize: 13, flexWrap: 'wrap', gap: 8 }}
        >
          <span className="mut">Already registered with BulkSetu?</span>
          <Link
            to={`/login${nextPath && nextPath !== '/' ? `?next=${encodeURIComponent(nextPath)}` : ''}`}
            style={{ color: 'var(--navy)', fontWeight: 700, textDecoration: 'underline' }}
          >
            Login to Existing Account →
          </Link>
        </div>
      </div>
    </div>
  );
}
