import { useMemo } from 'react';

const FREE_FEATURES = {
  canUseAI:              false,
  canUseMultiStore:      false,
  canUseEInvoice:        false,
  canUseLoyalty:         false,
  canUseTally:           false,
  canUseAdvancedReports: false,
  canUseMarketing:       false,
  canUseBookings:        false,
  canUseWhatsApp:        false,
  canUseRazorpay:        false,
  canUseCustomDomain:    false,
  canUseGstReturn:       true,
  canUseMultiPayment:    false,
  canViewAuditLogs:      false,
  canUsePurchases:       true,
  maxBillsPerMonth:      100,
  maxProducts:           500,
  maxEmployees:          2,
  maxStores:             1,
};

export function useEntitlement() {
  const user = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('munshi_user') || '{}');
    } catch {
      return {};
    }
  }, []);

  const features = useMemo(() => {
    // SuperAdmin has all features
    if (user.role === 'SUPERADMIN') {
      return Object.fromEntries(
        Object.keys(FREE_FEATURES).map(k =>
          typeof FREE_FEATURES[k] === 'boolean' ? [k, true] : [k, 999999]
        )
      );
    }
    return { ...FREE_FEATURES, ...(user.planFeatures || {}) };
  }, [user]);

  // Check if a boolean feature is enabled
  const can = (feature) => {
    if (user.role === 'SUPERADMIN') return true;
    return features[feature] === true || features[feature] === undefined;
  };

  // Get a numeric limit
  const limits = (limitKey) => {
    if (user.role === 'SUPERADMIN') return 999999;
    return features[limitKey] ?? FREE_FEATURES[limitKey] ?? 0;
  };

  // Is subscription expired?
  const isExpired = useMemo(() => {
    if (!user.subscriptionExpiresAt) return false;
    return new Date(user.subscriptionExpiresAt) < new Date();
  }, [user.subscriptionExpiresAt]);

  // Days remaining
  const daysRemaining = useMemo(() => {
    if (!user.subscriptionExpiresAt) return 0;
    const ms = new Date(user.subscriptionExpiresAt).getTime() - Date.now();
    return Math.max(0, Math.ceil(ms / (1000 * 86400)));
  }, [user.subscriptionExpiresAt]);

  const planName     = user.planType || 'FREE';
  const isFree       = planName === 'FREE';
  const isSubscribed = !isFree && !isExpired;

  return {
    can,
    limits,
    planName,
    isFree,
    isExpired,
    isSubscribed,
    daysRemaining,
    features,
    user,
  };
}

export default useEntitlement;