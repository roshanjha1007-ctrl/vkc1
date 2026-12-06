const DEFAULT_DATE = '2026-12-06';
const LEGAL_POLICY_VERSION = 2;

const VALID_LEGAL_SLUGS = ['terms', 'privacy-policy', 'refund-policy'];

const DEFAULT_LEGAL_PAGES = [
  {
    slug: 'terms',
    title: 'Terms & Conditions',
    lastUpdated: DEFAULT_DATE,
    updatedBy: 'system',
    policyVersion: LEGAL_POLICY_VERSION,
    content: `# Terms & Conditions — BulkSetu Private Limited

**Effective Date:** ${DEFAULT_DATE}  
**Entity:** BulkSetu Private Limited  
**Registered & Dispatch Office:** Kasna, Greater Noida, Uttar Pradesh - 201310, India  
**Support:** support@bulksetu.in | +91 8527552956  
**General & Legal Inquiries:** info@bulksetu.in

## 1. Scope of B2B Wholesale Trade
BulkSetu operates strictly as a direct single-entity (1P) B2B wholesale platform operated by **BulkSetu Private Limited**. All products listed on this platform are sold, invoiced, and dispatched directly by BulkSetu Private Limited to registered commercial buyers (retailers, kiranas, wholesalers, distributors, HoReCa, and institutions).

## 2. Buyer Eligibility & Registration
- Buyers must provide accurate business details, contact information, and optional valid 15-character GSTIN during registration and checkout.
- BulkSetu Private Limited reserves the right to suspend or deactivate accounts that submit fraudulent details, misuse payment instruments, or violate B2B trade terms.

## 3. Minimum Order Quantity (MOQ) & Bulk Slab Pricing
- Every SKU has an enforced **Minimum Order Quantity (MOQ)** calculated in whole units (kg or litre). Orders below MOQ cannot be placed.
- **Tiered Slab Pricing:** Unit prices automatically update based on quantity tiers configured on each product page. All prices, slab lookups, freight fees, and GST totals are recalculated authoritatively on the server at checkout.
- **No Coupons / Promo Codes:** Wholesale slab pricing already reflects best bulk rates; promotional coupon codes are not supported.

## 4. Split Payment Terms (Razorpay)
- **Upfront Advance Payment:** To submit a wholesale order request, buyers pay the configured upfront advance (**30% upfront** under standard wholesale terms, or the exact split percentage displayed at checkout) securely via **Razorpay**.
- **Admin Approval & Balance Unlock:** Paid advance orders undergo Admin review for stock and dispatch confirmation. Upon approval, the remaining balance (**70% balance** under standard 30/70 terms, or the corresponding remaining balance shown on your order) is unlocked in **My Orders** and may be settled via Razorpay before or after delivery.
- **Inventory Reservation:** Unpaid advance checkout orders reserve inventory temporarily; expired unpaid reservations are automatically released.

## 5. GST Billing & Tax Invoices
- BulkSetu Private Limited dispatches goods from **Uttar Pradesh**.
- Orders billed/delivered within **Uttar Pradesh** attract **CGST + SGST**; orders to other Indian states and Union Territories attract **IGST**, calculated automatically per item HSN code and GST rate.
- Downloadable PDF GST Tax Invoices are generated directly from **My Orders** and the Invoice page.

## 6. Limitation of Liability
To the maximum extent permitted by Indian law, BulkSetu Private Limited's aggregate liability for any claim arising out of or relating to an order shall not exceed the total invoice value paid by the buyer for the specific disputed consignment. BulkSetu Private Limited shall not be liable for indirect, incidental, or consequential commercial losses.

## 7. Governing Law & Exclusive Jurisdiction
These Terms & Conditions are governed by the laws of India. Any dispute arising out of or in connection with transactions on BulkSetu shall be subject to the **exclusive jurisdiction of the Courts of Gautam Buddha Nagar (Greater Noida), Uttar Pradesh, India**.`,
  },
  {
    slug: 'privacy-policy',
    title: 'Privacy Policy (DPDP Act 2023 Compliant)',
    lastUpdated: DEFAULT_DATE,
    updatedBy: 'system',
    policyVersion: LEGAL_POLICY_VERSION,
    content: `# Privacy Policy — BulkSetu Private Limited

**Last Updated:** ${DEFAULT_DATE}  
**Data Fiduciary:** BulkSetu Private Limited  
**Address:** Kasna, Greater Noida, Uttar Pradesh - 201310, India

This Privacy Policy describes how **BulkSetu Private Limited** ("BulkSetu", "we", "our") collects, processes, stores, and protects personal and business data in compliance with the **Digital Personal Data Protection Act, 2023 (DPDP Act)** of India.

## 1. Personal & Business Data Collected
We collect only the data necessary to fulfill B2B wholesale orders and comply with Indian tax laws:
- **Account & Identity Data:** Business name, owner/authorized contact name, buyer category, email address, and mobile phone number.
- **Tax & Fulfillment Data:** Buyer GSTIN (if provided), billing/shipping warehouse addresses, city, state, and 6-digit pincode.
- **Transaction & Payment Metadata:** Order numbers, invoice numbers, Razorpay order IDs, payment IDs, refund IDs, and payment method labels (we never store full card numbers, CVVs, or UPI PINs).

## 2. Purpose Limitation
Your data is processed strictly for:
- Authenticating your B2B account and maintaining session security.
- Processing wholesale orders, calculating CGST/SGST or IGST, and generating GST Tax Invoices.
- Settling advance, balance, and refund payments via Razorpay.
- Sending transactional Email and SMS notifications regarding order approval, payment unlock, cancellations, returns, and refunds (WhatsApp is excluded).
- Preventing fraud, enforcing rate limits, and fulfilling statutory GST/accounting obligations.

## 3. Explicit Consent & Withdrawal
- By registering an account or placing an order on BulkSetu, you provide **free, specific, informed, and unambiguous consent** for the processing of your data for the purposes listed above.
- **Withdrawal of Consent:** You may withdraw consent at any time by writing to **info@bulksetu.in** or **support@bulksetu.in** from your registered email address. Upon withdrawal, we will deactivate further processing except where retention is mandated by Indian tax/GST or accounting laws.

## 4. Data Principal Rights (DPDP Act 2023)
As a Data Principal under the DPDP Act 2023, you have the right to:
- **Right to Access:** Request a summary of your personal data processed by BulkSetu Private Limited and the processing activities undertaken.
- **Right to Correction & Updating:** Request correction of inaccurate or incomplete business, contact, or GSTIN records.
- **Right to Erasure:** Request deletion of personal data that is no longer necessary for the purpose collected, subject to mandatory statutory retention periods.
- **Right to Grievance Redressal:** Escalate any privacy concern to our designated Grievance Officer below.

## 5. Data Retention Policy
- Account profiles are retained while your B2B account remains active.
- Invoices, payment ledgers, and GST transaction records are retained for a minimum of **8 years** as required under Indian GST and Income Tax statutes.
- Non-statutory personal data is erased or anonymized promptly upon verified erasure request.

## 6. Third-Party Data Processors
To operate the platform reliably, we share strictly necessary data with vetted processors under confidentiality and security obligations:
- **Razorpay:** Payment gateway processing for advance, balance, and refund transactions.
- **SMTP Email Service:** Transactional email delivery for order confirmations, payment unlocks, and tax invoice alerts.
- **Twilio (SMS):** Transactional SMS notifications for order milestones and payment alerts.

## 7. Security Safeguards
BulkSetu employs encrypted HTTPS/TLS transport, parameterized PostgreSQL queries, bcrypt password hashing, HttpOnly + Secure + SameSite session cookies, CSRF protection, and timing-safe HMAC-SHA256 payment verification.

## 8. Grievance Officer
In accordance with the DPDP Act 2023 and applicable Indian IT rules, our designated Grievance Officer is:
- **Name:** Vivek Bhardwaj
- **Entity:** BulkSetu Private Limited
- **Email:** info@bulksetu.in
- **Address:** Kasna, Greater Noida, Uttar Pradesh - 201310, India
- **Support Helpline:** +91 8527552956

We acknowledge privacy grievances within 48 hours and aim to resolve them within 15 business days.`,
  },
  {
    slug: 'refund-policy',
    title: 'Refund, Cancellation & Dispute Policy',
    lastUpdated: DEFAULT_DATE,
    updatedBy: 'system',
    policyVersion: LEGAL_POLICY_VERSION,
    content: `# Refund, Cancellation & Dispute Policy — BulkSetu Private Limited

**Last Updated:** ${DEFAULT_DATE}  
**Entity:** BulkSetu Private Limited (Kasna, Greater Noida, Uttar Pradesh - 201310, India)

We strive for transparent, reliable B2B wholesale fulfillment. This policy outlines how cancellations, returns, disputes, and Razorpay refunds are handled on BulkSetu.

## 1. Order Cancellation Policy
- **Free 100% Advance Refund Before Approval/Dispatch:** Buyers may cancel an order directly from **My Orders** prior to Admin approval or dispatch. Once cancelled before approval/dispatch, **100% of your advance payment** (the 30% upfront or configured advance paid via Razorpay) is eligible for a full refund.
- Requests submitted after dispatch are reviewed by the BulkSetu Operations team based on transit status.

## 2. Returns & Quality/Weight Disputes (24–48 Hours)
- Buyers may raise a return or dispute request within **24–48 hours of delivery** from the **My Orders** dashboard for any of the following issues:
  - Physically damaged or torn bulk bags/tins upon delivery.
  - Verified short-weight or quantity discrepancy compared to the GST Tax Invoice.
  - Incorrect SKU, variant, or pack size delivered.
- Please include your Order Number, SKU details, and clear reason when submitting the request in **My Orders**.

## 3. Refund Processing Timeline
- Once a cancellation or return request is approved by the BulkSetu Admin team, the refund is initiated directly via **Razorpay**.
- Approved refunds are credited within **5–7 business days** to the **original Razorpay payment method** (UPI, bank account, debit/credit card, or netbanking), subject to bank settlement timelines.

## 4. Escalation & Support Contact
If you need assistance with a cancellation, delivery discrepancy, or pending refund:
- **Order & Refund Support Email:** support@bulksetu.in
- **Support Phone:** +91 8527552956
- **General & Escalation Email:** info@bulksetu.in
- **Office Address:** Kasna, Greater Noida, Uttar Pradesh - 201310, India`,
  },
];

module.exports = { VALID_LEGAL_SLUGS, DEFAULT_LEGAL_PAGES };
