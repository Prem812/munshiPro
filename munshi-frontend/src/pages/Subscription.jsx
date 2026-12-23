import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Star, 
  Zap, 
  Check, 
  X, 
  RefreshCw, 
  Clock, 
  Shield,
  IndianRupee, 
  AlertTriangle, 
  Tag, 
  Gift, 
  Crown, 
  Package2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { toList } from '../utils/list';
import { useEntitlement } from '../hooks/useEntitlement';

const fmt     = v => `₹${Number(v || 0).toLocaleString('en-IN')}`;
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

function useRazorpay() {
  useEffect(() => {
    if (window.Razorpay) return;
    const script = document.createElement('script');
    script.src   = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    document.body.appendChild(script);
    return () => { document.body.removeChild(script); };
  }, []);
}

const FEATURE_DISPLAY = [
  { key: 'canUseAI',              label: 'AI Features (Command, Predictions)' },
  { key: 'canUseMultiStore',      label: 'Multi-Store / Franchise'            },
  { key: 'canUseEInvoice',        label: 'E-Invoice & E-Way Bill'             },
  { key: 'canUseLoyalty',         label: 'Loyalty & Cashback Program'         },
  { key: 'canUseTally',           label: 'Tally Export'                       },
  { key: 'canUseAdvancedReports', label: 'Advanced CA Reports'                },
  { key: 'canUseMarketing',       label: 'AI Marketing Broadcast'             },
  { key: 'canUseBookings',        label: 'Advance Price-Lock Bookings'        },
  { key: 'canUseWhatsApp',        label: 'WhatsApp Integration'               },
  { key: 'canUseRazorpay',        label: 'Razorpay Online Payments'           },
  { key: 'canUseGstReturn',       label: 'GST Returns (GSTR-1/3B)'            },
  { key: 'canUseMultiPayment',    label: 'Multi-Payment Split Mode'           },
  { key: 'canViewAuditLogs',      label: 'Audit Logs & Activity History'      },
  { key: 'canUsePurchases',       label: 'Purchase & Supplier Management'     },
];

function PlanCard({ plan, currentPlan, billing, onUpgrade, isUpgrading }) {
  const isCurrent = plan.name === currentPlan;
  const features  = plan.features || {};
  const price     = billing === 'yearly' ? plan.yearlyPrice : plan.price;
  const monthlyEq = billing === 'yearly' ? Math.round(plan.yearlyPrice / 12) : plan.price;
  const savings   = billing === 'yearly' ? (plan.price * 12 - plan.yearlyPrice) : 0;

  return (
    <div className={`relative flex flex-col bg-white dark:bg-slate-900 rounded-2xl border transition-all duration-200 overflow-hidden
      ${isCurrent
        ? 'border-2 border-blue-500 dark:border-blue-500 shadow-lg shadow-blue-100 dark:shadow-none'
        : 'border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700/50 hover:shadow-md'
      }`} >
      <div className="h-1.5 transition-colors" style={{ background: plan.color || '#3b82f6' }}/>

      {plan.badge && (
        <div className="absolute top-4 right-4">
          <span className="text-[10px] font-black px-2.5 py-1 rounded-full text-white transition-colors" style={{ background: plan.color }}>
            {plan.badge}
          </span>
        </div>
      )}
      {isCurrent && (
        <div className="absolute top-4 left-4">
          <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400 transition-colors">
            Current Plan
          </span>
        </div>
      )}

      <div className="p-5 pt-6 flex-1 transition-colors">
        <h3 className="text-lg font-black text-slate-800 dark:text-slate-100 mt-4 mb-0.5 transition-colors">{plan.displayName}</h3>
        {plan.description && <p className="text-slate-400 dark:text-slate-500 text-xs mb-4 transition-colors">{plan.description}</p>}

        <div className="mb-4 transition-colors">
          {price === 0 ? (
            <div className="text-3xl font-black text-slate-800 dark:text-slate-100 transition-colors">Free</div>
          ) : (
            <>
              <div className="flex items-baseline gap-1 transition-colors">
                <span className="text-3xl font-black text-slate-800 dark:text-slate-100 transition-colors">{fmt(monthlyEq)}</span>
                <span className="text-slate-400 dark:text-slate-500 text-sm transition-colors">/month</span>
              </div>
              {billing === 'yearly' && (
                <div className="mt-1 transition-colors">
                  <span className="text-xs text-slate-400 dark:text-slate-500 transition-colors">Billed as {fmt(price)}/year </span>
                  {savings > 0 && <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 transition-colors">· Save {fmt(savings)}</span>}
                </div>
              )}
            </>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 mb-4 transition-colors">
          {[
            { val: features.maxBillsPerMonth, label: 'Bills/month' },
            { val: features.maxProducts,      label: 'Products'    },
            { val: features.maxEmployees,     label: 'Employees'   },
            { val: features.maxStores,        label: 'Stores'      },
          ].map(({ val, label }) => (
            <div key={label} className="bg-slate-50 dark:bg-slate-800/50 rounded-xl px-3 py-2 text-center transition-colors">
              <p className="font-black text-slate-800 dark:text-slate-200 text-sm transition-colors">{val >= 999999 ? '∞' : val}</p>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 transition-colors">{label}</p>
            </div>
          ))}
        </div>

        <div className="space-y-1.5 mb-5 transition-colors">
          {FEATURE_DISPLAY.map(({ key, label }) => {
            const enabled = features[key] === true;
            return (
              <div key={key} className={`flex items-center gap-2 text-xs transition-colors ${enabled ? 'text-slate-700 dark:text-slate-300' : 'text-slate-300 dark:text-slate-600'}`}>
                {enabled
                  ? <Check size={12} className="text-emerald-500 dark:text-emerald-400 flex-shrink-0 transition-colors"/>
                  : <X size={12} className="text-slate-200 dark:text-slate-700 flex-shrink-0 transition-colors"/>
                }
                {label}
              </div>
            );
          })}
        </div>
      </div>

      <div className="p-5 pt-0 transition-colors">
        {isCurrent ? (
          <div className="w-full py-3 text-center text-sm font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 rounded-xl transition-colors">
            ✓ Current Plan
          </div>
        ) : plan.price === 0 ? (
          <div className="w-full py-3 text-center text-sm font-bold text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-800/50 rounded-xl transition-colors">
            Free Forever
          </div>
        ) : (
          <button
            onClick={() => onUpgrade(plan, billing)}
            disabled={isUpgrading}
            className="w-full py-3 text-sm font-black rounded-xl text-white hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2"
            style={{ background: plan.color || '#3b82f6' }}
          >
            {isUpgrading ? <RefreshCw size={14} className="animate-spin"/> : <Zap size={14}/>}
            Upgrade to {plan.displayName}
          </button>
        )}
      </div>
    </div>
  );
}

export default function Subscription() {
  useRazorpay();
  const qc      = useQueryClient();
  const { planName, daysRemaining, isExpired, isFree } = useEntitlement();
  const user    = JSON.parse(localStorage.getItem('munshi_user') || '{}');

  const [billing,    setBilling]    = useState('monthly');
  const [couponCode, setCouponCode] = useState('');
  const [couponMsg,  setCouponMsg]  = useState(null);
  const [upgrading,  setUpgrading]  = useState(false);

  const { data: plans = [], isLoading } = useQuery({
    queryKey: ['public-plans'],
    queryFn:  () => api.get('/plans/public').then(r => toList(r.data)),
    staleTime: 300000,
  });

  const handleUpgrade = async (plan, billingMode) => {
    if (plan.price === 0) return;
    if (!window.Razorpay) {
      toast.error('Payment gateway load nahi hua. Page reload karein.');
      return;
    }

    setUpgrading(true);
    const amount = billingMode === 'yearly' ? plan.yearlyPrice : plan.price;

    try {
      const { data: order } = await api.post('/payments/razorpay/order', {
        amount,
        planType:    plan.name,
        billingMode,
        couponCode:  couponCode || undefined,
      });

      const rzp = new window.Razorpay({
        key:         order.keyId,
        amount:      order.amount * 100,
        currency:    'INR',
        name:        'munshiPro',
        description: `${plan.displayName} Plan — ${billingMode === 'yearly' ? 'Yearly' : 'Monthly'}`,
        order_id:    order.orderId,
        prefill: {
          name:    user.name    || '',
          email:   user.email   || '',
          contact: user.mobile  || '',
        },
        theme: { color: plan.color || '#3b82f6' },
        handler: async (response) => {
          try {
            const { data: verified } = await api.post('/payments/razorpay/verify', {
              razorpay_order_id:   response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature:  response.razorpay_signature,
              planType:            plan.name,
              billingMode,
            });

            toast.success(verified.message || `${plan.displayName} plan active ho gaya! 🎉`);

            const updatedUser = {
              ...user,
              planType:     plan.name,
              planFeatures: plan.features,
            };
            localStorage.setItem('munshi_user', JSON.stringify(updatedUser));
            qc.invalidateQueries({ queryKey: ['public-plans'] });

            setTimeout(() => window.location.reload(), 1500);
          } catch (e) {
            toast.error(e.response?.data?.message || 'Payment verify nahi ho saka. Support se contact karein.');
            setUpgrading(false);
          }
        },
        modal: { ondismiss: () => setUpgrading(false) },
      });

      rzp.on('payment.failed', (res) => {
        toast.error(`Payment failed: ${res.error?.description || 'Unknown error'}`);
        setUpgrading(false);
      });

      rzp.open();
    } catch (e) {
      toast.error(e.response?.data?.message || 'Checkout shuru nahi ho saka');
      setUpgrading(false);
    }
  };

  const validateCoupon = async () => {
    if (!couponCode.trim()) return;
    try {
      const { data } = await api.post('/coupons/validate-subscription', { code: couponCode });
      setCouponMsg({ type: 'success', text: data.message || `${data.discount}% discount laga!` });
    } catch (e) {
      setCouponMsg({ type: 'error', text: e.response?.data?.message || 'Invalid coupon' });
    }
  };

  const isWarning = !isFree && daysRemaining <= 7;

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-16 transition-colors">

      {/* Status bar */}
      <div className={`rounded-2xl p-5 flex items-center gap-4 transition-colors ${
        isExpired  ? 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50'
        : isWarning ? 'bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50'
        : isFree    ? 'bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800'
        : 'bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/50'
      }`}>
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 transition-colors ${
          isExpired ? 'bg-red-100 dark:bg-red-900/40' : isWarning ? 'bg-amber-100 dark:bg-amber-900/40' : isFree ? 'bg-slate-100 dark:bg-slate-800' : 'bg-emerald-100 dark:bg-emerald-900/40'
        }`}>
          {isExpired  ? <AlertTriangle className="text-red-600 dark:text-red-400 transition-colors" size={22}/>
           : isWarning ? <Clock className="text-amber-600 dark:text-amber-400 transition-colors" size={22}/>
           : isFree    ? <Package2 className="text-slate-500 dark:text-slate-400 transition-colors" size={22}/>
           : <Crown className="text-emerald-600 dark:text-emerald-400 transition-colors" size={22}/>}
        </div>
        <div className="flex-1 transition-colors">
          <p className={`font-black text-base transition-colors ${
            isExpired ? 'text-red-800 dark:text-red-400' : isWarning ? 'text-amber-800 dark:text-amber-400' : isFree ? 'text-slate-700 dark:text-slate-200' : 'text-emerald-800 dark:text-emerald-400'
          }`}>
            {isExpired  ? 'Plan Expire Ho Gaya!'
             : isWarning ? `Sirf ${daysRemaining} din bacha hai!`
             : isFree    ? 'Free Trial Active'
             : `${planName} Plan Active`}
          </p>
          <p className={`text-sm transition-colors ${
            isExpired ? 'text-red-600 dark:text-red-500' : isWarning ? 'text-amber-600 dark:text-amber-500' : isFree ? 'text-slate-500 dark:text-slate-400' : 'text-emerald-600 dark:text-emerald-500'
          }`}>
            {isExpired  ? 'Renew karein — billing aur features band hain'
             : isWarning ? `${fmtDate(user.subscriptionExpiresAt)} ko expire hoga. Abhi renew karein!`
             : isFree    ? 'Upgrade karke unlimited features unlock karein'
             : `Valid till ${fmtDate(user.subscriptionExpiresAt)} · ${daysRemaining} din bacha hai`}
          </p>
        </div>
        {!isFree && !isExpired && (
          <div className="text-right flex-shrink-0 transition-colors">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-0.5 transition-colors">Bills this month</p>
            <p className="font-black text-slate-800 dark:text-slate-100 transition-colors">{user.billsGeneratedThisMonth || 0}</p>
          </div>
        )}
      </div>

      <div className="text-center space-y-4 transition-colors">
        <h1 className="text-3xl font-black text-slate-800 dark:text-slate-100 transition-colors">Apne business ke liye sahi plan chunein</h1>
        <p className="text-slate-500 dark:text-slate-400 max-w-lg mx-auto text-sm transition-colors">Har plan mein GST billing, customers, inventory aur basic reports shamil hain.</p>
        <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1 gap-1 transition-colors">
          <button onClick={() => setBilling('monthly')} className={`px-5 py-2 rounded-lg text-sm font-bold transition-all ${billing === 'monthly' ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400'}`} >Monthly</button>
          <button onClick={() => setBilling('yearly')} className={`px-5 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2 ${billing === 'yearly' ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400'}`} >
            Yearly
            <span className="text-[10px] font-black bg-emerald-500 dark:bg-emerald-600 text-white px-1.5 py-0.5 rounded-full transition-colors">Save 15%</span>
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="text-center py-16 transition-colors"><RefreshCw className="animate-spin mx-auto text-slate-300 dark:text-slate-600" size={28}/></div>
      ) : plans.length === 0 ? (
        <div className="text-center py-16 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 transition-colors">
          <p className="text-slate-400 dark:text-slate-500 font-medium transition-colors">Plans load nahi hue.</p>
          <p className="text-slate-400 dark:text-slate-500 text-sm mt-1 transition-colors">SuperAdmin se contact karein ya network check karein.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 transition-colors">
          {plans.map(plan => (
            <PlanCard key={plan.id} plan={plan} currentPlan={planName} billing={billing} onUpgrade={handleUpgrade} isUpgrading={upgrading} />
          ))}
        </div>
      )}

      <div className="max-w-md mx-auto transition-colors">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 transition-colors">
          <div className="flex items-center gap-2 mb-3 transition-colors">
            <Tag size={16} className="text-slate-500 dark:text-slate-400 transition-colors"/>
            <h3 className="font-black text-slate-700 dark:text-slate-200 transition-colors">Coupon Code</h3>
          </div>
          <div className="flex gap-2 transition-colors">
            <input type="text" value={couponCode} onChange={e => { setCouponCode(e.target.value.toUpperCase()); setCouponMsg(null); }} placeholder="MUNSHI50" className="flex-1 px-3 py-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-blue-400 dark:focus:border-blue-500 font-mono uppercase transition-colors" />
            <button onClick={validateCoupon} className="px-4 py-2.5 bg-slate-800 dark:bg-slate-700 text-white rounded-xl text-sm font-bold hover:bg-slate-700 dark:hover:bg-slate-600 transition-colors" >Apply</button>
          </div>
          {couponMsg && (
            <p className={`mt-2 text-xs font-bold transition-colors ${couponMsg.type === 'success' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{couponMsg.type === 'success' ? '✓' : '✗'} {couponMsg.text}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 transition-colors">
        {[
          { icon: Shield,    title: 'Secure Payments',    desc: 'Razorpay se 100% secure checkout. UPI, card, netbanking sab accept.' },
          { icon: RefreshCw, title: 'Auto Renewal Nahi',  desc: 'Plan expire hone se pehle reminder milega. Auto-debit bilkul nahi hota.' },
          { icon: Gift,      title: 'Data Safe Rehega',   desc: 'Plan upgrade/downgrade karne par aapka data kabhi delete nahi hoga.' },
        ].map(({ icon: Icon, title, desc }) => (
          <div key={title} className="flex items-start gap-3 bg-slate-50 dark:bg-slate-900 rounded-2xl p-4 transition-colors border border-transparent dark:border-slate-800">
            <div className="w-8 h-8 bg-white dark:bg-slate-800 rounded-xl flex items-center justify-center flex-shrink-0 border border-slate-200 dark:border-slate-700 mt-0.5 transition-colors">
              <Icon size={14} className="text-slate-500 dark:text-slate-400 transition-colors"/>
            </div>
            <div className="transition-colors">
              <p className="font-black text-slate-700 dark:text-slate-200 text-sm transition-colors">{title}</p>
              <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5 leading-relaxed transition-colors">{desc}</p>
            </div>
          </div>
        ))}
      </div>

    </div>
  );
}