import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import ProductCard from '../components/ProductCard';
import CategoryImage from '../components/CategoryImage';
import { ForkliftHeroSvg } from '../components/BrandMark';
import { useStoreSettings } from '../context/StoreSettingsContext';

export default function Home() {
  const { settings } = useStoreSettings();
  const [categories, setCategories] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [error, setError] = useState('');

  const adv = Number(settings.advancePercent || 30);
  const bal = 100 - adv;
  const copy = settings.storefrontCopy || {};

  useEffect(() => {
    api
      .get('/products/categories')
      .then((r) => setCategories(r.data.categories || []))
      .catch(() => setError('Some storefront content could not be loaded.'));
    api
      .get('/products?featured=true&limit=10')
      .then((r) => setFeatured(r.data.products || []))
      .catch(() => setError('Some storefront content could not be loaded.'));
  }, []);

  const heroTitle = copy.heroTitle || "India's Most Trusted B2B Wholesale Platform";
  const heroTitleParts = heroTitle.split(/\b(B2B)\b/);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 36 }}>
      {error && (
        <div className="container mt-2">
          <div className="alert alert-err" role="alert">
            {error} <Link to="/products">Browse the catalog</Link>
          </div>
        </div>
      )}

      {/* Hero Banner */}
      <section className="hero-gradient">
        <div className="container hero-inner">
          <div>
            <span
              className="chip"
              style={{
                background: 'rgba(249, 115, 22, 0.18)',
                borderColor: 'rgba(249, 115, 22, 0.5)',
                color: '#FED7AA',
                letterSpacing: '0.06em',
              }}
            >
              {copy.heroBadge || 'DIRECT B2B WHOLESALE'}
            </span>
            <h1 className="hero-title mt-2">
              {heroTitleParts.map((part, idx) =>
                part === 'B2B' ? (
                  <span key={idx} className="accent">
                    B2B
                  </span>
                ) : (
                  <React.Fragment key={idx}>{part}</React.Fragment>
                )
              )}
            </h1>
            <p className="hero-subtitle">
              {copy.heroSubtitle ||
                `Order wholesale staples directly from ${settings.businessName || 'BulkSetu Private Limited'}. Pay just ${adv}% upfront via Razorpay and settle the remaining ${bal}% after Admin approval — before or after delivery.`}
            </p>
            <div className="flex mt-3" style={{ flexWrap: 'wrap', gap: 12 }}>
              <Link to="/products" className="btn btn-org btn-lg">
                Shop Wholesale Catalog
              </Link>
              <Link to="/categories" className="btn btn-outline-white btn-lg">
                Browse Categories
              </Link>
            </div>
            <div className="mt-2" style={{ fontSize: 12.5, color: '#BFDBFE' }}>
              ✓ Automated CGST/SGST &amp; IGST Billing &nbsp;·&nbsp; ✓ Tiered Bulk Slab Pricing &nbsp;·&nbsp; ✓ Downloadable PDF Invoices
            </div>
          </div>

          <div>
            <ForkliftHeroSvg />
          </div>
        </div>
      </section>

      {/* Shop by Categories */}
      <section className="container">
        <div className="panel">
          <div className="between mb-2">
            <h2 style={{ fontSize: 19, fontWeight: 800, color: 'var(--navy)' }}>Shop By Categories</h2>
            <Link to="/categories" style={{ color: 'var(--navy)', fontWeight: 700, fontSize: 12.5 }}>
              View All Categories →
            </Link>
          </div>
          <div className="grid-6">
            {categories.map((cat) => (
              <Link
                key={cat.name}
                to={`/products?category=${encodeURIComponent(cat.name)}`}
                className="panel card-hover"
                style={{ padding: 10, borderRadius: 12 }}
              >
                <CategoryImage category={cat.name} className="category-image-home" />
                <b className="dk" style={{ fontSize: 13, display: 'block' }}>
                  {cat.name}
                </b>
                <span className="mut" style={{ fontSize: 11.5 }}>
                  {cat.count} wholesale items
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Staples */}
      <section className="container">
        <div className="between mb-2">
          <h2 style={{ fontSize: 21, fontWeight: 800, color: 'var(--navy)' }}>
            Featured — Direct Wholesale Staples
          </h2>
          <Link to="/products" style={{ color: 'var(--navy)', fontWeight: 700, fontSize: 12.5 }}>
            View All Products →
          </Link>
        </div>
        <div className="grid-5">
          {featured.map((p) => (
            <ProductCard key={p._id} product={p} />
          ))}
        </div>
      </section>

      {/* Why Choose BulkSetu */}
      <section className="container">
        <div className="panel-soft">
          <h2 style={{ fontSize: 19, fontWeight: 800, color: 'var(--navy)', textAlign: 'center', marginBottom: 18 }}>
            Why Choose {settings.businessName || 'BulkSetu Private Limited'}?
          </h2>
          <div className="grid-5">
            {[
              ['🏭', 'Direct 1P Supply', 'Fulfilled & invoiced directly by BulkSetu Private Limited'],
              ['🏷️', 'Tiered Bulk Slabs', 'Automatic quantity-slab pricing with MOQ assurance'],
              ['📊', 'Live Inventory', 'Real-time stock availability & checkout reservation'],
              ['🔒', 'Split Razorpay Pay', `Pay ${adv}% advance upfront, ${bal}% after Admin approval`],
              ['🧾', 'GST Tax Invoices', 'Automated CGST/SGST or IGST calculation & PDF bills'],
            ].map(([ico, title, desc]) => (
              <div
                key={title}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  background: '#FFFFFF',
                  padding: 14,
                  borderRadius: 10,
                  border: '1px solid #DBEAFE',
                }}
              >
                <span style={{ fontSize: 22 }}>{ico}</span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 12.5, color: 'var(--navy)' }}>{title}</div>
                  <p className="mut" style={{ fontSize: 11.5, marginTop: 3, lineHeight: 1.4 }}>
                    {desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How BulkSetu Works */}
      <section className="container">
        <h2 style={{ fontSize: 21, fontWeight: 800, color: 'var(--navy)', textAlign: 'center', marginBottom: 18 }}>
          How BulkSetu Works?
        </h2>
        <div className="grid-5">
          {[
            ['1. Register', 'Create your verified B2B buyer account', '👤'],
            ['2. Pick Bulk Slabs', 'Add items meeting MOQ for slab rates', '📦'],
            [`3. Pay ${adv}% Advance`, 'Submit order request via Razorpay', '💳'],
            [`4. Admin Unlocks ${bal}%`, 'Admin confirms stock & unlocks balance', '✅'],
            ['5. GST PDF Invoice', 'Settle balance & download Tax Invoice', '📄'],
          ].map(([title, desc, ico]) => (
            <div key={title} className="panel" style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: 16 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  background: 'var(--soft-blue)',
                  color: 'var(--navy)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 18,
                  flexShrink: 0,
                }}
              >
                {ico}
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 12.5, color: 'var(--navy)' }}>{title}</div>
                <p className="mut" style={{ fontSize: 11.5, marginTop: 2 }}>
                  {desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Navy Stats Banner */}
      <section className="container">
        <div className="stats-banner">
          {[
            ['Direct 1P', 'BulkSetu Private Limited'],
            ['20+ SKUs', 'Wholesale Kitchen Staples'],
            [`${adv} / ${bal}`, 'Flexible Split Payment'],
            ['100% GST', 'CGST/SGST & IGST PDF Bills'],
          ].map(([val, lbl]) => (
            <div key={lbl} className="stats-banner-item">
              <div className="stats-val">{val}</div>
              <div className="stats-lbl">{lbl}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
