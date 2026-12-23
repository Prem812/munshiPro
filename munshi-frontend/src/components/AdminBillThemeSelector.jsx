import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Palette, Check, RefreshCw, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';

const LAYOUT_BADGE = { THERMAL: 'bg-slate-100 text-slate-700', A4: 'bg-blue-100 text-blue-700', A5: 'bg-green-100 text-green-700' };

export default function AdminBillThemeSelector() {
  const qc = useQueryClient();

  const { data: themes = [], isLoading } = useQuery({
    queryKey: ['bill-themes-public'],
    queryFn:  () => api.get('/bill-themes/public').then(r => r.data),
    staleTime: 300000,
  });

  const { data: currentTheme } = useQuery({
    queryKey: ['my-bill-theme'],
    queryFn:  () => api.get('/bill-themes/my-theme').then(r => r.data),
    staleTime: 60000,
  });

  const selectMut = useMutation({
    mutationFn: (themeId) => api.put('/bill-themes/select', { themeId }),
    onSuccess: () => {
      toast.success('Bill theme select ho gaya!');
      qc.invalidateQueries({ queryKey: ['my-bill-theme'] });
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Select fail'),
  });

  if (isLoading) return (
    <div className="flex items-center gap-2 text-slate-400 py-4">
      <RefreshCw size={14} className="animate-spin"/> Loading themes...
    </div>
  );

  if (themes.length === 0) return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-center">
      <p className="text-slate-500 text-sm">Koi theme available nahi hai. SuperAdmin se contact karein.</p>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 mb-2">
        <Palette size={16} className="text-slate-500"/>
        <h4 className="font-bold text-slate-700 text-sm">Bill / Invoice theme</h4>
        {currentTheme && (
          <span className="ml-auto text-xs text-slate-400">
            Current: <strong className="text-slate-600">{currentTheme.name}</strong>
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Default option */}
        <button
          onClick={() => selectMut.mutate(null)}
          className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all
            ${!currentTheme
              ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
              : 'border-slate-200 hover:border-blue-300 hover:bg-blue-50/50'
            }`}>
          <div className="w-8 h-8 bg-slate-100 rounded-lg flex items-center justify-center flex-shrink-0">
            <FileIcon/>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-slate-800 text-sm">System default</p>
            <p className="text-[11px] text-slate-400">Standard thermal receipt</p>
          </div>
          {!currentTheme && <Check size={14} className="text-blue-600 flex-shrink-0"/>}
        </button>

        {themes.map(theme => {
          const isSelected = currentTheme?.id === theme.id;
          return (
            <button key={theme.id}
              onClick={() => selectMut.mutate(theme.id)}
              disabled={selectMut.isPending}
              className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all
                ${isSelected
                  ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
                  : 'border-slate-200 hover:border-blue-300 hover:bg-blue-50/50'
                }`}>
              {/* Color swatch */}
              <div className="w-8 h-8 rounded-lg flex-shrink-0 overflow-hidden border border-white shadow-sm">
                <div className="h-1/2" style={{ background: theme.primaryColor }}/>
                <div className="h-1/2" style={{ background: theme.accentColor }}/>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="font-bold text-slate-800 text-sm truncate">{theme.name}</p>
                  <span className={`text-[9px] font-black px-1.5 py-0.5 rounded uppercase ${LAYOUT_BADGE[theme.layout]||'bg-slate-100 text-slate-600'}`}>
                    {theme.layout}
                  </span>
                </div>
                {theme.description && (
                  <p className="text-[11px] text-slate-400 truncate">{theme.description}</p>
                )}
              </div>
              {isSelected
                ? <Check size={14} className="text-blue-600 flex-shrink-0"/>
                : <ChevronRight size={14} className="text-slate-300 flex-shrink-0"/>
              }
            </button>
          );
        })}
      </div>
    </div>
  );
}

function FileIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="3" y="1" width="10" height="14" rx="1.5" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1"/>
      <rect x="5" y="5" width="6" height="1" rx="0.5" fill="#94a3b8"/>
      <rect x="5" y="7.5" width="6" height="1" rx="0.5" fill="#94a3b8"/>
      <rect x="5" y="10" width="4" height="1" rx="0.5" fill="#94a3b8"/>
    </svg>
  );
}