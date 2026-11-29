import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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

const SUPPLIER_TYPES = ['Manufacturer', 'Wholesaler', 'Distributor'];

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
  const supplierType = searchParams.get('supplierType') || '';
  const verifiedOnly = searchParams.get('verifiedOnly') === 'true';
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
    if (supplierType) params.set('supplierType', supplierType);
    if (verifiedOnly) params.set('verifiedOnly', 'true');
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
  }, [category, search, sort, maxMoq, supplierType, verifiedOnly, page]);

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
        <Link to="/">Home</Link> / <b className="dk">{category || 'All Wholesale Staples'}</b>
      </div>

      <div className="flex layout-sidebar" style={{ alignItems: 'flex-start', gap: 20 }}>
        {/* Filters Sidebar */}
        <aside className="panel sidebar-col" style={{ width: 255, flexShrink: 0 }}>
          <div className="between mb-2">
            <b className="dk" style={{ fontSize: 15 }}>
              Filters
            </b>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setSearchParams({})}
            >
              Clear all
            </button>
          </div>

          <div style={{ paddingBottom: 14, marginBottom: 14, borderBottom: '1px dashed var(--line)' }}>
            <div className="label">Category</div>
            {ALL_CATEGORIES.map((c) => (
              <label key={c} className="flex mt-1" style={{ cursor: 'pointer', fontSize: 13 }}>
                <input
                  type="radio"
                  name="cat"
                  checked={category === c}
                  onChange={() => updateParam('category', c)}
                />
                <span>{c}</span>
              </label>
            ))}
          </div>

          <div style={{ paddingBottom: 14, marginBottom: 14, borderBottom: '1px dashed var(--line)' }}>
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

          <div style={{ paddingBottom: 14, marginBottom: 14, borderBottom: '1px dashed var(--line)' }}>
            <div className="label">Supplier Type</div>
            <select
              className="input"
              value={supplierType}
              onChange={(e) => updateParam('supplierType', e.target.value)}
            >
              <option value="">All Suppliers</option>
              {SUPPLIER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <label className="flex" style={{ cursor: 'pointer', fontSize: 13 }}>
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => updateParam('verifiedOnly', e.target.checked ? 'true' : '')}
            />
            <b>Verified suppliers only</b>
          </label>
        </aside>

        {/* Results Grid */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="between mb-2">
            <div>
              <b className="dk" style={{ fontSize: 16 }}>
                {total} products
              </b>
              {search && <span className="mut"> matching &ldquo;{search}&rdquo;</span>}
            </div>
            <select
              className="input"
              style={{ width: 220 }}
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
            <div className="alert alert-err" role="alert">{error}</div>
          ) : loading ? (
            <div className="panel">Loading wholesale catalog...</div>
          ) : products.length === 0 ? (
            <div className="panel">No products match your filters. Try clearing filters.</div>
          ) : (
            <div className="grid-3">
              {products.map((p) => (
                <ProductCard key={p._id} product={p} />
              ))}
            </div>
          )}
          {!error && !loading && pages > 1 && (
            <div className="between mt-2" aria-label="Product pages">
              <button type="button" className="btn btn-sm" disabled={page <= 1} onClick={() => updateParam('page', String(page - 1))}>Previous</button>
              <span className="mut">Page {page} of {pages}</span>
              <button type="button" className="btn btn-sm" disabled={page >= pages} onClick={() => updateParam('page', String(page + 1))}>Next</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
