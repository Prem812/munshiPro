// Backend address. Set VITE_API_URL in .env (see .env.example); no trailing slash.
// "/" = the server that sent this page, when the backend serves the app itself (npm run build:live).
const configured = import.meta.env.VITE_API_URL || 'http://localhost:3000';
export const API_BASE_URL = (configured === '/' ? window.location.origin : configured).replace(/\/+$/, '');
// Socket.IO connects to the server root, even when the REST API sits under a path such as /api.
export const SOCKET_URL = new URL(API_BASE_URL, window.location.href).origin;
