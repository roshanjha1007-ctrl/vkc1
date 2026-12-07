import React from 'react';
import { Link } from 'react-router-dom';
import { useStoreSettings } from '../context/StoreSettingsContext';

export default function Footer() {
  const { settings } = useStoreSettings();
  const adv = Number(settings.advancePercent || 30);
  const bal = 100 - adv;

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <div className="logo-word" style={{ fontSize: 24 }}>
              <span className="nb-white">Bulk</span>
              <span className="no">Setu</span>
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#BFDBFE', marginTop: 4 }}>
              {settings.businessName || 'BulkSetu Private Limited'}
            </div>
            <p style={{ fontSize: 12.5, color: '#CBD5E1', marginTop: 10, lineHeight: 1.65 }}>
              {settings.storefrontCopy?.footerAbout ||
                'Direct B2B wholesale staples supply by BulkSetu Private Limited with tiered bulk slab pricing, MOQ enforcement, and automated Indian GST billing.'}
            </p>
          </div>

          <div>
            <div className="footer-title">Buy On BulkSetu</div>
            <div className="footer-links">
              <Link to="/">Home</Link>
              <Link to="/categories" className="footer-cats-highlight">View All Categories</Link>
              <Link to="/products">Wholesale Catalog</Link>
              <Link to="/cart">Bulk Cart</Link>
              <Link to="/orders">My Orders &amp; Invoices</Link>
              <Link to="/login">Buyer Login</Link>
              <Link to="/register">Register Buyer Account</Link>
            </div>
          </div>

          <div>
            <div className="footer-title">Company &amp; Legal</div>
            <div className="footer-links">
              <Link to="/about-us">About Us</Link>
              <Link to="/contact-us">Contact Us</Link>
              <Link to="/terms">Terms &amp; Conditions</Link>
              <Link to="/privacy-policy">Privacy Policy (DPDP 2023)</Link>
              <Link to="/refund-policy">Refund &amp; Cancellation Policy</Link>
              <span style={{ color: '#94A3B8', paddingTop: 4 }}>
                {adv}% Advance / {bal}% Balance via Razorpay
              </span>
              <span style={{ color: '#94A3B8' }}>
                Auto CGST+SGST / IGST Tax Invoices
              </span>
            </div>
          </div>

          <div>
            <div className="footer-title">Registered Office &amp; Support</div>
            <div style={{ fontSize: 12.5, color: '#CBD5E1', lineHeight: 1.75 }}>
              <b style={{ color: '#FFFFFF' }}>{settings.businessName || 'BulkSetu Private Limited'}</b>
              <br />
              {settings.address || 'Kasna, Greater Noida, Uttar Pradesh - 201310, India'}
              <br />
              Order Support:{' '}
              <a href={`mailto:${settings.supportEmail}`} style={{ color: '#FDBA74' }}>
                {settings.supportEmail}
              </a>
              <br />
              Phone: {settings.supportPhone}
              <br />
              General / Legal:{' '}
              <a href={`mailto:${settings.infoEmail || 'info@bulksetu.in'}`} style={{ color: '#FDBA74' }}>
                {settings.infoEmail || 'info@bulksetu.in'}
              </a>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <span>
            © {new Date().getFullYear()} {settings.businessName || 'BulkSetu Private Limited'}. All Rights Reserved.
          </span>
          <div className="flex" style={{ flexWrap: 'wrap' }}>
            <span className="pay-pill">RAZORPAY</span>
            <span className="pay-pill">UPI</span>
            <span className="pay-pill">RuPay</span>
            <span className="pay-pill">VISA</span>
            <span className="pay-pill">Mastercard</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
