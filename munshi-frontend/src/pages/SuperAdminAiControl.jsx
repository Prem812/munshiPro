import React, { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
  Bot, Save, RefreshCw, Sparkles, Globe, BookOpen,
  MessageSquare, Sliders, CheckCircle2, Info,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';

const DEFAULT_PROMPT = `You are a helpful business assistant for Indian retail and wholesale shops using munshiPro.
You help with inventory management, GST billing, stock predictions, and business analytics.
Always respond in Hinglish (mix of Hindi and English) to make it easy for Indian shopkeepers.
Be concise, practical, and give actionable advice.`;

const TONE_OPTIONS = [
  { value: 'friendly',     label: 'Friendly',     desc: 'Warm, approachable — Hinglish with dost jaisi baat' },
  { value: 'professional', label: 'Professional',  desc: 'Clear, businesslike — with respectful tone'         },
  { value: 'formal',       label: 'Formal',        desc: 'Strictly formal English — for high-end shops'       },
];

const LANGUAGE_OPTIONS = [
  { value: 'hinglish', label: 'Hinglish (Default)', desc: 'Mix of Hindi + English — most shopkeepers prefer this' },
  { value: 'english',  label: 'English only',        desc: 'Pure English responses'                               },
  { value: 'hindi',    label: 'Hindi only',           desc: 'Fully in Hindi (Devanagari)'                         },
];

function ToggleSwitch({ checked, onChange }) {
  return (
    <button onClick={() => onChange(!checked)}
      className={`w-11 h-6 rounded-full transition-colors flex-shrink-0 relative ${checked ? 'bg-blue-600' : 'bg-slate-300'}`}>
      <span className={`absolute top-0.5 w-5 h-5 bg-white dark:bg-slate-900 rounded-full shadow transition-transform ${checked ? 'translate-x-5' : 'translate-x-0.5'}`}/>
    </button>
  );
}

export default function SuperAdminAiControl() {
  const [config, setConfig] = useState({
    AI_SYSTEM_PROMPT:  DEFAULT_PROMPT,
    AI_TONE:           'friendly',
    AI_KNOWLEDGE_BASE: '',
    AI_LANGUAGE:       'hinglish',
    AI_MAX_TOKENS:     '1000',
    CHURN_RISK_DAYS:   '7',
    CHURN_BILL_DROP_THRESHOLD: '50',
  });
  const [preview,  setPreview]  = useState(false);
  const [changed,  setChanged]  = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['sa-config'],
    queryFn:  () => api.get('/sa-config').then(r => r.data),
    staleTime: 60000,
  });

  useEffect(() => {
    if (data) { setConfig(prev => ({ ...prev, ...data })); }
  }, [data]);

  const saveMut = useMutation({
    mutationFn: (cfg) => api.put('/sa-config', cfg),
    onSuccess:  () => { toast.success('AI config saved! All admin chatbots will use this.'); setChanged(false); },
    onError:    (e) => toast.error(e.response?.data?.message || 'Save failed'),
  });

  const set = (key, val) => {
    setConfig(prev => ({ ...prev, [key]: val }));
    setChanged(true);
  };

  const fullPrompt = [
    config.AI_SYSTEM_PROMPT,
    config.AI_KNOWLEDGE_BASE ? `\n\nAdditional knowledge:\n${config.AI_KNOWLEDGE_BASE}` : '',
    `\n\nTone: ${config.AI_TONE}. Language: ${config.AI_LANGUAGE}.`,
  ].join('');

  if (isLoading) return (
    <div className="flex items-center justify-center py-24">
      <RefreshCw className="animate-spin text-slate-300" size={28}/>
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-10">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Bot className="text-indigo-600 dark:text-indigo-400"/> AI Master Control
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">
            Global prompts & settings that all admin AI chatbots inherit
          </p>
        </div>
        <button
          onClick={() => saveMut.mutate(config)}
          disabled={saveMut.isPending || !changed}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-black transition-all
            ${changed
              ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-md'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
            }`}>
          {saveMut.isPending ? <RefreshCw size={14} className="animate-spin"/> : <Save size={14}/>}
          {changed ? 'Save changes' : 'No changes'}
        </button>
      </div>

      {/* Info strip */}
      <div className="flex items-start gap-3 bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 rounded-2xl p-4">
        <Globe size={16} className="text-indigo-600 dark:text-indigo-400 flex-shrink-0 mt-0.5"/>
        <p className="text-indigo-700 dark:text-indigo-400 text-sm leading-relaxed">
          These settings are the <strong>global defaults</strong> for every admin's AI assistant.
          Individual admins can override with their own Gemini API key in Settings, but this
          system prompt and tone apply to all shops using the platform Gemini key.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left — main config */}
        <div className="lg:col-span-2 space-y-5">

          {/* System Prompt */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <MessageSquare size={16} className="text-indigo-500"/>
              <h3 className="font-black text-slate-800 dark:text-slate-100">System prompt</h3>
              <span className="ml-auto text-xs text-slate-400">
                {config.AI_SYSTEM_PROMPT.length} chars
              </span>
            </div>
            <textarea
              rows={8}
              value={config.AI_SYSTEM_PROMPT}
              onChange={e => set('AI_SYSTEM_PROMPT', e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-indigo-400 resize-y font-mono leading-relaxed"
              placeholder="System prompt for all admin AI chatbots..."/>
            <button onClick={() => set('AI_SYSTEM_PROMPT', DEFAULT_PROMPT)}
              className="mt-2 text-xs text-indigo-600 dark:text-indigo-400 hover:underline font-bold">
              Reset to default
            </button>
          </div>

          {/* Knowledge Base */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <BookOpen size={16} className="text-indigo-500"/>
              <h3 className="font-black text-slate-800 dark:text-slate-100">Knowledge base</h3>
              <span className="ml-1 text-xs text-slate-400">(optional)</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 leading-relaxed">
              Extra context injected into every AI session — pricing policies, product categories,
              regional information, compliance rules, etc.
            </p>
            <textarea
              rows={5}
              value={config.AI_KNOWLEDGE_BASE}
              onChange={e => set('AI_KNOWLEDGE_BASE', e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-indigo-400 resize-y leading-relaxed"
              placeholder="e.g. Our platform supports retail, wholesale, jewellery, pharmacy, and grocery shops. GST rates in India: 0%, 5%, 12%, 18%, 28%..."/>
          </div>

          {/* Churn config */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-4">
              <Sliders size={16} className="text-indigo-500"/>
              <h3 className="font-black text-slate-800 dark:text-slate-100">Churn prediction thresholds</h3>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  Inactivity = at-risk (days)
                </label>
                <input type="number" min="1" max="90"
                  value={config.CHURN_RISK_DAYS}
                  onChange={e => set('CHURN_RISK_DAYS', e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-indigo-400"/>
                <p className="text-[10px] text-slate-400 mt-1">Days with no new bills = flag admin</p>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  Bill drop = at-risk (%)
                </label>
                <input type="number" min="10" max="100"
                  value={config.CHURN_BILL_DROP_THRESHOLD}
                  onChange={e => set('CHURN_BILL_DROP_THRESHOLD', e.target.value)}
                  className="w-full px-3 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none focus:border-indigo-400"/>
                <p className="text-[10px] text-slate-400 mt-1">% drop in monthly billing = flag admin</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right — tone + preview */}
        <div className="space-y-5">
          {/* Tone */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles size={16} className="text-indigo-500"/>
              <h3 className="font-black text-slate-800 dark:text-slate-100">Response tone</h3>
            </div>
            <div className="space-y-2">
              {TONE_OPTIONS.map(t => (
                <button key={t.value} onClick={() => set('AI_TONE', t.value)}
                  className={`w-full flex items-start gap-3 p-3 rounded-xl border text-left transition-all
                    ${config.AI_TONE === t.value
                      ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-900/20'
                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}>
                  <div className={`w-4 h-4 rounded-full border-2 flex-shrink-0 mt-0.5 flex items-center justify-center
                    ${config.AI_TONE === t.value ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300 dark:border-slate-700'}`}>
                    {config.AI_TONE === t.value && <div className="w-1.5 h-1.5 bg-white dark:bg-slate-900 rounded-full"/>}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{t.label}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{t.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Language */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Globe size={16} className="text-indigo-500"/>
              <h3 className="font-black text-slate-800 dark:text-slate-100">Response language</h3>
            </div>
            <div className="space-y-2">
              {LANGUAGE_OPTIONS.map(l => (
                <button key={l.value} onClick={() => set('AI_LANGUAGE', l.value)}
                  className={`w-full flex items-start gap-3 p-3 rounded-xl border text-left transition-all
                    ${config.AI_LANGUAGE === l.value
                      ? 'border-indigo-400 bg-indigo-50 dark:bg-indigo-900/20'
                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                    }`}>
                  <div className={`w-4 h-4 rounded-full border-2 flex-shrink-0 mt-0.5 flex items-center justify-center
                    ${config.AI_LANGUAGE === l.value ? 'border-indigo-600 bg-indigo-600' : 'border-slate-300 dark:border-slate-700'}`}>
                    {config.AI_LANGUAGE === l.value && <div className="w-1.5 h-1.5 bg-white dark:bg-slate-900 rounded-full"/>}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{l.label}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{l.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Max tokens */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-black text-slate-800 dark:text-slate-100 text-sm">Max response tokens</h3>
              <span className="font-black text-indigo-600 dark:text-indigo-400">{config.AI_MAX_TOKENS}</span>
            </div>
            <input type="range" min="200" max="2000" step="100"
              value={config.AI_MAX_TOKENS}
              onChange={e => set('AI_MAX_TOKENS', e.target.value)}
              className="w-full"/>
            <div className="flex justify-between text-[10px] text-slate-400 mt-1">
              <span>Shorter (200)</span><span>Longer (2000)</span>
            </div>
          </div>

          {/* Preview toggle */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-black text-slate-800 dark:text-slate-100 text-sm">Full prompt preview</h3>
              <ToggleSwitch checked={preview} onChange={setPreview}/>
            </div>
            {preview && (
              <pre className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 overflow-auto max-h-60 whitespace-pre-wrap leading-relaxed font-mono">
                {fullPrompt}
              </pre>
            )}
            {!preview && (
              <p className="text-xs text-slate-400">Toggle to see the complete prompt sent to Gemini</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}