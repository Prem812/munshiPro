import {
  X, 
  Bot, 
  Send, 
  Minus, 
  Users, 
  Package, 
  Sparkles,
  RefreshCw,
  TrendingUp, 
  IndianRupee, 
  AlertTriangle,
} from 'lucide-react';
import React, { useState, useRef } from 'react';
import Draggable from 'react-draggable';
import api from '../api/axiosConfig';

const QUICK_ACTIONS = [
  { icon: IndianRupee,   label: 'Aaj ki sales?',      q: 'Aaj kitni sales hui? Total bills aur amount batao.' },
  { icon: AlertTriangle, label: 'Kitna udhaar hai?',  q: 'Total kitna udhaar pending hai? Top parties batao.' },
  { icon: Package,       label: 'Low stock?',         q: 'Kaunse products ka stock kam hai? Restock list do.' },
  { icon: TrendingUp,    label: 'Top products?',      q: 'Is mahine ke top 5 best selling products kaunse hain?' },
  { icon: Users,         label: 'Customers?',         q: 'Total kitne customers hain? Naye bhi batao.' },
  { icon: IndianRupee,   label: 'Kharcha?',           q: 'Is mahine total kharcha kitna hua? Batao.' },
];

const AIChatbot = () => {
  const [isOpen,      setIsOpen]      = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [messages,    setMessages]    = useState([
    {
      role: 'bot',
      text: 'Namaste! Main aapka munshiPro Business AI hu 🤖\nNeeche se sawaal choose karo ya khud likho!',
    },
  ]);
  const [input,     setInput]     = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const messagesEndRef = useRef(null);
  const nodeRef        = useRef(null);

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };

  const sendMessage = async (text) => {
    if (!text.trim() || isLoading) return;

    const userMsg = text.trim();
    setMessages(prev => [...prev, { role: 'user', text: userMsg }]);
    setInput('');
    setIsLoading(true);
    scrollToBottom();

    try {
      const { data } = await api.post('/ai/chat', {
        message: userMsg,
        history: messages.slice(-4),
      });

      setMessages(prev => [...prev, {
        role: 'bot',
        text: data.reply || '⚠️ Koi jawab nahi mila.',
      }]);
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Connection fail';
      setMessages(prev => [...prev, {
        role: 'bot',
        text: `⚠️ Error: ${msg}`,
      }]);
    } finally {
      setIsLoading(false);
      scrollToBottom();
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 bg-indigo-600 hover:bg-indigo-700 text-white
                   p-4 rounded-full shadow-2xl transition-all hover:scale-110 z-50"
        title="Munshi AI"
      >
        <Bot size={26} />
      </button>
    );
  }

  return (
    <Draggable nodeRef={nodeRef} handle=".chat-header" bounds="parent">
      <div
        ref={nodeRef}
        className="fixed z-50 bg-white border border-slate-200 shadow-2xl rounded-2xl
                   overflow-hidden flex flex-col bottom-6 right-6"
        style={{
          width:  384,
          height: isMinimized ? 56 : 580,
        }}
      >
        {/* ── Header ─────────────────────────────────────────────── */}
        <div className="chat-header bg-gradient-to-r from-indigo-600 to-purple-600
                        text-white px-4 py-3 flex justify-between items-center
                        cursor-move select-none flex-shrink-0"
             style={{ height: 56 }}>
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-indigo-200" />
            <div>
              <h3 className="font-bold text-sm leading-tight">Munshi AI</h3>
              {!isMinimized && <p className="text-[10px] text-indigo-200">Business Assistant</p>}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button onClick={() => setIsMinimized(!isMinimized)}
              className="p-1 rounded hover:bg-white/20">
              <Minus size={15} />
            </button>
            <button onClick={() => setIsOpen(false)}
              className="p-1 rounded hover:bg-red-500/30">
              <X size={15} />
            </button>
          </div>
        </div>

        {!isMinimized && (
          <>
            {/* ── Messages — FIXED height 200px ──────────────────── */}
            <div
              className="bg-slate-50 p-3 space-y-3 overflow-y-auto flex-shrink-0"
              style={{ height: 200 }}
            >
              {messages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {msg.role === 'bot' && (
                    <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center
                                    justify-center mr-1.5 flex-shrink-0 mt-0.5">
                      <Bot size={13} className="text-indigo-600" />
                    </div>
                  )}
                  <div
                    className={`max-w-[85%] px-3 py-2 rounded-2xl text-sm leading-relaxed
                      ${msg.role === 'user'
                        ? 'bg-indigo-600 text-white rounded-br-sm'
                        : 'bg-white border border-slate-200 text-slate-700 rounded-bl-sm shadow-sm'
                      }`}
                    style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}

              {isLoading && (
                <div className="flex justify-start">
                  <div className="w-6 h-6 rounded-full bg-indigo-100 flex items-center
                                  justify-center mr-1.5 flex-shrink-0">
                    <Bot size={13} className="text-indigo-600" />
                  </div>
                  <div className="bg-white border border-slate-200 text-slate-500 px-3 py-2
                                  rounded-2xl text-xs flex items-center gap-2 shadow-sm">
                    <RefreshCw size={12} className="animate-spin text-indigo-400" />
                    Data dekh raha hoon...
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* ── Quick Actions — FIXED height 224px, HAMESHA DIKHENGE ── */}
            <div
              className="bg-white border-t border-b border-slate-100 flex-shrink-0 p-3"
              style={{ height: 224 }}
            >
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-2">
                Quick Questions
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {QUICK_ACTIONS.map((action, i) => (
                  <button
                    key={i}
                    onClick={() => sendMessage(action.q)}
                    disabled={isLoading}
                    className="flex items-center gap-1.5 px-2.5 py-2 bg-slate-50
                               hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300
                               rounded-xl text-[11px] font-medium text-slate-600
                               hover:text-indigo-700 transition-all text-left
                               disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <action.icon size={12} className="shrink-0 text-indigo-500" />
                    <span className="truncate">{action.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* ── Input — FIXED height 60px ───────────────────────── */}
            <form
              onSubmit={handleSubmit}
              className="px-3 py-2.5 bg-white flex gap-2 flex-shrink-0"
              style={{ height: 60 }}
            >
              <input
                type="text"
                disabled={isLoading}
                placeholder="Ya khud kuch poochho..."
                value={input}
                onChange={e => setInput(e.target.value)}
                className="flex-1 px-3 py-2 bg-slate-100 rounded-xl outline-none text-sm
                           focus:bg-slate-200 transition-colors disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={isLoading || !input.trim()}
                className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300
                           text-white px-3 rounded-xl transition-colors"
              >
                <Send size={16} />
              </button>
            </form>
          </>
        )}
      </div>
    </Draggable>
  );
};

export default AIChatbot;