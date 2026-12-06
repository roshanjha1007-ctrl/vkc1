import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useStoreSettings } from '../context/StoreSettingsContext';
import { BulkSetuLogo } from './BrandMark';

const SEARCH_CATEGORIES = [
  'Rice & Grains',
  'Pulses & Dal',
  'Edible Oils & Ghee',
  'Spices & Masala',
  'Sugar & Salt',
  'Flour & Besan',
];

export default function Navbar() {
  const { user, logout } = useAuth();
  const { count } = useCart();
  const { settings } = useStoreSettings();
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [actionError, setActionError] = useState('');
  const navigate = useNavigate();

  const onSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('search', query.trim());
    if (categoryFilter && categoryFilter !== 'all') params.set('category', categoryFilter);
    navigate(`/products${params.toString() ? `?${params.toString()}` : ''}`);
  };

  return (
    <>
      {/* Top Utility Bar (#0B2A63) */}
      <div className="u-strip">
        <div className="container u-strip-inner">
          <span>
            {settings.storefrontCopy?.announcementText ||
              `Direct 1P Wholesale by ${settings.businessName} · Free freight on orders ≥ ₹${Number(settings.freeDeliveryThreshold || 50000).toLocaleString('en-IN')}`}
          </span>
          <div className="u-strip-links">
            <span>{settings.supportPhone}</span>
            <a href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a>
            {user?.role === 'admin' && (
              <Link to="/admin" style={{ color: '#FDBA74', fontWeight: 700 }}>
                Admin Control Panel
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Sticky Main Header + Nav */}
      <div className="hdr-sticky">
        <header className="hdr">
          <div className="container hdr-inner">
            <div className="hdr-brand-row">
              <Link to="/" className="brand-logo">
                <BulkSetuLogo />
                <span>
                  <span className="logo-word">
                    <span className="nb">Bulk</span>
                    <span className="no">Setu</span>
                  </span>
                  <span className="logo-sub">{settings.businessName || 'BulkSetu Private Limited'}</span>
                </span>
              </Link>

              <Link to="/cart" className="mobile-cart-btn" aria-label={`Cart (${count} items)`}>
                <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                <span className="cart-badge">{count}</span>
              </Link>
            </div>

            <form className="srch-bar" onSubmit={onSearch}>
              <input
                placeholder='Search wholesale staples — "Basmati Rice", "Arhar Dal", "Mustard Oil"...'
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search wholesale products"
              />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter search by category"
              >
                <option value="all">All Categories</option>
                {SEARCH_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <button type="submit">Search</button>
            </form>

            <div className="hdr-actions">
              {user ? (
                <>
                  <span className="chip chip-navy">{user.businessName}</span>
                  {user.role === 'admin' && (
                    <Link to="/admin" className="btn btn-org btn-sm">
                      Admin Panel
                    </Link>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={async () => {
                      setActionError('');
                      try {
                        await logout();
                      } catch {
                        setActionError('Logout failed. Please try again.');
                      }
                    }}
                  >
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link to="/account?tab=login" className="hdr-action-link">
                    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                      <path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                    <span>Login</span>
                  </Link>
                  <Link to="/account?tab=register" className="hdr-action-link">
                    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                      <path d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                    </svg>
                    <span>Register</span>
                  </Link>
                </>
              )}
              <Link to="/cart" className="hdr-action-link desktop-only-cart">
                <span className="cart-badge-wrap">
                  <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                    <path d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                  <span className="cart-badge">{count}</span>
                </span>
                <span>Cart</span>
              </Link>
            </div>
          </div>
        </header>

        {actionError && (
          <div className="container">
            <div className="alert alert-err" role="alert">
              {actionError}
            </div>
          </div>
        )}

        <nav className="navrow" aria-label="Primary navigation">
          <div className="container navrow-inner">
            <Link to="/categories" className="nav-all-cats">
              <span>≡</span>
              <span>All Categories</span>
              <span style={{ fontSize: 10 }}>▾</span>
            </Link>
            <div className="nav-links">
              <NavLink to="/" end>
                Home
              </NavLink>
              <NavLink to="/categories">Categories</NavLink>
              <NavLink to="/products">All Wholesale Products</NavLink>
              {user && <NavLink to="/orders">My Orders</NavLink>}
              {user?.role === 'admin' && <NavLink to="/admin">Admin Dashboard</NavLink>}
            </div>
          </div>
        </nav>
      </div>
    </>
  );
}
