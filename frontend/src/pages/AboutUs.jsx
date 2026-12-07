import React from 'react';
import { Link } from 'react-router-dom';
import { Building2, FileText, Package, ShieldCheck, Truck } from 'lucide-react';
import { useStoreSettings } from '../context/StoreSettingsContext';

export default function AboutUs() {
  const { settings } = useStoreSettings();
  const adv = Number(settings.advancePercent || 30);
  const bal = 100 - adv;

  return (
    <div className="container mt-3" style={{ maxWidth: 960 }}>
      <div className="mut mb-2" style={{ fontSize: 12 }}>
        <Link to="/">Home</Link> &gt; <b style={{ color: 'var(--navy)' }}>About Us</b>
      </div>

      <article className="panel" style={{ padding: 28 }}>
        <span className="chip chip-navy">ABOUT BULKSETU PRIVATE LIMITED</span>
        <h1 style={{ fontSize: 28, fontWeight: 800, color: 'var(--navy)', marginTop: 10 }}>
          Direct 1P B2B Wholesale Supply Across India
        </h1>
        <p className="mt-2" style={{ fontSize: 14.5, lineHeight: 1.75, color: 'var(--txt)' }}>
          {settings.businessName || 'BulkSetu Private Limited'} is a direct first-party (1P) B2B wholesale platform
          supplying essential kitchen staples — including wheat atta, basmati and non-basmati rice, dals and pulses,
          edible oils, ghee, sugar, salt, and spices — directly to kirana stores, wholesalers, distributors, HoReCa
          kitchens, and institutions across India.
        </p>

        <div className="grid-3 mt-3" style={{ gap: 16 }}>
          <div className="panel-soft">
            <div className="feature-icon-box mb-2" aria-hidden="true">
              <Package size={18} />
            </div>
            <h2 style={{ fontSize: 15, fontWeight: 800, color: 'var(--navy)' }}>Transparent Bulk Slabs</h2>
            <p className="mut mt-1" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
              Every SKU carries clear MOQ rules and automatic quantity-slab pricing so buyers get mill-direct rates as
              order volumes scale.
            </p>
          </div>
          <div className="panel-soft">
            <div className="feature-icon-box mb-2" aria-hidden="true">
              <ShieldCheck size={18} />
            </div>
            <h2 style={{ fontSize: 15, fontWeight: 800, color: 'var(--navy)' }}>{adv}/{bal} Split Payment</h2>
            <p className="mut mt-1" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
              Reserve stock with {adv}% upfront via Razorpay and settle the remaining {bal}% only after admin stock
              confirmation and approval.
            </p>
          </div>
          <div className="panel-soft">
            <div className="feature-icon-box mb-2" aria-hidden="true">
              <FileText size={18} />
            </div>
            <h2 style={{ fontSize: 15, fontWeight: 800, color: 'var(--navy)' }}>Automated GST Billing</h2>
            <p className="mut mt-1" style={{ fontSize: 12.5, lineHeight: 1.6 }}>
              Every order computes HSN-wise CGST+SGST or IGST accurately and generates downloadable PDF tax invoices.
            </p>
          </div>
        </div>

        <div className="panel mt-3" style={{ background: '#F8FAFC' }}>
          <h2 style={{ fontSize: 17, fontWeight: 800, color: 'var(--navy)', marginBottom: 10 }}>
            Company &amp; Fulfillment Details
          </h2>
          <div className="grid-2" style={{ gap: 14, fontSize: 13 }}>
            <div className="flex" style={{ alignItems: 'flex-start', gap: 10 }}>
              <Building2 size={18} style={{ color: 'var(--navy)', flexShrink: 0, marginTop: 2 }} />
              <div>
                <b className="dk">Registered Legal Entity</b>
                <div className="mut">
                  {settings.businessName || 'BulkSetu Private Limited'} (Led by {settings.founderName || 'Vivek Bhardwaj'})
                </div>
              </div>
            </div>
            <div className="flex" style={{ alignItems: 'flex-start', gap: 10 }}>
              <Truck size={18} style={{ color: 'var(--navy)', flexShrink: 0, marginTop: 2 }} />
              <div>
                <b className="dk">Dispatch &amp; Registered Office</b>
                <div className="mut">{settings.address || 'Kasna, Greater Noida, Uttar Pradesh - 201310, India'}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex mt-3" style={{ flexWrap: 'wrap', gap: 12 }}>
          <Link to="/products" className="btn btn-navy">
            Browse Wholesale Catalog
          </Link>
          <Link to="/categories" className="btn btn-cats-highlight">
            View All Categories
          </Link>
          <Link to="/contact-us" className="btn">
            Contact Support
          </Link>
        </div>
      </article>
    </div>
  );
}
