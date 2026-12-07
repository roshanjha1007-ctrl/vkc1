import React from 'react';
import { Routes, Route, Link, Navigate, useSearchParams } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';

import Home from './pages/Home';
import Categories from './pages/Categories';
import ProductList from './pages/ProductList';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import OrderConfirmation from './pages/OrderConfirmation';
import MyOrders from './pages/MyOrders';
import InvoicePage from './pages/InvoicePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ConfirmDetails from './pages/ConfirmDetails';
import AboutUs from './pages/AboutUs';
import ContactUs from './pages/ContactUs';
import LegalPage from './pages/LegalPage';
import AdminDashboard from './pages/admin/AdminDashboard';

function AccountRedirect() {
  const [searchParams] = useSearchParams();
  return <Navigate to={searchParams.get('tab') === 'register' ? '/register' : '/login'} replace />;
}

function NotFound() {
  return (
    <div className="container mt-3">
      <div className="panel" style={{ textAlign: 'center', padding: 48 }}>
        <h1 className="dk" style={{ fontSize: 24, fontWeight: 800 }}>
          Page Not Found
        </h1>
        <p className="mut mt-1">The page you requested does not exist on BulkSetu.</p>
        <Link to="/" className="btn btn-navy mt-2">
          Back to Home
        </Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <div className="app-shell">
      <Navbar />
      <main className="app-main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/products" element={<ProductList />} />
          <Route path="/p/:slug" element={<ProductDetail />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/account" element={<AccountRedirect />} />
          <Route
            path="/confirm-details"
            element={
              <ProtectedRoute>
                <ConfirmDetails />
              </ProtectedRoute>
            }
          />
          <Route path="/about-us" element={<AboutUs />} />
          <Route path="/contact-us" element={<ContactUs />} />
          <Route path="/terms" element={<LegalPage slug="terms" />} />
          <Route path="/privacy-policy" element={<LegalPage slug="privacy-policy" />} />
          <Route path="/refund-policy" element={<LegalPage slug="refund-policy" />} />
          <Route
            path="/checkout"
            element={
              <ProtectedRoute>
                <Checkout />
              </ProtectedRoute>
            }
          />
          <Route
            path="/order/:id/confirmed"
            element={
              <ProtectedRoute>
                <OrderConfirmation />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <ProtectedRoute>
                <MyOrders />
              </ProtectedRoute>
            }
          />
          <Route
            path="/invoice/:id"
            element={
              <ProtectedRoute>
                <InvoicePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute adminOnly>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}
