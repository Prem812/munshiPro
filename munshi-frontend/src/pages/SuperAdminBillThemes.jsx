import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Palette, Plus, Edit3, Trash2, RefreshCw, X, Save,
  FileText, CheckCircle2, Zap, Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';

const LAYOUT_OPTIONS = [
  { value: 'THERMAL', label: 'Thermal (72mm)', desc: 'Standard receipt printer' },
  { value: 'A4',      label: 'A4 Full Page',   desc: 'Professional invoice'     },
  { value: 'A5',      label: 'A5 Half Page',   desc: 'Compact invoice'          },
];

const FONT_OPTIONS = ['Courier New','Arial','Georgia','Trebuchet MS','Verdana'];

const PRESET_COLORS = [
  ['#1a1a1a','#000000'], ['#1e3a5f','#3b82f6'], ['#374151','#6366f1'],
  ['#1a1205','#d97706'], ['#0f3d2e','#10b981'], ['#2d1b69','#8b5cf6'],
];

function ThemePreview({ theme }) {
  const { primaryColor, accentColor, fontFamily, layout, name, footerText } = theme;
  const isThermal = layout === 'THERMAL';

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden"
      style={{ fontFamily, maxWidth: isThermal ? 240 : '100%' }}>
      {/* Header */}
      <div className="p-3 text-white text-center" style={{ background: primaryColor }}>
        <div className="font-black text-sm" style={{ letterSpacing: isThermal ? '1px' : '0' }}>
          SAMPLE SHOP
        </div>
        <div className="text-[10px] opacity-70 mt-0.5">GSTIN: 23XXXXX1234X1Z5</div>
        <div className="text-[10px] font-black mt-1 rounded px-2 py-0.5 inline-block"
          style={{ background: accentColor }}>
          {layout} INVOICE
        </div>
      </div>
      {/* Items */}
      <div className="p-2 text-[10px]">
        <div className="flex justify-between py-1 border-b border-dashed border-slate-200 dark:border-slate-700">
          <span className="font-bold text-slate-700 dark:text-slate-200">Item</span>
          <span className="font-bold text-slate-700 dark:text-slate-200">Total</span>
        </div>
        <div className="flex justify-between py-1">
          <span className="text-slate-600 dark:text-slate-300">Product A × 2</span>
          <span className="text-slate-800 dark:text-slate-100 font-bold">₹200</span>
        </div>
        <div className="flex justify-between py-1">
          <span className="text-slate-600 dark:text-slate-300">Product B × 1</span>
          <span className="text-slate-800 dark:text-slate-100 font-bold">₹150</span>
        </div>
        <div className="flex justify-between py-1 border-t border-slate-200 dark:border-slate-700 font-black"
          style={{ color: accentColor }}>
          <span>Grand Total</span><span>₹350</span>
        </div>
      </div>
      {/* Footer */}
      {footerText && (
        <div className="text-center text-[9px] py-2 border-t border-slate-100 dark:border-slate-700 text-slate-400">
          {footerText}
        </div>
      )}
    </div>
  );
}

const emptyTheme = {
  name: '', layout: 'THERMAL', description: '',
  primaryColor: '#1a1a1a', accentColor: '#3b82f6',
  fontFamily: 'Courier New', showLogo: false, showQr: true,
  footerText: 'Thank you! Powered by munshiPro', headerHtml: '', customCss: '',
};

function ThemeEditor({ theme, onClose, onSave }) {
  const [form, setForm] = useState(theme || { ...emptyTheme });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  return (
    <div className="fixed inset-0 bg-black/50 flex items-start justify-center p-4 z-50 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-3xl my-4">
        <div className="flex items-center justify-between p-5 border-b sticky top-0 bg-white dark:bg-slate-900 rounded-t-2xl">
          <h2 className="font-black text-slate-800 dark:text-slate-100 text-lg">{theme ? 'Edit Theme' : 'New Theme'}</h2>
          <button onClick={onClose}><X size={18} className="text-slate-400"/></button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 p-5">
          {/* Left: form */}
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Theme name *</label>
                <input value={form.name} onChange={e => set('name', e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400"
                  placeholder="Classic Thermal"/>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Layout *</label>
                <select value={form.layout} onChange={e => set('layout', e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400">
                  {LAYOUT_OPTIONS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Description</label>
              <input value={form.description || ''} onChange={e => set('description', e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400"
                placeholder="Standard 72mm receipt for thermal printers"/>
            </div>

            {/* Colors */}
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">Color scheme</label>
              <div className="flex gap-2 mb-2">
                {PRESET_COLORS.map(([p, a]) => (
                  <button key={p} onClick={() => { set('primaryColor', p); set('accentColor', a); }}
                    className={`w-8 h-8 rounded-lg border-2 transition-all overflow-hidden
                      ${form.primaryColor === p ? 'border-slate-800 scale-110' : 'border-transparent'}`}
                    title={`${p} / ${a}`}>
                    <div className="h-1/2" style={{ background: p }}/>
                    <div className="h-1/2" style={{ background: a }}/>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-500 dark:text-slate-400 mb-1 block">Header / primary</label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={form.primaryColor} onChange={e => set('primaryColor', e.target.value)}
                      className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer p-0.5"/>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{form.primaryColor}</span>
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 dark:text-slate-400 mb-1 block">Accent / total</label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={form.accentColor} onChange={e => set('accentColor', e.target.value)}
                      className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer p-0.5"/>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">{form.accentColor}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Font */}
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Font family</label>
              <select value={form.fontFamily} onChange={e => set('fontFamily', e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400">
                {FONT_OPTIONS.map(f => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
              </select>
            </div>

            {/* Toggles */}
            <div className="flex gap-4">
              {[
                { key: 'showLogo', label: 'Show logo'   },
                { key: 'showQr',   label: 'Show QR code' },
              ].map(({ key, label }) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form[key]} onChange={e => set(key, e.target.checked)}
                    className="w-4 h-4 rounded"/>
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
                </label>
              ))}
            </div>

            {/* Footer text */}
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Footer text</label>
              <input value={form.footerText || ''} onChange={e => set('footerText', e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400"
                placeholder="Thank you! Visit again."/>
            </div>
          </div>

          {/* Right: live preview */}
          <div>
            <p className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">Live preview</p>
            <ThemePreview theme={form}/>
          </div>
        </div>

        <div className="p-5 border-t flex gap-3">
          <button onClick={onClose} className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-bold">Cancel</button>
          <button onClick={() => onSave(form)}
            className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-black hover:bg-blue-700 flex items-center justify-center gap-2">
            <Save size={15}/> Save Theme
          </button>
        </div>
      </div>
    </div>
  );
}

export default function SuperAdminBillThemes() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [showNew, setShowNew] = useState(false);
  const [del,     setDel]     = useState(null);

  const { data: themes = [], isLoading } = useQuery({
    queryKey: ['sa-bill-themes'],
    queryFn:  () => api.get('/bill-themes').then(r => toList(r.data)),
  });

  const createMut = useMutation({
    mutationFn: (d) => api.post('/bill-themes', d),
    onSuccess: () => { toast.success('Theme created!'); qc.invalidateQueries({queryKey:['sa-bill-themes']}); setShowNew(false); },
    onError:   (e) => toast.error(e.response?.data?.message || 'Failed'),
  });
  const updateMut = useMutation({
    mutationFn: ({ id, data }) => api.put(`/bill-themes/${id}`, data),
    onSuccess: () => { toast.success('Theme updated!'); qc.invalidateQueries({queryKey:['sa-bill-themes']}); setEditing(null); },
    onError:   (e) => toast.error(e.response?.data?.message || 'Failed'),
  });
  const deleteMut = useMutation({
    mutationFn: (id) => api.delete(`/bill-themes/${id}`),
    onSuccess: () => { toast.success('Theme deleted'); qc.invalidateQueries({queryKey:['sa-bill-themes']}); setDel(null); },
    onError:   (e) => toast.error(e.response?.data?.message || 'Failed'),
  });
  const seedMut = useMutation({
    mutationFn: () => api.post('/bill-themes/seed'),
    onSuccess: (r) => { toast.success(r.data.message); qc.invalidateQueries({queryKey:['sa-bill-themes']}); },
    onError:   (e) => toast.error(e.response?.data?.message || 'Seed failed'),
  });

  const LAYOUT_COLORS = { THERMAL: '#374151', A4: '#1e3a5f', A5: '#3B6D11' };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Palette className="text-blue-600 dark:text-blue-400"/> Bill Theme Manager
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">Create and manage bill templates — admins choose from these</p>
        </div>
        <div className="flex gap-2">
          {themes.length === 0 && (
            <button onClick={() => seedMut.mutate()} disabled={seedMut.isPending}
              className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 disabled:opacity-50">
              {seedMut.isPending ? <RefreshCw size={14} className="animate-spin"/> : <Zap size={14}/>}
              Seed defaults
            </button>
          )}
          <button onClick={() => setShowNew(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700">
            <Plus size={16}/> New theme
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="text-center py-16"><RefreshCw className="animate-spin mx-auto text-slate-300" size={28}/></div>
      ) : themes.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl">
          <Palette size={40} className="mx-auto text-slate-200 mb-3"/>
          <p className="text-slate-500 dark:text-slate-400 font-medium">No themes yet</p>
          <p className="text-slate-400 text-sm mt-1">Click "Seed defaults" to add 4 starter themes</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {themes.map(theme => (
            <div key={theme.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden hover:shadow-md transition-shadow">
              {/* Color stripe */}
              <div className="h-1.5" style={{ background: theme.primaryColor }}/>
              <div className="p-4">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h3 className="font-black text-slate-800 dark:text-slate-100">{theme.name}</h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full text-white"
                        style={{ background: LAYOUT_COLORS[theme.layout] || '#374151' }}>
                        {theme.layout}
                      </span>
                      {theme.isActive && (
                        <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 px-2 py-0.5 rounded-full">
                          Active
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => setEditing(theme)}
                      className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600">
                      <Edit3 size={14}/>
                    </button>
                    <button onClick={() => setDel(theme)}
                      className="p-1.5 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg text-slate-400 hover:text-red-500">
                      <Trash2 size={14}/>
                    </button>
                  </div>
                </div>

                {theme.description && (
                  <p className="text-xs text-slate-400 mb-3">{theme.description}</p>
                )}

                {/* Color swatches */}
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-5 h-5 rounded-full border border-white shadow-sm" style={{ background: theme.primaryColor }}/>
                  <div className="w-5 h-5 rounded-full border border-white shadow-sm" style={{ background: theme.accentColor }}/>
                  <span className="text-[10px] text-slate-400 ml-1">{theme.fontFamily}</span>
                  <span className="ml-auto text-[10px] text-slate-400 flex items-center gap-1">
                    <Users size={10}/> {theme._count?.admins || 0} shops
                  </span>
                </div>

                <div className="flex gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                  {theme.showLogo && <span className="bg-slate-50 dark:bg-slate-800/50 px-2 py-0.5 rounded">Logo</span>}
                  {theme.showQr   && <span className="bg-slate-50 dark:bg-slate-800/50 px-2 py-0.5 rounded">QR</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Delete confirm */}
      {del && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-6 max-w-sm w-full text-center">
            <div className="w-12 h-12 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
              <Trash2 size={20} className="text-red-600 dark:text-red-400"/>
            </div>
            <h3 className="font-black text-slate-800 dark:text-slate-100 text-lg mb-2">Delete "{del.name}"?</h3>
            <p className="text-slate-500 dark:text-slate-400 text-sm mb-5">
              Admins using this theme will be reset to default. This cannot be undone.
            </p>
            <div className="flex gap-3">
              <button onClick={() => setDel(null)} className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl font-bold text-slate-600 dark:text-slate-300">Cancel</button>
              <button onClick={() => deleteMut.mutate(del.id)} disabled={deleteMut.isPending}
                className="flex-1 py-2.5 bg-red-600 text-white rounded-xl font-black hover:bg-red-700 disabled:opacity-50">
                {deleteMut.isPending ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showNew && (
        <ThemeEditor onClose={() => setShowNew(false)} onSave={(d) => createMut.mutate(d)}/>
      )}
      {editing && (
        <ThemeEditor theme={editing} onClose={() => setEditing(null)}
          onSave={(d) => updateMut.mutate({ id: editing.id, data: d })}/>
      )}
    </div>
  );
}