import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Users, Phone, MapPin, Plus, TrendingUp, RefreshCw,
  CheckCircle, Clock, XCircle, Calendar, ChevronRight,
  PhoneCall, Target, X
} from 'lucide-react';
import toast from 'react-hot-toast';
import api   from '../api/axiosConfig';
import { toList } from '../utils/list';

const STATUS_CONFIG = {
  NEW:            { label: 'New',            color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',   dot: '#3b82f6' },
  CONTACTED:      { label: 'Contacted',      color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400', dot: '#6366f1' },
  INTERESTED:     { label: 'Interested',     color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',  dot: '#f59e0b' },
  DEMO_SCHEDULED: { label: 'Demo Scheduled', color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400', dot: '#8b5cf6' },
  CONVERTED:      { label: 'Converted',      color: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',   dot: '#10b981' },
  CLOSED_LOST:    { label: 'Closed Lost',    color: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',       dot: '#ef4444' },
};

export default function CRM() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState('LEADS');
  const [filterStatus, setFilterStatus] = useState('');
  
  const [showAddModal, setShowAddModal] = useState(false);
  const [leadForm, setLeadForm] = useState({ name:'', mobile:'', email:'', firmName:'', city:'', state:'Madhya Pradesh', source:'', notes:'' });

  const [selectedLead, setSelectedLead] = useState(null);
  const [showCallModal, setShowCallModal] = useState(false);
  const [callForm, setCallForm] = useState({ duration: 5, notes: '', nextCallAt: '' });
  
  const [showMeetModal, setShowMeetModal] = useState(false);
  const [meetForm, setMeetForm] = useState({ scheduledAt: '', location: '', notes: '' });

  const { data: leads = [], isLoading, refetch } = useQuery({
    queryKey: ['crm-leads', filterStatus],
    queryFn:  () => api.get('/crm/leads', { params: { status: filterStatus || undefined } }).then(r => toList(r.data)),
    staleTime: 1000 * 60 * 2,
  });

  const { data: stats } = useQuery({
    queryKey: ['crm-stats'],
    queryFn:  () => api.get('/crm/dashboard').then(r => r.data),
    staleTime: 1000 * 60 * 2,
  });

  const addMut = useMutation({
    mutationFn: (d) => api.post('/crm/leads', d).then(r => r.data),
    onSuccess:  () => { toast.success('Lead added!'); setShowAddModal(false); qc.invalidateQueries({queryKey:['crm-leads']}); qc.invalidateQueries({queryKey:['crm-stats']}); },
  });

  const updateStatusMut = useMutation({
    mutationFn: ({ id, status }) => api.put(`/crm/leads/${id}`, { status }).then(r => r.data),
    onSuccess:  () => { toast.success('Status updated'); qc.invalidateQueries({queryKey:['crm-leads']}); qc.invalidateQueries({queryKey:['crm-stats']}); },
  });

  const callMut = useMutation({
    mutationFn: ({ leadId, data }) => api.post(`/crm/leads/${leadId}/calls`, data).then(r => r.data),
    onSuccess:  () => { toast.success('Call logged'); setShowCallModal(false); qc.invalidateQueries({queryKey:['crm-leads']}); },
  });

  const meetMut = useMutation({
    mutationFn: ({ leadId, data }) => api.post(`/crm/leads/${leadId}/meetings`, data).then(r => r.data),
    onSuccess:  () => { toast.success('Meeting scheduled'); setShowMeetModal(false); qc.invalidateQueries({queryKey:['crm-leads']}); },
  });

  const convertMut = useMutation({
    mutationFn: (id) => api.post(`/crm/leads/${id}/convert`).then(r => r.data),
    onSuccess:  () => { toast.success('Lead converted to Admin/Demo!'); qc.invalidateQueries({queryKey:['crm-leads']}); },
  });

  const statCards = [
    { title: 'Total Leads', value: stats?.totalLeads || 0, icon: Users, color: 'blue' },
    { title: 'Converted',   value: stats?.byStatus?.CONVERTED || 0, icon: CheckCircle, color: 'green' },
    { title: 'Demo Planned',value: stats?.byStatus?.DEMO_SCHEDULED || 0, icon: Clock, color: 'purple' },
    { title: 'Conversion Rate', value: `${stats?.conversionRate || 0}%`, icon: TrendingUp, color: 'amber' },
  ];

  const colorMap = { 
    blue:'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400', 
    amber:'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400', 
    purple:'bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-400', 
    green:'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800 text-green-700 dark:text-green-400', 
    teal:'bg-teal-50 dark:bg-teal-900/20 border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-400', 
    red:'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-700 dark:text-red-400' 
  };
  return (
    <div className="space-y-5 pb-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Target className="text-blue-600 dark:text-blue-400"/> CRM & Sales Hub
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">Manage leads, track calls, and schedule demos</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => refetch()} className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
            <RefreshCw size={15} className={`text-slate-500 dark:text-slate-400 ${isLoading ? 'animate-spin' : ''}`}/>
          </button>
          <button onClick={() => setShowAddModal(true)} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold transition-colors shadow-sm">
            <Plus size={14}/> Add Lead
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {statCards.map((c, i) => (
          <div key={i} className={`rounded-2xl border p-4 transition-colors ${colorMap[c.color]}`}>
            <div className="flex items-center justify-between mb-2 opacity-70">
              <p className="text-xs font-bold uppercase tracking-wider">{c.title}</p>
              <c.icon size={16}/>
            </div>
            <p className="text-2xl font-black">{c.value}</p>
          </div>
        ))}
      </div>
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-700">
        <button onClick={() => setActiveTab('LEADS')} className={`px-4 py-2.5 text-sm font-bold border-b-2 transition-all ${activeTab === 'LEADS' ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400' : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'}`}>All Leads</button>
        <button onClick={() => setActiveTab('PIPELINE')} className={`px-4 py-2.5 text-sm font-bold border-b-2 transition-all ${activeTab === 'PIPELINE' ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400' : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'}`}>Pipeline View</button>
      </div>
      {activeTab === 'LEADS' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm transition-colors">
          <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <h3 className="font-black text-slate-700 dark:text-slate-300">Leads Database</h3>
              <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="text-xs bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 outline-none transition-colors">
                <option value="">All Status</option>
                {Object.keys(STATUS_CONFIG).map(k => <option key={k} value={k}>{STATUS_CONFIG[k].label}</option>)}
              </select>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">{leads.length} records</span>
          </div>
          {isLoading ? <div className="py-10 text-center text-slate-400 dark:text-slate-500">Loading...</div> : 
           leads.length === 0 ? <div className="py-10 text-center text-slate-400 dark:text-slate-500">No leads found</div> : (
            <table className="w-full">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs font-black text-slate-500 dark:text-slate-400 uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">Contact Info</th>
                  <th className="px-4 py-3 text-left">Firm & Location</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Last Action</th>
                  <th className="px-4 py-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                {leads.map(lead => {
                  const sConf = STATUS_CONFIG[lead.status];
                  return (
                    <tr key={lead.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-800 dark:text-slate-100 text-sm">{lead.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">📞 {lead.mobile}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-700 dark:text-slate-300 text-sm">{lead.firmName || '—'}</p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase mt-0.5"><MapPin size={10} className="inline mr-0.5"/> {lead.city||'N/A'}, {lead.state}</p>
                      </td>
                      <td className="px-4 py-3">
                        <select value={lead.status} onChange={e => updateStatusMut.mutate({ id: lead.id, status: e.target.value })} className={`text-[10px] font-black rounded-full px-2 py-1 outline-none appearance-none cursor-pointer ${sConf.color}`}>
                          {Object.keys(STATUS_CONFIG).map(k => <option key={k} value={k}>{STATUS_CONFIG[k].label}</option>)}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                        {lead.calls?.[0] ? `Called: ${new Date(lead.calls[0].createdAt).toLocaleDateString()}` : 'No calls yet'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button onClick={()=>{setSelectedLead(lead);setShowCallModal(true);}} className="p-1.5 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg transition-colors" title="Log Call"><PhoneCall size={14}/></button>
                          <button onClick={()=>{setSelectedLead(lead);setShowMeetModal(true);}} className="p-1.5 bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 hover:bg-purple-100 dark:hover:bg-purple-900/50 rounded-lg transition-colors" title="Schedule Demo"><Calendar size={14}/></button>
                          {lead.status !== 'CONVERTED' && (
                            <button onClick={()=>convertMut.mutate(lead.id)} disabled={convertMut.isPending} className="p-1.5 bg-green-50 dark:bg-green-900/30 text-green-600 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/50 rounded-lg disabled:opacity-50 transition-colors" title="Convert to Account"><CheckCircle size={14}/></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
      {showAddModal && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.6)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:50}}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 w-full max-w-md shadow-2xl mx-4 transition-colors">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black text-slate-800 dark:text-slate-100">Add New Lead</h3>
              <button onClick={()=>setShowAddModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"><X size={18}/></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[{k:'name',l:'Contact Name',r:true},{k:'mobile',l:'Mobile',r:true},{k:'firmName',l:'Firm Name'},{k:'city',l:'City'},{k:'source',l:'Source (e.g. FB, Direct)'}].map(f => (
                <div key={f.k} className={f.k === 'firmName' || f.k === 'source' ? 'col-span-2' : ''}>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">{f.l} {f.r && <span className="text-red-500 dark:text-red-400">*</span>}</label>
                  <input type="text" value={leadForm[f.k]} onChange={e=>setLeadForm(p=>({...p,[f.k]:e.target.value}))} className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-500 dark:focus:border-blue-500 transition-colors"/>
                </div>
              ))}
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={()=>setShowAddModal(false)} className="flex-1 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">Cancel</button>
              <button onClick={()=>addMut.mutate(leadForm)} disabled={addMut.isPending || !leadForm.name || !leadForm.mobile} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-sm font-bold transition-colors">
                Save Lead
              </button>
            </div>
          </div>
        </div>
      )}
      {showCallModal && selectedLead && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.6)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:50}}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 w-full max-w-sm shadow-2xl mx-4 transition-colors">
            <h3 className="font-black text-slate-800 dark:text-slate-100 mb-1 flex items-center gap-2"><PhoneCall size={16}/> Log Call</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">with {selectedLead.name}</p>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Duration (minutes)</label>
                <input type="number" value={callForm.duration} onChange={e=>setCallForm(p=>({...p,duration:Number(e.target.value)}))} className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-500 dark:focus:border-blue-500 transition-colors"/>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Call Notes</label>
                <textarea value={callForm.notes} onChange={e=>setCallForm(p=>({...p,notes:e.target.value}))} rows={3} placeholder="Customer ki kya requirement hai..." className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-500 dark:focus:border-blue-500 resize-none transition-colors"/>
              </div>
            </div>
            <div className="flex gap-3 mt-4">
              <button onClick={()=>setShowCallModal(false)} className="flex-1 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">Cancel</button>
              <button onClick={()=>callMut.mutate({leadId:selectedLead.id,data:callForm})} disabled={callMut.isPending} className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-sm font-bold transition-colors">
                Save Call
              </button>
            </div>
          </div>
        </div>
      )}
      {showMeetModal && selectedLead && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.6)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:50}}>
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 w-full max-w-sm shadow-2xl mx-4 transition-colors">
            <h3 className="font-black text-slate-800 dark:text-slate-100 mb-1 flex items-center gap-2"><Calendar size={16}/> Schedule Demo</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">with {selectedLead.name}</p>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Date & Time *</label>
                <input type="datetime-local" value={meetForm.scheduledAt} onChange={e=>setMeetForm(p=>({...p,scheduledAt:e.target.value}))} className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-sm outline-none focus:border-purple-500 dark:focus:border-purple-500 transition-colors"/>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Location / Link</label>
                <input type="text" value={meetForm.location} onChange={e=>setMeetForm(p=>({...p,location:e.target.value}))} placeholder="Office address ya online link" className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-sm outline-none focus:border-purple-500 dark:focus:border-purple-500 transition-colors"/>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-1">Notes</label>
                <textarea value={meetForm.notes} onChange={e=>setMeetForm(p=>({...p,notes:e.target.value}))} placeholder="Demo plan, topics to cover..." rows={2} className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl px-3 py-2 text-sm outline-none focus:border-purple-500 dark:focus:border-purple-500 resize-none transition-colors"/>
              </div>
            </div>
            <div className="flex gap-3 mt-4">
              <button onClick={()=>setShowMeetModal(false)} className="flex-1 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">Cancel</button>
              <button onClick={()=>meetMut.mutate({leadId:selectedLead.id,data:meetForm})} disabled={meetMut.isPending||!meetForm.scheduledAt} className="flex-1 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-xl text-sm font-bold transition-colors">
                Schedule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}