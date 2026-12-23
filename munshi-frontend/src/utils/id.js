/** One id per bill. The server saves a given id once, however often it arrives. (randomUUID is missing on plain http.) */
export const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 8)}`;
