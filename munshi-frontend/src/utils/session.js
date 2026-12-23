// One place for the logged-in user. App listens to AUTH_EVENT, so login/logout
// takes effect immediately (PIN lock, GST tabs, IP check) without a page reload.
export const AUTH_EVENT = 'munshi:auth-changed';

export const getUser = () => {
  try { return JSON.parse(localStorage.getItem('munshi_user') || '{}') || {}; }
  catch { return {}; }
};

export const getToken = () => localStorage.getItem('munshi_token');

const announce = () => window.dispatchEvent(new CustomEvent(AUTH_EVENT));

export const setSession = (token, user) => {
  localStorage.setItem('munshi_token', token);
  localStorage.setItem('munshi_user', JSON.stringify(user || {}));
  announce();
};

/** Logs out but keeps offline bills: never use localStorage.clear() for this. */
export const clearSession = () => {
  localStorage.removeItem('munshi_token');
  localStorage.removeItem('munshi_user');
  announce();
};

/**
 * Shop address for printed bills. The backend profile has no address field yet,
 * so it is kept on this device per login.
 */
const addressKey = () => `munshi_shop_address_${getUser().id || ''}`;
export const getShopAddress = () => { try { return localStorage.getItem(addressKey()) || ''; } catch { return ''; } };
export const setShopAddress = (v) => { try { localStorage.setItem(addressKey(), v.trim()); return true; } catch { return false; } };

/** Landing page for a user, including the first-login setup screens. */
export const homePath = (user = getUser()) => {
  switch (user?.role) {
    case 'SUPERADMIN': return '/superadmin';
    case 'CUSTOMER':   return user.requiresPasswordReset ? '/customer-onboarding' : '/customer-dashboard';
    case 'ADMIN':      return user.requiresPasswordReset ? '/onboarding' : '/dashboard';
    case 'EMPLOYEE':   return '/dashboard';
    default:           return '/';
  }
};
