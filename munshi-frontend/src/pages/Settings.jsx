import React, { useState, useEffect } from 'react';
import {
  Store, Receipt, ShieldCheck, Save, CheckCircle, Mail, Cpu, MessageCircle,
  Eye, EyeOff, Lock, Smartphone, Monitor, Globe, AlertTriangle, RefreshCw,
  KeyRound, Wifi, LogOut, CreditCard, Trash2, Plus, Shield, X
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { clearSession, takeOldShopAddress } from '../utils/session';
import { localDate } from '../utils/date';
import { checkGstin } from '../utils/gst';

const INDIA_STATES = [
  "Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chhattisgarh","Goa","Gujarat","Haryana",
  "Himachal Pradesh","Jharkhand","Karnataka","Kerala","Madhya Pradesh","Maharashtra","Manipur",
  "Meghalaya","Mizoram","Nagaland","Odisha","Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana",
  "Tripura","Uttar Pradesh","Uttarakhand","West Bengal","Delhi","Jammu and Kashmir",
];

// ── Small 6-box PIN input ─────────────────────────────────────────────────────
const PinInput = ({ value, onChange, label }) => {
  const arr = value.split('').concat(Array(6).fill('')).slice(0, 6);
  const refs = Array.from({ length: 6 }, () => React.createRef());

  const handleChange = (i, v) => {
    const digit  = v.replace(/\D/g, '').slice(-1);
    const newArr = [...arr];
    newArr[i]    = digit;
    onChange(newArr.join(''));
    if (digit && i < 5) refs[i + 1].current?.focus();
  };

  const handleKeyDown = (i, e) => {
    if (e.key === 'Backspace' && !arr[i] && i > 0) {
      const newArr = [...arr];
      newArr[i - 1] = '';
      onChange(newArr.join(''));
      refs[i - 1].current?.focus();
    }
  };

  return (
    <div>
      {label && <label className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-2 block transition-colors">{label}</label>}
      <div className="flex gap-2">
        {arr.map((d, i) => (
          <input
            key={i}
            ref={refs[i]}
            type="password"
            inputMode="numeric"
            maxLength={1}
            value={d}
            onChange={e => handleChange(i, e.target.value)}
            onKeyDown={e => handleKeyDown(i, e)}
            className={`w-10 h-11 text-center text-lg font-black border-2 rounded-lg outline-none transition-all bg-white dark:bg-slate-800
              ${d ? 'border-indigo-500 dark:border-indigo-400 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400' : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}
              focus:border-indigo-500 dark:focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:focus:ring-indigo-900/30`}
          />
        ))}
      </div>
    </div>
  );
};


// ─────────────────────────────────────────────────────────────────────────────
// 🔥 IP Whitelist Panel — shown inside Security tab
// Lets admin see & manage which IPs can access their munshiPro account
// ─────────────────────────────────────────────────────────────────────────────
const IpWhitelistPanel = () => {
  const [allowedIps,  setAllowedIps]  = React.useState([]);
  const [myCurrentIp, setMyCurrentIp] = React.useState('');
  const [newIp,       setNewIp]       = React.useState('');
  const [loading,     setLoading]     = React.useState(true);
  const [saving,      setSaving]      = React.useState(false);

  React.useEffect(() => {
    api.get('/settings/allowed-ips')
      .then(res => {
        setAllowedIps(res.data.allowedIps || []);
        setMyCurrentIp(res.data.myCurrentIp || '');
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const addIp = () => {
    const ip = newIp.trim();
    if (!ip) return;
    const ipv4 = /^(\d{1,3}\.){3}\d{1,3}(\/(\d{1,2}))?$/;
    if (!ipv4.test(ip)) return toast.error('Invalid IP format. Use e.g. 192.168.1.5');
    if (allowedIps.includes(ip)) return toast.error('IP already in list');
    setAllowedIps(prev => [...prev, ip]);
    setNewIp('');
  };

  const removeIp = (ip) => setAllowedIps(prev => prev.filter(x => x !== ip));

  const addMyIp = () => {
    if (!myCurrentIp) return;
    if (allowedIps.includes(myCurrentIp)) return toast.error('Your IP is already in the list');
    setAllowedIps(prev => [...prev, myCurrentIp]);
  };

  const saveList = async () => {
    setSaving(true);
    try {
      const res = await api.put('/settings/allowed-ips', { ips: allowedIps });
      toast.success(res.data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-slate-400 text-sm py-4 transition-colors">Loading IP settings...</p>;

  return (
    <div className="bg-slate-900 dark:bg-slate-950 rounded-2xl p-6 text-white transition-colors border border-transparent dark:border-slate-800">
      {/* Header */}
      <div className="flex items-center gap-2 mb-1">
        <Shield size={17} className="text-indigo-400" />
        <h3 className="font-black text-white">IP Address Whitelist</h3>
        {allowedIps.length === 0 && (
          <span className="ml-auto bg-emerald-500/20 text-emerald-400 text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
            No Restriction
          </span>
        )}
        {allowedIps.length > 0 && (
          <span className="ml-auto bg-red-500/20 text-red-400 text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
            {allowedIps.length} IP{allowedIps.length > 1 ? 's' : ''} Allowed
          </span>
        )}
      </div>
      <p className="text-slate-400 text-xs mb-5 leading-relaxed">
        Agar aap IP whitelist set karte hain, to sirf <strong className="text-white">listed IP addresses</strong> se
        aapke admin account aur aapke employees login kar sakenge. Khali list rakhne par koi restriction nahi hogi.
        <br/>
        <span className="text-amber-400 font-bold">⚠️ Apna current IP zaroor add karein warna aap khud lock ho sakte hain.</span>
      </p>

      {/* My current IP quick-add */}
      <div className="flex items-center gap-3 bg-white/5 border border-white/10 rounded-xl px-4 py-3 mb-4">
        <Globe size={15} className="text-slate-400 shrink-0" />
        <div className="flex-1">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider">Aapka Current IP</p>
          <p className="text-sm font-black text-slate-200 font-mono">{myCurrentIp || 'Detecting...'}</p>
        </div>
        <button
          onClick={addMyIp}
          disabled={!myCurrentIp || allowedIps.includes(myCurrentIp)}
          className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-700 disabled:text-slate-500 text-white text-xs font-black px-3 py-1.5 rounded-lg transition-all flex items-center gap-1"
        >
          <Plus size={12} />
          {allowedIps.includes(myCurrentIp) ? 'Added ✓' : 'Add Mine'}
        </button>
      </div>

      {/* Manual IP entry */}
      <div className="flex gap-2 mb-4">
        <input
          type="text"
          value={newIp}
          onChange={e => setNewIp(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && addIp()}
          placeholder="e.g. 192.168.1.100 or 103.x.x.x"
          className="flex-1 bg-white/10 border border-white/10 text-white placeholder-slate-500 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-indigo-500 font-mono transition-colors"
        />
        <button
          onClick={addIp}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl font-black text-sm flex items-center gap-1.5 transition-colors"
        >
          <Plus size={15} /> Add
        </button>
      </div>

      {/* IP list */}
      {allowedIps.length === 0 ? (
        <div className="text-center py-6 border-2 border-dashed border-white/10 rounded-xl mb-4">
          <p className="text-slate-500 text-sm">Koi IP add nahi kiya — sabhi IPs allowed hain</p>
        </div>
      ) : (
        <div className="space-y-2 mb-4 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
          {allowedIps.map(ip => (
            <div key={ip} className="flex items-center gap-3 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5">
              <div className={`w-2 h-2 rounded-full shrink-0 ${ip === myCurrentIp ? 'bg-emerald-400' : 'bg-slate-500'}`} />
              <span className="flex-1 font-mono text-sm text-slate-200">{ip}</span>
              {ip === myCurrentIp && (
                <span className="text-[9px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded font-black uppercase tracking-wider">
                  This Device
                </span>
              )}
              <button
                onClick={() => removeIp(ip)}
                className="text-slate-500 hover:text-red-400 transition-colors p-1"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Who does this apply to info */}
      <div className="bg-blue-900/30 border border-blue-800/30 rounded-xl p-3 mb-4 transition-colors">
        <p className="text-blue-300 text-[11px] leading-relaxed">
          <strong>Yeh whitelist apply hoti hai:</strong><br/>
          ✓ Aapke khud ke ADMIN login pe<br/>
          ✓ Aapke saare employees ke login pe (unka IP bhi isi list mein hona chahiye)<br/>
          ✗ Customers pe nahi lagti (woh kisi bhi IP se order kar sakte hain)
        </p>
      </div>

      {/* Save button */}
      <button
        onClick={saveList}
        disabled={saving}
        className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-70 text-white py-3 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-colors"
      >
        {saving ? <><RefreshCw size={15} className="animate-spin" /> Saving...</> : <><Shield size={15} /> Save IP Whitelist</>}
      </button>

      {allowedIps.length > 0 && (
        <button
          onClick={() => { setAllowedIps([]); }}
          className="w-full mt-2 bg-transparent border border-red-500/30 text-red-400 hover:bg-red-500/10 py-2.5 rounded-xl font-bold text-xs transition-all"
        >
          Remove All Restrictions
        </button>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
const Settings = () => {
  const [activeTab, setActiveTab] = useState('PROFILE');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving,  setIsSaving]  = useState(false);
  const [showKey,   setShowKey]   = useState(false);

  const [profile,   setProfile]   = useState({ name: '', mobile: '', email: '', firmName: '', gstin: '', state: 'Madhya Pradesh', firmPrefix: '' });
  const [config,    setConfig]    = useState({ invoiceLayout: 'THERMAL', smtpEmail: '', smtpPassword: '', geminiApiKey: '', whatsappKey: '', razorpayKeyId: '', razorpayKeySecret: '', upiId: '', gstApiKey: '', gstApiProvider: 'CLEARTAX' });
  const [passwords, setPasswords] = useState({ oldPassword: '', newPassword: '', confirmPassword: '' });

  // 🔥 PIN state
  const [pin,        setPin]        = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinLoading, setPinLoading] = useState(false);
  const [pinSet,     setPinSet]     = useState(false);

  // 🔥 Session / IP state
  const [sessionInfo,  setSessionInfo]  = useState(null);
  const [sessionLoading, setSessionLoading] = useState(false);

  useEffect(() => { fetchSettings(); fetchSessionInfo(); }, []);

  const fetchSettings = async () => {
    try {
      const res = await api.get('/settings');
      if (res.data.profile) setProfile({ ...res.data.profile, address: res.data.profile.address || takeOldShopAddress() });
      if (res.data.config)  setConfig(prev => ({ ...prev, ...res.data.config }));
    } catch { toast.error('Failed to load settings'); }
    finally { setIsLoading(false); }
  };

  const fetchSessionInfo = async () => {
    try {
      const { data } = await api.get('/auth/session');
      setSessionInfo(data);
      setPinSet(data.pinSet);
    } catch {}
  };

  const handleSaveProfile = async () => {
    setIsSaving(true);
    try {
      await api.put('/settings/profile', profile);
      toast.success('Business Profile Updated!');
    } catch (e) { toast.error(e.response?.data?.message || 'Failed to update profile'); }
    finally { setIsSaving(false); }
  };

  const handleSaveConfig = async () => {
    setIsSaving(true);
    try {
      await api.put('/settings/config', config);
      toast.success('Settings Updated!');
    } catch (e) { toast.error(e.response?.data?.message || 'Failed to update config'); }
    finally { setIsSaving(false); }
  };

  /** Everything the shop has entered, as one file to keep */
  const downloadBackup = async () => {
    const wait = toast.loading('Backup ban raha hai…');
    try {
      const { data } = await api.get('/backup/export', { responseType: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(data); a.download = `munshipro-backup-${localDate()}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      toast.success('Backup download ho gaya. Pendrive ya Drive me rakh lein.');
    } catch { toast.error('Backup nahi ban paya'); }
    finally { toast.dismiss(wait); }
  };

  const handleSavePassword = async () => {
    if (!passwords.oldPassword || !passwords.newPassword || !passwords.confirmPassword) return toast.error('All fields required!');
    if (passwords.newPassword !== passwords.confirmPassword) return toast.error('New passwords do not match!');
    if (passwords.newPassword.length < 6) return toast.error('Min 6 characters');
    setIsSaving(true);
    try {
      await api.put('/settings/password', { oldPassword: passwords.oldPassword, newPassword: passwords.newPassword });
      toast.success('Password Changed!');
      setPasswords({ oldPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) { toast.error(err.response?.data?.message || 'Failed'); }
    finally { setIsSaving(false); }
  };

  // 🔥 Set / Change PIN
  const handleSavePin = async () => {
    if (pin.length !== 6) return toast.error('Enter a complete 6-digit PIN');
    if (pin !== pinConfirm) return toast.error('PINs do not match');
    setPinLoading(true);
    try {
      await api.post('/auth/pin/set', { pin });
      toast.success(pinSet ? 'PIN changed successfully! 🔐' : 'Session PIN set! 🔐');
      setPinSet(true);
      setPin('');
      setPinConfirm('');
    } catch (err) { toast.error(err.response?.data?.message || 'Failed to set PIN'); }
    finally { setPinLoading(false); }
  };

  // 🔥 Force logout all other devices
  const handleForceLogout = async () => {
    if (!window.confirm('This will log out all other active sessions. Continue?')) return;
    setSessionLoading(true);
    try {
      const user = JSON.parse(localStorage.getItem('munshi_user') || '{}');
      await api.delete(`/auth/session/${user.id}`);
      toast.success('All other sessions terminated');
      fetchSessionInfo();
    } catch { toast.error('Failed'); }
    finally { setSessionLoading(false); }
  };

  if (isLoading) return <div className="p-10 text-center text-slate-500 dark:text-slate-400 font-bold transition-colors">Loading Settings...</div>;

  const TAB_ITEMS = [
    { key: 'PROFILE',      icon: <Store size={18}/>,         label: 'Business Profile' },
    { key: 'INVOICE',      icon: <Receipt size={18}/>,       label: 'Invoice Setup' },
    { key: 'INTEGRATIONS', icon: <Cpu size={18}/>,           label: 'Integrations & Mail' },
    { key: 'SECURITY',     icon: <ShieldCheck size={18}/>,   label: 'Security & PIN' },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10 transition-colors">

      <div className="bg-white dark:bg-slate-900 p-5 md:p-6 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 transition-colors">
        <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 transition-colors">System Settings</h1>
        <p className="text-slate-500 dark:text-slate-400 font-medium mt-1 text-sm transition-colors">Manage your business profile, mail server, AI APIs, and security.</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">

        {/* LEFT SIDEBAR */}
        <div className="w-full lg:w-1/4 space-y-2 flex lg:flex-col overflow-x-auto lg:overflow-visible pb-2 lg:pb-0 custom-scrollbar">
          {TAB_ITEMS.map(t => (
            <button key={t.key} onClick={() => setActiveTab(t.key)}
              className={`flex-shrink-0 lg:w-full flex items-center gap-3 p-3 lg:p-4 rounded-xl font-bold transition-all text-sm lg:text-base
                ${activeTab === t.key ? 'bg-blue-600 text-white shadow-md' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-100 dark:border-slate-800'}`}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        {/* RIGHT CONTENT */}
        <div className="w-full lg:w-3/4 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800 p-5 md:p-8 transition-colors">

          {/* ═══════════════ TAB 1: BUSINESS PROFILE ═══════════════ */}
          {activeTab === 'PROFILE' && (
            <div className="space-y-6">
              <div className="border-b border-slate-200 dark:border-slate-800 pb-4 mb-6 transition-colors">
                <h2 className="text-xl font-black text-slate-800 dark:text-slate-100 transition-colors">Business Details</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 transition-colors">This information will be printed on your bills.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {[
                  { label: 'Owner Name',         key: 'name',     type: 'text',  ph: 'Ramesh Sharma' },
                  { label: 'Mobile (Read Only)',  key: 'mobile',   type: 'text',  disabled: true },
                  { label: 'Firm / Shop Name *',  key: 'firmName', type: 'text',  ph: 'Sharma Traders' },
                  { label: 'GSTIN Number',        key: 'gstin',    type: 'text',  ph: '23AABCU9603R1ZM', upper: true },
                  { label: 'Store Email',         key: 'email',    type: 'email', ph: 'support@myfirm.com' },
                ].map(f => (
                  <div key={f.key}>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5 block transition-colors">{f.label}</label>
                    <input type={f.type} value={profile[f.key] || ''} disabled={f.disabled}
                      onChange={e => setProfile({ ...profile, [f.key]: f.upper ? e.target.value.toUpperCase() : e.target.value })}
                      placeholder={f.ph}
                      className={`w-full p-2.5 border rounded-lg outline-none text-sm font-medium focus:border-blue-500 dark:focus:border-blue-400 transition-colors
                        ${f.disabled ? 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 cursor-not-allowed' : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500'}`}
                    />
                    {f.key === 'gstin' && profile.gstin && !checkGstin(profile.gstin).valid && <p className="text-xs font-medium text-red-600 dark:text-red-400 mt-1">{checkGstin(profile.gstin).error}</p>}
                  </div>
                ))}
                <div>
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5 block transition-colors">State (for GST) *</label>
                  <select value={profile.state} onChange={e => setProfile({ ...profile, state: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-lg outline-none focus:border-blue-500 dark:focus:border-blue-400 text-sm transition-colors">
                    {INDIA_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end transition-colors">
                <button disabled={isSaving} onClick={handleSaveProfile}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-3 rounded-xl font-bold flex items-center gap-2 shadow-md disabled:opacity-70 text-sm transition-colors border border-transparent dark:border-blue-500">
                  <Save size={18}/> {isSaving ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </div>
          )}

          {/* ═══════════════ TAB 2: INVOICE SETUP ═══════════════ */}
          {activeTab === 'INVOICE' && (
            <div className="space-y-6">
              <div className="border-b border-slate-200 dark:border-slate-800 pb-4 mb-6 transition-colors">
                <h2 className="text-xl font-black text-slate-800 dark:text-slate-100 transition-colors">Invoice Preferences</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 transition-colors">Configure how your bills look and generate.</p>
              </div>
              <div className="bg-blue-50 dark:bg-blue-900/20 p-5 rounded-xl border border-blue-100 dark:border-blue-800/50 transition-colors">
                <label className="text-sm font-bold text-blue-800 dark:text-blue-300 mb-1.5 block transition-colors">Invoice Prefix (Optional)</label>
                <p className="text-xs text-blue-600 dark:text-blue-400 mb-3 transition-colors">Instead of INV-12345, make it like MKT-12345</p>
                <input type="text" maxLength={4} placeholder="e.g. MKT" value={profile.firmPrefix || ''}
                  onChange={e => setProfile({ ...profile, firmPrefix: e.target.value.toUpperCase() })}
                  className="w-full max-w-xs p-2.5 bg-white dark:bg-slate-800 border border-blue-300 dark:border-blue-700 text-slate-800 dark:text-slate-100 rounded-lg outline-none focus:border-blue-600 dark:focus:border-blue-400 font-bold uppercase tracking-widest text-center transition-colors" />
              </div>
              <div>
                <label htmlFor="shop-address" className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5 block">Dukaan ka address (bill par chhapega)</label>
                <textarea id="shop-address" rows={2} maxLength={300} value={profile.address || ''} placeholder="12, MG Road, Bhopal 462001"
                  onChange={e => setProfile({ ...profile, address: e.target.value })}
                  className="w-full p-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-lg outline-none focus:border-blue-500 text-sm"/>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">6 digit PIN bhi likhein: e-invoice aur e-way bill ke liye zaroori hai.</p>
              </div>
              <div>
                <label className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-300"><input type="checkbox" checked={config.roundOff !== false} onChange={e => setConfig({ ...config, roundOff: e.target.checked })}/> Bill ka total poore rupaye me (round off)</label>
              </div>
              <div>
                <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1 block transition-colors">Default Print Theme</label>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">THERMAL 80mm printer ke liye hai, baaki sab A4 GST invoice hain.</p>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {['THERMAL', 'MODERN', 'CLASSIC', 'VINTAGE', 'LATEST'].map(theme => (
                    <div key={theme} onClick={() => setConfig({ ...config, invoiceLayout: theme })}
                      className={`cursor-pointer border-2 rounded-xl p-4 flex flex-col items-center gap-2 transition-all
                        ${config.invoiceLayout === theme ? 'border-blue-600 dark:border-blue-500 bg-blue-50 dark:bg-blue-900/30 shadow-md' : 'border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-600 bg-white dark:bg-slate-800'}`}>
                      {config.invoiceLayout === theme
                        ? <CheckCircle className="text-blue-600 dark:text-blue-400 transition-colors" size={20}/>
                        : <div className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-slate-600 transition-colors"/>}
                      <span className="font-bold text-slate-700 dark:text-slate-300 text-xs mt-1 transition-colors">{theme}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="pt-6 border-t border-slate-100 dark:border-slate-800 flex justify-end transition-colors">
                <button disabled={isSaving} onClick={() => { handleSaveProfile(); handleSaveConfig(); }}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-3 rounded-xl font-bold flex items-center gap-2 shadow-md disabled:opacity-70 text-sm transition-colors border border-transparent dark:border-blue-500">
                  <Save size={18}/> {isSaving ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            </div>
          )}

          {/* ═══════════════ TAB 3: INTEGRATIONS ═══════════════ */}
          {activeTab === 'INTEGRATIONS' && (
            <div className="space-y-6">
              <div className="border-b border-slate-200 dark:border-slate-800 pb-4 mb-6 transition-colors">
                <h2 className="text-xl font-black text-slate-800 dark:text-slate-100 transition-colors">Integrations & Setup</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 transition-colors">Email, WhatsApp, AI, and Razorpay configuration.</p>
              </div>

              {/* SMTP */}
              <div className="bg-slate-50 dark:bg-slate-800/50 p-5 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors">
                <div className="flex items-center gap-2 mb-4"><Mail className="text-amber-500 dark:text-amber-400"/><h3 className="font-bold text-slate-800 dark:text-slate-200 transition-colors">SMTP Server (Send Emails)</h3></div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5 block transition-colors">Your Gmail Address</label>
                    <input type="email" placeholder="shop@gmail.com" value={config.smtpEmail || ''}
                      onChange={e => setConfig({ ...config, smtpEmail: e.target.value })}
                      className="w-full p-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 rounded-lg outline-none focus:border-amber-500 dark:focus:border-amber-400 text-sm transition-colors"/>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5 flex justify-between transition-colors">
                      Gmail App Password
                      <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer" className="text-blue-600 dark:text-blue-400 hover:underline transition-colors">Get here</a>
                    </label>
                    <div className="relative">
                      <input type={showKey ? 'text' : 'password'} placeholder="16-digit app password" value={config.smtpPassword || ''}
                        onChange={e => setConfig({ ...config, smtpPassword: e.target.value })}
                        className="w-full p-2.5 pr-10 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 rounded-lg outline-none focus:border-amber-500 dark:focus:border-amber-400 text-sm font-mono tracking-widest transition-colors"/>
                      <button type="button" onClick={() => setShowKey(!showKey)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 transition-colors">
                        {showKey ? <EyeOff size={16}/> : <Eye size={16}/>}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* WhatsApp */}
              <div className="bg-emerald-50 dark:bg-emerald-900/20 p-5 rounded-xl border border-emerald-200 dark:border-emerald-800/50 transition-colors">
                <div className="flex items-center gap-2 mb-4"><MessageCircle className="text-emerald-500 dark:text-emerald-400"/><h3 className="font-bold text-emerald-800 dark:text-emerald-400 transition-colors">WhatsApp API Integration</h3></div>
                <div className="relative">
                  <input type={showKey ? 'text' : 'password'} placeholder="EAAGm0..." value={config.whatsappKey || ''}
                    onChange={e => setConfig({ ...config, whatsappKey: e.target.value })}
                    className="w-full p-2.5 pr-10 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700/50 text-slate-800 dark:text-slate-100 rounded-lg outline-none focus:border-emerald-500 dark:focus:border-emerald-400 text-sm font-mono tracking-widest transition-colors"/>
                  <button type="button" onClick={() => setShowKey(!showKey)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 transition-colors">
                    {showKey ? <EyeOff size={16}/> : <Eye size={16}/>}
                  </button>
                </div>
              </div>

              <div className="bg-emerald-50 dark:bg-emerald-900/20 p-5 rounded-xl border border-emerald-200 dark:border-emerald-800/50 space-y-3">
                <h3 className="font-bold text-emerald-800 dark:text-emerald-400 text-sm">Udhaar reminder WhatsApp se</h3>
                <p className="text-xs text-emerald-700 dark:text-emerald-300">Upar wali key ke saath Meta ka Phone number ID aur ek approved template chahiye. Template me 4 jagah honi chahiye: {'{{1}}'} naam, {'{{2}}'} dukaan, {'{{3}}'} rakam, {'{{4}}'} bill number.</p>
                <div className="grid md:grid-cols-2 gap-3">
                  <input aria-label="WhatsApp phone number ID" placeholder="Phone number ID" value={config.whatsappPhoneId || ''} onChange={e => setConfig({ ...config, whatsappPhoneId: e.target.value })} className="p-2.5 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700/50 text-slate-800 dark:text-slate-100 rounded-lg outline-none text-sm"/>
                  <input aria-label="WhatsApp template name" placeholder="Template ka naam" value={config.whatsappTemplate || ''} onChange={e => setConfig({ ...config, whatsappTemplate: e.target.value })} className="p-2.5 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700/50 text-slate-800 dark:text-slate-100 rounded-lg outline-none text-sm"/>
                </div>
                <label className="flex items-center gap-2 text-sm font-medium text-emerald-900 dark:text-emerald-200"><input type="checkbox" checked={!!config.autoDueReminder} onChange={e => setConfig({ ...config, autoDueReminder: e.target.checked })}/> 7 din se purane udhaar par hafte me ek baar apne aap reminder (WhatsApp ya email)</label>
              </div>

              {/* Gemini AI */}
              <div className="bg-indigo-50 dark:bg-indigo-900/20 p-5 rounded-xl border border-indigo-200 dark:border-indigo-800/50 transition-colors">
                <div className="flex items-center gap-2 mb-4"><Cpu className="text-indigo-500 dark:text-indigo-400"/><h3 className="font-bold text-indigo-800 dark:text-indigo-400 transition-colors">Google Gemini AI</h3></div>
                <div className="relative">
                  <input type={showKey ? 'text' : 'password'} placeholder="AIzaSyA..." value={config.geminiApiKey || ''}
                    onChange={e => setConfig({ ...config, geminiApiKey: e.target.value })}
                    className="w-full p-2.5 pr-10 bg-white dark:bg-slate-800 border border-indigo-300 dark:border-indigo-700/50 text-slate-800 dark:text-slate-100 rounded-lg outline-none focus:border-indigo-500 dark:focus:border-indigo-400 text-sm font-mono tracking-widest transition-colors"/>
                  <button type="button" onClick={() => setShowKey(!showKey)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 transition-colors">
                    {showKey ? <EyeOff size={16}/> : <Eye size={16}/>}
                  </button>
                </div>
              </div>

              {/* 🔥 Razorpay */}
              <div className="bg-sky-50 dark:bg-sky-900/20 p-5 rounded-xl border border-sky-200 dark:border-sky-800/50 transition-colors">
                <div className="flex items-center gap-2 mb-1"><CreditCard className="text-sky-500 dark:text-sky-400"/><h3 className="font-bold text-sky-800 dark:text-sky-400 transition-colors">Razorpay Payment Gateway</h3></div>
                <p className="text-[11px] text-sky-600 dark:text-sky-300 mb-4 transition-colors">Your customers can pay online via UPI / Card / Net Banking. <a href="https://razorpay.com" target="_blank" rel="noreferrer" className="font-bold underline">Get free account</a></p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5 block transition-colors">Key ID (rzp_live_...)</label>
                    <input type="text" placeholder="rzp_live_xxxxxxxxxxxx" value={config.razorpayKeyId || ''}
                      onChange={e => setConfig({ ...config, razorpayKeyId: e.target.value })}
                      className="w-full p-2.5 bg-white dark:bg-slate-800 border border-sky-300 dark:border-sky-700/50 text-slate-800 dark:text-slate-100 rounded-lg outline-none focus:border-sky-500 dark:focus:border-sky-400 text-sm font-mono transition-colors"/>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5 block transition-colors">Key Secret</label>
                    <div className="relative">
                      <input type={showKey ? 'text' : 'password'} placeholder="Your Razorpay secret" value={config.razorpayKeySecret || ''}
                        onChange={e => setConfig({ ...config, razorpayKeySecret: e.target.value })}
                        className="w-full p-2.5 pr-10 bg-white dark:bg-slate-800 border border-sky-300 dark:border-sky-700/50 text-slate-800 dark:text-slate-100 rounded-lg outline-none focus:border-sky-500 dark:focus:border-sky-400 text-sm font-mono transition-colors"/>
                      <button type="button" onClick={() => setShowKey(!showKey)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 transition-colors">
                        {showKey ? <EyeOff size={16}/> : <Eye size={16}/>}
                      </button>
                    </div>
                  </div>
                </div>
                <p className="text-[10px] text-sky-600 dark:text-sky-400 mt-2 transition-colors">Khaali rahega to online payment band rahega. UPI QR phir bhi chalega.</p>
              </div>

              {/* 🔥 UPI ID — Static QR (no Razorpay needed) */}
              <div className="bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800/50 rounded-xl p-4 transition-colors">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-lg">📱</span>
                  <h3 className="font-bold text-orange-800 dark:text-orange-400 transition-colors">UPI ID (Static QR Code)</h3>
                </div>
                <p className="text-[11px] text-orange-600 dark:text-orange-300 mb-3 transition-colors">
                  Your shop's UPI ID for quick QR code payments. Works without Razorpay — customer scans and pays directly to your UPI account.
                </p>
                <input
                  type="text"
                  placeholder="yourshop@okaxis  or  9876543210@ybl"
                  value={config.upiId || ''}
                  onChange={e => setConfig({ ...config, upiId: e.target.value })}
                  className="w-full border border-orange-200 dark:border-orange-700/50 rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-300 dark:focus:ring-orange-500 transition-colors"
                />
                <p className="text-[10px] text-orange-500 dark:text-orange-400 mt-1.5 transition-colors">Format: name@bankcode (e.g. myshop@okaxis, 9876543210@ybl, abc@paytm)</p>
              </div>

              {/* 🔥 GST Filing API */}
              <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800/50 rounded-xl p-4 transition-colors">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-lg">🗂️</span>
                  <h3 className="font-bold text-green-800 dark:text-green-400 transition-colors">GST Filing API (Auto-file Returns)</h3>
                </div>
                <p className="text-[11px] text-green-700 dark:text-green-300 mb-3 transition-colors">
                  Connect a GST Suvidha Provider (GSP) to file GSTR-1 directly from munshiPro without visiting the GST portal.
                  Get your API key from <a href="https://cleartax.in" target="_blank" rel="noreferrer" className="font-bold underline">ClearTax</a>, <a href="https://www.mastersindia.in" target="_blank" rel="noreferrer" className="font-bold underline">Masters India</a>, or <a href="https://www.taxmann.com" target="_blank" rel="noreferrer" className="font-bold underline">Taxmann</a>.
                </p>
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div>
                    <label className="text-xs font-bold text-green-700 dark:text-green-400 mb-1 block transition-colors">GSP Provider</label>
                    <select
                      value={config.gstApiProvider || 'CLEARTAX'}
                      onChange={e => setConfig({ ...config, gstApiProvider: e.target.value })}
                      className="w-full border border-green-200 dark:border-green-700/50 rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-green-300 dark:focus:ring-green-500 transition-colors">
                      <option value="CLEARTAX">ClearTax (Recommended)</option>
                      <option value="MASTERSINDIA">Masters India</option>
                      <option value="TAXMANN">Taxmann</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-green-700 dark:text-green-400 mb-1 block transition-colors">API Key</label>
                    <input
                      type="password"
                      placeholder="Paste your GSP API key here"
                      value={config.gstApiKey || ''}
                      onChange={e => setConfig({ ...config, gstApiKey: e.target.value })}
                      className="w-full border border-green-200 dark:border-green-700/50 rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-green-300 dark:focus:ring-green-500 transition-colors"
                    />
                  </div>
                </div>
                <p className="text-[10px] text-green-600 dark:text-green-400 transition-colors">If not set, you can still download CSV and file manually on the GST portal.</p>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end transition-colors">
                <button disabled={isSaving} onClick={handleSaveConfig}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-3 rounded-xl font-bold flex items-center gap-2 shadow-md disabled:opacity-70 text-sm transition-colors border border-transparent dark:border-indigo-500">
                  <Save size={18}/> {isSaving ? 'Saving...' : 'Save Integrations'}
                </button>
              </div>
            </div>
          )}

          {/* ═══════════════ TAB 4: SECURITY & PIN ═══════════════ */}
          {activeTab === 'SECURITY' && (
            <div className="space-y-8">
              <div className="border-b border-slate-200 dark:border-slate-800 pb-4 transition-colors">
                <h2 className="text-xl font-black text-slate-800 dark:text-slate-100 transition-colors">Security & Session</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 transition-colors">Control your password, session PIN, and device access.</p>
              </div>

              {/* ── Active Session Info ─────────────────────────────────── */}
              <div className="bg-slate-900 dark:bg-slate-950 rounded-2xl p-5 text-white transition-colors border border-transparent dark:border-slate-800">
                <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-2 transition-colors">
                  <Wifi size={12}/> Active Session
                </p>
                {sessionInfo ? (
                  <div className="space-y-3">
                    <div className="flex items-start gap-3 bg-white/5 border border-white/10 rounded-xl p-3">
                      <Monitor size={16} className="text-slate-400 mt-0.5 shrink-0 transition-colors"/>
                      <div>
                        <p className="text-[10px] text-slate-500 uppercase tracking-wider transition-colors">Current Device</p>
                        <p className="text-sm font-bold text-slate-200 break-all transition-colors">{sessionInfo.device || 'Unknown Device'}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 bg-white/5 border border-white/10 rounded-xl p-3">
                      <Globe size={16} className="text-slate-400 mt-0.5 shrink-0 transition-colors"/>
                      <div>
                        <p className="text-[10px] text-slate-500 uppercase tracking-wider transition-colors">IP Address</p>
                        <p className="text-sm font-bold text-slate-200 font-mono transition-colors">{sessionInfo.ip || 'Unknown'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`w-2 h-2 rounded-full transition-colors ${sessionInfo.pinSet ? 'bg-emerald-400' : 'bg-amber-400'}`}/>
                      <p className="text-xs text-slate-400 transition-colors">
                        PIN: <strong className={`transition-colors ${sessionInfo.pinSet ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {sessionInfo.pinSet ? 'Set ✓' : 'Not Set — set one below'}
                        </strong>
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-500 text-sm transition-colors">Loading session info...</p>
                )}
                <button onClick={handleForceLogout} disabled={sessionLoading}
                  className="mt-4 w-full bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30 py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all">
                  {sessionLoading ? <RefreshCw size={13} className="animate-spin"/> : <LogOut size={13}/>}
                  Terminate All Other Sessions
                </button>
              </div>

              {/* ── 6-Digit Session PIN ─────────────────────────────────── */}
              <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800/50 rounded-2xl p-6 transition-colors">
                <div className="flex items-center gap-2 mb-1">
                  <KeyRound size={18} className="text-indigo-600 dark:text-indigo-400 transition-colors"/>
                  <h3 className="font-black text-slate-800 dark:text-slate-100 transition-colors">{pinSet ? 'Change Session PIN' : 'Set Session PIN'}</h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-5 transition-colors">
                  When your tab is inactive for 5 minutes or the screen wakes up, munshiPro will ask this PIN before resuming.
                  {pinSet ? ' Change it anytime below.' : ' You have not set one yet — set it now.'}
                </p>
                <div className="space-y-4 max-w-xs">
                  <PinInput label={pinSet ? 'New PIN' : 'Create PIN'} value={pin} onChange={setPin} />
                  <PinInput label="Confirm PIN" value={pinConfirm} onChange={setPinConfirm} />
                  {pin.length === 6 && pinConfirm.length === 6 && pin !== pinConfirm && (
                    <p className="text-red-500 dark:text-red-400 text-xs font-bold transition-colors">PINs do not match</p>
                  )}
                  <button
                    onClick={handleSavePin}
                    disabled={pin.length !== 6 || pinConfirm.length !== 6 || pin !== pinConfirm || pinLoading}
                    className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-400 dark:disabled:text-slate-500 text-white px-8 py-3 rounded-xl font-black text-sm flex items-center gap-2 transition-all border border-transparent dark:border-indigo-600">
                    {pinLoading ? <><RefreshCw size={16} className="animate-spin"/> Saving...</> : <><KeyRound size={16}/> {pinSet ? 'Change PIN' : 'Set PIN'}</>}
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                <h3 className="font-black text-slate-800 dark:text-slate-100 mb-1">Data ka backup</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Bill, stock, customer, kharid: sab ek file me. Password aur API key isme nahi hoti.</p>
                <button onClick={downloadBackup} className="bg-slate-800 dark:bg-slate-700 text-white font-bold text-sm px-4 py-2.5 rounded-lg">Backup download karein</button>
              </div>

              {/* ── Change Password ─────────────────────────────────────── */}
              <div>
                <h3 className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-4 transition-colors"><Lock size={17}/> Change Password</h3>
                <div className="max-w-md space-y-4">
                  {[
                    { label: 'Current Password',  key: 'oldPassword' },
                    { label: 'New Password',       key: 'newPassword' },
                    { label: 'Confirm Password',   key: 'confirmPassword' },
                  ].map(f => (
                    <div key={f.key}>
                      <label className="text-xs font-bold text-slate-600 dark:text-slate-400 mb-1.5 block transition-colors">{f.label}</label>
                      <input type="password" value={passwords[f.key]}
                        onChange={e => setPasswords({ ...passwords, [f.key]: e.target.value })}
                        className="w-full p-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg outline-none focus:border-red-500 dark:focus:border-red-400 text-sm transition-colors"/>
                    </div>
                  ))}
                  <button disabled={isSaving} onClick={handleSavePassword}
                    className="bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white px-8 py-3 rounded-xl font-bold flex items-center justify-center gap-2 w-full shadow-md disabled:opacity-70 text-sm transition-colors">
                    <ShieldCheck size={18}/> {isSaving ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </div>

              {/* ── Single-Device Info Box ──────────────────────────────── */}
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/50 rounded-2xl p-5 flex gap-3 transition-colors">
                <AlertTriangle size={16} className="text-amber-500 dark:text-amber-400 shrink-0 mt-0.5 transition-colors"/>
                <div>
                  <p className="font-black text-amber-800 dark:text-amber-400 text-sm transition-colors">Single-Device Login Enforced</p>
                  <p className="text-amber-700 dark:text-amber-300 text-xs mt-1 leading-relaxed transition-colors">
                    munshiPro allows only <strong>one active session per admin at a time</strong>. If you login from another device,
                    the previous session is automatically invalidated. Use <em className="dark:text-amber-200">"Terminate All Other Sessions"</em> above
                    if you believe an unauthorized device has your session.
                  </p>
                  <p className="text-amber-600 dark:text-amber-400 text-xs mt-2 transition-colors">
                    <strong className="dark:text-amber-300">Coming soon:</strong> You will be able to whitelist specific IP addresses from your admin panel 
                    so only those devices can login to your account (e.g. your shop's fixed IP).
                  </p>
                </div>
              </div>

              {/* ── Single-Device Info ─────────────────── */}
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-800/50 rounded-2xl p-4 flex gap-3 transition-colors">
                <AlertTriangle size={15} className="text-amber-500 dark:text-amber-400 shrink-0 mt-0.5 transition-colors"/>
                <p className="text-amber-700 dark:text-amber-300 text-xs leading-relaxed transition-colors">
                  <strong className="text-amber-800 dark:text-amber-400 transition-colors">Single-Device Login Enforced —</strong> sirf ek device pe ek waqt login ho sakta hai.
                  Naye device se login karne par purana session automatically khatam ho jata hai.
                </p>
              </div>

              {/* 🔥 IP Whitelist */}
              <IpWhitelistPanel />

            </div>
          )}

        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// 🔥 PIN Gate — wraps Settings page, asks for PIN before showing it
// Only applies to ADMIN (employees don't set PINs)
// ─────────────────────────────────────────────────────────────────────────────
const SettingsPinGate = () => {
  const user        = JSON.parse(localStorage.getItem('munshi_user') || '{}');
  const isAdmin     = user.role === 'ADMIN';

  const [unlocked,   setUnlocked]   = React.useState(!isAdmin); // employees bypass gate
  const [pinSet,     setPinSet]     = React.useState(null);     // null = loading
  const [gatePin,    setGatePin]    = React.useState('');
  const [gateError,  setGateError]  = React.useState('');
  const [checking,   setChecking]   = React.useState(false);
  const [attempts,   setAttempts]   = React.useState(0);

  React.useEffect(() => {
    if (!isAdmin) { setUnlocked(true); return; }
    // Check if this admin has a PIN set
    api.get('/auth/session')
      .then(res => {
        setPinSet(res.data.pinSet);
        // If no PIN set yet, go straight in (they'll be prompted to set one inside)
        if (!res.data.pinSet) setUnlocked(true);
      })
      .catch(() => {
        // Can't check → let them in (fail open)
        setPinSet(false);
        setUnlocked(true);
      });
  }, [isAdmin]);

  const handleGateVerify = async () => {
    if (gatePin.length !== 6) { setGateError('Enter your 6-digit PIN'); return; }
    setChecking(true);
    setGateError('');
    try {
      await api.post('/auth/pin/verify', { pin: gatePin });
      setUnlocked(true);
    } catch (err) {
      const newAttempts = attempts + 1;
      setAttempts(newAttempts);
      setGatePin('');
      if (newAttempts >= 3) {
        setGateError('Too many wrong attempts. ' + (err.response?.data?.message || 'Try again later.'));
      } else {
        setGateError(`Wrong PIN. ${3 - newAttempts} attempt${3 - newAttempts !== 1 ? 's' : ''} remaining.`);
      }
    } finally {
      setChecking(false);
    }
  };

  // Loading state
  if (isAdmin && pinSet === null) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-slate-400 dark:text-slate-500 font-bold text-sm flex items-center gap-2 transition-colors">
          <RefreshCw size={16} className="animate-spin"/> Loading security check...
        </div>
      </div>
    );
  }

  // PIN gate screen
  if (!unlocked) {
    return (
      <div className="max-w-sm mx-auto mt-16 transition-colors">
        <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-xl border border-slate-100 dark:border-slate-800 p-8 text-center transition-colors">
          <div className="w-16 h-16 bg-indigo-100 dark:bg-indigo-900/30 rounded-2xl flex items-center justify-center mx-auto mb-5 transition-colors">
            <KeyRound size={28} className="text-indigo-600 dark:text-indigo-400 transition-colors"/>
          </div>
          <h2 className="text-xl font-black text-slate-800 dark:text-slate-100 mb-1 transition-colors">Settings Locked</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm mb-7 transition-colors">
            Enter your 6-digit PIN to access Settings
          </p>

          <PinInput
            label=""
            value={gatePin}
            onChange={v => { setGatePin(v); setGateError(''); }}
          />

          {gateError && (
            <p className="text-red-500 dark:text-red-400 text-xs font-bold mt-3 transition-colors">{gateError}</p>
          )}

          <button
            onClick={handleGateVerify}
            disabled={gatePin.length !== 6 || checking || attempts >= 5}
            className="mt-5 w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white py-3 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-colors border border-transparent dark:border-indigo-600"
          >
            {checking
              ? <><RefreshCw size={15} className="animate-spin"/> Checking...</>
              : <><KeyRound size={15}/> Unlock Settings</>
            }
          </button>

          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-4 transition-colors">
            Forgot PIN? <a href="#" onClick={e => { e.preventDefault(); clearSession(); window.location.hash = '/'; }} className="text-blue-500 dark:text-blue-400 font-bold transition-colors">Logout & Reset</a>
          </p>
        </div>
      </div>
    );
  }

  // PIN correct (or not set / not admin) → show Settings
  return <Settings />;
};

export default SettingsPinGate;