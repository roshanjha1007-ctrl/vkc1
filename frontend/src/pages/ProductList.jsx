import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import api from '../api/client';
import ProductCard from '../components/ProductCard';

const ALL_CATEGORIES = [
  'Rice & Grains',
  'Pulses & Dal',
  'Edible Oils & Ghee',
  'Spices & Masala',
  'Sugar & Salt',
  'Flour & Besan',
];

export default function ProductList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const category = searchParams.get('category') || '';
  const search = searchParams.get('search') || '';
  const sort = searchParams.get('sort') || 'price_asc';
  const maxMoq = searchParams.get('maxMoq') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const pageSize = 24;
  const pages = Math.ceil(total / pageSize);

  useEffect(() => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    if (search) params.set('search', search);
    if (sort) params.set('sort', sort);
    if (maxMoq) params.set('maxMoq', maxMoq);
    params.set('page', String(page));
    params.set('limit', String(pageSize));

    api
      .get(`/products?${params.toString()}`)
      .then((r) => {
        setProducts(r.data.products || []);
        setTotal(r.data.pagination?.total || 0);
      })
      .catch((e) => {
        setProducts([]);
        setError(e.response?.data?.error || 'Could not load products. Please try again.');
      })
      .finally(() => setLoading(false));
  }, [category, search, sort, maxMoq, page]);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (key !== 'page') next.delete('page');
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
  };

  return (
    <div className="container mt-3">
      <div className="mut mb-2" style={{ fontSize: 12 }}>
        <Link to="/">Home</Link> &gt;{' '}
        <b style={{ color: 'var(--navy)' }}>{category || 'Wholesale Grocery & Staples Catalog'}</b>
      </div>

      <div className="between mb-3" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: 'var(--navy)' }}>
            {category || 'Wholesale Staples Catalog'}
          </h1>
          <p className="mut" style={{ fontSize: 12.5, marginTop: 2 }}>
            Direct 1P supply by BulkSetu Private Limited with tiered bulk slab pricing and GST invoices.
          </p>
        </div>
        <Link to="/categories" className="btn btn-cats-highlight btn-sm">
          View All Categories <ArrowRight size={14} />
        </Link>
      </div>

      <div className="flex layout-sidebar" style={{ alignItems: 'flex-start', gap: 22 }}>
        {/* Filter Sidebar */}
        <aside className="panel sidebar-col" style={{ width: 265, flexShrink: 0 }}>
          <div className="between mb-2" style={{ paddingBottom: 10, borderBottom: '1px solid var(--line)' }}>
            <b style={{ fontSize: 15, color: 'var(--navy)' }}>Filters</b>
            <button
              type="button"
              style={{
                background: 'transparent',
                border: 0,
                color: 'var(--org-d)',
                fontWeight: 700,
                fontSize: 12,
                cursor: 'pointer',
              }}
              onClick={() => setSearchParams({})}
            >
              Reset
            </button>
          </div>

          <div style={{ paddingBottom: 14, marginBottom: 14, borderBottom: '1px solid var(--line)' }}>
            <div className="label">Category</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
              <button
                type="button"
                className={`btn btn-sm ${!category ? 'btn-navy' : ''}`}
                style={{ justifyContent: 'flex-start' }}
                onClick={() => updateParam('category', '')}
              >
                All Wholesale Items
              </button>
              {ALL_CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`btn btn-sm ${category === c ? 'btn-navy' : ''}`}
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() => updateParam('category', c)}
                >
                  {c}
                </button>
              ))}
              <Link to="/categories" className="btn btn-cats-highlight btn-sm" style={{ marginTop: 4 }}>
                View All Categories <ArrowRight size={14} />
              </Link>
            </div>
          </div>

          <div>
            <div className="label">Max MOQ (kg / litre)</div>
            <select
              className="input"
              value={maxMoq}
              onChange={(e) => updateParam('maxMoq', e.target.value)}
            >
              <option value="">Any MOQ</option>
              <option value="100">Up to 100</option>
              <option value="200">Up to 200</option>
              <option value="500">Up to 500</option>
            </select>
          </div>
        </aside>

        {/* Results Grid */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="panel between mb-2" style={{ padding: '12px 16px' }}>
            <div style={{ fontSize: 13 }}>
              Showing <b style={{ color: 'var(--navy)' }}>{total}</b> wholesale items
              {search && <span className="mut"> matching &ldquo;{search}&rdquo;</span>}
            </div>
            <select
              className="input"
              style={{ width: 225 }}
              value={sort}
              onChange={(e) => updateParam('sort', e.target.value)}
            >
              <option value="price_asc">Sort: Price — Low to High</option>
              <option value="price_desc">Sort: Price — High to Low</option>
              <option value="rating_desc">Sort: Top Rated</option>
              <option value="newest">Sort: Newest</option>
            </select>
          </div>

          {error ? (
            <div className="alert alert-err" role="alert">
              {error}
            </div>
          ) : loading ? (
            <div className="panel">Loading wholesale catalog...</div>
          ) : products.length === 0 ? (
            <div className="panel">No products match your filters. Try resetting filters.</div>
          ) : (
            <div className="grid-3">
              {products.map((p) => (
                <ProductCard key={p._id} product={p} />
              ))}
            </div>
          )}

          {!error && !loading && pages > 1 && (
            <div className="between mt-2" aria-label="Product pages">
              <button
                type="button"
                className="btn btn-sm"
                disabled={page <= 1}
                onClick={() => updateParam('page', String(page - 1))}
              >
                Previous
              </button>
              <span className="mut">
                Page {page} of {pages}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                disabled={page >= pages}
                onClick={() => updateParam('page', String(page + 1))}
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
