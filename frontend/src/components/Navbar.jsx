import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ChevronDown, LayoutGrid, ShoppingCart, User, UserPlus } from 'lucide-react';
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
                <ShoppingCart size={22} strokeWidth={2} />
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
                    <User size={17} strokeWidth={1.9} />
                    <span>Login</span>
                  </Link>
                  <Link to="/account?tab=register" className="hdr-action-link">
                    <UserPlus size={17} strokeWidth={1.9} />
                    <span>Register</span>
                  </Link>
                </>
              )}
              <Link to="/cart" className="hdr-action-link desktop-only-cart">
                <span className="cart-badge-wrap">
                  <ShoppingCart size={21} strokeWidth={1.9} />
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
              <LayoutGrid size={14} strokeWidth={2.2} />
              <span>All Categories</span>
              <ChevronDown size={13} strokeWidth={2.2} />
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
