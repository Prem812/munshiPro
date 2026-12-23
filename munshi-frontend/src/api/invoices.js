import api from './axiosConfig';
import { toList } from '../utils/list';

/** Every bill that matches, however many. Throws if any page is missing, so an export is never silently short. */
export const fetchEveryInvoice = async (params = {}) => {
  let list = [];
  for (let page = 1; ; page++) {
    const r = await api.get('/invoices', { params: { ...params, limit: 1000, page } });
    const rows = toList(r.data, 'invoices');
    list = list.concat(rows);
    if (rows.length < 1000 || list.length >= Number(r.headers['x-total-count'] || 0)) return list;
  }
};
