require('dotenv').config();
const { pool, connectDB } = require('../config/db');
const Product = require('../models/Product');
const User = require('../models/User');
const StoreSettings = require('../models/StoreSettings');
const LegalPage = require('../models/LegalPage');

/**
 * Exact 20 wholesale items from the attached BulkSetu price list.
 * Price ranges are mapped to bulk quantity slabs (all editable via Admin Dashboard).
 */
const INITIAL_PRODUCTS = [
  {
    sku: 'BS-ATTA-01',
    name: 'Wheat Atta',
    slug: 'wheat-atta',
    images: [{ url: '/images/products/wheat-atta.jpg' }],
    category: 'Flour & Besan',
    description: 'Chakki fresh whole wheat atta milled from MP sharbati wheat for wholesale buyers.',
    unit: 'kg',
    packSize: '50 kg PP bag',
    moq: 200,
    basePrice: 32,
    priceSlabs: [
      { minQty: 200, maxQty: 999, price: 32 },
      { minQty: 1000, maxQty: 2499, price: 31 },
      { minQty: 2500, maxQty: null, price: 30 },
    ],
    hsnCode: '1101',
    gstRate: 5,
    stockQty: 25000,
    isFeatured: true,
  },
  {
    sku: 'BS-BASM-02',
    name: 'Basmati Rice',
    slug: 'basmati-rice',
    images: [{ url: '/images/products/basmati-rice.jpg' }],
    category: 'Rice & Grains',
    description: 'Premium long-grain aged Basmati rice suitable for HoReCa, wholesalers, and retail packing.',
    unit: 'kg',
    packSize: '25 kg PP bag',
    moq: 100,
    basePrice: 76.5,
    priceSlabs: [
      { minQty: 100, maxQty: 499, price: 76.5 },
      { minQty: 500, maxQty: 999, price: 74.5 },
      { minQty: 1000, maxQty: null, price: 72.5 },
    ],
    hsnCode: '1006',
    gstRate: 5,
    stockQty: 40000,
    isFeatured: true,
  },
  {
    sku: 'BS-NBSM-03',
    name: 'Non-Basmati Rice',
    slug: 'non-basmati-rice',
    images: [{ url: '/images/products/non-basmati-rice.jpg' }],
    category: 'Rice & Grains',
    description: 'Daily-use Sona Masoori / Parmal non-basmati bulk rice, sortex cleaned.',
    unit: 'kg',
    packSize: '50 kg bag',
    moq: 250,
    basePrice: 41,
    priceSlabs: [
      { minQty: 250, maxQty: 999, price: 41 },
      { minQty: 1000, maxQty: 2499, price: 39.5 },
      { minQty: 2500, maxQty: null, price: 38.5 },
    ],
    hsnCode: '1006',
    gstRate: 5,
    stockQty: 35000,
    isFeatured: false,
  },
  {
    sku: 'BS-ARHR-04',
    name: 'Arhar Dal',
    slug: 'arhar-dal',
    images: [{ url: '/images/products/arhar-dal.jpg' }],
    category: 'Pulses & Dal',
    description: 'Unpolished Arhar / Toor Dal, machine cleaned with uniform grain size.',
    unit: 'kg',
    packSize: '50 kg bag',
    moq: 100,
    basePrice: 100,
    priceSlabs: [
      { minQty: 100, maxQty: 499, price: 100 },
      { minQty: 500, maxQty: 999, price: 98 },
      { minQty: 1000, maxQty: null, price: 96 },
    ],
    hsnCode: '0713',
    gstRate: 5,
    stockQty: 20000,
    isFeatured: true,
  },
  {
    sku: 'BS-URAD-05',
    name: 'Urad Dal',
    slug: 'urad-dal',
    images: [{ url: '/images/products/urad-dal.jpg' }],
    category: 'Pulses & Dal',
    description: 'Split and dehusked Urad Dal (white), high-protein commercial bulk grade.',
    unit: 'kg',
    packSize: '50 kg bag',
    moq: 100,
    basePrice: 124,
    priceSlabs: [
      { minQty: 100, maxQty: 499, price: 124 },
      { minQty: 500, maxQty: 999, price: 121 },
      { minQty: 1000, maxQty: null, price: 118 },
    ],
    hsnCode: '0713',
    gstRate: 5,
    stockQty: 15000,
    isFeatured: false,
  },
  {
    sku: 'BS-RAJM-06',
    name: 'Rajma Chitra',
    slug: 'rajma-chitra',
    images: [{ url: '/images/products/rajma-chitra.jpg' }],
    category: 'Pulses & Dal',
    description: 'Premium Rajma Chitra beans, quick-cooking grade sorted for wholesale trade.',
    unit: 'kg',
    packSize: '50 kg bag',
    moq: 100,
    basePrice: 120,
    priceSlabs: [
      { minQty: 100, maxQty: 499, price: 120 },
      { minQty: 500, maxQty: 999, price: 117 },
      { minQty: 1000, maxQty: null, price: 114 },
    ],
    hsnCode: '0713',
    gstRate: 5,
    stockQty: 12000,
    isFeatured: false,
  },
  {
    sku: 'BS-MSTO-07',
    name: 'Mustard Oil',
    slug: 'mustard-oil',
    images: [{ url: '/images/products/mustard-oil.jpg' }],
    category: 'Edible Oils & Ghee',
    description: 'Kachi Ghani cold-pressed Mustard Oil in commercial 15 L tins.',
    unit: 'litre',
    packSize: '15 L tin',
    moq: 150,
    basePrice: 193.35,
    priceSlabs: [
      { minQty: 150, maxQty: 749, price: 193.35 },
      { minQty: 750, maxQty: 1499, price: 189.5 },
      { minQty: 1500, maxQty: null, price: 186.0 },
    ],
    hsnCode: '1514',
    gstRate: 5,
    stockQty: 18000,
    isFeatured: false,
  },
  {
    sku: 'BS-SOYO-08',
    name: 'Soybean Oil',
    slug: 'soybean-oil',
    images: [{ url: '/images/products/soybean-oil.jpg' }],
    category: 'Edible Oils & Ghee',
    description: 'Refined Soybean edible oil fortified with Vitamin A & D in 15 L bulk tins.',
    unit: 'litre',
    packSize: '15 L tin',
    moq: 150,
    basePrice: 156.7,
    priceSlabs: [
      { minQty: 150, maxQty: 749, price: 156.7 },
      { minQty: 750, maxQty: 1499, price: 153.5 },
      { minQty: 1500, maxQty: null, price: 150.0 },
    ],
    hsnCode: '1507',
    gstRate: 5,
    stockQty: 22000,
    isFeatured: true,
  },
  {
    sku: 'BS-GHEE-09',
    name: 'Desi Ghee',
    slug: 'desi-ghee',
    images: [{ url: '/images/products/desi-ghee.webp' }],
    category: 'Edible Oils & Ghee',
    description: 'Pure Danedar Desi Ghee in 15 kg commercial tins. Wholesale slab range ₹600–₹680/kg.',
    unit: 'kg',
    packSize: '15 kg tin',
    moq: 45,
    basePrice: 680,
    priceSlabs: [
      { minQty: 45, maxQty: 199, price: 680 },
      { minQty: 200, maxQty: 499, price: 640 },
      { minQty: 500, maxQty: null, price: 600 },
    ],
    hsnCode: '0405',
    gstRate: 12,
    stockQty: 8000,
    isFeatured: true,
  },
  {
    sku: 'BS-SNFO-10',
    name: 'Refined Sunflower Oil',
    slug: 'refined-sunflower-oil',
    images: [{ url: '/images/products/refined-sunflower-oil.jpg' }],
    category: 'Edible Oils & Ghee',
    description: 'Light & pure Refined Sunflower Oil for bulk culinary and retail supply.',
    unit: 'litre',
    packSize: '15 L tin',
    moq: 150,
    basePrice: 185.5,
    priceSlabs: [
      { minQty: 150, maxQty: 749, price: 185.5 },
      { minQty: 750, maxQty: 1499, price: 182.0 },
      { minQty: 1500, maxQty: null, price: 178.5 },
    ],
    hsnCode: '1512',
    gstRate: 5,
    stockQty: 16000,
    isFeatured: false,
  },
  {
    sku: 'BS-SUGR-11',
    name: 'Sugar',
    slug: 'sugar',
    images: [{ url: '/images/products/sugar.jpg' }],
    category: 'Sugar & Salt',
    description: 'M-30 white refined crystal sugar direct from Maharashtra sugar mills.',
    unit: 'kg',
    packSize: '50 kg PP bag',
    moq: 250,
    basePrice: 57,
    priceSlabs: [
      { minQty: 250, maxQty: 999, price: 57 },
      { minQty: 1000, maxQty: 2499, price: 55.5 },
      { minQty: 2500, maxQty: null, price: 54 },
    ],
    hsnCode: '1701',
    gstRate: 5,
    stockQty: 50000,
    isFeatured: false,
  },
  {
    sku: 'BS-TURM-12',
    name: 'Turmeric Powder',
    slug: 'turmeric-powder',
    images: [{ url: '/images/products/turmeric-powder.jpg' }],
    category: 'Spices & Masala',
    description: 'High-curcumin Salem/Erode Turmeric Powder. Wholesale slab range ₹152–₹210/kg.',
    unit: 'kg',
    packSize: '25 kg bag',
    moq: 50,
    basePrice: 210,
    priceSlabs: [
      { minQty: 50, maxQty: 249, price: 210 },
      { minQty: 250, maxQty: 999, price: 180 },
      { minQty: 1000, maxQty: null, price: 152 },
    ],
    hsnCode: '0910',
    gstRate: 5,
    stockQty: 14000,
    isFeatured: true,
  },
  {
    sku: 'BS-CHIL-13',
    name: 'Red Chilli Powder',
    slug: 'red-chilli-powder',
    images: [{ url: '/images/products/red-chilli-powder.jpg' }],
    category: 'Spices & Masala',
    description: 'Guntur / Byadgi stemless Red Chilli Powder. Wholesale slab range ₹250–₹330/kg.',
    unit: 'kg',
    packSize: '25 kg bag',
    moq: 50,
    basePrice: 330,
    priceSlabs: [
      { minQty: 50, maxQty: 249, price: 330 },
      { minQty: 250, maxQty: 999, price: 290 },
      { minQty: 1000, maxQty: null, price: 250 },
    ],
    hsnCode: '0904',
    gstRate: 5,
    stockQty: 11000,
    isFeatured: false,
  },
  {
    sku: 'BS-GRAM-14',
    name: 'Garam Masala',
    slug: 'garam-masala',
    images: [{ url: '/images/products/garam-masala.jpg' }],
    category: 'Spices & Masala',
    description: 'Aromatic 14-spice commercial Garam Masala blend. Wholesale slab range ₹300–₹450/kg.',
    unit: 'kg',
    packSize: '25 kg carton',
    moq: 50,
    basePrice: 450,
    priceSlabs: [
      { minQty: 50, maxQty: 199, price: 450 },
      { minQty: 200, maxQty: 499, price: 375 },
      { minQty: 500, maxQty: null, price: 300 },
    ],
    hsnCode: '0910',
    gstRate: 5,
    stockQty: 7500,
    isFeatured: false,
  },
  {
    sku: 'BS-SALT-15',
    name: 'Salt (Iodised)',
    slug: 'salt-iodised',
    images: [{ url: '/images/products/salt-iodised.webp' }],
    category: 'Sugar & Salt',
    description: 'Free-flow refined iodised crystal salt in moisture-proof 50 kg bags (0% GST).',
    unit: 'kg',
    packSize: '50 kg PP bag',
    moq: 500,
    basePrice: 26.1,
    priceSlabs: [
      { minQty: 500, maxQty: 1999, price: 26.1 },
      { minQty: 2000, maxQty: 4999, price: 24.5 },
      { minQty: 5000, maxQty: null, price: 23.0 },
    ],
    hsnCode: '2501',
    gstRate: 0,
    stockQty: 80000,
    isFeatured: false,
  },
  {
    sku: 'BS-CHNA-16',
    name: 'Chana Dal',
    slug: 'chana-dal',
    images: [{ url: '/images/products/chana-dal.jpg' }],
    category: 'Pulses & Dal',
    description: 'Machine-cleaned bold Chana Dal suitable for wholesale, namkeen, and HoReCa kitchens.',
    unit: 'kg',
    packSize: '50 kg bag',
    moq: 100,
    basePrice: 86.5,
    priceSlabs: [
      { minQty: 100, maxQty: 499, price: 86.5 },
      { minQty: 500, maxQty: 999, price: 84.0 },
      { minQty: 1000, maxQty: null, price: 82.0 },
    ],
    hsnCode: '0713',
    gstRate: 5,
    stockQty: 19000,
    isFeatured: false,
  },
  {
    sku: 'BS-MONG-17',
    name: 'Moong Dal',
    slug: 'moong-dal',
    images: [{ url: '/images/products/moong-dal.jpg' }],
    category: 'Pulses & Dal',
    description: 'Yellow split Moong Dal, low-moisture sortex cleaned for long shelf life.',
    unit: 'kg',
    packSize: '50 kg bag',
    moq: 100,
    basePrice: 101,
    priceSlabs: [
      { minQty: 100, maxQty: 499, price: 101 },
      { minQty: 500, maxQty: 999, price: 98.5 },
      { minQty: 1000, maxQty: null, price: 96 },
    ],
    hsnCode: '0713',
    gstRate: 5,
    stockQty: 17000,
    isFeatured: false,
  },
  {
    sku: 'BS-BESN-18',
    name: 'Besan',
    slug: 'besan',
    images: [{ url: '/images/products/besan.jpg' }],
    category: 'Flour & Besan',
    description: '100% pure Chana Dal fine-milled Besan. Wholesale slab range ₹76–₹100/kg.',
    unit: 'kg',
    packSize: '35 kg bag',
    moq: 105,
    basePrice: 100,
    priceSlabs: [
      { minQty: 105, maxQty: 499, price: 100 },
      { minQty: 500, maxQty: 999, price: 88 },
      { minQty: 1000, maxQty: null, price: 76 },
    ],
    hsnCode: '1106',
    gstRate: 5,
    stockQty: 20000,
    isFeatured: false,
  },
  {
    sku: 'BS-MAID-19',
    name: 'Maida',
    slug: 'maida',
    images: [{ url: '/images/products/maida.jpg' }],
    category: 'Flour & Besan',
    description: 'Superfine bakery & commercial grade Maida. Wholesale slab range ₹35–₹42/kg.',
    unit: 'kg',
    packSize: '50 kg bag',
    moq: 200,
    basePrice: 42,
    priceSlabs: [
      { minQty: 200, maxQty: 999, price: 42 },
      { minQty: 1000, maxQty: 2499, price: 38.5 },
      { minQty: 2500, maxQty: null, price: 35 },
    ],
    hsnCode: '1101',
    gstRate: 5,
    stockQty: 30000,
    isFeatured: false,
  },
  {
    sku: 'BS-JEER-20',
    name: 'Cumin Seeds (Jeera)',
    slug: 'cumin-seeds-jeera',
    images: [{ url: '/images/products/cumin-seeds.jpg' }],
    category: 'Spices & Masala',
    description: 'Unjha 99% machine-cleaned bold Cumin Seeds (Jeera). Wholesale slab range ₹300–₹321/kg.',
    unit: 'kg',
    packSize: '25 kg bag',
    moq: 50,
    basePrice: 321,
    priceSlabs: [
      { minQty: 50, maxQty: 199, price: 321 },
      { minQty: 200, maxQty: 499, price: 310 },
      { minQty: 500, maxQty: null, price: 300 },
    ],
    hsnCode: '0909',
    gstRate: 5,
    stockQty: 9000,
    isFeatured: false,
  },
];

async function seed() {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword || /replace-me|change_me|placeholder/i.test(`${adminEmail} ${adminPassword}`)) {
    throw new Error('Set explicit ADMIN_EMAIL and ADMIN_PASSWORD values before seeding.');
  }
  if (process.env.NODE_ENV === 'production' && adminEmail.toLowerCase() === 'admin@bulksetu.in') {
    throw new Error('Choose a non-demo ADMIN_EMAIL for production seeding.');
  }
  await connectDB();

  await StoreSettings.getSettings();
  await LegalPage.ensureDefaults();

  for (const item of INITIAL_PRODUCTS) {
    await Product.findOneAndUpdate({ sku: item.sku }, { $setOnInsert: item }, { upsert: true });
  }
  console.log(`[Seed] Upserted ${INITIAL_PRODUCTS.length} wholesale products and verified legal defaults.`);

  const existingAdmin = await User.findOne({ email: adminEmail });
  if (!existingAdmin) {
    await User.create({
      businessName: 'BulkSetu Private Limited',
      ownerName: 'Vivek Bhardwaj',
      email: adminEmail,
      phone: '+91 8527552956',
      gstin: '',
      buyerType: 'Wholesaler',
      password: adminPassword,
      role: 'admin',
    });
    console.log('[Seed] Created Admin account.');
  }

  if (process.env.NODE_ENV === 'production') {
    for (const demoEmail of ['admin@bulksetu.in', 'orders@guptatraders.in']) {
      const demoUser = await User.findOne({ email: demoEmail });
      if (demoUser?.isActive) {
        demoUser.isActive = false;
        demoUser.tokenVersion = (demoUser.tokenVersion || 0) + 1;
        await demoUser.save();
        console.log('[Seed] Disabled a legacy demo account for production.');
      }
    }
  }

  await pool.end();
  console.log('[Seed] Done.');
}

if (require.main === module) {
  seed().catch((err) => {
    console.error('[Seed Error]', err?.code || 'SEED_FAILED');
    process.exit(1);
  });
}

module.exports = { INITIAL_PRODUCTS, seed };
