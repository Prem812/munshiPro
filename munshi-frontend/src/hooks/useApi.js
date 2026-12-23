import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api/axiosConfig';

export const useProducts = (params = {}) => {
  return useQuery({
    queryKey: ['products', params],
    queryFn:  () => api.get('/products', { params }).then(r => r.data),
    staleTime: 1000 * 60 * 5,
  });
};

export const useLowStockProducts = () => {
  return useQuery({
    queryKey: ['products', 'low-stock'],
    queryFn:  () => api.get('/products/low-stock').then(r => r.data),
    staleTime: 1000 * 60 * 2,
  });
};

export const useAddProduct = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.post('/products', data).then(r => r.data),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ['products'] }),
  });
};

export const useUpdateProduct = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }) => api.put(`/products/${id}`, data).then(r => r.data),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ['products'] }),
  });
};

export const useDeleteProduct = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.delete(`/products/${id}`).then(r => r.data),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ['products'] }),
  });
};

export const useInvoices = (params = {}) => {
  return useQuery({
    queryKey: ['invoices', params],
    queryFn:  () => api.get('/invoices', { params }).then(r => r.data),
    staleTime: 1000 * 60 * 3,
  });
};

export const useCreateInvoice = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.post('/invoices', data).then(r => r.data),
    onSuccess:  () => {
      qc.invalidateQueries({ queryKey: ['invoices'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['products'] });
    },
  });
};

export const useCustomers = (params = {}) => {
  return useQuery({
    queryKey: ['customers', params],
    queryFn:  () => api.get('/customers/admin/all', { params }).then(r => r.data),
    staleTime: 1000 * 60 * 5,
  });
};

export const useCustomerLedger = (customerId) => {
  return useQuery({
    queryKey: ['customer-ledger', customerId],
    queryFn:  () => api.get(`/customers/admin/ledger/${customerId}`).then(r => r.data),
    enabled:  !!customerId,
    staleTime: 1000 * 60 * 2,
  });
};

export const useAddCustomer = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.post('/customers/admin/add', data).then(r => r.data),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ['customers'] }),
  });
};

export const useDashboard = () => {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn:  () => api.get('/invoices', { params: { limit: 5 } }).then(r => r.data),
    staleTime: 1000 * 60 * 2,
    refetchInterval: 1000 * 60 * 5,
  });
};

export const usePurchases = (params = {}) => {
  return useQuery({
    queryKey: ['purchases', params],
    queryFn:  () => api.get('/purchases', { params }).then(r => r.data),
    staleTime: 1000 * 60 * 5,
  });
};

export const useSuppliers = () => {
  return useQuery({
    queryKey: ['suppliers'],
    queryFn:  () => api.get('/purchases/suppliers').then(r => r.data),
    staleTime: 1000 * 60 * 10,
  });
};

export const useAddPurchase = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.post('/purchases', data).then(r => r.data),
    onSuccess:  () => {
      qc.invalidateQueries({ queryKey: ['purchases'] });
      qc.invalidateQueries({ queryKey: ['products'] });
    },
  });
};

export const useExpenses = (params = {}) => {
  return useQuery({
    queryKey: ['expenses', params],
    queryFn:  () => api.get('/expenses', { params }).then(r => r.data),
    staleTime: 1000 * 60 * 5,
  });
};

export const useAddExpense = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.post('/expenses', data).then(r => r.data),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ['expenses'] }),
  });
};

export const useDeleteExpense = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.delete(`/expenses/${id}`).then(r => r.data),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ['expenses'] }),
  });
};

export const useCoupons = () => {
  return useQuery({
    queryKey: ['coupons'],
    queryFn:  () => api.get('/coupons').then(r => r.data),
    staleTime: 1000 * 60 * 10,
  });
};

export const useCreateCoupon = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.post('/coupons', data).then(r => r.data),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ['coupons'] }),
  });
};

export const useDeleteCoupon = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.delete(`/coupons/${id}`).then(r => r.data),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ['coupons'] }),
  });
};

export const usePendingOrders = () => {
  return useQuery({
    queryKey: ['orders', 'pending'],
    queryFn:  () => api.get('/customers/admin/pending-orders').then(r => r.data),
    staleTime: 1000 * 30,
    refetchInterval: 1000 * 60,
  });
};

export const useApproveOrder = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderId) =>
      api.put(`/customers/admin/orders/${orderId}/approve`).then(r => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['invoices'] });
    },
  });
};

export const useSettings = () => {
  return useQuery({
    queryKey: ['settings'],
    queryFn:  () => api.get('/settings').then(r => r.data),
    staleTime: 1000 * 60 * 15,
  });
};

export const useUpdateSettings = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.put('/settings/config', data).then(r => r.data),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ['settings'] }),
  });
};

export const useEmployees = () => {
  return useQuery({
    queryKey: ['employees'],
    queryFn:  () => api.get('/employees').then(r => r.data),
    staleTime: 1000 * 60 * 5,
  });
};

export const useDailyAttendance = (date) => {
  return useQuery({
    queryKey: ['attendance', 'daily', date],
    queryFn:  () => api.get(`/employees/attendance/daily?date=${date}`).then(r => r.data),
    staleTime: 1000 * 60 * 2,
  });
};

export const useMonthlySalary = (month, year) => {
  return useQuery({
    queryKey: ['salary', month, year],
    queryFn:  () =>
      api.get(`/employees/salary/monthly?month=${month}&year=${year}`).then(r => r.data),
    staleTime: 1000 * 60 * 5,
  });
};

export const useNotifications = () => {
  return useQuery({
    queryKey: ['notifications'],
    queryFn:  () => api.get('/notifications/unread').then(r => r.data),
    staleTime: 0,
    refetchInterval: 30000, // 30 sec polling
  });
};

export const useStockMovements = (params = {}) => {
  return useQuery({
    queryKey: ['stock-movements', params],
    queryFn:  () => api.get('/products/movements', { params }).then(r => r.data),
    staleTime: 1000 * 60 * 3,
  });
};