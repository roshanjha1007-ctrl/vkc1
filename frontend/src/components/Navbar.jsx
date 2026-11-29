import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { count } = useCart();
  const [query, setQuery] = useState('');
  const [actionError, setActionError] = useState('');
  const navigate = useNavigate();

  const onSearch = (e) => {
    e.preventDefault();
    navigate(`/products?search=${encodeURIComponent(query.trim())}`);
  };

  return (
    <>
      <div className="u-strip">
        <div className="container u-strip-inner">
          <span>Free bulk freight on orders above ₹50,000 · Pay 30% upfront, 70% after Admin approval</span>
          <div className="flex" style={{ gap: 14 }}>
            <Link to="/products">Wholesale Catalog</Link>
            {user?.role === 'admin' && (
              <Link to="/admin" style={{ color: 'var(--navy)', fontWeight: 800 }}>
                Admin Dashboard
              </Link>
            )}
          </div>
        </div>
      </div>

      <header className="hdr">
        <div className="container hdr-inner">
          <Link to="/" className="brand-logo">
            <span className="logo-mark">B</span>
            <span>
              <span className="logo-word">
                <span className="nb">Bulk</span>
                <span className="no">Setu</span>
              </span>
              <span className="logo-sub">B2B MARKETPLACE</span>
            </span>
          </Link>

          <form className="srch-bar" onSubmit={onSearch}>
            <input
              className="input"
              placeholder='Search wholesale staples — "Basmati Rice", "Arhar Dal", "Mustard Oil"...'
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button type="submit" className="btn btn-navy">
              Search
            </button>
          </form>

          <div className="flex">
            {user ? (
              <>
                <span className="chip chip-navy">{user.businessName}</span>
                {user.role === 'admin' && (
                  <Link to="/admin" className="btn btn-org btn-sm">
                    Admin Panel
                  </Link>
                )}
                <button type="button" className="btn btn-sm" onClick={async () => {
                  setActionError('');
                  try { await logout(); } catch { setActionError('Logout failed. Please try again.'); }
                }}>
                  Logout
                </button>
              </>
            ) : (
              <Link to="/account" className="btn">
                Login / Register
              </Link>
            )}
            <Link to="/cart" className="btn btn-navy">
              Cart · {count}
            </Link>
          </div>
        </div>
      </header>
      {actionError && <div className="container alert alert-err" role="alert">{actionError}</div>}

      <nav className="navrow">
        <div className="container navrow-inner">
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/categories">Categories</NavLink>
          <NavLink to="/products">All Staples</NavLink>
          {user && <NavLink to="/orders">My Orders</NavLink>}
          {user?.role === 'admin' && <NavLink to="/admin">Admin Dashboard</NavLink>}
        </div>
      </nav>
    </>
  );
}
