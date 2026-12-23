import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Zap, Star, ArrowRight } from 'lucide-react';
import { useEntitlement } from '../hooks/useEntitlement';

const FEATURE_PLAN_MAP = {
  canUseAI:              'PRO',
  canUseMultiStore:      'PRO',
  canUseEInvoice:        'STARTER',
  canUseLoyalty:         'STARTER',
  canUseTally:           'PRO',
  canUseAdvancedReports: 'STARTER',
  canUseMarketing:       'PRO',
  canUseBookings:        'STARTER',
  canUseWhatsApp:        'STARTER',
  canUseRazorpay:        'PRO',
  canViewAuditLogs:      'STARTER',
  canUseMultiPayment:    'STARTER',
};

const PLAN_COLORS = {
  STARTER:    { bg: 'bg-blue-600',   text: 'text-white',  badge: 'bg-blue-100 text-blue-700'   },
  PRO:        { bg: 'bg-violet-600', text: 'text-white',  badge: 'bg-violet-100 text-violet-700' },
  ENTERPRISE: { bg: 'bg-amber-500',  text: 'text-white',  badge: 'bg-amber-100 text-amber-700'  },
};

export default function FeatureGate({ feature, featureLabel, children, mode = 'block' }) {
  const navigate   = useNavigate();
  const { can, planName } = useEntitlement();

  if (can(feature)) return children;

  const requiredPlan = FEATURE_PLAN_MAP[feature] || 'PRO';
  const colors       = PLAN_COLORS[requiredPlan] || PLAN_COLORS['PRO'];

  if (mode === 'blur') {
    return (
      <div className="relative overflow-hidden rounded-2xl">
        <div className="pointer-events-none select-none blur-sm opacity-40">
          {children}
        </div>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xl text-center max-w-xs mx-4">
            <div className={`w-12 h-12 ${colors.bg} rounded-full flex items-center justify-center mx-auto mb-3`}>
              <Lock size={20} className="text-white" />
            </div>
            <h3 className="font-black text-slate-800 mb-1">{featureLabel || feature}</h3>
            <p className="text-slate-500 text-sm mb-4">{requiredPlan} plan mein available hai</p>
            <button
              onClick={() => navigate('/subscription')}
              className={`${colors.bg} ${colors.text} px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 mx-auto`}
            >
              <Zap size={14} /> Upgrade to {requiredPlan}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] p-8">
      <div className={`w-16 h-16 ${colors.bg} rounded-2xl flex items-center justify-center mb-5 shadow-lg`}>
        <Lock size={28} className="text-white" />
      </div>

      <div className={`${colors.badge} px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider mb-3`}>
        {requiredPlan} Plan Required
      </div>

      <h2 className="text-2xl font-black text-slate-800 dark:text-slate-100 mb-2 text-center">
        {featureLabel || feature}
      </h2>
      <p className="text-slate-500 dark:text-slate-400 text-center max-w-md mb-2">
        Yeh feature <strong>{requiredPlan}</strong> plan mein available hai.
        Abhi upgrade karo aur is feature ka poora faida uthao.
      </p>
      <p className="text-slate-400 text-sm mb-6">
        Current plan: <span className="font-bold text-slate-600 dark:text-slate-300">{planName}</span>
      </p>

      <div className="flex flex-col sm:flex-row gap-3">
        <button
          onClick={() => navigate('/subscription')}
          className={`${colors.bg} ${colors.text} px-6 py-3 rounded-xl font-black flex items-center gap-2 shadow-md hover:opacity-90 transition-opacity`}
        >
          <Star size={16} /> Upgrade to {requiredPlan}
          <ArrowRight size={16} />
        </button>
        <button
          onClick={() => navigate(-1)}
          className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-6 py-3 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
        >
          Wapas jao
        </button>
      </div>
    </div>
  );
}

// ── Inline lock badge for sidebar items ──────────────────────────────────────
export function PlanBadge({ plan }) {
  const colors = PLAN_COLORS[plan] || PLAN_COLORS['PRO'];
  return (
    <span className={`text-[9px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider ${colors.badge}`}>
      {plan}
    </span>
  );
}