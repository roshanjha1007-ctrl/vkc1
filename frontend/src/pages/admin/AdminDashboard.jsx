import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImagePlus, Upload, X } from 'lucide-react';
import api from '../../api/client';
import { useStoreSettings } from '../../context/StoreSettingsContext';
import MarkdownRenderer from '../../components/MarkdownRenderer';
import CategoryImage from '../../components/CategoryImage';
import { getProductImageCandidates } from '../../data/categoryImages';

const CATEGORIES = [
  'Rice & Grains',
  'Pulses & Dal',
  'Edible Oils & Ghee',
  'Spices & Masala',
  'Sugar & Salt',
  'Flour & Besan',
];

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab',
  'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand',
  'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh',
  'Lakshadweep', 'Puducherry',
];

const EMPTY_PRODUCT = {
  sku: '',
  name: '',
  category: 'Rice & Grains',
  description: '',
  unit: 'kg',
  packSize: '50 kg bag',
  moq: 100,
  basePrice: 100,
  priceSlabs: [
    { minQty: 100, maxQty: 499, price: 100 },
    { minQty: 500, maxQty: null, price: 95 },
  ],
  hsnCode: '1006',
  gstRate: 5,
  stockQty: 5000,
  images: [],
  isFeatured: false,
  isActive: true,
};

const getRefundableAmount = (order) => {
  const collected =
    (order.advancePayment.status === 'PAID' ? order.advancePayment.amount : 0) +
    (order.balancePayment.status === 'PAID' ? order.balancePayment.amount : 0);
  const refunds = order.refunds || [];
  const refunded = refunds
    .filter((refund) => String(refund.status).toLowerCase() !== 'failed')
    .reduce((sum, refund) => sum + Number(refund.amount || 0), 0);
  return Math.max(0, collected - refunded - (refunds.length ? 0 : Number(order.refund?.amount || 0)));
};

export default function AdminDashboard() {
  const { refreshSettings } = useStoreSettings();
  const [tab, setTab] = useState('orders');
  const [kpis, setKpis] = useState(null);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [users, setUsers] = useState([]);
  const [settings, setSettings] = useState(null);
  const [legalPages, setLegalPages] = useState([]);
  const [activeLegalSlug, setActiveLegalSlug] = useState('terms');
  const [legalPreview, setLegalPreview] = useState(false);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busyBuyers, setBusyBuyers] = useState(() => new Set());
  const [savingLegal, setSavingLegal] = useState(false);

  const [editingProduct, setEditingProduct] = useState(null);
  const [isNewProduct, setIsNewProduct] = useState(false);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  const loadAll = async () => {
    try {
      const [d, o, p, u, s, l] = await Promise.all([
        api.get('/admin/dashboard'),
        api.get('/admin/orders'),
        api.get('/admin/products'),
        api.get('/admin/users'),
        api.get('/admin/settings'),
        api.get('/admin/legal'),
      ]);
      setKpis(d.data.kpis);
      setOrders(o.data.orders || []);
      setProducts(p.data.products || []);
      setUsers(u.data.users || []);
      const fetchedSettings = s.data.settings || {};
      setSettings({
        ...fetchedSettings,
        gstin: fetchedSettings.gstin || '',
        founderName: fetchedSettings.founderName || 'Vivek Bhardwaj',
        infoEmail: fetchedSettings.infoEmail || 'info@bulksetu.in',
        storefrontCopy: {
          announcementText: '',
          heroBadge: '',
          heroTitle: '',
          heroSubtitle: '',
          footerAbout: '',
          ...(fetchedSettings.storefrontCopy || {}),
        },
      });
      setLegalPages(l.data.pages || []);
    } catch (e) {
      setErr(e.response?.data?.error || 'Failed to load admin data.');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const flash = (text) => {
    setErr('');
    setMsg(text);
    setTimeout(() => setMsg(''), 4500);
  };

  const approveAndUnlock = async (orderId) => {
    try {
      await api.post(`/admin/orders/${orderId}/approve-unlock`, {});
      flash('Order approved & balance payment unlocked! Buyer notified via Email & SMS.');
      loadAll();
    } catch (e) {
      setErr(e.response?.data?.error || 'Action failed.');
    }
  };

  const updateOrderStatus = async (orderId, status) => {
    try {
      await api.patch(`/admin/orders/${orderId}/status`, { status });
      flash(`Order updated to ${status}.`);
      loadAll();
    } catch (e) {
      setErr(e.response?.data?.error || 'Status update failed.');
    }
  };

  const decideCancel = async (orderId, decision) => {
    try {
      await api.post(`/admin/orders/${orderId}/cancel-decision`, {
        decision,
        adminNote: `Cancellation ${decision.toLowerCase()} by Admin.`,
      });
      flash(`Cancel request ${decision.toLowerCase()}.`);
      loadAll();
    } catch (e) {
      setErr(e.response?.data?.error || 'Cancel decision failed.');
    }
  };

  const decideReturn = async (orderId, decision) => {
    try {
      await api.post(`/admin/orders/${orderId}/return-decision`, {
        decision,
        adminNote: `Return ${decision.toLowerCase()} by Admin.`,
      });
      flash(`Return request ${decision.toLowerCase()}.`);
      loadAll();
    } catch (e) {
      setErr(e.response?.data?.error || 'Return decision failed.');
    }
  };

  const processRefund = async (order) => {
    const refundable = getRefundableAmount(order);
    if (refundable < 1) {
      setErr('This order has no remaining refundable payment.');
      return;
    }
    if (!window.confirm(`Process Razorpay refund of ₹${refundable.toLocaleString('en-IN')} for ${order.orderNumber}?`)) {
      return;
    }
    try {
      await api.post(`/admin/orders/${order._id}/refund`, {
        amount: refundable,
        note: 'Full refund processed via Admin Dashboard',
      });
      flash(`Refund of ₹${refundable.toLocaleString('en-IN')} submitted. Buyer will be notified.`);
      loadAll();
    } catch (e) {
      setErr(e.response?.data?.error || 'Refund failed.');
    }
  };

  const openEditProduct = (prod) => {
    setIsNewProduct(false);
    setNewImageUrl('');
    const existingImages = Array.isArray(prod.images)
      ? prod.images
          .map((img) => (typeof img === 'string' ? img : img?.url || img?.src || ''))
          .map((u) => u.trim())
          .filter(Boolean)
      : [];
    const initialImages = existingImages.length ? existingImages : getProductImageCandidates(prod);
    setEditingProduct({
      ...prod,
      images: initialImages.map((url) => ({ url })),
      priceSlabs: prod.priceSlabs.map((s) => ({ ...s })),
    });
  };

  const openNewProduct = () => {
    setIsNewProduct(true);
    setNewImageUrl('');
    setEditingProduct({
      ...EMPTY_PRODUCT,
      images: [],
      priceSlabs: EMPTY_PRODUCT.priceSlabs.map((s) => ({ ...s })),
    });
  };

  const addImageUrlToEditing = () => {
    const trimmed = newImageUrl.trim();
    if (!trimmed) return;
    setEditingProduct((prev) => ({
      ...prev,
      images: [...(prev.images || []), { url: trimmed }],
    }));
    setNewImageUrl('');
  };

  const handleImageFileUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setErr('Image file must be 2 MB or smaller.');
      return;
    }
    setErr('');
    setUploadingImage(true);
    try {
      const dataBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });
      const { data } = await api.post('/admin/media', { dataBase64 });
      setEditingProduct((prev) => ({
        ...prev,
        images: [...(prev.images || []), { url: data.url }],
      }));
    } catch (uploadErr) {
      setErr(uploadErr.response?.data?.error || 'Could not upload image.');
    } finally {
      setUploadingImage(false);
    }
  };

  const saveProduct = async (e) => {
    e.preventDefault();
    setErr('');
    const pendingUrl = newImageUrl.trim();
    const normalizedImages = [
      ...(editingProduct.images || []),
      ...(pendingUrl ? [{ url: pendingUrl }] : []),
    ]
      .map((img) => ({ url: String(typeof img === 'string' ? img : img?.url || '').trim() }))
      .filter((img) => img.url);
    const payload = {
      sku: editingProduct.sku,
      name: editingProduct.name,
      category: editingProduct.category,
      description: editingProduct.description,
      unit: editingProduct.unit,
      packSize: editingProduct.packSize,
      hsnCode: editingProduct.hsnCode,
      isFeatured: Boolean(editingProduct.isFeatured),
      isActive: Boolean(editingProduct.isActive),
      moq: Number(editingProduct.moq),
      basePrice: Number(editingProduct.basePrice),
      gstRate: Number(editingProduct.gstRate),
      stockQty: Number(editingProduct.stockQty),
      images: normalizedImages,
      priceSlabs: editingProduct.priceSlabs.map((s) => ({
        minQty: Number(s.minQty),
        maxQty: s.maxQty === '' || s.maxQty === null ? null : Number(s.maxQty),
        price: Number(s.price),
      })),
    };
    try {
      if (isNewProduct) {
        await api.post('/admin/products', payload);
        flash('New wholesale product added to catalog.');
      } else {
        await api.put(`/admin/products/${editingProduct._id}`, payload);
        flash(`Updated ${payload.name} (prices, slabs, GST & stock saved).`);
      }
      setEditingProduct(null);
      loadAll();
    } catch (e2) {
      const details = e2.response?.data?.details;
      setErr(details ? details.map((d) => `${d.field}: ${d.message}`).join(' | ') : e2.response?.data?.error || 'Save failed.');
    }
  };

  const deleteProduct = async (prod) => {
    if (!window.confirm(`Archive "${prod.name}" from the storefront? Historical orders and reviews will remain available.`))
      return;
    try {
      await api.delete(`/admin/products/${prod._id}`);
      flash(`Archived ${prod.name} from the storefront.`);
      loadAll();
    } catch (e) {
      setErr(e.response?.data?.error || 'Delete failed.');
    }
  };

  const saveSettings = async (e, successMessage = 'Store & GST settings updated.') => {
    e.preventDefault();
    setErr('');
    try {
      await api.put('/admin/settings', {
        businessName: settings.businessName,
        founderName: settings.founderName,
        gstin: (settings.gstin || '').trim().toUpperCase(),
        address: settings.address,
        state: settings.state,
        supportEmail: settings.supportEmail,
        infoEmail: settings.infoEmail,
        supportPhone: settings.supportPhone,
        invoicePrefix: settings.invoicePrefix,
        advancePercent: Number(settings.advancePercent),
        freeDeliveryThreshold: Number(settings.freeDeliveryThreshold),
        standardDeliveryFee: Number(settings.standardDeliveryFee),
        expressDeliveryFee: Number(settings.expressDeliveryFee),
        storefrontCopy: settings.storefrontCopy,
      });
      await refreshSettings();
      flash(successMessage);
      loadAll();
    } catch (e2) {
      const details = e2.response?.data?.details;
      setErr(
        details ? details.map((d) => `${d.field}: ${d.message}`).join(' | ') : e2.response?.data?.error || 'Could not update settings.'
      );
    }
  };

  const activeLegalPage = legalPages.find((p) => p.slug === activeLegalSlug) || legalPages[0];

  const updateActiveLegalField = (field, value) => {
    setLegalPages((prev) =>
      prev.map((p) => (p.slug === activeLegalSlug ? { ...p, [field]: value } : p))
    );
  };

  const saveLegalPage = async (e) => {
    e.preventDefault();
    if (!activeLegalPage) return;
    setErr('');
    setSavingLegal(true);
    try {
      await api.put(`/admin/legal/${activeLegalPage.slug}`, {
        title: activeLegalPage.title,
        content: activeLegalPage.content,
        lastUpdated: activeLegalPage.lastUpdated || new Date().toISOString().slice(0, 10),
      });
      flash(`Saved "${activeLegalPage.title}" to PostgreSQL.`);
      loadAll();
    } catch (e2) {
      const details = e2.response?.data?.details;
      setErr(
        details ? details.map((d) => `${d.field}: ${d.message}`).join(' | ') : e2.response?.data?.error || 'Could not save legal document.'
      );
    } finally {
      setSavingLegal(false);
    }
  };

  const toggleBuyer = async (userId, isActive) => {
    if (busyBuyers.has(userId)) return;
    setBusyBuyers((current) => new Set(current).add(userId));
    setErr('');
    try {
      await api.patch(`/admin/users/${userId}/activation`, { isActive: !isActive });
      flash('Buyer account status updated.');
      await loadAll();
    } catch (e) {
      setErr(e.response?.data?.error || 'Could not update buyer account status. Please try again.');
    } finally {
      setBusyBuyers((current) => {
        const next = new Set(current);
        next.delete(userId);
        return next;
      });
    }
  };

  return (
    <div className="container mt-3">
      <div className="between mb-2">
        <div>
          <span className="chip chip-org">ADMIN CONTROL PANEL · BULKSETU PRIVATE LIMITED</span>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: 'var(--navy)', marginTop: 6 }}>
            BulkSetu Admin Dashboard
          </h1>
        </div>
        <button type="button" className="btn btn-navy btn-sm" onClick={loadAll}>
          Refresh Data
        </button>
      </div>

      {msg && <div className="alert alert-ok">{msg}</div>}
      {err && <div className="alert alert-err">{err}</div>}

      {/* KPI Cards */}
      {kpis && (
        <div className="grid-4 mb-3">
          <div className="panel" style={{ borderTop: '3px solid var(--navy)' }}>
            <div className="mut" style={{ fontSize: 11, fontWeight: 700 }}>PAID ORDER GMV</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--navy)', marginTop: 4 }}>
              ₹{kpis.totalGmv.toLocaleString('en-IN')}
            </div>
            <div className="mut" style={{ fontSize: 11.5, marginTop: 2 }}>
              {kpis.paidGmvOrders} paid orders · {kpis.totalOrders} total orders
            </div>
          </div>
          <div className="panel" style={{ borderTop: '3px solid var(--ok)' }}>
            <div className="mut" style={{ fontSize: 11, fontWeight: 700 }}>COLLECTED (RAZORPAY)</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--ok)', marginTop: 4 }}>
              ₹{kpis.totalCollected.toLocaleString('en-IN')}
            </div>
            <div className="mut" style={{ fontSize: 11.5, marginTop: 2 }}>
              Pending balance: ₹{kpis.pendingBalanceReceivable.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="panel" style={{ borderTop: '3px solid var(--org)' }}>
            <div className="mut" style={{ fontSize: 11, fontWeight: 700 }}>PENDING ADMIN APPROVALS</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--org-d)', marginTop: 4 }}>
              {kpis.pendingApprovals}
            </div>
            <div className="mut" style={{ fontSize: 11.5, marginTop: 2 }}>
              Cancel/Return open: {kpis.openRequests}
            </div>
          </div>
          <div className="panel" style={{ borderTop: '3px solid var(--navy-royal)' }}>
            <div className="mut" style={{ fontSize: 11, fontWeight: 700 }}>CATALOG &amp; BUYERS</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--dark)', marginTop: 4 }}>
              {kpis.productCount} SKUs
            </div>
            <div className="mut" style={{ fontSize: 11.5, marginTop: 2 }}>
              {kpis.activeBuyers} active B2B buyers
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex mb-2" style={{ flexWrap: 'wrap' }}>
        {[
          ['orders', `Orders & Balance Unlock (${orders.length})`],
          ['products', `Products & Price Slabs (${products.length})`],
          ['settings', 'Store & GST Settings'],
          ['content', 'Legal & Store Content Editor'],
          ['users', `Buyers (${users.length})`],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={`btn btn-sm ${tab === k ? 'btn-navy' : ''}`}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ORDERS TAB */}
      {tab === 'orders' && (
        <div className="panel" style={{ padding: 0, overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Order &amp; Buyer</th>
                <th>Total (incl. GST)</th>
                <th>Advance</th>
                <th>Balance</th>
                <th>Status</th>
                <th>Admin Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="mut">
                    No orders placed yet.
                  </td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr key={o._id}>
                    <td>
                      <b style={{ color: 'var(--navy)' }}>{o.orderNumber}</b>
                      <div className="mut" style={{ fontSize: 11.5 }}>
                        {o.buyer?.businessName} ({o.buyer?.email})
                        <br />
                        {o.items.length} items · {o.gstType === 'INTRA_STATE' ? 'CGST+SGST' : 'IGST'}
                      </div>
                    </td>
                    <td>
                      <b className="dk">₹{o.grandTotal.toLocaleString('en-IN')}</b>
                      <div className="mut" style={{ fontSize: 11 }}>
                        GST ₹{o.totalGst.toLocaleString('en-IN')}
                      </div>
                    </td>
                    <td>
                      <span className="chip chip-ok">
                        ₹{o.advancePayment.amount.toLocaleString('en-IN')} · {o.advancePayment.status}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`chip ${
                          o.balancePayment.status === 'PAID'
                            ? 'chip-ok'
                            : o.balancePayment.unlocked
                            ? 'chip-org'
                            : ''
                        }`}
                      >
                        ₹{o.balancePayment.amount.toLocaleString('en-IN')} ·{' '}
                        {o.balancePayment.status === 'PAID'
                          ? 'PAID'
                          : o.balancePayment.unlocked
                          ? 'UNLOCKED'
                          : 'LOCKED'}
                      </span>
                    </td>
                    <td>
                      <span className="chip chip-navy">{o.status.replace(/_/g, ' ')}</span>
                      {o.cancelRequest?.status === 'PENDING' && (
                        <div className="mut" style={{ fontSize: 11, marginTop: 4 }}>
                          Cancel reason: {o.cancelRequest.reason}
                        </div>
                      )}
                      {o.returnRequest?.status === 'PENDING' && (
                        <div className="mut" style={{ fontSize: 11, marginTop: 4 }}>
                          Return reason: {o.returnRequest.reason}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="flex" style={{ flexWrap: 'wrap', gap: 6 }}>
                        {o.status === 'PENDING_ADMIN_APPROVAL' && (
                          <button
                            type="button"
                            className="btn btn-org btn-sm"
                            onClick={() => approveAndUnlock(o._id)}
                          >
                            Approve &amp; Unlock Balance
                          </button>
                        )}
                        {o.status === 'CONFIRMED' && (
                          <button
                            type="button"
                            className="btn btn-navy btn-sm"
                            onClick={() => updateOrderStatus(o._id, 'DELIVERED')}
                          >
                            Mark Delivered
                          </button>
                        )}
                        {o.status === 'DELIVERED' && (
                          <button
                            type="button"
                            className="btn btn-navy btn-sm"
                            onClick={() => updateOrderStatus(o._id, 'COMPLETED')}
                          >
                            Mark Completed
                          </button>
                        )}
                        {o.status === 'CANCEL_REQUESTED' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => decideCancel(o._id, 'APPROVED')}
                            >
                              Approve Cancel
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => decideCancel(o._id, 'REJECTED')}
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {o.status === 'RETURN_REQUESTED' && (
                          <>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => decideReturn(o._id, 'APPROVED')}
                            >
                              Approve Return
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => decideReturn(o._id, 'REJECTED')}
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {['CANCELLED', 'RETURNED', 'INVENTORY_REVIEW'].includes(o.status) &&
                          getRefundableAmount(o) >= 1 &&
                          !['PROCESSED', 'PROCESSING', 'PENDING', 'UNKNOWN', 'SUBMITTING'].includes(o.refund?.status) && (
                            <button type="button" className="btn btn-org btn-sm" onClick={() => processRefund(o)}>
                              Process Refund
                            </button>
                          )}
                        <Link to={`/invoice/${o._id}`} className="btn btn-sm">
                          Invoice
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* PRODUCTS & PRICE SLABS TAB */}
      {tab === 'products' && (
        <div>
          <div className="between mb-2">
            <span className="mut">
              Edit any product name, wholesale rate, bulk slabs, MOQ, HSN, GST %, or stock (Direct 1P BulkSetu Catalog).
            </span>
            <button type="button" className="btn btn-org btn-sm" onClick={openNewProduct}>
              + Add New Product
            </button>
          </div>
          <div className="panel" style={{ padding: 0, overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>SKU / Product</th>
                  <th>Category</th>
                  <th>Base Rate &amp; Slabs</th>
                  <th>MOQ / Stock</th>
                  <th>HSN / GST</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p._id}>
                    <td>
                      <div className="flex" style={{ gap: 10 }}>
                        <CategoryImage product={p} className="category-image-order" />
                        <div>
                          <b style={{ color: 'var(--navy)' }}>{p.name}</b>{' '}
                          {!p.isActive && <span className="chip chip-err">Hidden</span>}
                          <div className="mut" style={{ fontSize: 11 }}>
                            {p.sku} · {p.packSize}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>{p.category}</td>
                    <td>
                      <b>₹{p.basePrice}/{p.unit}</b>
                      <div className="mut" style={{ fontSize: 11 }}>
                        {p.priceSlabs.map((s, i) => (
                          <span key={i} style={{ marginRight: 8 }}>
                            {s.minQty}+: ₹{s.price}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      MOQ {p.moq} {p.unit}
                      <div className="mut" style={{ fontSize: 11 }}>
                        Stock: {p.stockQty.toLocaleString('en-IN')}
                      </div>
                    </td>
                    <td>
                      HSN {p.hsnCode}
                      <div className="mut" style={{ fontSize: 11 }}>
                        GST {p.gstRate}%
                      </div>
                    </td>
                    <td>
                      <div className="flex">
                        <button type="button" className="btn btn-navy btn-sm" onClick={() => openEditProduct(p)}>
                          Edit
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => deleteProduct(p)}>
                          Archive
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STORE & GST SETTINGS TAB */}
      {tab === 'settings' && settings && (
        <form onSubmit={(e) => saveSettings(e, 'Store & GST settings updated.')} className="panel" style={{ maxWidth: 820 }}>
          <div className="between mb-2">
            <h3 style={{ fontSize: 17, fontWeight: 800, color: 'var(--navy)' }}>
              BulkSetu Company Profile, GSTIN &amp; Payment Split
            </h3>
            {!settings.gstin && (
              <span className="chip chip-org">GSTIN: Pending / Editable in Admin</span>
            )}
          </div>

          <div className="grid-2" style={{ gap: 12 }}>
            <div>
              <label className="label">Legal Business Name</label>
              <input
                className="input"
                required
                value={settings.businessName}
                onChange={(e) => setSettings({ ...settings, businessName: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Founder / Grievance Officer Name</label>
              <input
                className="input"
                required
                value={settings.founderName}
                onChange={(e) => setSettings({ ...settings, founderName: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Company GSTIN (leave blank if pending)</label>
              <input
                className="input"
                maxLength={15}
                placeholder="GSTIN: Pending / Editable in Admin"
                value={settings.gstin}
                onChange={(e) => setSettings({ ...settings, gstin: e.target.value.toUpperCase() })}
              />
            </div>
            <div>
              <label className="label">Dispatch State (drives CGST/SGST vs IGST)</label>
              <select
                className="input"
                value={settings.state}
                onChange={(e) => setSettings({ ...settings, state: e.target.value })}
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Customer &amp; Order Support Email</label>
              <input
                type="email"
                className="input"
                required
                value={settings.supportEmail}
                onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
              />
            </div>
            <div>
              <label className="label">General / Legal / Grievance Email</label>
              <input
                type="email"
                className="input"
                required
                value={settings.infoEmail}
                onChange={(e) => setSettings({ ...settings, infoEmail: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Support Phone</label>
              <input
                className="input"
                required
                value={settings.supportPhone}
                onChange={(e) => setSettings({ ...settings, supportPhone: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Invoice Prefix</label>
              <input
                className="input"
                required
                value={settings.invoicePrefix}
                onChange={(e) => setSettings({ ...settings, invoicePrefix: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Upfront Advance % (5–100)</label>
              <input
                type="number"
                className="input"
                min={5}
                max={100}
                value={settings.advancePercent}
                onChange={(e) => setSettings({ ...settings, advancePercent: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Free Delivery Threshold (₹)</label>
              <input
                type="number"
                className="input"
                value={settings.freeDeliveryThreshold}
                onChange={(e) => setSettings({ ...settings, freeDeliveryThreshold: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Standard Delivery Fee (₹)</label>
              <input
                type="number"
                className="input"
                value={settings.standardDeliveryFee}
                onChange={(e) => setSettings({ ...settings, standardDeliveryFee: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Express Delivery Fee (₹)</label>
              <input
                type="number"
                className="input"
                value={settings.expressDeliveryFee}
                onChange={(e) => setSettings({ ...settings, expressDeliveryFee: e.target.value })}
              />
            </div>
          </div>

          <div className="mt-2">
            <label className="label">Registered &amp; Dispatch Address</label>
            <input
              className="input"
              required
              value={settings.address}
              onChange={(e) => setSettings({ ...settings, address: e.target.value })}
            />
          </div>

          <button type="submit" className="btn btn-navy mt-2">
            Save Store &amp; GST Settings
          </button>
        </form>
      )}

      {/* LEGAL & STORE CONTENT EDITOR TAB */}
      {tab === 'content' && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          {/* Legal Documents Editor (PostgreSQL) */}
          <div className="panel">
            <div className="between mb-2">
              <div>
                <h3 style={{ fontSize: 17, fontWeight: 800, color: 'var(--navy)' }}>
                  Legal Pages Editor (PostgreSQL)
                </h3>
                <p className="mut" style={{ fontSize: 12 }}>
                  Edit Terms, DPDP Act 2023 Privacy Policy, and Refund Policy live. Markdown supported safely.
                </p>
              </div>
            </div>

            <div className="flex mb-2" style={{ flexWrap: 'wrap' }}>
              {legalPages.map((lp) => (
                <button
                  key={lp.slug}
                  type="button"
                  className={`btn btn-sm ${activeLegalSlug === lp.slug ? 'btn-navy' : ''}`}
                  onClick={() => setActiveLegalSlug(lp.slug)}
                >
                  {lp.title}
                </button>
              ))}
            </div>

            {activeLegalPage && (
              <form onSubmit={saveLegalPage} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="grid-2" style={{ gap: 10 }}>
                  <div>
                    <label className="label">Document Title</label>
                    <input
                      className="input"
                      required
                      value={activeLegalPage.title}
                      onChange={(e) => updateActiveLegalField('title', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label">Last Updated Date</label>
                    <input
                      className="input"
                      required
                      value={activeLegalPage.lastUpdated}
                      onChange={(e) => updateActiveLegalField('lastUpdated', e.target.value)}
                    />
                  </div>
                </div>

                <div className="between">
                  <label className="label" style={{ marginBottom: 0 }}>
                    Document Content (Markdown)
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setLegalPreview((p) => !p)}
                  >
                    {legalPreview ? 'Edit Markdown' : 'Preview Rendered'}
                  </button>
                </div>

                {legalPreview ? (
                  <div
                    style={{
                      border: '1px solid var(--line)',
                      borderRadius: 10,
                      padding: 16,
                      maxHeight: 420,
                      overflowY: 'auto',
                      background: '#F8FAFC',
                    }}
                  >
                    <MarkdownRenderer content={activeLegalPage.content} />
                  </div>
                ) : (
                  <textarea
                    className="input"
                    rows={15}
                    required
                    style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12.5, lineHeight: 1.55 }}
                    value={activeLegalPage.content}
                    onChange={(e) => updateActiveLegalField('content', e.target.value)}
                  />
                )}

                <div className="between">
                  <Link
                    to={`/${activeLegalPage.slug}`}
                    target="_blank"
                    style={{ color: 'var(--navy-royal)', fontWeight: 700, fontSize: 12.5, textDecoration: 'underline' }}
                  >
                    Open /{activeLegalPage.slug} in new tab ↗
                  </Link>
                  <button type="submit" className="btn btn-org" disabled={savingLegal}>
                    {savingLegal ? 'Saving...' : `Save ${activeLegalPage.title}`}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Live Storefront Copy Editor */}
          {settings && (
            <form
              onSubmit={(e) => saveSettings(e, 'Storefront copy published live!')}
              className="panel"
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <div>
                <h3 style={{ fontSize: 17, fontWeight: 800, color: 'var(--navy)' }}>
                  Storefront Copy &amp; Banner Editor
                </h3>
                <p className="mut" style={{ fontSize: 12 }}>
                  Update homepage hero text, announcement bar, and footer copy live without redeploying.
                </p>
              </div>

              <div>
                <label className="label">Top Announcement Bar Text</label>
                <input
                  className="input"
                  value={settings.storefrontCopy?.announcementText || ''}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      storefrontCopy: { ...settings.storefrontCopy, announcementText: e.target.value },
                    })
                  }
                />
              </div>

              <div>
                <label className="label">Hero Badge</label>
                <input
                  className="input"
                  value={settings.storefrontCopy?.heroBadge || ''}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      storefrontCopy: { ...settings.storefrontCopy, heroBadge: e.target.value },
                    })
                  }
                />
              </div>

              <div>
                <label className="label">Hero Headline</label>
                <input
                  className="input"
                  value={settings.storefrontCopy?.heroTitle || ''}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      storefrontCopy: { ...settings.storefrontCopy, heroTitle: e.target.value },
                    })
                  }
                />
              </div>

              <div>
                <label className="label">Hero Subtitle</label>
                <textarea
                  className="input"
                  rows={3}
                  value={settings.storefrontCopy?.heroSubtitle || ''}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      storefrontCopy: { ...settings.storefrontCopy, heroSubtitle: e.target.value },
                    })
                  }
                />
              </div>

              <div>
                <label className="label">Footer About Text</label>
                <textarea
                  className="input"
                  rows={3}
                  value={settings.storefrontCopy?.footerAbout || ''}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      storefrontCopy: { ...settings.storefrontCopy, footerAbout: e.target.value },
                    })
                  }
                />
              </div>

              <button type="submit" className="btn btn-navy">
                Publish Storefront Copy
              </button>
            </form>
          )}
        </div>
      )}

      {/* BUYERS TAB */}
      {tab === 'users' && (
        <div className="panel" style={{ padding: 0, overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Business</th>
                <th>Owner &amp; Contact</th>
                <th>Buyer Type</th>
                <th>GSTIN</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id}>
                  <td>
                    <b style={{ color: 'var(--navy)' }}>{u.businessName}</b>
                  </td>
                  <td>
                    {u.ownerName}
                    <div className="mut" style={{ fontSize: 11.5 }}>
                      {u.email} · {u.phone}
                    </div>
                  </td>
                  <td>{u.buyerType}</td>
                  <td>{u.gstin || '—'}</td>
                  <td>
                    <span className={`chip ${u.isActive ? 'chip-ok' : 'chip-err'}`}>
                      {u.isActive ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={busyBuyers.has(u._id)}
                      onClick={() => toggleBuyer(u._id, u.isActive)}
                    >
                      {busyBuyers.has(u._id) ? 'Saving…' : u.isActive ? 'Suspend' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* PRODUCT & SLAB EDITOR MODAL (Strictly 1P BulkSetu) */}
      {editingProduct && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 680, maxHeight: '90vh', overflowY: 'auto', padding: 22 }}>
            <div className="between mb-2">
              <h3 style={{ color: 'var(--navy)', fontWeight: 800 }}>
                {isNewProduct ? 'Add Wholesale Product' : `Edit ${editingProduct.name}`}
              </h3>
              <button type="button" className="btn btn-sm" aria-label="Close product modal" onClick={() => setEditingProduct(null)}>
                <X size={14} />
              </button>
            </div>
            <form onSubmit={saveProduct} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="grid-2" style={{ gap: 10 }}>
                <div>
                  <label className="label">Product Name</label>
                  <input
                    className="input"
                    required
                    value={editingProduct.name}
                    onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">SKU</label>
                  <input
                    className="input"
                    required
                    value={editingProduct.sku}
                    onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value.toUpperCase() })}
                  />
                </div>
                <div>
                  <label className="label">Category</label>
                  <select
                    className="input"
                    value={editingProduct.category}
                    onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Unit</label>
                  <select
                    className="input"
                    value={editingProduct.unit}
                    onChange={(e) => setEditingProduct({ ...editingProduct, unit: e.target.value })}
                  >
                    <option value="kg">kg</option>
                    <option value="litre">litre</option>
                  </select>
                </div>
                <div>
                  <label className="label">Pack Size</label>
                  <input
                    className="input"
                    required
                    value={editingProduct.packSize}
                    onChange={(e) => setEditingProduct({ ...editingProduct, packSize: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Base Price (₹/{editingProduct.unit})</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input"
                    required
                    value={editingProduct.basePrice}
                    onChange={(e) => setEditingProduct({ ...editingProduct, basePrice: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">MOQ ({editingProduct.unit})</label>
                  <input
                    type="number"
                    className="input"
                    required
                    value={editingProduct.moq}
                    onChange={(e) => setEditingProduct({ ...editingProduct, moq: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Stock Qty ({editingProduct.unit})</label>
                  <input
                    type="number"
                    className="input"
                    required
                    value={editingProduct.stockQty}
                    onChange={(e) => setEditingProduct({ ...editingProduct, stockQty: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">HSN Code</label>
                  <input
                    className="input"
                    required
                    value={editingProduct.hsnCode}
                    onChange={(e) => setEditingProduct({ ...editingProduct, hsnCode: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">GST Rate (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    className="input"
                    required
                    value={editingProduct.gstRate}
                    onChange={(e) => setEditingProduct({ ...editingProduct, gstRate: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="label">Description</label>
                <textarea
                  className="input"
                  rows={2}
                  value={editingProduct.description}
                  onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                />
              </div>

              <div style={{ border: '1px dashed var(--line-d)', padding: 12, borderRadius: 10 }}>
                <div className="between mb-2" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <b style={{ fontSize: 13, color: 'var(--navy)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <ImagePlus size={15} /> Product Images (Admin Only)
                  </b>
                  <label className="btn btn-sm btn-navy" style={{ cursor: uploadingImage ? 'wait' : 'pointer' }}>
                    <Upload size={13} />
                    {uploadingImage ? 'Uploading...' : 'Upload Image File'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      style={{ display: 'none' }}
                      disabled={uploadingImage}
                      onChange={handleImageFileUpload}
                    />
                  </label>
                </div>

                <div className="flex mb-2" style={{ gap: 8 }}>
                  <input
                    type="text"
                    className="input"
                    placeholder="Paste image URL (https://... or /images/products/...)"
                    value={newImageUrl}
                    onChange={(e) => setNewImageUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addImageUrlToEditing();
                      }
                    }}
                  />
                  <button type="button" className="btn btn-sm" onClick={addImageUrlToEditing}>
                    + Add URL
                  </button>
                </div>

                {(!editingProduct.images || editingProduct.images.length === 0) ? (
                  <p className="mut" style={{ fontSize: 12 }}>
                    No images added yet. Upload a JPEG/PNG/WebP image or add an image URL above.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {editingProduct.images.map((img, idx) => (
                      <div key={idx} className="flex" style={{ gap: 8, alignItems: 'center' }}>
                        <img
                          src={img.url}
                          alt={`Preview ${idx + 1}`}
                          style={{
                            width: 44,
                            height: 44,
                            objectFit: 'cover',
                            borderRadius: 6,
                            border: '1px solid var(--line)',
                            background: '#F1F5F9',
                            flexShrink: 0,
                          }}
                        />
                        <input
                          type="text"
                          className="input"
                          value={img.url}
                          onChange={(e) => {
                            const next = [...editingProduct.images];
                            next[idx] = { ...next[idx], url: e.target.value };
                            setEditingProduct({ ...editingProduct, images: next });
                          }}
                        />
                        {idx === 0 ? (
                          <span className="chip chip-navy">Primary</span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              const next = [...editingProduct.images];
                              const [chosen] = next.splice(idx, 1);
                              next.unshift(chosen);
                              setEditingProduct({ ...editingProduct, images: next });
                            }}
                          >
                            Set Primary
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm"
                          aria-label={`Remove image ${idx + 1}`}
                          onClick={() => {
                            const next = editingProduct.images.filter((_, i) => i !== idx);
                            setEditingProduct({ ...editingProduct, images: next });
                          }}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ border: '1px dashed var(--line-d)', padding: 12, borderRadius: 10 }}>
                <div className="between mb-2">
                  <b style={{ fontSize: 13, color: 'var(--navy)' }}>Bulk Quantity Price Slabs</b>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setEditingProduct({
                        ...editingProduct,
                        priceSlabs: [
                          ...editingProduct.priceSlabs,
                          { minQty: 1000, maxQty: null, price: editingProduct.basePrice },
                        ],
                      })
                    }
                  >
                    + Add Slab
                  </button>
                </div>
                {editingProduct.priceSlabs.map((slab, idx) => (
                  <div key={idx} className="flex mt-1" style={{ gap: 8 }}>
                    <input
                      type="number"
                      className="input"
                      placeholder="Min Qty"
                      value={slab.minQty}
                      onChange={(e) => {
                        const next = [...editingProduct.priceSlabs];
                        next[idx].minQty = e.target.value;
                        setEditingProduct({ ...editingProduct, priceSlabs: next });
                      }}
                    />
                    <input
                      type="number"
                      className="input"
                      placeholder="Max Qty (blank = ∞)"
                      value={slab.maxQty ?? ''}
                      onChange={(e) => {
                        const next = [...editingProduct.priceSlabs];
                        next[idx].maxQty = e.target.value === '' ? null : e.target.value;
                        setEditingProduct({ ...editingProduct, priceSlabs: next });
                      }}
                    />
                    <input
                      type="number"
                      step="0.01"
                      className="input"
                      placeholder="Rate ₹"
                      value={slab.price}
                      onChange={(e) => {
                        const next = [...editingProduct.priceSlabs];
                        next[idx].price = e.target.value;
                        setEditingProduct({ ...editingProduct, priceSlabs: next });
                      }}
                    />
                    {editingProduct.priceSlabs.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        aria-label="Remove pricing slab"
                        onClick={() => {
                          const next = editingProduct.priceSlabs.filter((_, i) => i !== idx);
                          setEditingProduct({ ...editingProduct, priceSlabs: next });
                        }}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex" style={{ gap: 16 }}>
                <label className="flex">
                  <input
                    type="checkbox"
                    checked={editingProduct.isFeatured}
                    onChange={(e) => setEditingProduct({ ...editingProduct, isFeatured: e.target.checked })}
                  />
                  <span>Featured on Home</span>
                </label>
                <label className="flex">
                  <input
                    type="checkbox"
                    checked={editingProduct.isActive}
                    onChange={(e) => setEditingProduct({ ...editingProduct, isActive: e.target.checked })}
                  />
                  <span>Active in Catalog</span>
                </label>
              </div>

              <div className="flex mt-2" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn" onClick={() => setEditingProduct(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-navy">
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
