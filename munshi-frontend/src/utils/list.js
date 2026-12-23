/**
 * Always get an array out of an API response.
 * Endpoints answer either with a plain array or with a wrapper such as
 * { data: [...] } / { products: [...] }. Without this a wrapped or empty
 * response reaches `.map()` / `.filter()` and the whole page goes blank.
 */
export const toList = (data, key) => {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  for (const k of [key, 'data', 'items', 'results', 'rows']) {
    if (k && Array.isArray(data[k])) return data[k];
  }
  return [];
};
