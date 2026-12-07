import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Mail, Phone, Send, ShieldCheck } from 'lucide-react';
import { useStoreSettings } from '../context/StoreSettingsContext';

export default function ContactUs() {
  const { settings } = useStoreSettings();
  const [form, setForm] = useState({ name: '', businessName: '', email: '', phone: '', subject: '', message: '' });

  const handleSubmit = (e) => {
    e.preventDefault();
    const supportEmail = settings.supportEmail || 'support@bulksetu.in';
    const subject = encodeURIComponent(`[BulkSetu Inquiry] ${form.subject || 'Wholesale Support'}`);
    const body = encodeURIComponent(
      `Name: ${form.name}\nBusiness: ${form.businessName}\nEmail: ${form.email}\nPhone: ${form.phone}\n\n${form.message}`
    );
    window.location.href = `mailto:${supportEmail}?subject=${subject}&body=${body}`;
  };

  return (
    <div className="container mt-3" style={{ maxWidth: 960 }}>
      <div className="mut mb-2" style={{ fontSize: 12 }}>
        <Link to="/">Home</Link> &gt; <b style={{ color: 'var(--navy)' }}>Contact Us</b>
      </div>

      <div className="mb-3">
        <span className="chip chip-navy">CONTACT &amp; BUYER SUPPORT</span>
        <h1 style={{ fontSize: 28, fontWeight: 800, color: 'var(--navy)', marginTop: 8 }}>
          Contact {settings.businessName || 'BulkSetu Private Limited'}
        </h1>
        <p className="mut" style={{ fontSize: 13.5, marginTop: 4 }}>
          Reach our wholesale desk for bulk quotes, order approvals, GST invoicing, dispatch updates, or grievance resolution.
        </p>
      </div>

      <div className="grid-2" style={{ alignItems: 'start', gap: 22 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="panel">
            <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--navy)', marginBottom: 12 }}>
              Direct Support Channels
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 13.5 }}>
              <div className="flex" style={{ alignItems: 'flex-start', gap: 10 }}>
                <Phone size={18} style={{ color: 'var(--org)', flexShrink: 0, marginTop: 2 }} />
                <div>
                  <b className="dk">Phone &amp; Order Desk</b>
                  <div className="mut">{settings.supportPhone || '+91 8527552956'}</div>
                  <div className="mut" style={{ fontSize: 11.5 }}>Mon – Sat, 9:30 AM – 6:30 PM IST</div>
                </div>
              </div>
              <div className="flex" style={{ alignItems: 'flex-start', gap: 10 }}>
                <Mail size={18} style={{ color: 'var(--navy)', flexShrink: 0, marginTop: 2 }} />
                <div>
                  <b className="dk">Order &amp; Buyer Support Email</b>
                  <div>
                    <a href={`mailto:${settings.supportEmail}`} style={{ color: 'var(--navy-royal)', fontWeight: 600 }}>
                      {settings.supportEmail || 'support@bulksetu.in'}
                    </a>
                  </div>
                </div>
              </div>
              <div className="flex" style={{ alignItems: 'flex-start', gap: 10 }}>
                <ShieldCheck size={18} style={{ color: 'var(--navy)', flexShrink: 0, marginTop: 2 }} />
                <div>
                  <b className="dk">Legal &amp; Grievance Officer</b>
                  <div className="mut">{settings.founderName || 'Vivek Bhardwaj'}</div>
                  <div>
                    <a href={`mailto:${settings.infoEmail || 'info@bulksetu.in'}`} style={{ color: 'var(--navy-royal)', fontWeight: 600 }}>
                      {settings.infoEmail || 'info@bulksetu.in'}
                    </a>
                  </div>
                </div>
              </div>
              <div className="flex" style={{ alignItems: 'flex-start', gap: 10 }}>
                <Building2 size={18} style={{ color: 'var(--navy)', flexShrink: 0, marginTop: 2 }} />
                <div>
                  <b className="dk">Registered &amp; Dispatch Office</b>
                  <div className="mut">{settings.address || 'Kasna, Greater Noida, Uttar Pradesh - 201310, India'}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="panel-soft" style={{ fontSize: 12.5, lineHeight: 1.65 }}>
            <b style={{ color: 'var(--navy)' }}>Need help with an active order?</b>
            <div className="mut mt-1">
              Visit <Link to="/orders" style={{ color: 'var(--navy)', fontWeight: 700, textDecoration: 'underline' }}>My Orders</Link> to
              track status, download GST invoices, pay unlocked balance, or submit cancellation/return requests.
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--navy)' }}>Send an Inquiry</h2>
          <div className="grid-2" style={{ gap: 10 }}>
            <div>
              <label className="label">Your Name</label>
              <input
                className="input"
                required
                placeholder="Full Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Business Name</label>
              <input
                className="input"
                required
                placeholder="Your Enterprise / Mart"
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              />
            </div>
          </div>
          <div className="grid-2" style={{ gap: 10 }}>
            <div>
              <label className="label">Email</label>
              <input
                type="email"
                className="input"
                required
                placeholder="buyer@company.in"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Phone</label>
              <input
                className="input"
                required
                placeholder="+91 98XXXXXXXX"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="label">Subject</label>
            <input
              className="input"
              required
              placeholder="Bulk order quote / Delivery / GST invoice"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
            />
          </div>
          <div>
            <label className="label">Message</label>
            <textarea
              className="input"
              rows={4}
              required
              placeholder="Share product quantities, delivery pincode, or order number..."
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
            />
          </div>
          <button type="submit" className="btn btn-navy btn-lg">
            <Send size={15} /> Compose Email to Support
          </button>
        </form>
      </div>
    </div>
  );
}
