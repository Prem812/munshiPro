import React, { useState, useEffect } from 'react';
import {
  Store, Plus, ShieldCheck, X, Zap, Calendar, PowerOff,
  Eye, EyeOff, Loader2, Hash, Phone, Lock, User,
  AlertTriangle, Shield, CheckCircle, MessageSquare, Mail,
  WifiOff, Wifi
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { localDate } from '../utils/date';
import { toList } from '../utils/list';

const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

const ManageShops = () => {
  const [shops, setShops]         = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const [showRechargeModal, setShowRechargeModal] = useState(false);
  const [selectedShop, setSelectedShop]           = useState(null);
  const [rechargeData, setRechargeData]           = useState({ expiryDate: '', planType: 'MONTHLY', method: 'QUICK' });

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createLoading, setCreateLoading]     = useState(false);
  const [showPass, setShowPass]               = useState(false);
  const [newAdmin, setNewAdmin]               = useState({ mobile: '', password: '', firmPrefix: '', email: '', name: '' });

  const [showStopModal, setShowStopModal]   = useState(false);
  const [stopStep, setStopStep]             = useState('confirm');
  const [otpValue, setOtpValue]             = useState('');
  const [sessionOtp, setSessionOtp]         = useState('');
  const [otpError, setOtpError]             = useState('');
  const [otpSending, setOtpSending]         = useState(false);
  const [isMaintenance, setIsMaintenance]   = useState(false);
  const [maintenanceLoading, setMaintenanceLoading] = useState(true);

  useEffect(() => {
    fetchShops();
    fetchMaintenanceStatus();
  }, []);

  const fetchMaintenanceStatus = async () => {
    try {
      const res = await api.get('/users/maintenance');
      setIsMaintenance(res.data.enabled ?? false);
    } catch { setIsMaintenance(false); }
    finally { setMaintenanceLoading(false); }
  };

  const fetchShops = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/users/admins');
      setShops(toList(res.data, 'admins'));
    } catch { toast.error('Failed to load shops'); }
    finally { setIsLoading(false); }
  };

  const toggleStatus = async (id, currentStatus) => {
    try {
      await api.patch(`/users/admin/${id}/status`, { status: !currentStatus });
      toast.success(`Shop ${!currentStatus ? 'Activated' : 'Stopped'}`);
      fetchShops();
    } catch { toast.error('Status update failed'); }
  };

  const handleRecharge = async (e) => {
    e.preventDefault();
    let finalDate = rechargeData.expiryDate;
    if (rechargeData.method === 'QUICK') {
      const d = new Date();
      d.setDate(d.getDate() + (rechargeData.planType === 'MONTHLY' ? 30 : 365));
      finalDate = localDate(d);
    }
    try {
      await api.put(`/users/admin/${selectedShop.id}/subscription`, { expiryDate: finalDate, planType: rechargeData.planType });
      toast.success('Recharged!');
      setShowRechargeModal(false);
      fetchShops();
    } catch { toast.error('Failed'); }
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    if (newAdmin.mobile.length !== 10)  return toast.error('Mobile must be exactly 10 digits');
    if (newAdmin.password.length < 6)   return toast.error('Password min 6 characters');
    if (newAdmin.firmPrefix.length < 2) return toast.error('Firm prefix min 2 characters');
    if (newAdmin.email && !/^[^@]+@[^@]+\.[^@]+$/.test(newAdmin.email)) return toast.error('Invalid email address');
    setCreateLoading(true);
    try {
      await api.post('/users/admin', newAdmin);
      toast.success('Admin created! Share credentials with them.');
      setShowCreateModal(false);
      setNewAdmin({ mobile: '', password: '', firmPrefix: '', email: '', name: '' });
      fetchShops();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create admin');
    } finally { setCreateLoading(false); }
  };

  const handleSendOtp = async () => {
    setOtpSending(true);
    setOtpError('');
    const otp = generateOTP();
    setSessionOtp(otp);
    try {
      await api.post('/users/superadmin/send-otp', { otp, action: isMaintenance ? 'RESUME' : 'STOP' });
      toast.success('OTP sent via WhatsApp & Email!');
      setStopStep('verify');
    } catch {
      if (import.meta.env.DEV) {
        toast(`Dev mode — OTP: ${otp}`, { icon: '🔑', duration: 10000 });
        setStopStep('verify');
      } else {
        setSessionOtp('');
        toast.error('OTP nahi bheja ja saka. Thodi der baad try karein.');
      }
    } finally { setOtpSending(false); }
  };

  const handleVerifyOtp = async () => {
    if (!sessionOtp || otpValue.trim() !== sessionOtp) {
      setOtpError('Wrong OTP. Please try again.');
      setOtpValue('');
      return;
    }
    try {
      const newMode = !isMaintenance;
      await api.patch('/users/superadmin/maintenance', { enabled: newMode });
      setIsMaintenance(newMode);
      setStopStep('done');
      setTimeout(() => {
        setShowStopModal(false);
        setStopStep('confirm');
        setOtpValue('');
        setSessionOtp('');
      }, 2200);
    } catch { toast.error('Failed to toggle maintenance'); }
  };

  const openStopModal = () => {
    setStopStep('confirm');
    setOtpValue('');
    setOtpError('');
    setSessionOtp('');
    setShowStopModal(true);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto transition-colors">

      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 transition-colors">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-600 dark:bg-blue-500 text-white rounded-xl transition-colors"><Store size={22}/></div>
          <div>
            <h1 className="text-xl font-black text-slate-800 dark:text-slate-100 transition-colors">Manage Shops</h1>
            <p className="text-slate-400 dark:text-slate-500 text-xs mt-0.5 transition-colors">{isLoading ? 'Loading...' : `${shops.length} registered shops`}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {isMaintenance && (
            <div className="flex items-center gap-2 bg-orange-50 dark:bg-orange-900/30 border border-orange-200 dark:border-orange-800/50 text-orange-700 dark:text-orange-400 px-3 py-1.5 rounded-xl text-xs font-black animate-pulse transition-colors">
              <WifiOff size={13}/> MAINTENANCE ON
            </div>
          )}
          <button onClick={openStopModal} disabled={maintenanceLoading}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-sm shadow-sm transition-all ${
              isMaintenance ? 'bg-emerald-500 hover:bg-emerald-600 text-white' : 'bg-orange-500 hover:bg-orange-600 text-white'
            } disabled:opacity-50`}>
            {isMaintenance ? <><Wifi size={16}/> Resume Services</> : <><WifiOff size={16}/> Stop Services</>}
          </button>
          <button onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white px-4 py-2.5 rounded-xl font-black text-sm shadow-sm transition-all">
            <Plus size={18}/> Create Admin
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 uppercase text-[10px] font-black tracking-widest border-b border-slate-100 dark:border-slate-800 transition-colors">
              <tr>
                <th className="p-4">Firm / Owner</th>
                <th className="p-4">Mobile</th>
                <th className="p-4">Plan</th>
                <th className="p-4">Validity</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-center">Recharge</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 transition-colors">
              {isLoading ? (
                <tr><td colSpan={6} className="py-20 text-center">
                  <Loader2 className="animate-spin text-blue-500 mx-auto mb-2" size={30}/>
                  <p className="text-slate-400 dark:text-slate-500 text-xs font-bold transition-colors">Loading...</p>
                </td></tr>
              ) : shops.length === 0 ? (
                <tr><td colSpan={6} className="py-20 text-center">
                  <Store size={40} className="text-slate-200 dark:text-slate-700 mx-auto mb-3 transition-colors"/>
                  <p className="text-slate-400 dark:text-slate-500 font-bold text-sm transition-colors">No shops yet. Create your first admin!</p>
                </td></tr>
              ) : shops.map(shop => {
                const hasExpiry = !!shop.subscriptionExpiresAt;
                const expiry    = hasExpiry ? new Date(shop.subscriptionExpiresAt) : new Date();
                const isExpired = hasExpiry && new Date() > expiry;
                const daysLeft  = Math.ceil((expiry - new Date()) / 86400000);
                return (
                  <tr key={shop.id} className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors ${!shop.isSubscriptionActive ? 'bg-red-50/20 dark:bg-red-900/10' : ''}`}>
                    <td className="p-4">
                      <p className="font-black text-slate-800 dark:text-slate-100 transition-colors">{shop.firmName || <span className="text-slate-400 dark:text-slate-500 italic font-medium">Pending Setup</span>}</p>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 transition-colors">{shop.name || 'Not set'}</p>
                    </td>
                    <td className="p-4 font-mono font-bold text-slate-600 dark:text-slate-400 text-sm transition-colors">{shop.mobile}</td>
                    <td className="p-4">
                      <span className={`text-[10px] font-black px-2.5 py-1 rounded-full border transition-colors ${
                        shop.planType === 'YEARLY' ? 'bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400 border-purple-100 dark:border-purple-800/50' :
                        shop.planType === 'MONTHLY' ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 border-blue-100 dark:border-blue-800/50' :
                        'bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'}`}>{shop.planType || 'TRIAL'}</span>
                    </td>
                    <td className="p-4">
                      <p className={`font-bold text-sm flex items-center gap-1 transition-colors ${isExpired ? 'text-red-500 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        <Calendar size={13}/> {hasExpiry ? expiry.toLocaleDateString('en-IN') : '—'}
                      </p>
                      <p className={`text-[10px] font-bold mt-0.5 transition-colors ${isExpired ? 'text-red-400 dark:text-red-500' : daysLeft <= 7 ? 'text-amber-500 dark:text-amber-400' : 'text-slate-400 dark:text-slate-500'}`}>
                        {!hasExpiry ? 'No expiry set' : isExpired ? 'EXPIRED' : `${daysLeft}d left`}
                      </p>
                    </td>
                    <td className="p-4">
                      <button onClick={() => toggleStatus(shop.id, shop.isSubscriptionActive)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase border transition-all ${
                          shop.isSubscriptionActive ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                          : 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800/50 hover:bg-red-100 dark:hover:bg-red-900/50'}`}>
                        {shop.isSubscriptionActive ? <><ShieldCheck size={11}/> Running</> : <><PowerOff size={11}/> Stopped</>}
                      </button>
                    </td>
                    <td className="p-4 text-center">
                      <button onClick={() => { setSelectedShop(shop); setShowRechargeModal(true); }}
                        className="bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg font-black text-xs flex items-center gap-1 mx-auto transition-colors">
                        <Zap size={13}/> Recharge
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE ADMIN MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 transition-colors">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden transition-colors">
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700 p-6 text-white flex justify-between items-start transition-colors">
              <div>
                <h2 className="text-xl font-black flex items-center gap-2"><Shield size={20}/> Create New Admin</h2>
                <p className="text-blue-200 dark:text-blue-300 text-xs mt-1 transition-colors">7-day free trial starts automatically</p>
              </div>
              <button onClick={() => setShowCreateModal(false)} className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"><X size={20}/></button>
            </div>
            <form onSubmit={handleCreateAdmin} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest transition-colors">Mobile Number *</label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-3.5 text-slate-400 dark:text-slate-500 transition-colors" size={15}/>
                  <input type="tel" required maxLength={10} value={newAdmin.mobile}
                    onChange={e => setNewAdmin({ ...newAdmin, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                    placeholder="10-digit mobile number"
                    className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500 dark:focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 font-bold font-mono text-slate-700 dark:text-slate-200 text-sm transition-colors"/>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest transition-colors">Invoice Prefix *</label>
                <div className="relative">
                  <Hash className="absolute left-3.5 top-3.5 text-slate-400 dark:text-slate-500 transition-colors" size={15}/>
                  <input type="text" required minLength={2} maxLength={5} value={newAdmin.firmPrefix}
                    onChange={e => setNewAdmin({ ...newAdmin, firmPrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) })}
                    placeholder="e.g. MUN, RAJ, ABC"
                    className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500 dark:focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 font-black tracking-widest text-slate-700 dark:text-slate-200 text-sm uppercase transition-colors"/>
                </div>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 ml-1 transition-colors">Bills: <strong className="dark:text-slate-400">{newAdmin.firmPrefix||'PREFIX'}-1001</strong>, <strong className="dark:text-slate-400">{newAdmin.firmPrefix||'PREFIX'}-1002</strong>...</p>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest transition-colors">Temporary Password *</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3.5 text-slate-400 dark:text-slate-500 transition-colors" size={15}/>
                  <input type={showPass ? 'text' : 'password'} required minLength={6} value={newAdmin.password}
                    onChange={e => setNewAdmin({ ...newAdmin, password: e.target.value })}
                    placeholder="Min 6 characters"
                    className="w-full pl-10 pr-12 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500 dark:focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 font-bold text-slate-700 dark:text-slate-200 text-sm transition-colors"/>
                  <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-3.5 top-3.5 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
                    {showPass ? <EyeOff size={15}/> : <Eye size={15}/>}
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 ml-1 transition-colors">Admin must change this on first login.</p>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest transition-colors">Admin Name (Optional)</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-3.5 text-slate-400 dark:text-slate-500 transition-colors" size={15}/>
                  <input type="text" value={newAdmin.name}
                    onChange={e => setNewAdmin({ ...newAdmin, name: e.target.value })}
                    placeholder="e.g. Ramesh Sharma"
                    className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500 dark:focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 text-slate-700 dark:text-slate-200 text-sm transition-colors"/>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest transition-colors">Email Address <span className="text-indigo-500 dark:text-indigo-400">(Sends Welcome Mail)</span></label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3.5 text-slate-400 dark:text-slate-500 transition-colors" size={15}/>
                  <input type="email" value={newAdmin.email}
                    onChange={e => setNewAdmin({ ...newAdmin, email: e.target.value })}
                    placeholder="admin@example.com"
                    className="w-full pl-10 pr-4 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500 dark:focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 text-slate-700 dark:text-slate-200 text-sm transition-colors"/>
                </div>
                <p className="text-[10px] text-indigo-500 dark:text-indigo-400 ml-1 font-bold transition-colors">📧 Login credentials will be auto-emailed if provided.</p>
              </div>
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/50 rounded-xl p-3 flex gap-2 items-start transition-colors">
                <AlertTriangle size={14} className="text-amber-500 dark:text-amber-400 shrink-0 mt-0.5 transition-colors"/>
                <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-relaxed transition-colors">Share credentials directly with the admin. They will set up their shop profile on first login.</p>
              </div>
              <button type="submit" disabled={createLoading}
                className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-600 dark:to-indigo-600 disabled:from-slate-400 disabled:to-slate-400 dark:disabled:from-slate-700 dark:disabled:to-slate-700 text-white py-3.5 rounded-2xl font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-100 dark:shadow-none transition-colors">
                {createLoading ? <><Loader2 size={18} className="animate-spin"/> Creating...</> : <><Plus size={18}/> Create Admin Account</>}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* RECHARGE MODAL */}
      {showRechargeModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 transition-colors">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden transition-colors">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center transition-colors">
              <div>
                <p className="font-black text-slate-800 dark:text-slate-100 transition-colors">Recharge Subscription</p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 transition-colors">{selectedShop?.firmName || selectedShop?.mobile}</p>
              </div>
              <button onClick={() => setShowRechargeModal(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 rounded-xl transition-colors"><X size={18}/></button>
            </div>
            <form onSubmit={handleRecharge} className="p-6 space-y-4">
              <div className="flex gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl transition-colors">
                {['QUICK','MANUAL'].map(m => (
                  <button key={m} type="button" onClick={() => setRechargeData({...rechargeData, method: m})}
                    className={`flex-1 py-2 text-xs font-black rounded-lg transition-all ${rechargeData.method===m ? 'bg-white dark:bg-slate-700 shadow text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'}`}>
                    {m==='QUICK' ? 'Quick' : 'Custom Date'}
                  </button>
                ))}
              </div>
              {rechargeData.method==='QUICK' ? (
                <select value={rechargeData.planType} onChange={e => setRechargeData({...rechargeData, planType: e.target.value})}
                  className="w-full p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl font-bold outline-none focus:border-blue-500 dark:focus:border-blue-400 transition-colors">
                  <option value="MONTHLY">+30 Days (Monthly)</option>
                  <option value="YEARLY">+365 Days (Yearly)</option>
                </select>
              ) : (
                <input type="date" value={rechargeData.expiryDate} onChange={e => setRechargeData({...rechargeData, expiryDate: e.target.value})}
                  className="w-full p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-xl font-bold outline-none focus:border-blue-500 dark:focus:border-blue-400 transition-colors dark:[color-scheme:dark]" required/>
              )}
              <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white font-black py-3 rounded-2xl transition-colors flex items-center justify-center gap-2">
                <Zap size={16}/> Update Validity
              </button>
            </form>
          </div>
        </div>
      )}

      {/* STOP SERVICES MODAL */}
      {showStopModal && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 transition-colors">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden transition-colors">

            {stopStep === 'confirm' && (
              <>
                <div className={`p-8 text-white text-center transition-colors ${isMaintenance ? 'bg-gradient-to-br from-emerald-500 to-green-600 dark:from-emerald-600 dark:to-green-700' : 'bg-gradient-to-br from-orange-500 to-red-600 dark:from-orange-600 dark:to-red-700'}`}>
                  <div className="w-20 h-20 bg-white/20 rounded-2xl flex items-center justify-center mx-auto mb-5">
                    {isMaintenance ? <Wifi size={40}/> : <WifiOff size={40}/>}
                  </div>
                  <h2 className="text-2xl font-black">{isMaintenance ? 'Resume Services?' : 'Stop All Services?'}</h2>
                  <p className="text-white/80 text-sm mt-2">{isMaintenance ? 'Bring the website back online for all users.' : 'Customers will see a maintenance message. Admin panel stays accessible.'}</p>
                </div>
                <div className="p-6 space-y-4">
                  {!isMaintenance && (
                    <div className="bg-orange-50 dark:bg-orange-900/20 border border-orange-100 dark:border-orange-800/50 rounded-2xl p-4 transition-colors">
                      <p className="text-sm font-black text-orange-800 dark:text-orange-400 flex items-center gap-2 mb-2 transition-colors"><AlertTriangle size={15}/> What happens:</p>
                      <ul className="text-xs text-orange-700 dark:text-orange-300 space-y-1 ml-4 list-disc transition-colors">
                        <li>Customers see: "Website under maintenance, please wait"</li>
                        <li>Admin dashboard continues working normally</li>
                        <li>Resume anytime with another OTP</li>
                      </ul>
                    </div>
                  )}
                  <p className="text-sm text-slate-500 dark:text-slate-400 text-center transition-colors">OTP will be sent to your <strong className="text-emerald-600 dark:text-emerald-400 transition-colors">WhatsApp</strong> and <strong className="text-blue-600 dark:text-blue-400 transition-colors">Email</strong></p>
                  <div className="flex gap-3">
                    <button onClick={() => setShowStopModal(false)} className="flex-1 py-3.5 border-2 border-slate-200 dark:border-slate-700 rounded-2xl font-black text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">Cancel</button>
                    <button onClick={handleSendOtp} disabled={otpSending}
                      className={`flex-1 py-3.5 rounded-2xl font-black text-white flex items-center justify-center gap-2 disabled:opacity-60 transition-colors ${isMaintenance ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-orange-500 hover:bg-orange-600'}`}>
                      {otpSending ? <><Loader2 size={16} className="animate-spin"/> Sending...</> : <><MessageSquare size={16}/> Send OTP</>}
                    </button>
                  </div>
                </div>
              </>
            )}

            {stopStep === 'verify' && (
              <div className="p-8 space-y-6">
                <div className="text-center">
                  <div className="w-20 h-20 bg-blue-50 dark:bg-blue-900/30 rounded-2xl flex items-center justify-center mx-auto mb-4 transition-colors">
                    <Shield size={38} className="text-blue-600 dark:text-blue-400 transition-colors"/>
                  </div>
                  <h2 className="text-xl font-black text-slate-800 dark:text-slate-100 transition-colors">Enter OTP</h2>
                  <p className="text-slate-500 dark:text-slate-400 text-sm mt-2 transition-colors">Sent to your WhatsApp & Email</p>
                  <div className="flex justify-center gap-3 mt-3">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-100 dark:border-emerald-800/50 px-3 py-1.5 rounded-full transition-colors"><MessageSquare size={12}/> WhatsApp</span>
                    <span className="flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 border border-blue-100 dark:border-blue-800/50 px-3 py-1.5 rounded-full transition-colors"><Mail size={12}/> Email</span>
                  </div>
                </div>
                <div className="space-y-2">
                  <input type="text" maxLength={6} autoFocus value={otpValue}
                    onChange={e => { setOtpValue(e.target.value.replace(/\D/g,'').slice(0,6)); setOtpError(''); }}
                    placeholder="● ● ● ● ● ●"
                    className={`w-full bg-white dark:bg-slate-900 text-center text-3xl font-black tracking-[0.6em] py-5 border-2 rounded-2xl outline-none transition-all ${otpError ? 'border-red-400 dark:border-red-600 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400' : 'border-slate-200 dark:border-slate-700 focus:border-blue-500 dark:focus:border-blue-400 text-slate-800 dark:text-slate-100'}`}/>
                  {otpError && <p className="text-red-500 dark:text-red-400 text-xs text-center font-bold transition-colors">{otpError}</p>}
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setStopStep('confirm')} className="flex-1 py-3.5 border-2 border-slate-200 dark:border-slate-700 rounded-2xl font-black text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">Back</button>
                  <button onClick={handleVerifyOtp} disabled={otpValue.length !== 6}
                    className="flex-1 py-3.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white rounded-2xl font-black flex items-center justify-center gap-2 transition-colors">
                    <CheckCircle size={16}/> Verify & Confirm
                  </button>
                </div>
                <p className="text-center text-xs text-slate-400 dark:text-slate-500 transition-colors">Didn't receive? <button onClick={handleSendOtp} className="text-blue-600 dark:text-blue-400 font-black hover:underline transition-colors">Resend OTP</button></p>
              </div>
            )}

            {stopStep === 'done' && (
              <div className="p-14 text-center">
                <div className={`w-24 h-24 rounded-3xl flex items-center justify-center mx-auto mb-6 transition-colors ${isMaintenance ? 'bg-orange-100 dark:bg-orange-900/30' : 'bg-emerald-100 dark:bg-emerald-900/30'}`}>
                  <CheckCircle size={52} className={`transition-colors ${isMaintenance ? 'text-orange-500 dark:text-orange-400' : 'text-emerald-500 dark:text-emerald-400'}`}/>
                </div>
                <h2 className="text-2xl font-black text-slate-800 dark:text-slate-100 transition-colors">{isMaintenance ? 'Maintenance Mode ON!' : 'Services Resumed!'}</h2>
                <p className="text-slate-500 dark:text-slate-400 text-sm mt-3 transition-colors">{isMaintenance ? 'Customers now see the maintenance page.' : 'All users can access the app normally.'}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageShops;