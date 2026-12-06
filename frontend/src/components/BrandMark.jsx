import React from 'react';

export function BulkSetuLogo({ className = 'bs-logo-svg' }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="bsBlueGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#154696" />
          <stop offset="100%" stopColor="#0B2A63" />
        </linearGradient>
      </defs>
      <path
        d="M14 10H36C44.5 10 49 14.2 49 20.8C49 25.4 46.2 28.6 42.2 30C47.4 31.3 51 35.4 51 41.2C51 48.6 45.2 53 36.2 53H14V10ZM24 18V27H34.5C37.8 27 39.8 25.3 39.8 22.5C39.8 19.7 37.8 18 34.5 18H24ZM24 35V45H35.5C39.2 45 41.5 43.2 41.5 40C41.5 36.8 39.2 35 35.5 35H24Z"
        fill="url(#bsBlueGrad)"
      />
      <path d="M12 40C20 31 32 28 45 29" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M31 19V30M26 24V31M36 24V30M21 29V34M40 27V30" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M12 52C22 41 37 33 54 24" stroke="#F97316" strokeWidth="5" strokeLinecap="round" />
      <path d="M47 20L58 21.5L53 31.5L47 20Z" fill="#F97316" />
    </svg>
  );
}

export function ForkliftHeroSvg() {
  return (
    <svg className="hero-svg" viewBox="0 0 460 280" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="80" cy="60" r="3" fill="#93C5FD" opacity="0.35" />
      <circle cx="110" cy="45" r="3" fill="#93C5FD" opacity="0.35" />
      <circle cx="150" cy="70" r="3" fill="#93C5FD" opacity="0.35" />
      <circle cx="380" cy="55" r="3" fill="#93C5FD" opacity="0.35" />
      <circle cx="410" cy="95" r="3" fill="#93C5FD" opacity="0.35" />
      <g transform="translate(365, 30)">
        <path d="M12 0C5.4 0 0 5.4 0 12C0 21 12 32 12 32C12 32 24 21 24 12C24 5.4 18.6 0 12 0Z" fill="#F97316" />
        <circle cx="12" cy="11" r="4.5" fill="#FFFFFF" />
      </g>
      <g transform="translate(410, 125)">
        <path d="M10 0C4.5 0 0 4.5 0 10C0 17.5 10 26 10 26C10 26 20 17.5 20 10C20 4.5 15.5 0 10 0Z" fill="#F97316" />
        <circle cx="10" cy="9" r="3.8" fill="#FFFFFF" />
      </g>
      <rect x="190" y="232" width="190" height="14" rx="2" fill="#B45309" />
      <rect x="200" y="246" width="22" height="10" fill="#78350F" />
      <rect x="275" y="246" width="22" height="10" fill="#78350F" />
      <rect x="348" y="246" width="22" height="10" fill="#78350F" />
      <g>
        <rect x="195" y="164" width="88" height="68" rx="3" fill="#E5A96D" stroke="#92400E" strokeWidth="1.5" />
        <rect x="228" y="164" width="22" height="12" fill="#D97706" opacity="0.5" />
        <text x="239" y="203" textAnchor="middle" fontSize="11" fontWeight="800" fill="#0B2A63">
          Bulk<tspan fill="#EA580C">Setu</tspan>
        </text>
        <rect x="285" y="164" width="90" height="68" rx="3" fill="#D99B5E" stroke="#92400E" strokeWidth="1.5" />
        <text x="330" y="203" textAnchor="middle" fontSize="11" fontWeight="800" fill="#0B2A63">
          Bulk<tspan fill="#EA580C">Setu</tspan>
        </text>
        <rect x="220" y="102" width="92" height="62" rx="3" fill="#F0BA82" stroke="#92400E" strokeWidth="1.5" />
        <text x="266" y="138" textAnchor="middle" fontSize="11" fontWeight="800" fill="#0B2A63">
          Bulk<tspan fill="#EA580C">Setu</tspan>
        </text>
        <rect x="314" y="112" width="60" height="52" rx="3" fill="#D99B5E" stroke="#92400E" strokeWidth="1.5" />
        <rect x="255" y="48" width="86" height="54" rx="3" fill="#E5A96D" stroke="#92400E" strokeWidth="1.5" />
        <text x="298" y="80" textAnchor="middle" fontSize="10" fontWeight="800" fill="#0B2A63">
          Bulk<tspan fill="#EA580C">Setu</tspan>
        </text>
      </g>
      <g transform="translate(55, 118)">
        <rect x="115" y="-12" width="10" height="128" rx="2" fill="#1E293B" />
        <rect x="125" y="106" width="50" height="8" rx="2" fill="#334155" />
        <path d="M22 65V18C22 12 27 8 33 8H95L110 65" stroke="#1E293B" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M10 68H116V112H18C12 112 10 108 10 102V68Z" fill="#F97316" />
        <rect x="10" y="92" width="106" height="10" fill="#EA580C" />
        <rect x="42" y="46" width="22" height="22" rx="3" fill="#334155" />
        <line x1="88" y1="68" x2="96" y2="42" stroke="#1E293B" strokeWidth="4" />
        <circle cx="34" cy="116" r="18" fill="#0F172A" />
        <circle cx="34" cy="116" r="8" fill="#94A3B8" />
        <circle cx="96" cy="116" r="20" fill="#0F172A" />
        <circle cx="96" cy="116" r="9" fill="#94A3B8" />
      </g>
    </svg>
  );
}
