import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api/client';

const DEFAULT_SETTINGS = {
  businessName: 'BulkSetu Private Limited',
  founderName: 'Vivek Bhardwaj',
  address: 'Kasna, Greater Noida, Uttar Pradesh - 201310, India',
  state: 'Uttar Pradesh',
  gstin: '',
  supportEmail: 'support@bulksetu.in',
  infoEmail: 'info@bulksetu.in',
  supportPhone: '+91 8527552956',
  advancePercent: 30,
  freeDeliveryThreshold: 50000,
  standardDeliveryFee: 1200,
  expressDeliveryFee: 2400,
  storefrontCopy: {
    announcementText: 'Direct 1P B2B Wholesale by BulkSetu Private Limited · Free freight on orders above ₹50,000',
    heroBadge: 'DIRECT B2B WHOLESALE',
    heroTitle: "India's Most Trusted B2B Wholesale Platform",
    heroSubtitle:
      'Order wholesale staples directly from BulkSetu Private Limited with tiered slab pricing, MOQ assurance, and automated GST invoices.',
    footerAbout:
      'BulkSetu Private Limited supplies direct wholesale staples across India with tiered bulk slab pricing and automated GST billing.',
  },
};

const StoreSettingsContext = createContext({
  settings: DEFAULT_SETTINGS,
  refreshSettings: async () => {},
});

export function StoreSettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);

  const refreshSettings = useCallback(async () => {
    try {
      const { data } = await api.get('/products/settings/public');
      if (data) {
        setSettings((prev) => ({
          ...prev,
          ...data,
          storefrontCopy: {
            ...prev.storefrontCopy,
            ...(data.storefrontCopy || {}),
          },
        }));
      }
    } catch {
      // Keep default fallback values if settings endpoint is temporarily unavailable
    }
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  return (
    <StoreSettingsContext.Provider value={{ settings, refreshSettings }}>
      {children}
    </StoreSettingsContext.Provider>
  );
}

export const useStoreSettings = () => useContext(StoreSettingsContext);
