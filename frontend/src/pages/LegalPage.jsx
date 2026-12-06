import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import MarkdownRenderer from '../components/MarkdownRenderer';
import { useStoreSettings } from '../context/StoreSettingsContext';

const LEGAL_NAV = [
  { slug: 'terms', label: 'Terms & Conditions', path: '/terms' },
  { slug: 'privacy-policy', label: 'Privacy Policy (DPDP Act 2023)', path: '/privacy-policy' },
  { slug: 'refund-policy', label: 'Refund & Cancellation Policy', path: '/refund-policy' },
];

export default function LegalPage({ slug }) {
  const { settings } = useStoreSettings();
  const [page, setPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    api
      .get(`/legal/${slug}`)
      .then((r) => setPage(r.data.page))
      .catch((e) => setError(e.response?.data?.error || 'Could not load this legal policy.'))
      .finally(() => setLoading(false));
  }, [slug]);

  return (
    <div className="container mt-3" style={{ maxWidth: 960 }}>
      <div className="mut mb-2" style={{ fontSize: 12 }}>
        <Link to="/">Home</Link> &gt; <span>Legal</span> &gt;{' '}
        <b style={{ color: 'var(--navy)' }}>{page?.title || slug}</b>
      </div>

      <div className="flex mb-2" style={{ flexWrap: 'wrap' }}>
        {LEGAL_NAV.map((item) => (
          <Link
            key={item.slug}
            to={item.path}
            className={`btn btn-sm ${item.slug === slug ? 'btn-navy' : ''}`}
          >
            {item.label}
          </Link>
        ))}
      </div>

      {error ? (
        <div className="alert alert-err" role="alert">
          {error}
        </div>
      ) : loading ? (
        <div className="panel">Loading policy document...</div>
      ) : page ? (
        <article className="panel" style={{ padding: 28 }}>
          <div className="between mb-2" style={{ paddingBottom: 14, borderBottom: '1px solid var(--line)' }}>
            <div>
              <span className="chip chip-navy">BULKSETU PRIVATE LIMITED · LEGAL POLICY</span>
              <h1 style={{ fontSize: 26, fontWeight: 800, color: 'var(--navy)', marginTop: 8 }}>
                {page.title}
              </h1>
            </div>
            <span className="chip">Last Updated: {page.lastUpdated}</span>
          </div>

          <MarkdownRenderer content={page.content} />

          <div className="panel-soft mt-3" style={{ fontSize: 12.5, lineHeight: 1.7 }}>
            <b style={{ color: 'var(--navy)' }}>Official Contact &amp; Grievance Desk — {settings.businessName}</b>
            <br />
            Registered &amp; Dispatch Office: {settings.address}
            <br />
            Order Support: {settings.supportEmail} · {settings.supportPhone} | Legal &amp; Grievance Officer ({settings.founderName || 'Vivek Bhardwaj'}): {settings.infoEmail || 'info@bulksetu.in'}
          </div>
        </article>
      ) : null}
    </div>
  );
}
