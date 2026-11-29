import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import CategoryImage from '../components/CategoryImage';

export default function Categories() {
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
        <Link to="/">Home</Link> / <b className="dk">All Categories</b>
      </div>
      <div className="between mb-2">
        <h1 className="dk" style={{ fontSize: 22, fontWeight: 900 }}>
          Browse by Category
        </h1>
        <span className="mut">{categories.length} wholesale departments</span>
      </div>

      {error ? (
        <div className="alert alert-err" role="alert">{error}</div>
      ) : loading ? (
        <div className="panel">Loading categories...</div>
      ) : categories.length === 0 ? (
        <div className="panel">No categories are available right now.</div>
      ) : (
        <div className="grid-3">
          {categories.map((c) => (
            <Link key={c.name} to={`/products?category=${encodeURIComponent(c.name)}`} className="pcard">
              <div className="category-image-wrap">
                <CategoryImage category={c.name} />
                <span className="category-image-title">{c.name}</span>
                <span className="cat-tag">Starting from ₹{c.minPrice}</span>
              </div>
              <div className="pcard-body between">
                <span className="mut">{c.count} wholesale products</span>
                <span style={{ color: 'var(--navy)', fontWeight: 700, fontSize: 13 }}>View Products →</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
