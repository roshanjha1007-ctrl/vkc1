import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const BUYER_TYPES = ['Retailer / Kirana', 'Wholesaler', 'Distributor', 'HoReCa', 'Institution'];

export default function ConfirmDetails() {
  const { user, updateProfile, confirmDetails } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = searchParams.get('next') || '/';

  const [form, setForm] = useState({
    businessName: user?.businessName || '',
    ownerName: user?.ownerName || '',
    phone: user?.phone || '',
    gstin: user?.gstin || '',
    buyerType: user?.buyerType || 'Retailer / Kirana',
  });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user) {
      setForm({
        businessName: user.businessName || '',
        ownerName: user.ownerName || '',
        phone: user.phone || '',
        gstin: user.gstin || '',
        buyerType: user.buyerType || 'Retailer / Kirana',
      });
    }
  }, [user]);

  const handleConfirm = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      let current = user;
      if (editing) {
        current = await updateProfile({
          businessName: form.businessName.trim(),
          ownerName: form.ownerName.trim(),
          phone: form.phone.trim(),
          gstin: form.gstin.trim().toUpperCase(),
          buyerType: form.buyerType,
        });
      }
      confirmDetails(current);
      navigate(nextPath, { replace: true });
    } catch (err) {
      const details = err.response?.data?.details;
      setError(
        details ? details.map((d) => `${d.field}: ${d.message}`).join(' | ') : err.response?.data?.error || 'Could not save details.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container mt-3" style={{ maxWidth: 640 }}>
      <div className="mb-2">
        <span className="chip chip-navy">STEP 2 · ACCOUNT VERIFICATION</span>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--navy)', marginTop: 8 }}>
          Confirm Your Business Details
        </h1>
        <p className="mut" style={{ fontSize: 12.5 }}>
          Please verify your registered business, GSTIN, and contact details before browsing or placing wholesale orders.
        </p>
      </div>

      {error && (
        <div className="alert alert-err" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleConfirm} className="panel" style={{ borderColor: 'var(--navy)', boxShadow: 'var(--shadow-md)' }}>
        <div className="between mb-2" style={{ paddingBottom: 12, borderBottom: '1px solid var(--line)' }}>
          <div className="flex" style={{ gap: 8 }}>
            <ShieldCheck size={18} style={{ color: 'var(--navy)' }} />
            <b style={{ color: 'var(--navy)', fontSize: 15 }}>Registered Buyer Profile</b>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setError('');
              setEditing((prev) => !prev);
            }}
          >
            {editing ? 'Cancel Edit' : 'Edit Details'}
          </button>
        </div>

        {!editing ? (
          <div className="grid-2" style={{ gap: 14, fontSize: 13.5 }}>
            <div>
              <div className="mut" style={{ fontSize: 11.5 }}>Business Name</div>
              <b className="dk">{user?.businessName}</b>
            </div>
            <div>
              <div className="mut" style={{ fontSize: 11.5 }}>Owner / Contact Name</div>
              <b className="dk">{user?.ownerName}</b>
            </div>
            <div>
              <div className="mut" style={{ fontSize: 11.5 }}>Registered Email</div>
              <b className="dk">{user?.email}</b>
            </div>
            <div>
              <div className="mut" style={{ fontSize: 11.5 }}>Mobile Number</div>
              <b className="dk">{user?.phone}</b>
            </div>
            <div>
              <div className="mut" style={{ fontSize: 11.5 }}>Buyer Type</div>
              <span className="chip chip-navy">{user?.buyerType || 'Retailer / Kirana'}</span>
            </div>
            <div>
              <div className="mut" style={{ fontSize: 11.5 }}>GSTIN</div>
              <b className="dk">{user?.gstin || 'Not provided (Optional)'}</b>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="grid-2" style={{ gap: 10 }}>
              <div>
                <label className="label">Business Name</label>
                <input
                  className="input"
                  required
                  value={form.businessName}
                  onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Owner / Contact Name</label>
                <input
                  className="input"
                  required
                  value={form.ownerName}
                  onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Mobile Number</label>
                <input
                  className="input"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div>
                <label className="label">GSTIN (optional)</label>
                <input
                  className="input"
                  maxLength={15}
                  placeholder="09AABCU9603R1ZM"
                  value={form.gstin}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                />
              </div>
            </div>
            <div>
              <label className="label">Buyer Type</label>
              <div className="flex" style={{ flexWrap: 'wrap' }}>
                {BUYER_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`btn btn-sm ${form.buyerType === t ? 'btn-navy' : ''}`}
                    onClick={() => setForm({ ...form, buyerType: t })}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="panel-soft mt-3" style={{ fontSize: 12, color: 'var(--navy)' }}>
          These details are pre-filled on your GST Tax Invoices and delivery requests. You can also review and confirm your delivery address before placing any order.
        </div>

        <button type="submit" className="btn btn-org btn-block btn-lg mt-3" disabled={busy}>
          <CheckCircle2 size={17} />
          {busy ? 'Saving & Confirming...' : editing ? 'Save Changes & Continue' : 'Confirm Details & Continue'}
        </button>
      </form>
    </div>
  );
}
