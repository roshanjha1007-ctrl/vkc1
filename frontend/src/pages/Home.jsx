import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import ProductCard from '../components/ProductCard';

export default function Home() {
  const [categories, setCategories] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/products/categories').then((r) => setCategories(r.data.categories || [])).catch(() => setError('Some storefront content could not be loaded.'));
    api.get('/products?featured=true&limit=10').then((r) => setFeatured(r.data.products || [])).catch(() => setError('Some storefront content could not be loaded.'));
  }, []);

  return (
    <div>
      {error && <div className="container mt-2"><div className="alert alert-err" role="alert">{error} <Link to="/products">Browse the catalog</Link></div></div>}
      {/* Hero Banner */}
      <section style={{ background: '#fff', borderBottom: '1px solid var(--line)', padding: '32px 0' }}>
        <div className="container grid-2" style={{ alignItems: 'center' }}>
          <div>
            <span className="chip chip-org">B2B WHOLESALE MARKETPLACE</span>
            <h1 style={{ fontSize: 32, fontWeight: 900, color: 'var(--dark)', lineHeight: 1.2, marginTop: 10 }}>
              India&apos;s Trusted B2B Marketplace for Bulk Staples
            </h1>
            <p className="mt-1" style={{ fontSize: 15, color: 'var(--txt)' }}>
              Connect directly with verified mills, manufacturers &amp; wholesalers. Pay just{' '}
              <b>40% upfront via Razorpay</b> to place your order request, and settle the remaining{' '}
              <b>60% after Admin approval</b> — before or after delivery.
            </p>
            <div className="flex mt-2" style={{ flexWrap: 'wrap' }}>
              <Link to="/products" className="btn btn-navy">
                Start Buying — Staples
              </Link>
              <Link to="/categories" className="btn">
                Browse Categories
              </Link>
            </div>
            <div className="mut mt-2" style={{ fontSize: 12.5 }}>
              ✓ Automated GST (CGST/SGST &amp; IGST) Billing &nbsp;·&nbsp; ✓ Bulk Quantity Slab Pricing &nbsp;·&nbsp; ✓ Instant PDF Invoices
            </div>
          </div>

          <div
            className="panel"
            style={{
              background: 'linear-gradient(135deg, #1E4C9A 0%, #163A78 100%)',
              color: '#fff',
              padding: 26,
            }}
          >
            <div style={{ fontSize: 11, letterSpacing: 1.4, fontWeight: 800, color: '#FDB874' }}>
              HOW BULKSETU 40 / 60 WORKS
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14, fontSize: 13.5 }}>
              <div>
                <b>1. Pick Bulk Slabs:</b> Add wholesale staples meeting MOQ with automatic slab discounts.
              </div>
              <div>
                <b>2. Pay 40% Advance:</b> Confirm your order request securely via Razorpay (UPI / Card / NetBanking).
              </div>
              <div>
                <b>3. Admin Confirms &amp; Unlocks 60%:</b> Our team verifies your request and unlocks the 60% balance.
              </div>
              <div>
                <b>4. Pay 60% Anytime + Download GST PDF:</b> Pay before or after delivery &amp; download your GST Tax Invoice.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Shop by Category */}
      <section className="container mt-3">
        <div className="between mb-2">
          <h2 className="dk" style={{ fontSize: 18, fontWeight: 900 }}>
            Shop by Category
          </h2>
          <Link to="/categories" style={{ color: 'var(--navy)', fontWeight: 700, fontSize: 13 }}>
            View all →
          </Link>
        </div>
        <div className="grid-6">
          {categories.map((cat) => (
            <Link
              key={cat.name}
              to={`/products?category=${encodeURIComponent(cat.name)}`}
              className="panel"
              style={{ padding: 14, textAlign: 'left', transition: 'border-color .15s' }}
            >
              <div
                style={{
                  height: 46,
                  borderRadius: 6,
                  background: 'var(--navy-soft)',
                  color: 'var(--navy)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 900,
                  fontSize: 12,
                  marginBottom: 8,
                }}
              >
                {cat.name.split(' ')[0].toUpperCase()}
              </div>
              <b className="dk" style={{ fontSize: 13, display: 'block' }}>
                {cat.name}
              </b>
              <span className="mut" style={{ fontSize: 11.5 }}>
                {cat.count} wholesale items
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Staples */}
      <section className="container mt-3">
        <div className="between mb-2">
          <h2 className="dk" style={{ fontSize: 18, fontWeight: 900 }}>
            Featured — Kitchen Staples in Bulk
          </h2>
          <Link to="/products" style={{ color: 'var(--navy)', fontWeight: 700, fontSize: 13 }}>
            View all 20+ items →
          </Link>
        </div>
        <div className="grid-5">
          {featured.map((p) => (
            <ProductCard key={p._id} product={p} />
          ))}
        </div>
      </section>

      {/* Trust Stats */}
      <section className="container mt-3">
        <div className="grid-4">
          {[
            ['10,000+', 'Verified B2B Businesses'],
            ['40 / 60', 'Flexible Split Payment'],
            ['100% GST', 'Compliant Tax Invoices'],
            ['Direct Mills', 'Wholesale Slab Pricing'],
          ].map(([val, label]) => (
            <div key={label} className="panel" style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--navy)' }}>{val}</div>
              <div className="mut" style={{ fontSize: 12 }}>
                {label}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
