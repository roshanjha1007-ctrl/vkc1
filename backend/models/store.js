const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

const id = () => crypto.randomBytes(12).toString('hex');
const clone = (value) => JSON.parse(JSON.stringify(value));

function pathValues(value, path) {
  const [head, ...tail] = path.split('.');
  if (Array.isArray(value)) return value.flatMap((item) => pathValues(item, path));
  if (value == null) return [undefined];
  if (!tail.length) return [value[head]];
  return pathValues(value[head], tail.join('.'));
}

function equal(a, b) {
  if (a == null || b == null) return a == null && b == null;
  return String(a) === String(b);
}

function matchesValue(values, condition) {
  if (condition instanceof RegExp) return values.some((v) => condition.test(String(v ?? '')));
  if (condition && typeof condition === 'object' && !Array.isArray(condition) && !(condition instanceof Date)) {
    const options = condition.$options || '';
    return Object.entries(condition).every(([operator, expected]) => {
      if (operator === '$options') return true;
      if (operator === '$in') return values.some((v) => expected.some((item) => equal(v, item)));
      if (operator === '$nin') return values.every((v) => expected.every((item) => !equal(v, item)));
      if (operator === '$ne') return values.every((v) => !equal(v, expected));
      if (operator === '$gte') return values.some((v) => Number(v) >= Number(expected));
      if (operator === '$lte') return values.some((v) => Number(v) <= Number(expected));
      if (operator === '$gt') return values.some((v) => Number(v) > Number(expected));
      if (operator === '$lt') return values.some((v) => Number(v) < Number(expected));
      if (operator === '$regex') {
        const flags = options.includes('i') ? 'i' : '';
        const regex = new RegExp(expected, flags);
        return values.some((v) => regex.test(String(v ?? '')));
      }
      return false;
    });
  }
  return values.some((value) => Array.isArray(value) ? value.some((v) => equal(v, condition)) : equal(value, condition));
}

function matches(data, filter = {}) {
  return Object.entries(filter).every(([key, condition]) => {
    if (key === '$or') return condition.some((part) => matches(data, part));
    if (key === '$and') return condition.every((part) => matches(data, part));
    return matchesValue(pathValues(data, key), condition);
  });
}

function setPath(target, path, value) {
  const parts = path.split('.');
  const last = parts.pop();
  const object = parts.reduce((current, part) => (current[part] ||= {}), target);
  object[last] = value;
}

function applyUpdate(data, update, inserting = false) {
  const fields = Object.keys(update || {}).some((key) => key.startsWith('$')) ? update : { $set: update };
  for (const [key, value] of Object.entries(fields.$set || {})) setPath(data, key, value);
  if (inserting) {
    for (const [key, value] of Object.entries(fields.$setOnInsert || {})) setPath(data, key, value);
  }
  for (const [key, value] of Object.entries(fields.$inc || {})) {
    const current = pathValues(data, key)[0] || 0;
    setPath(data, key, Number(current) + Number(value));
  }
  for (const key of Object.keys(fields.$unset || {})) setPath(data, key, undefined);
  return data;
}

function defaults(name, data) {
  const now = new Date().toISOString();
  const base = { _id: data._id || id(), createdAt: data.createdAt || now, updatedAt: now };
  if (name === 'User') {
    base.addresses = [];
    base.gstin = '';
    base.buyerType = 'Retailer / Kirana';
    base.role = 'buyer';
    base.isActive = true;
    base.tokenVersion = 0;
    base.failedLoginAttempts = 0;
    base.lockUntil = null;
  }
  if (name === 'Product') {
    Object.assign(base, {
      description: '', unit: 'kg', moq: 100,
      priceSlabs: [], gstRate: 5, stockQty: 5000, reservedQty: 0,
      fulfilledBy: 'BulkSetu Private Limited', dispatchOrigin: 'Kasna, Greater Noida, Uttar Pradesh',
      images: [],
      specs: { grade: 'Commercial Wholesale Grade', shelfLife: '12 months', origin: 'India', packaging: 'Food-grade bulk pack' },
      certifications: ['FSSAI Certified', 'GST Invoice Available'], ratingAvg: 0,
      ratingCount: 0, soldCount: 0, isFeatured: false, isActive: true,
    });
  }
  if (name === 'Review') base.verifiedPurchase = false;
  if (name === 'StoreSettings') {
    Object.assign(base, {
      singletonKey: 'GLOBAL_SETTINGS',
      businessName: 'BulkSetu Private Limited',
      founderName: 'Vivek Bhardwaj',
      gstin: '',
      address: 'Kasna, Greater Noida, Uttar Pradesh - 201310, India',
      state: 'Uttar Pradesh',
      supportEmail: 'support@bulksetu.in',
      infoEmail: 'info@bulksetu.in',
      supportPhone: '+91 8527552956',
      advancePercent: 30,
      paymentSplitVersion: 3,
      companyProfileVersion: 1,
      freeDeliveryThreshold: 50000,
      standardDeliveryFee: 1200,
      expressDeliveryFee: 2400,
      invoicePrefix: 'BS/26/',
      storefrontCopy: {
        announcementText: 'Direct 1P B2B Wholesale by BulkSetu Private Limited · Free freight on orders above ₹50,000',
        heroBadge: 'DIRECT B2B WHOLESALE',
        heroTitle: "India's Most Trusted B2B Wholesale Platform",
        heroSubtitle: 'Order wholesale staples directly from BulkSetu Private Limited with tiered slab pricing, MOQ assurance, and automated GST invoices.',
        footerAbout: 'BulkSetu Private Limited supplies direct wholesale staples across India with tiered bulk slab pricing and automated GST billing.',
      },
    });
  }
  if (name === 'LegalPage') {
    Object.assign(base, {
      slug: '',
      title: '',
      content: '',
      lastUpdated: new Date().toISOString().slice(0, 10),
      updatedBy: 'system',
    });
  }
  if (name === 'Order') {
    Object.assign(base, {
      deliverySpeed: 'standard', poNumber: '', deliveryInstructions: '', totalCgst: 0,
      totalSgst: 0, totalIgst: 0, deliveryFee: 0, adminNotes: '',
      paymentStatus: 'UNPAID', status: 'AWAITING_ADVANCE', auditLog: [],
      cancelRequest: { reason: '', requestedAt: null, status: 'NONE', resolvedAt: null, adminNote: '' },
      returnRequest: { reason: '', requestedAt: null, status: 'NONE', resolvedAt: null, adminNote: '' },
      refund: { status: 'NONE', amount: 0, razorpayRefundId: '', processedAt: null, note: '' },
      refunds: [],
      inventoryReserved: false,
      inventoryDeducted: false,
      reservationExpiresAt: null,
    });
  }
  return Object.assign(base, data);
}

class Query {
  constructor(model, filter, one = false) {
    this.model = model;
    this.filter = filter || {};
    this.one = one;
    this.sortBy = null;
    this.offset = 0;
    this.max = Infinity;
    this.projection = '';
    this.populateBuyer = false;
    this.buyerProjection = '';
    this.asLean = false;
  }
  sort(value) { this.sortBy = value; return this; }
  skip(value) { this.offset = Math.max(0, Number(value) || 0); return this; }
  limit(value) { this.max = Math.max(0, Number(value) || 0); return this; }
  select(value) { this.projection = value || ''; return this; }
  lean() { this.asLean = true; return this; }
  populate(path, select = '') { if (path === 'buyer') { this.populateBuyer = true; this.buyerProjection = select; } return this; }
  then(resolve, reject) { return this.exec().then(resolve, reject); }
  catch(reject) { return this.exec().catch(reject); }

  async exec() {
    const { table } = this.model;
    const idFilter = this.filter._id;
    const result = idFilter && typeof idFilter === 'string'
      ? await pool.query(`SELECT data FROM ${table} WHERE id = $1`, [idFilter])
      : await pool.query(`SELECT data FROM ${table}`);
    let rows = result.rows.map((row) => row.data).filter((data) => matches(data, this.filter));

    if (this.sortBy) {
      const [[key, direction]] = Object.entries(this.sortBy);
      rows.sort((a, b) => {
        const av = pathValues(a, key)[0];
        const bv = pathValues(b, key)[0];
        const cmp = av == null ? (bv == null ? 0 : -1) : bv == null ? 1 : typeof av === 'number' ? av - bv : String(av).localeCompare(String(bv));
        return cmp * direction;
      });
    }
    if (this.one) rows = rows.slice(0, 1);
    else rows = rows.slice(this.offset, this.offset + this.max);

    const docs = [];
    for (const raw of rows) {
      const data = clone(raw);
      const wantsPassword = this.projection.includes('+password');
      if (data.password && !wantsPassword) delete data.password;
      if (this.projection.includes('-password')) delete data.password;
      if (this.populateBuyer && this.model.name === 'Order' && data.buyer) {
        const userRow = await pool.query('SELECT data FROM app_users WHERE id = $1', [data.buyer]);
        if (userRow.rowCount) {
          const buyer = clone(userRow.rows[0].data);
          delete buyer.password;
          const fields = this.buyerProjection.split(/\s+/).filter(Boolean);
          if (fields.length) for (const key of Object.keys(buyer)) if (key !== '_id' && !fields.includes(key)) delete buyer[key];
          data.buyer = buyer;
        }
      }
      docs.push(this.asLean ? data : this.model.wrap(data, raw.password));
    }
    return this.one ? docs[0] || null : docs;
  }
}

function createModel(name, table, normalize = (data) => data) {
  const Model = {
    name,
    table,
    wrap(data, hiddenPassword) {
      const doc = data;
      if (name === 'User') Object.defineProperty(doc, '_storedPassword', { value: hiddenPassword, writable: true, enumerable: false });
      Object.defineProperty(doc, 'save', {
        enumerable: false,
        value: async function save() {
          const expectedUpdatedAt = this.updatedAt;
          this.updatedAt = new Date().toISOString();
          if (name === 'User' && Array.isArray(this.addresses)) {
            this.addresses = this.addresses.map((address) => ({ ...address, _id: address._id || id() }));
          }
          if (name === 'Order' && Array.isArray(this.auditLog)) {
            this.auditLog = this.auditLog.map((entry) => ({ ...entry, at: entry.at || this.updatedAt }));
          }
          const raw = clone({ ...this, ...(name === 'User' && !this.password ? { password: this._storedPassword } : {}) });
          if (name === 'User' && Array.isArray(raw.addresses)) {
            raw.addresses = raw.addresses.map((address) => ({ ...address, _id: address._id || id() }));
          }
          if (name === 'Order' && raw.buyer && typeof raw.buyer === 'object') raw.buyer = raw.buyer._id;
          const normalized = normalize(raw, false);
          const result = await pool.query(
            `UPDATE ${table} SET data = $1, updated_at = $2 WHERE id = $3 AND updated_at = $4`,
            [normalized, normalized.updatedAt, normalized._id, expectedUpdatedAt]
          );
          if (result.rowCount !== 1) {
            const err = new Error(`${name} changed while it was being updated. Reload the latest version and retry.`);
            err.statusCode = 409;
            throw err;
          }
          if (name === 'User') this._storedPassword = normalized.password;
          return this;
        },
      });
      if (name === 'User') {
        Object.defineProperties(doc, {
          comparePassword: { enumerable: false, value: (candidate) => bcrypt.compare(candidate, doc.password || doc._storedPassword || '') },
          isLocked: { enumerable: false, value: () => Boolean(doc.lockUntil && new Date(doc.lockUntil).getTime() > Date.now()) },
        });
      }
      Object.defineProperty(doc, 'deleteOne', {
        enumerable: false,
        value: async () => pool.query(`DELETE FROM ${table} WHERE id = $1`, [doc._id]),
      });
      return doc;
    },
    find(filter = {}) { return new Query(this, filter); },
    findOne(filter = {}) { return new Query(this, filter, true); },
    findById(value) { return new Query(this, { _id: String(value) }, true); },
    async countDocuments(filter = {}) { return (await this.find(filter)).length; },
    async exists(filter = {}) {
      const doc = await this.findOne(filter);
      return doc ? { _id: doc._id } : null;
    },
    async create(input, executor = pool) {
      const now = new Date().toISOString();
      const data = normalize(defaults(name, input), true);
      data.createdAt ||= now;
      data.updatedAt = now;
      if (name === 'User') {
        data.email = String(data.email).trim().toLowerCase();
        data.password = await bcrypt.hash(data.password, 12);
        data.addresses = (data.addresses || []).map((address) => ({ ...address, _id: address._id || id() }));
      }
      if (name === 'Product') { data.sku = String(data.sku).toUpperCase(); data.slug = String(data.slug).toLowerCase(); }
      await executor.query(`INSERT INTO ${table} (id, data, created_at, updated_at) VALUES ($1, $2, $3, $4)`, [data._id, data, data.createdAt, data.updatedAt]);
      return this.wrap(data, data.password);
    },
    async findByIdAndUpdate(value, update, options = {}) {
      const current = await this.findById(value);
      if (!current) return null;
      const before = clone({ ...current, ...(name === 'User' ? { password: current._storedPassword } : {}) });
      applyUpdate(current, update);
      await current.save();
      return options.new || options.returnDocument === 'after' ? current : this.wrap(before, before.password);
    },
    async findByIdAndDelete(value) {
      const doc = await this.findById(value);
      if (doc) await pool.query(`DELETE FROM ${table} WHERE id = $1`, [String(value)]);
      return doc;
    },
    async findOneAndUpdate(filter, update, options = {}) {
      let doc = await this.findOne(filter);
      if (!doc && options.upsert) {
        const data = applyUpdate({}, update, true);
        for (const [key, value] of Object.entries(filter)) if (!key.startsWith('$') && typeof value !== 'object') setPath(data, key, value);
        return this.create(data);
      }
      if (!doc) return null;
      const before = clone({ ...doc, ...(name === 'User' ? { password: doc._storedPassword } : {}) });
      applyUpdate(doc, update);
      await doc.save();
      return options.new || options.returnDocument === 'after' ? doc : this.wrap(before, before.password);
    },
    async findOneAndDelete(filter) {
      const doc = await this.findOne(filter);
      if (doc) await pool.query(`DELETE FROM ${table} WHERE id = $1`, [doc._id]);
      return doc;
    },
    async aggregate(pipeline = []) {
      let rows = (await pool.query(`SELECT data FROM ${table}`)).rows.map((row) => row.data);
      for (const stage of pipeline) {
        if (stage.$match) rows = rows.filter((row) => matches(row, stage.$match));
        if (stage.$group) {
          const group = stage.$group;
          const buckets = new Map();
          for (const row of rows) {
            const key = group._id?.startsWith('$') ? pathValues(row, group._id.slice(1))[0] : group._id;
            const bucket = buckets.get(String(key)) || { _id: key, __n: 0 };
            bucket.__n += 1;
            for (const [field, op] of Object.entries(group)) {
              if (field === '_id') continue;
              const [operator, expression] = Object.entries(op)[0];
              const value = typeof expression === 'string' && expression.startsWith('$') ? pathValues(row, expression.slice(1))[0] : expression;
              if (operator === '$sum') bucket[field] = (bucket[field] || 0) + Number(value);
              if (operator === '$min') bucket[field] = bucket[field] == null ? value : Math.min(bucket[field], value);
              if (operator === '$avg') { bucket[`__sum_${field}`] = (bucket[`__sum_${field}`] || 0) + Number(value); bucket[field] = bucket[`__sum_${field}`] / bucket.__n; }
            }
            buckets.set(String(key), bucket);
          }
          rows = [...buckets.values()].map(({ __n, ...bucket }) => bucket);
        }
        if (stage.$sort) {
          const [[key, direction]] = Object.entries(stage.$sort);
          rows.sort((a, b) => String(a[key]).localeCompare(String(b[key])) * direction);
        }
      }
      return rows;
    },
  };
  return Model;
}

module.exports = { createModel, applyUpdate };
