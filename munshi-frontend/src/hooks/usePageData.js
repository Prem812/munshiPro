import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../api/axiosConfig';

export const useInventoryPage = (search = '', page = 1) => {
  return useQuery({
    queryKey: ['inventory-page', search, page],
    queryFn:  () => api.get('/products', {
      params: { search, page, limit: 50 }
    }).then(r => r.data),
    staleTime:    1000 * 60 * 5,
    placeholderData: (prev) => prev,
  });
};

export const useBillingProducts = (search = '') => {
  return useQuery({
    queryKey: ['billing-products', search],
    queryFn:  () => api.get('/products', {
      params: { search, limit: 100, inStock: true }
    }).then(r => r.data),
    staleTime: 1000 * 60 * 3,
    enabled:   search.length === 0 || search.length >= 2,
  });
};

export const useReportsPage = (dateFrom, dateTo) => {
  return useQuery({
    queryKey: ['reports', dateFrom, dateTo],
    queryFn:  () => api.get('/invoices', {
      params: { dateFrom, dateTo, limit: 1000 }
    }).then(r => r.data),
    staleTime: 1000 * 60 * 5,
    enabled:   !!(dateFrom && dateTo),
  });
};

export const useGstrData = (month, year, type = 'gstr1') => {
  return useQuery({
    queryKey: ['gst-return', type, month, year],
    queryFn:  () => api.get(`/gst-return/${type}`, {
      params: { month, year }
    }).then(r => r.data),
    staleTime: 1000 * 60 * 10,
    enabled:   !!(month && year),
  });
};

export const useCustomerDetail = (customerId) => {
  const invoicesQuery = useQuery({
    queryKey: ['customer-invoices', customerId],
    queryFn:  () => api.get(`/customers/${customerId}/invoices`).then(r => r.data),
    enabled:  !!customerId,
    staleTime: 1000 * 60 * 3,
  });

  const ledgerQuery = useQuery({
    queryKey: ['customer-ledger', customerId],
    queryFn:  () => api.get(`/customers/admin/ledger/${customerId}`).then(r => r.data),
    enabled:  !!customerId,
    staleTime: 1000 * 60 * 2,
  });

  return { invoicesQuery, ledgerQuery };
};
export const useCacheManager = () => {
  const qc = useQueryClient();

  return {
    clearProducts:     () => qc.invalidateQueries({ queryKey: ['products'] }),
    clearInvoices:     () => qc.invalidateQueries({ queryKey: ['invoices'] }),
    clearCustomers:    () => qc.invalidateQueries({ queryKey: ['customers'] }),
    clearDashboard:    () => qc.invalidateQueries({ queryKey: ['dashboard'] }),
    clearAll:          () => qc.clear(),
    prefetchProducts:  () => qc.prefetchQuery({
      queryKey: ['products'],
      queryFn:  () => api.get('/products').then(r => r.data),
    }),
  };
};