import React, { useState, useEffect } from 'react';
import {
  Tag, Plus, Search, Percent, IndianRupee, Clock, CheckCircle, X, Trash2,
  MapPin, User, Wifi, WifiOff, Globe, Store, Users, UserPlus, Repeat,
  ShoppingBag, BarChart3, Edit, Copy, ToggleLeft, ToggleRight, ChevronDown,
  Gift, Zap, Shield, Info
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';
import { cacheCoupons, getCachedCoupons } from '../api/offlineStore';

const INDIA_STATES = [
  "ALL","Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chhattisgarh",
  "Goa","Gujarat","Haryana","Himachal Pradesh","Jharkhand","Karnataka","Kerala",
  "Madhya Pradesh","Maharashtra","Manipur","Meghalaya","Mizoram","Nagaland",
  "Odisha","Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana","Tripura",
  "Uttar Pradesh","Uttarakhand","West Bengal","Delhi","Jammu and Kashmir"
];

const emptyForm = {
  code: '',
  discountType: 'PERCENTAGE',
  discountValue: '',
  minOrderValue: '0',
  maxDiscountAmount: '',
  validFrom: '',
  validUntil: '',
  usageLimit: '',
  usageLimitPerUser: '1',
  channel: 'BOTH',
  applicableFor: 'ALL',
  customerStatus: 'ALL', 
  minLifetimeSpend: '',
  applicableState: 'ALL',
  specificUserMobile: '',
  description: '',
};

const Coupons = () => {
  const [coupons,     setCoupons]     = useState([]);
  const [searchTerm,  setSearchTerm]  = useState('');
  const [filterStatus,setFilterStatus]= useState('ALL');  // ALL | ACTIVE | EXPIRED
  const [isLoading,   setIsLoading]   = useState(true);
  const [isOffline,   setIsOffline]   = useState(!navigator.onLine);
  const [showModal,   setShowModal]   = useState(false);
  const [editCoupon,  setEditCoupon]  = useState(null);  // null = create, obj = edit
  const [form,        setForm]        = useState(emptyForm);
  const [section,     setSection]     = useState(1);      // wizard step

  useEffect(() => {
    fetchCoupons();
    const on  = () => { setIsOffline(false); fetchCoupons(); };
    const off = () => setIsOffline(true);
    window.addEventListener('online',  on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online',on); window.removeEventListener('offline',off); };
  }, []);

  const fetchCoupons = async () => {
    try {
      const res = await api.get('/coupons');
      cacheCoupons(toList(res.data, 'coupons'));
      setCoupons(toList(res.data, 'coupons'));
      setIsOffline(false);
    } catch (err) {
      if (err.isOffline) { setCoupons(getCachedCoupons()); setIsOffline(true); }
      else toast.error('Failed to load coupons');
    } finally { setIsLoading(false); }
  };

  const openCreate = () => {
    setEditCoupon(null);
    setForm(emptyForm);
    setSection(1);
    setShowModal(true);
  };

  const openEdit = (coupon) => {
    setEditCoupon(coupon);
    setForm({
      code:               coupon.code || '',
      discountType:       coupon.discountType || 'PERCENTAGE',
      discountValue:      coupon.discountValue || '',
      minOrderValue:      coupon.minOrderValue || '0',
      maxDiscountAmount:  coupon.maxDiscountAmount || '',
      validFrom:          coupon.validFrom ? coupon.validFrom.split('T')[0] : '',
      validUntil:         coupon.validUntil ? coupon.validUntil.split('T')[0] : '',
      usageLimit:         coupon.usageLimit || '',
      usageLimitPerUser:  String(coupon.usageLimitPerUser ?? 1),
      channel:            coupon.channel || 'BOTH',
      applicableFor:      coupon.applicableFor || 'ALL',
      customerStatus:     coupon.customerStatus || 'ALL',
      minLifetimeSpend:   coupon.minLifetimeSpend || '',
      applicableState:    coupon.applicableState || 'ALL',
      specificUserMobile: coupon.specificUser?.mobile || '',
      description:        coupon.description || '',
    });
    setSection(1);
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.code.trim())         return toast.error('Coupon code is required!');
    if (!form.discountValue)       return toast.error('Discount value is required!');
    if (!form.validUntil)          return toast.error('Expiry date is required!');
    if (form.specificUserMobile && form.specificUserMobile.length !== 10)
      return toast.error('Enter a valid 10-digit mobile number');

    try {
      const payload = {
        ...form,
        discountValue:     Number(form.discountValue),
        minOrderValue:     Number(form.minOrderValue) || 0,
        maxDiscountAmount: form.maxDiscountAmount ? Number(form.maxDiscountAmount) : null,
        usageLimit:        form.usageLimit ? Number(form.usageLimit) : null,
        usageLimitPerUser: form.usageLimitPerUser === '' ? 1 : Number(form.usageLimitPerUser),
        minLifetimeSpend:  form.minLifetimeSpend ? Number(form.minLifetimeSpend) : null,
        applicableFor:     form.applicableFor === 'ALL' ? null : form.applicableFor,
        applicableState:   form.applicableState === 'ALL' ? null : form.applicableState,
        channel:           form.channel === 'BOTH' ? null : form.channel,
        customerStatus:    form.customerStatus === 'ALL' ? null : form.customerStatus,
        specificUserMobile: form.specificUserMobile || null,
      };

      if (editCoupon) {
        await api.patch(`/coupons/${editCoupon.id}`, payload);
        toast.success('Coupon updated! ✅');
      } else {
        await api.post('/coupons', payload);
        toast.success('Coupon created! 🎉');
      }
      setShowModal(false);
      fetchCoupons();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Save failed');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this coupon permanently?')) return;
    try {
      await api.delete(`/coupons/${id}`);
      toast.success('Deleted');
      fetchCoupons();
    } catch { toast.error('Delete failed'); }
  };

  const handleToggle = async (coupon) => {
    try {
      await api.patch(`/coupons/${coupon.id}`, { isActive: !coupon.isActive });
      fetchCoupons();
    } catch { toast.error('Failed to toggle'); }
  };

  const copyCode = (code) => { navigator.clipboard?.writeText(code); toast.success(`Copied "${code}"!`); };

  const now = new Date();
  const filtered = coupons.filter(c => {
    const matchSearch  = c.code.toLowerCase().includes(searchTerm.toLowerCase());
    const isExpired    = new Date(c.validUntil) < now;
    const matchStatus  = filterStatus === 'ALL' || (filterStatus === 'EXPIRED' && isExpired) || (filterStatus === 'ACTIVE' && !isExpired && c.isActive);
    return matchSearch && matchStatus;
  });

  const getRuleChips = (c) => {
    const chips = [];
    const ch = c.channel;
    if (ch === 'ONLINE')  chips.push({ icon: <Globe size={9}/>,    label:'Online only',   color:'blue'  });
    if (ch === 'OFFLINE') chips.push({ icon: <Store size={9}/>,    label:'Store only',    color:'orange'});
    const af = c.applicableFor;
    if (af === 'B2C')     chips.push({ icon: <User size={9}/>,     label:'B2C only',      color:'indigo'});
    if (af === 'B2B')     chips.push({ icon: <Users size={9}/>,    label:'B2B only',      color:'violet'});
    const cs = c.customerStatus;
    if (cs === 'FIRST_TIME') chips.push({ icon: <UserPlus size={9}/>, label:'New customers', color:'green'});
    if (cs === 'RETURNING')  chips.push({ icon: <Repeat size={9}/>,  label:'Returning',     color:'teal' });
    if (c.minLifetimeSpend)  chips.push({ icon: <ShoppingBag size={9}/>, label:`Spent ₹${c.minLifetimeSpend}+`, color:'amber'});
    if (c.applicableState)   chips.push({ icon: <MapPin size={9}/>, label: c.applicableState, color:'red' });
    if (c.specificUser)      chips.push({ icon: <Shield size={9}/>, label:`VIP: ${c.specificUser.name || c.specificUser.mobile}`, color:'purple'});
    if (c.usageLimit)        chips.push({ icon: <BarChart3 size={9}/>, label:`${c.usageCount||0}/${c.usageLimit} used`, color:'slate'});
    return chips;
  };

  const colorMap = {
    blue:'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
    orange:'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
    indigo:'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400',
    violet:'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400',
    green:'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
    teal:'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400',
    amber:'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
    red:'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
    purple:'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
    slate:'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  };

  const f = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const ic = 'w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-indigo-400 outline-none text-sm bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 transition-colors';

  return (
    <div className="max-w-[1600px] mx-auto space-y-5 pb-10">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 transition-colors">
        <div>
          <h1 className="text-xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Tag className="text-indigo-600 dark:text-indigo-400"/> Offers & Coupons
            {isOffline && <span className="text-[10px] font-black bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-full">OFFLINE</span>}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">{coupons.filter(c=>new Date(c.validUntil)>now&&c.isActive).length} active · {coupons.filter(c=>new Date(c.validUntil)<now).length} expired</p>
        </div>
        <div className="flex gap-2 flex-wrap w-full md:w-auto">
          <div className="relative flex-1 min-w-[160px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" size={14}/>
            <input type="text" placeholder="Search code..." value={searchTerm} onChange={e=>setSearchTerm(e.target.value.toUpperCase())} className="w-full pl-8 pr-3 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 rounded-lg text-sm outline-none focus:border-indigo-400 dark:focus:border-indigo-500 uppercase font-bold transition-colors"/>
          </div>
          <div className="flex border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden text-xs font-bold">
            {['ALL','ACTIVE','EXPIRED'].map(s => (
              <button key={s} onClick={() => setFilterStatus(s)} className={`px-3 py-2 transition-colors ${filterStatus===s ? 'bg-indigo-600 text-white' : 'text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                {s}
              </button>
            ))}
          </div>
          <button onClick={() => { if (isOffline) return toast.error('Cannot create coupons offline'); openCreate(); }} className={`px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-1.5 whitespace-nowrap shadow-sm transition-colors ${isOffline ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700 text-white'}`}>
            <Plus size={15}/> Create Coupon
          </button>
        </div>
      </div>
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({length:4}).map((_,i) => (
            <div key={i} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 h-52 animate-pulse"/>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map(coupon => {
            const expired = new Date(coupon.validUntil) < now;
            const chips   = getRuleChips(coupon);
            return (
              <div key={coupon.id} className={`rounded-xl shadow-sm border overflow-hidden flex flex-col relative transition-all hover:shadow-md ${expired || !coupon.isActive ? 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 opacity-70' : 'bg-white dark:bg-slate-900 border-indigo-100 dark:border-indigo-900/50'}`}>
                <div className={`p-4 text-center relative border-b-2 border-dashed
                  ${expired ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700' : 'bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-indigo-900/20 dark:to-purple-900/20 border-indigo-200 dark:border-indigo-800/50'}`}>
                  <div className="absolute -left-2.5 bottom-[-10px] w-5 h-5 bg-slate-100 dark:bg-slate-950 rounded-full border border-slate-200 dark:border-slate-800 z-10"/>
                  <div className="absolute -right-2.5 bottom-[-10px] w-5 h-5 bg-slate-100 dark:bg-slate-950 rounded-full border border-slate-200 dark:border-slate-800 z-10"/>
                  <span className={`absolute top-2 left-2 text-[9px] font-black px-2 py-0.5 rounded-full
                    ${expired ? 'bg-slate-300 dark:bg-slate-700 text-slate-600 dark:text-slate-300' : coupon.isActive ? 'bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800' : 'bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800'}`}>
                    {expired ? 'EXPIRED' : coupon.isActive ? '✓ ACTIVE' : 'DISABLED'}
                  </span>
                  <div className="flex items-center justify-center gap-1.5 mt-3 mb-1">
                    <h3 className={`font-black text-xl tracking-widest uppercase ${expired ? 'text-slate-400 dark:text-slate-500' : 'text-indigo-700 dark:text-indigo-400'}`}>
                      {coupon.code}
                    </h3>
                    <button onClick={() => copyCode(coupon.code)} className="text-slate-400 dark:text-slate-500 hover:text-indigo-500 dark:hover:text-indigo-400 transition-colors" title="Copy code">
                      <Copy size={13}/>
                    </button>
                  </div>
                  <div className={`text-3xl font-black ${expired ? 'text-slate-400 dark:text-slate-500' : 'text-indigo-600 dark:text-indigo-400'}`}>
                    {coupon.discountType === 'FLAT' ? `₹${coupon.discountValue}` : `${coupon.discountValue}%`}
                    <span className="text-sm font-bold ml-1 text-slate-400 dark:text-slate-500">OFF</span>
                  </div>
                  {coupon.maxDiscountAmount && (
                    <p className="text-[10px] text-indigo-400 dark:text-indigo-500 font-medium">max ₹{coupon.maxDiscountAmount} cap</p>
                  )}
                </div>
                <div className="p-3 flex-1 space-y-2">
                  <div className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400">
                    <span>Min order: <b className="text-slate-700 dark:text-slate-300">₹{coupon.minOrderValue || 0}</b></span>
                    <span className={`font-bold ${expired ? 'text-red-500 dark:text-red-400' : 'text-slate-600 dark:text-slate-300'}`}>
                      <Clock size={9} className="inline mr-0.5"/>
                      {new Date(coupon.validUntil).toLocaleDateString('en-IN', {day:'numeric',month:'short',year:'2-digit'})}
                    </span>
                  </div>
                  {chips.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {chips.map((chip, i) => (
                        <span key={i} className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full ${colorMap[chip.color]}`}>
                          {chip.icon} {chip.label}
                        </span>
                      ))}
                    </div>
                  )}
                  {coupon.description && (
                    <p className="text-[9px] text-slate-400 dark:text-slate-500 italic leading-relaxed line-clamp-2">{coupon.description}</p>
                  )}
                </div>
                <div className="px-3 pb-3 flex gap-1.5">
                  <button onClick={() => openEdit(coupon)} className="flex-1 flex items-center justify-center gap-1 py-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-lg text-[10px] font-bold border border-slate-200 dark:border-slate-700 transition-colors">
                    <Edit size={11}/> Edit
                  </button>
                  <button onClick={() => handleToggle(coupon)} className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-[10px] font-bold border transition-colors ${coupon.isActive ? 'bg-amber-50 dark:bg-amber-900/30 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800' : 'bg-green-50 dark:bg-green-900/30 hover:bg-green-100 dark:hover:bg-green-900/50 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800'}`}>
                    {coupon.isActive ? <><ToggleRight size={12}/> Disable</> : <><ToggleLeft size={12}/> Enable</>}
                  </button>
                  <button onClick={() => handleDelete(coupon.id)} className="p-1.5 bg-red-50 dark:bg-red-900/30 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 rounded-lg border border-red-100 dark:border-red-800 transition-colors">
                    <Trash2 size={12}/>
                  </button>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="col-span-full flex flex-col items-center justify-center py-16 text-slate-400 dark:text-slate-500 gap-2">
              <Tag size={40} className="opacity-20"/>
              <p className="font-semibold text-sm">No coupons found</p>
              <button onClick={openCreate} className="text-xs text-indigo-500 dark:text-indigo-400 hover:underline font-bold">Create your first coupon →</button>
            </div>
          )}
        </div>
      )}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/70 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-indigo-600 to-purple-600 dark:from-indigo-700 dark:to-purple-700 flex-shrink-0">
              <div className="flex items-center gap-2 text-white">
                <Gift size={18}/>
                <span className="font-black">{editCoupon ? 'Edit Coupon' : 'Create Smart Coupon'}</span>
              </div>
              <button onClick={() => setShowModal(false)} className="text-white/70 hover:text-white transition-colors"><X size={18}/></button>
            </div>
            <div className="flex border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex-shrink-0">
              {[
                { n:1, label:'Basic', icon:<Tag size={12}/> },
                { n:2, label:'Limits', icon:<Shield size={12}/> },
                { n:3, label:'Audience', icon:<Users size={12}/> },
              ].map(s => (
                <button key={s.n} onClick={() => setSection(s.n)}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-black transition-colors border-b-2
                    ${section === s.n ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-400 bg-white dark:bg-slate-900' : 'text-slate-400 dark:text-slate-500 border-transparent hover:text-slate-600 dark:hover:text-slate-300'}`}>
                  {s.icon} {s.label}
                </button>
              ))}
            </div>
            <div className="overflow-y-auto flex-1 custom-scrollbar p-5 space-y-4">
              {section === 1 && (
                <>
                  <div>
                    <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1.5 uppercase tracking-wide">Coupon Code *</label>
                    <input type="text" placeholder="e.g. DIWALI500, FIRST50" value={form.code} onChange={e => f('code', e.target.value.toUpperCase().replace(/\s/g,''))} className="w-full px-4 py-3 border-2 border-indigo-200 dark:border-indigo-800 rounded-xl focus:ring-2 focus:ring-indigo-400 outline-none text-lg font-black text-indigo-700 dark:text-indigo-400 tracking-widest uppercase bg-indigo-50 dark:bg-indigo-900/20 transition-colors"/>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">Use UPPERCASE letters/numbers only. No spaces.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1.5">Discount Type *</label>
                      <div className="flex gap-2">
                        {[['PERCENTAGE','% Off'],['FLAT','₹ Off']].map(([val, label]) => (
                          <button key={val} onClick={() => f('discountType', val)} className={`flex-1 py-2.5 rounded-xl text-sm font-black border-2 transition-all ${form.discountType===val ? 'bg-indigo-600 text-white border-indigo-600 shadow-md' : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-indigo-200 dark:hover:border-indigo-600'}`}>
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1.5">Discount Value *</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 font-black text-slate-500 dark:text-slate-400 text-sm">
                          {form.discountType === 'FLAT' ? '₹' : '%'}
                        </span>
                        <input type="number" min="0" value={form.discountValue} onChange={e => f('discountValue', e.target.value)} className="w-full pl-7 pr-3 py-2.5 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border-2 border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-400 outline-none font-black text-lg transition-colors" placeholder="0"/>
                      </div>
                    </div>
                  </div>
                  {form.discountType === 'PERCENTAGE' && (
                    <div>
                      <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1.5">Max Discount Cap (₹) — optional</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 font-bold text-sm">₹</span>
                        <input type="number" min="0" value={form.maxDiscountAmount} onChange={e => f('maxDiscountAmount', e.target.value)} className={`${ic} pl-7`} placeholder="e.g. 500 (max ₹500 even if % is higher)"/>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1.5">Valid From</label>
                      <input type="date" value={form.validFrom} onChange={e => f('validFrom', e.target.value)} className={ic}/>
                    </div>
                    <div>
                      <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1.5">Expiry Date *</label>
                      <input type="date" value={form.validUntil} onChange={e => f('validUntil', e.target.value)} className={ic}/>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1.5">Description / T&C (visible to customers)</label>
                    <textarea value={form.description} onChange={e => f('description', e.target.value)} rows={2} placeholder="e.g. Valid on orders above ₹1000. Not applicable on sale items." className={ic + ' resize-none'}/>
                  </div>
                </>
              )}
              {section === 2 && (
                <>
                  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700 space-y-4">
                    <p className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-wide flex items-center gap-1.5"><BarChart3 size={12}/> Usage Limits</p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Min Order Value (₹)</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 font-bold text-sm">₹</span>
                          <input type="number" min="0" value={form.minOrderValue} onChange={e => f('minOrderValue', e.target.value)} className={ic + ' pl-7'} placeholder="0"/>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Total Redemption Limit</label>
                        <input type="number" min="1" value={form.usageLimit} onChange={e => f('usageLimit', e.target.value)} className={ic} placeholder="Leave blank = unlimited"/>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Max Uses Per Customer</label>
                      <div className="flex gap-2">
                        {[['1','Once only'],['2','Twice'],['0','Unlimited']].map(([val, label]) => (
                          <button key={val} onClick={() => f('usageLimitPerUser', val)} className={`flex-1 py-2 rounded-xl text-xs font-bold border-2 transition-all ${form.usageLimitPerUser===val ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-indigo-200 dark:hover:border-indigo-600'}`}>
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700 space-y-4">
                    <p className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-wide flex items-center gap-1.5"><Globe size={12}/> Channel</p>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        ['BOTH',    <><Globe size={14}/><span>Both</span></>,    'Both online and offline'],
                        ['ONLINE',  <><Wifi size={14}/><span>Online only</span></>, 'Only for app/website orders'],
                        ['OFFLINE', <><Store size={14}/><span>Store only</span></>, 'Only for counter billing'],
                      ].map(([val, label, tip]) => (
                        <button key={val} onClick={() => f('channel', val)} title={tip} className={`flex flex-col items-center gap-1 py-3 rounded-xl text-xs font-bold border-2 transition-all ${form.channel===val ? 'bg-indigo-600 text-white border-indigo-600 shadow-md' : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-indigo-200 dark:hover:border-indigo-600'}`}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
              {section === 3 && (
                <>
                  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700 space-y-3">
                    <p className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-wide flex items-center gap-1.5"><Users size={12}/> Customer Type</p>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        ['ALL',  'All Customers', <Users size={15}/>],
                        ['B2C',  'Retail (B2C)',  <User size={15}/>],
                        ['B2B',  'Business (B2B)', <Users size={15}/>],
                      ].map(([val, label, icon]) => (
                        <button key={val} onClick={() => f('applicableFor', val)}
                          className={`flex flex-col items-center gap-1.5 py-3 rounded-xl text-xs font-bold border-2 transition-all
                            ${form.applicableFor===val ? 'bg-indigo-600 text-white border-indigo-600 shadow-md' : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-indigo-200 dark:hover:border-indigo-600'}`}>
                          {icon} {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Customer status */}
                  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700 space-y-3">
                    <p className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-wide flex items-center gap-1.5"><Zap size={12}/> Purchase History</p>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        ['ALL',        'All',          <Users size={14}/>],
                        ['FIRST_TIME', 'First order',  <UserPlus size={14}/>],
                        ['RETURNING',  'Returning',    <Repeat size={14}/>],
                      ].map(([val, label, icon]) => (
                        <button key={val} onClick={() => f('customerStatus', val)} className={`flex flex-col items-center gap-1.5 py-3 rounded-xl text-xs font-bold border-2 transition-all ${form.customerStatus===val ? 'bg-indigo-600 text-white border-indigo-600 shadow-md' : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-indigo-200 dark:hover:border-indigo-600'}`}>
                          {icon} {label}
                        </button>
                      ))}
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5 flex items-center gap-1">
                        <ShoppingBag size={11}/> Only for customers who spent total ≥ (₹)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 font-bold text-sm">₹</span>
                        <input type="number" min="0" value={form.minLifetimeSpend} onChange={e => f('minLifetimeSpend', e.target.value)} className={ic + ' pl-7'} placeholder="e.g. 5000 (leave blank = any amount)"/>
                      </div>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">Only customers whose total past purchases ≥ this amount can use the coupon.</p>
                    </div>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700 space-y-3">
                    <p className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-wide flex items-center gap-1.5"><MapPin size={12}/> Geographic Restriction</p>
                    <select value={form.applicableState} onChange={e => f('applicableState', e.target.value)} className={ic}>
                      {INDIA_STATES.map(s => <option key={s} value={s}>{s === 'ALL' ? 'All States (no restriction)' : s}</option>)}
                    </select>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200 dark:border-slate-700 space-y-3">
                    <p className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-wide flex items-center gap-1.5"><Shield size={12}/> VIP / Specific Customer</p>
                    <div className="relative">
                      <User size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"/>
                      <input type="text" maxLength="10" value={form.specificUserMobile} onChange={e => f('specificUserMobile', e.target.value)} placeholder="Enter mobile number (leave blank = any customer)" className={ic + ' pl-8 font-mono'}/>
                    </div>
                    {form.specificUserMobile && <p className="text-[10px] text-amber-600 dark:text-amber-500 font-bold">⚠ This coupon will ONLY work for this one customer.</p>}
                  </div>
                </>
              )}
            </div>
            <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between flex-shrink-0">
              <div className="flex gap-1.5">
                {[1,2,3].map(n => (
                  <button key={n} onClick={() => setSection(n)} className={`w-8 h-8 rounded-full text-xs font-black transition-all ${section===n ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-600'}`}>
                    {n}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                {section < 3 ? (
                  <button onClick={() => setSection(s => s+1)} className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm transition-colors">Next →</button>
                ) : (
                  <button onClick={handleSave} className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm transition-colors shadow-md flex items-center gap-2">
                    <CheckCircle size={15}/> {editCoupon ? 'Save Changes' : 'Create Coupon'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Coupons;