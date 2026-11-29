import React from 'react';
import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer style={{ background: '#ECEEF2', borderTop: '1px solid var(--line)', marginTop: 48, padding: '28px 0 18px' }}>
      <div className="container">
        <div className="grid-4" style={{ paddingBottom: 18, borderBottom: '1px dashed var(--line-d)' }}>
          <div>
            <div className="logo-word">
              <span className="nb">Bulk</span>
              <span className="no">Setu</span>
            </div>
            <p className="mut mt-1" style={{ fontSize: 12 }}>
              Trusted connection. Better business.
              <br />
              Verified B2B wholesale staples with 40/60 split payments &amp; automated GST billing.
            </p>
          </div>
          <div>
            <b className="dk">For Buyers</b>
            <div className="mt-1" style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12.5 }}>
              <Link to="/categories">Browse Categories</Link>
              <Link to="/products">Wholesale Catalog</Link>
              <Link to="/orders">My Orders &amp; Invoices</Link>
              <Link to="/account">Buyer Account</Link>
            </div>
          </div>
          <div>
            <b className="dk">Payment &amp; GST</b>
            <div className="mt-1 mut" style={{ fontSize: 12.5, lineHeight: 1.7 }}>
              40% Advance via Razorpay
              <br />
              60% Unlocked on Admin Approval
              <br />
              Auto CGST / SGST / IGST Invoices
              <br />
              Downloadable PDF Tax Bills
            </div>
          </div>
          <div>
            <b className="dk">Support</b>
            <div className="mt-1 mut" style={{ fontSize: 12.5, lineHeight: 1.7 }}>
              support@bulksetu.in
              <br />
              Email &amp; SMS Order Alerts
              <br />
              Navi Mumbai, Maharashtra, India
            </div>
          </div>
        </div>
        <div className="between mt-2" style={{ fontSize: 12 }}>
          <span className="mut">© {new Date().getFullYear()} BulkSetu Technologies Pvt. Ltd. All rights reserved.</span>
          <div className="flex">
            <span className="chip">Razorpay</span>
            <span className="chip">UPI</span>
            <span className="chip">RuPay</span>
            <span className="chip">VISA</span>
            <span className="chip">NetBanking</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
