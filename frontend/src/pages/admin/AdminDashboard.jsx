import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client';
import { quantityIncrement } from '../../context/CartContext';

const CATEGORIES = [
  'Rice & Grains',
  'Pulses & Dal',
  'Edible Oils & Ghee',
  'Spices & Masala',
  'Sugar & Salt',
  'Flour & Besan',
];

const EMPTY_PRODUCT = {
  sku: '',
  name: '',
  category: 'Rice & Grains',
  description: '',
  unit: 'kg',
  packSize: '50 kg bag',
  moq: 100,
  quantityIncrement: 50,
  basePrice: 100,
  priceSlabs: [
    { minQty: 100, maxQty: 499, price: 100 },
    { minQty: 500, maxQty: null, price: 95 },
  ],
  hsnCode: '1006',
  gstRate: 5,
  stockQty: 5000,
  supplierName: 'BulkSetu Direct Mill',
  supplierLocation: 'Navi Mumbai, MH',
  supplierState: 'Maharashtra',
  supplierType: 'Manufacturer',
  verifiedSupplier: true,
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
  const [tab, setTab] = useState('orders');
  const [kpis, setKpis] = useState(null);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [users, setUsers] = useState([]);
  const [settings, setSettings] = useState(null);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busyBuyers, setBusyBuyers] = useState(() => new Set());

  // Product Editor Modal
  const [editingProduct, setEditingProduct] = useState(null); // null | product form object
  const [isNewProduct, setIsNewProduct] = useState(false);

  const loadAll = async () => {
    try {
      const [d, o, p, u, s] = await Promise.all([
        api.get('/admin/dashboard'),
        api.get('/admin/orders'),
        api.get('/admin/products'),
        api.get('/admin/users'),
        api.get('/admin/settings'),
      ]);
      setKpis(d.data.kpis);
      setOrders(o.data.orders || []);
      setProducts(p.data.products || []);
      setUsers(u.data.users || []);
      setSettings(s.data.settings);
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
    setEditingProduct({
      ...prod,
      quantityIncrement: quantityIncrement(prod),
      priceSlabs: prod.priceSlabs.map((s) => ({ ...s })),
    });
  };

  const openNewProduct = () => {
    setIsNewProduct(true);
    setEditingProduct({ ...EMPTY_PRODUCT, priceSlabs: EMPTY_PRODUCT.priceSlabs.map((s) => ({ ...s })) });
  };

  const saveProduct = async (e) => {
    e.preventDefault();
    setErr('');
    const payload = {
      ...editingProduct,
      moq: Number(editingProduct.moq),
      quantityIncrement: Number(editingProduct.quantityIncrement || 1),
      basePrice: Number(editingProduct.basePrice),
      gstRate: Number(editingProduct.gstRate),
      stockQty: Number(editingProduct.stockQty),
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
    if (!window.confirm(`Archive "${prod.name}" from the storefront? Historical orders and reviews will remain available.`)) return;
    try {
      await api.delete(`/admin/products/${prod._id}`);
      flash(`Archived ${prod.name} from the storefront.`);
      loadAll();
    } catch (e) {
      setErr(e.response?.data?.error || 'Delete failed.');
    }
  };

  const saveSettings = async (e) => {
    e.preventDefault();
    try {
      await api.put('/admin/settings', {
        ...settings,
        advancePercent: Number(settings.advancePercent),
        freeDeliveryThreshold: Number(settings.freeDeliveryThreshold),
        standardDeliveryFee: Number(settings.standardDeliveryFee),
        expressDeliveryFee: Number(settings.expressDeliveryFee),
      });
      flash('Store & GST settings updated.');
      loadAll();
    } catch (e2) {
      setErr(e2.response?.data?.error || 'Could not update settings.');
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
          <span className="chip chip-org">ADMIN CONTROL PANEL</span>
          <h1 className="dk" style={{ fontSize: 24, fontWeight: 900, marginTop: 4 }}>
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
        <div className="grid-4 mb-2">
          <div className="panel">
            <div className="mut" style={{ fontSize: 11.5 }}>PAID ORDER GMV</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--navy)' }}>
              ₹{kpis.totalGmv.toLocaleString('en-IN')}
            </div>
            <div className="mut" style={{ fontSize: 11 }}>{kpis.paidGmvOrders} paid orders · {kpis.totalOrders} total orders</div>
          </div>
          <div className="panel">
            <div className="mut" style={{ fontSize: 11.5 }}>COLLECTED (RAZORPAY)</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--ok)' }}>
              ₹{kpis.totalCollected.toLocaleString('en-IN')}
            </div>
            <div className="mut" style={{ fontSize: 11 }}>
              Pending balance: ₹{kpis.pendingBalanceReceivable.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="panel">
            <div className="mut" style={{ fontSize: 11.5 }}>PENDING ADMIN APPROVALS</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--org-d)' }}>
              {kpis.pendingApprovals}
            </div>
            <div className="mut" style={{ fontSize: 11 }}>
              Cancel/Return open: {kpis.openRequests}
            </div>
          </div>
          <div className="panel">
            <div className="mut" style={{ fontSize: 11.5 }}>CATALOG &amp; BUYERS</div>
            <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--dark)' }}>
              {kpis.productCount} SKUs
            </div>
            <div className="mut" style={{ fontSize: 11 }}>{kpis.activeBuyers} registered B2B buyers</div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex mb-2" style={{ flexWrap: 'wrap' }}>
        {[
          ['orders', `Orders & Balance Unlock (${orders.length})`],
          ['products', `Products & Price Slabs (${products.length})`],
          ['settings', 'GST & Store Settings'],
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
                      <b className="dk">{o.orderNumber}</b>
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
                        {['CANCELLED', 'RETURNED', 'INVENTORY_REVIEW'].includes(o.status) && getRefundableAmount(o) >= 1 &&
                          !['PROCESSED', 'PROCESSING', 'PENDING', 'UNKNOWN', 'SUBMITTING'].includes(o.refund?.status) && (
                          <button
                            type="button"
                            className="btn btn-org btn-sm"
                            onClick={() => processRefund(o)}
                          >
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
            <span className="mut">Edit any product name, wholesale rate, bulk slabs, MOQ, HSN, GST %, or stock.</span>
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
                      <b className="dk">{p.name}</b> {!p.isActive && <span className="chip chip-err">Hidden</span>}
                      <div className="mut" style={{ fontSize: 11 }}>
                        {p.sku} · {p.packSize}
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

      {/* GST & STORE SETTINGS TAB */}
      {tab === 'settings' && settings && (
        <form onSubmit={saveSettings} className="panel" style={{ maxWidth: 740 }}>
          <h3 className="dk mb-2" style={{ fontSize: 16, fontWeight: 900 }}>
            Seller GSTIN, State &amp; Payment Split Configuration
          </h3>
          <div className="grid-2" style={{ gap: 12 }}>
            <div>
              <label className="label">Seller Legal Business Name</label>
              <input
                className="input"
                value={settings.businessName}
                onChange={(e) => setSettings({ ...settings, businessName: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Seller GSTIN</label>
              <input
                className="input"
                value={settings.gstin}
                onChange={(e) => setSettings({ ...settings, gstin: e.target.value.toUpperCase() })}
              />
            </div>
            <div>
              <label className="label">Seller State (drives CGST/SGST vs IGST)</label>
              <input
                className="input"
                value={settings.state}
                onChange={(e) => setSettings({ ...settings, state: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Invoice Prefix</label>
              <input
                className="input"
                value={settings.invoicePrefix}
                onChange={(e) => setSettings({ ...settings, invoicePrefix: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Support Email</label>
              <input
                className="input"
                value={settings.supportEmail}
                onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Support Phone</label>
              <input
                className="input"
                value={settings.supportPhone}
                onChange={(e) => setSettings({ ...settings, supportPhone: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Upfront Advance % (Default 40)</label>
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
            <label className="label">Seller Registered Address</label>
            <input
              className="input"
              value={settings.address}
              onChange={(e) => setSettings({ ...settings, address: e.target.value })}
            />
          </div>
          <button type="submit" className="btn btn-navy mt-2">
            Save Store &amp; GST Settings
          </button>
        </form>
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
                    <b className="dk">{u.businessName}</b>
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
                    <button type="button" className="btn btn-sm" disabled={busyBuyers.has(u._id)} onClick={() => toggleBuyer(u._id, u.isActive)}>
                      {busyBuyers.has(u._id) ? 'Saving…' : u.isActive ? 'Suspend' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* PRODUCT & SLAB EDITOR MODAL */}
      {editingProduct && (
        <div className="modal-backdrop">
          <div className="modal-box" style={{ maxWidth: 680, maxHeight: '90vh', overflowY: 'auto', padding: 22 }}>
            <div className="between mb-2">
              <h3 className="dk">{isNewProduct ? 'Add Wholesale Product' : `Edit ${editingProduct.name}`}</h3>
              <button type="button" className="btn btn-sm" onClick={() => setEditingProduct(null)}>
                ✕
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
                  <label className="label">Order Increment ({editingProduct.unit})</label>
                  <input
                    type="number"
                    className="input"
                    min="1"
                    required
                    value={editingProduct.quantityIncrement || 1}
                    onChange={(e) => setEditingProduct({ ...editingProduct, quantityIncrement: e.target.value })}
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
                <div>
                  <label className="label">Supplier Name</label>
                  <input
                    className="input"
                    required
                    value={editingProduct.supplierName}
                    onChange={(e) => setEditingProduct({ ...editingProduct, supplierName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Supplier Location</label>
                  <input
                    className="input"
                    required
                    value={editingProduct.supplierLocation}
                    onChange={(e) => setEditingProduct({ ...editingProduct, supplierLocation: e.target.value })}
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

              {/* Editable Quantity Price Slabs */}
              <div style={{ border: '1px dashed var(--line-d)', padding: 12, borderRadius: 6 }}>
                <div className="between mb-2">
                  <b className="dk" style={{ fontSize: 13 }}>
                    Bulk Quantity Price Slabs
                  </b>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setEditingProduct({
                        ...editingProduct,
                        priceSlabs: [...editingProduct.priceSlabs, { minQty: 1000, maxQty: null, price: editingProduct.basePrice }],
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
                        onClick={() => {
                          const next = editingProduct.priceSlabs.filter((_, i) => i !== idx);
                          setEditingProduct({ ...editingProduct, priceSlabs: next });
                        }}
                      >
                        ✕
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
