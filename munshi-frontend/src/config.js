// Backend address. Set VITE_API_URL in .env (see .env.example); no trailing slash.
export const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
// Socket.IO connects to the server root, even when the REST API sits under a path such as /api.
export const SOCKET_URL = new URL(API_BASE_URL, window.location.href).origin;
