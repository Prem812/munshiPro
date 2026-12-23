import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Users, Plus, Edit3, Trash2, RefreshCw, X, Shield,
  CheckCircle2, XCircle, Eye, EyeOff, Save,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';

const ROLE_COLORS = {
  SA_OWNER:   { bg: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400',   dot: 'bg-amber-500'   },
  SA_CRM:     { bg: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',     dot: 'bg-blue-500'    },
  SA_SUPPORT: { bg: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400',dot: 'bg-emerald-500' },
  SA_FINANCE: { bg: 'bg-violet-100 dark:bg-violet-900/30 text-violet-700 dark:text-violet-400', dot: 'bg-violet-500'  },
  SA_MANAGER: { bg: 'bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400',     dot: 'bg-rose-500'    },
};

const PERM_LABELS = {
  canCRM:       'CRM & Leads',
  canTickets:   'Support Tickets',
  canRevenue:   'Revenue & Billing',
  canShops:     'Manage Shops',
  canSettings:  'Settings',
  canEmployees: 'Manage SA Staff',
  canPlans:     'Subscription Plans',
};

const emptyForm = {
  name: '', mobile: '', email: '', password: '', saRole: 'SA_CRM', designation: '',
};

function EmployeeForm({ employee, roles, onClose, onSave }) {
  const [form,    setForm]    = useState(employee ? { ...employee, password: '' } : { ...emptyForm });
  const [showPwd, setShowPwd] = useState(false);
  const isEdit = !!employee;
  const selectedRole = roles.find(r => r.value === form.saRole);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700">
          <h2 className="font-black text-slate-800 dark:text-slate-100 text-lg">{isEdit ? 'Edit SA Employee' : 'Naya SA Employee'}</h2>
          <button onClick={onClose}><X size={18} className="text-slate-400"/></button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Full Name *</label>
              <input value={form.name} onChange={e => setForm(f => ({...f, name: e.target.value}))} className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400" placeholder="Rahul Sharma" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Mobile *</label>
              <input value={form.mobile} onChange={e => setForm(f => ({...f, mobile: e.target.value}))} disabled={isEdit} className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400 disabled:bg-slate-50" placeholder="9876543210" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Email</label>
              <input type="email" value={form.email || ''} onChange={e => setForm(f => ({...f, email: e.target.value}))} className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400" placeholder="rahul@company.com" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Designation</label>
              <input value={form.designation || ''} onChange={e => setForm(f => ({...f, designation: e.target.value}))} className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400" placeholder="CRM Executive" />
            </div>
          </div>

          {!isEdit && (
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Password *</label>
              <div className="relative">
                <input type={showPwd ? 'text' : 'password'} value={form.password} onChange={e => setForm(f => ({...f, password: e.target.value}))} className="w-full px-3 py-2.5 pr-10 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400" placeholder="Minimum 8 characters" />
                <button onClick={() => setShowPwd(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                  {showPwd ? <EyeOff size={15}/> : <Eye size={15}/>}
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">Role & Permissions *</label>
            <div className="space-y-2">
              {roles.map(role => (
                <button key={role.value} onClick={() => setForm(f => ({...f, saRole: role.value}))} className={`w-full flex items-start gap-3 p-3 rounded-xl border transition-all text-left ${form.saRole === role.value ? 'border-blue-400 bg-blue-50 dark:bg-blue-900/20' : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800' }`} >
                  <div className={`mt-0.5 w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${form.saRole === role.value ? 'border-blue-600 bg-blue-600' : 'border-slate-300 dark:border-slate-700'}`} >
                    {form.saRole === role.value && <div className="w-1.5 h-1.5 bg-white dark:bg-slate-900 rounded-full"/>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-xs font-black px-2 py-0.5 rounded-full ${ROLE_COLORS[role.value]?.bg || 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                        {role.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {Object.entries(role.permissions).filter(([k,v]) => k !== 'label' && v).map(([k]) => (
                        <span key={k} className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded-md font-medium">
                          {PERM_LABELS[k] || k}
                        </span>
                      ))}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="p-5 border-t flex gap-3">
          <button onClick={onClose} className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-bold">Cancel</button>
          <button onClick={() => onSave(form)} className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-black hover:bg-blue-700 flex items-center justify-center gap-2" >
            <Save size={15}/> {isEdit ? 'Save Changes' : 'Create Employee'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function SuperAdminEmployees() {
  const qc        = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editing,  setEditing]  = useState(null);
  const [deleting, setDeleting] = useState(null);

  const { data: employees = [], isLoading } = useQuery({
    queryKey: ['sa-employees'],
    queryFn:  () => api.get('/sa-employees').then(r => toList(r.data)),
  });

  const { data: roles = [] } = useQuery({
    queryKey: ['sa-roles'],
    queryFn:  () => api.get('/sa-employees/roles').then(r => toList(r.data)),
  });

  const createMut = useMutation({
    mutationFn: (data) => api.post('/sa-employees', data),
    onSuccess: () => {
      toast.success('SA Employee ban gaya!');
      qc.invalidateQueries({ queryKey: ['sa-employees'] });
      setShowForm(false);
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Create fail'),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, data }) => api.put(`/sa-employees/${id}`, data),
    onSuccess: () => {
      toast.success('Update ho gaya!');
      qc.invalidateQueries({ queryKey: ['sa-employees'] });
      setEditing(null);
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Update fail'),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api.delete(`/sa-employees/${id}`),
    onSuccess: () => {
      toast.success('Employee delete ho gaya');
      qc.invalidateQueries({ queryKey: ['sa-employees'] });
      setDeleting(null);
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Delete fail'),
  });

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2"><Users className="text-blue-600 dark:text-blue-400"/> SA Team</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">SuperAdmin ke role-based employees</p>
        </div>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700" >
          <Plus size={16}/> Add Employee
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {roles.map(r => (
          <div key={r.value} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${ROLE_COLORS[r.value]?.bg || 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
            <div className={`w-1.5 h-1.5 rounded-full ${ROLE_COLORS[r.value]?.dot || 'bg-slate-400'}`}/>
            {r.label}
          </div>
        ))}
      </div>
      {isLoading ? (
        <div className="text-center py-12"><RefreshCw className="animate-spin mx-auto text-slate-300" size={28}/></div>
      ) : employees.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl">
          <Users size={40} className="mx-auto text-slate-200 mb-3"/>
          <p className="text-slate-500 dark:text-slate-400 font-medium">Koi SA employee nahi</p>
          <p className="text-slate-400 text-sm mt-1">CRM, Support aur Finance ke liye alag accounts banao</p>
          <button onClick={() => setShowForm(true)} className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700">Pehla Employee Banao</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {employees.map(emp => {
            const roleColor = ROLE_COLORS[emp.saRole] || ROLE_COLORS['SA_CRM'];
            const perms     = emp.permissions || {};

            return (
              <div key={emp.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg font-black ${roleColor.bg}`}>
                      {(emp.name || '?').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-black text-slate-800 dark:text-slate-100">{emp.name}</p>
                      <p className="text-slate-500 dark:text-slate-400 text-xs">{emp.mobile}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setEditing(emp)} className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600" ><Edit3 size={14}/></button>
                    <button onClick={() => setDeleting(emp)} className="p-1.5 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg text-slate-400 hover:text-red-500" ><Trash2 size={14}/></button>
                  </div>
                </div>

                <div className="flex items-center gap-2 mb-3">
                  <span className={`text-xs font-black px-2.5 py-1 rounded-full ${roleColor.bg}`}>{emp.roleLabel || emp.saRole}</span>
                  {emp.email && (
                    <span className="text-xs text-slate-400 truncate">{emp.email}</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {Object.entries(PERM_LABELS).map(([key, label]) => (
                    <div key={key} className={`flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-lg ${perms[key] ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400' : 'bg-slate-50 dark:bg-slate-800/50 text-slate-400' }`} >
                      {perms[key]
                        ? <CheckCircle2 size={10} className="text-emerald-500 flex-shrink-0"/>
                        : <XCircle size={10} className="text-slate-300 flex-shrink-0"/>
                      }
                      <span className="truncate">{label}</span>
                    </div>
                  ))}
                </div>

                <p className="text-[10px] text-slate-400 mt-3">Added {new Date(emp.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
              </div>
            );
          })}
        </div>
      )}
      {deleting && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-6 max-w-sm w-full text-center">
            <div className="w-12 h-12 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
              <Trash2 size={20} className="text-red-600 dark:text-red-400"/>
            </div>
            <h3 className="font-black text-slate-800 dark:text-slate-100 text-lg mb-2">Delete {deleting.name}?</h3>
            <p className="text-slate-500 dark:text-slate-400 text-sm mb-5">Yeh account permanently delete ho jayega. Undo nahi ho sakta.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleting(null)} className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl font-bold text-slate-600 dark:text-slate-300">Cancel</button>
              <button onClick={() => deleteMut.mutate(deleting.id)} disabled={deleteMut.isPending} className="flex-1 py-2.5 bg-red-600 text-white rounded-xl font-black hover:bg-red-700 disabled:opacity-50" >
                {deleteMut.isPending ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {(showForm || editing) && (
        <EmployeeForm
          employee={editing}
          roles={roles}
          onClose={() => { setShowForm(false); setEditing(null); }}
          onSave={(data) => editing
            ? updateMut.mutate({ id: editing.id, data })
            : createMut.mutate(data)
          }
        />
      )}
    </div>
  );
}