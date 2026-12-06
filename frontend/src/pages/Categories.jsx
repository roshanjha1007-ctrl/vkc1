import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronRight, Factory, FileText, Headphones, LayoutGrid, ShieldCheck, Tag } from 'lucide-react';
import api from '../api/client';
import CategoryImage from '../components/CategoryImage';
import { useStoreSettings } from '../context/StoreSettingsContext';

export default function Categories() {
  const { settings } = useStoreSettings();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/products/categories')
      .then((r) => setCategories(r.data.categories || []))
      .catch((e) => setError(e.response?.data?.error || 'Could not load categories. Please try again.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="container mt-3">
      <div className="mut mb-2" style={{ fontSize: 12 }}>
        <Link to="/">Home</Link> &gt; <b style={{ color: 'var(--navy)' }}>All Categories</b>
      </div>

      <div className="between mb-3">
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--navy)' }}>All Categories</h1>
          <p className="mut" style={{ fontSize: 12.5, marginTop: 2 }}>
            Direct wholesale staples supplied by {settings.businessName || 'BulkSetu Private Limited'}.
          </p>
        </div>
        <span className="chip chip-navy">{categories.length} wholesale departments</span>
      </div>

      {error ? (
        <div className="alert alert-err" role="alert">
          {error}
        </div>
      ) : loading ? (
        <div className="panel">Loading categories...</div>
      ) : categories.length === 0 ? (
        <div className="panel">No categories are available right now.</div>
      ) : (
        <div className="flex layout-sidebar" style={{ alignItems: 'flex-start', gap: 24 }}>
          {/* Left Sticky Sidebar */}
          <aside
            className="panel sidebar-col"
            style={{ width: 265, flexShrink: 0, padding: 0, overflow: 'hidden' }}
          >
            <div
              style={{
                background: 'var(--navy)',
                color: '#FFFFFF',
                padding: '13px 16px',
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              All Categories
            </div>
            <div>
              {categories.map((c, idx) => (
                <Link
                  key={c.name}
                  to={`/products?category=${encodeURIComponent(c.name)}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '11px 16px',
                    fontSize: 12.5,
                    fontWeight: idx === 0 ? 700 : 500,
                    color: idx === 0 ? 'var(--org-d)' : '#334155',
                    background: idx === 0 ? 'var(--org-soft)' : '#FFFFFF',
                    borderBottom: '1px solid var(--line)',
                  }}
                >
                  <span>{c.name}</span>
                  <ChevronRight size={14} className="mut" />
                </Link>
              ))}
              <Link
                to="/products"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  padding: '12px 16px',
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: 'var(--navy)',
                  background: 'var(--soft-blue)',
                  textAlign: 'center',
                }}
              >
                <LayoutGrid size={14} /> View All Products
              </Link>
            </div>
          </aside>

          {/* Right Category Grid */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="grid-3">
              {categories.map((c) => (
                <Link
                  key={c.name}
                  to={`/products?category=${encodeURIComponent(c.name)}`}
                  className="pcard"
                >
                  <div className="category-image-wrap">
                    <CategoryImage category={c.name} />
                    <span className="category-image-title">{c.name}</span>
                    <span className="cat-tag">From ₹{c.minPrice}</span>
                  </div>
                  <div className="pcard-body between" style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <span className="mut" style={{ fontSize: 12 }}>
                      {c.count} wholesale products
                    </span>
                    <span className="flex" style={{ color: 'var(--navy)', fontWeight: 700, fontSize: 12.5, gap: 4 }}>
                      View Products <ArrowRight size={14} style={{ color: 'var(--org)' }} />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Trust Strip */}
      <div className="panel mt-4">
        <div className="grid-5" style={{ gap: 14 }}>
          {[
            { Icon: Factory, title: 'Direct 1P Supply', sub: 'BulkSetu Private Limited' },
            { Icon: Tag, title: 'Best Bulk Prices', sub: 'Tiered slab discounts' },
            { Icon: ShieldCheck, title: 'Secure Payments', sub: 'Razorpay PCI-DSS gateway' },
            { Icon: FileText, title: 'GST Tax Invoices', sub: 'CGST/SGST & IGST PDF' },
            { Icon: Headphones, title: 'Dedicated Support', sub: settings.supportPhone },
          ].map(({ Icon, title, sub }) => (
            <div key={title} className="flex" style={{ gap: 10 }}>
              <span className="feature-icon-box" aria-hidden="true">
                <Icon size={18} strokeWidth={2.1} />
              </span>
              <div>
                <div style={{ fontWeight: 700, fontSize: 12.5, color: 'var(--navy)' }}>{title}</div>
                <div className="mut" style={{ fontSize: 11.5 }}>
                  {sub}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
