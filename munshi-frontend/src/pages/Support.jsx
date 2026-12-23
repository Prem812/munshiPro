import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MessageSquare, Plus, Send, ChevronRight, Clock, CheckCircle2,
  AlertTriangle, ArrowUpCircle, Users, X, RefreshCw, Inbox,
  MessageCircle, Circle, Eye, Forward, ShieldAlert, Loader2,
  ChevronDown, LifeBuoy, BadgeCheck, HourglassIcon, Lock,
} from 'lucide-react';
import api from '../api/axiosConfig';
import { SOCKET_URL } from '../config';
import { getToken } from '../utils/session';
import { toList } from '../utils/list';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';

// ── Helpers ─────────────────────────────────────────────────────────────────
const STATUS_META = {
  OPEN:        { label: 'Open',        color: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',     icon: <Circle size={10} className="fill-blue-500 text-blue-500"/> },
  SEEN:        { label: 'Seen',        color: 'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400', icon: <Eye size={10}/> },
  IN_PROGRESS: { label: 'In Progress', color: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400',   icon: <HourglassIcon size={10}/> },
  OBSERVATION: { label: 'Observation', color: 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400', icon: <Clock size={10}/> },
  RESOLVED:    { label: 'Resolved',    color: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400',icon: <CheckCircle2 size={10}/> },
  CLOSED:      { label: 'Closed',      color: 'bg-slate-100 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400',   icon: <Lock size={10}/> },
};

const PRIORITY_META = {
  LOW:    { label: 'Low',    color: 'bg-slate-100 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400' },
  MEDIUM: { label: 'Medium', color: 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400' },
  HIGH:   { label: 'High',   color: 'bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400' },
  URGENT: { label: 'Urgent', color: 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400' },
};

const StatusBadge = ({ status }) => {
  const m = STATUS_META[status] || STATUS_META.OPEN;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black transition-colors ${m.color}`}>
      {m.icon} {m.label}
    </span>
  );
};

const PriorityBadge = ({ priority }) => {
  const m = PRIORITY_META[priority] || PRIORITY_META.MEDIUM;
  return <span className={`px-2 py-0.5 rounded text-[9px] font-black transition-colors ${m.color}`}>{m.label}</span>;
};

const timeAgo = (date) => {
  const s = Math.floor((Date.now() - new Date(date)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s/60)}m ago`;
  if (s < 86400) return `${Math.floor(s/3600)}h ago`;
  return `${Math.floor(s/86400)}d ago`;
};


// ─────────────────────────────────────────────────────────────────────────────
const Support = () => {
  const user       = JSON.parse(localStorage.getItem('munshi_user') || '{}');
  const isEmployee = user.role === 'EMPLOYEE';
  const isAdmin    = user.role === 'ADMIN';
  const myId       = user.id;

  // ── Tab state ──
  const [tab, setTab] = useState('tickets'); // 'tickets' | 'dm'

  // ── Ticket list ──
  const [tickets,    setTickets]    = useState([]);
  const [loadingList, setLoadingList] = useState(true);

  // ── Active ticket (chat view) ──
  const [activeTicket, setActiveTicket] = useState(null);
  const [messages,     setMessages]     = useState([]);
  const [msgText,      setMsgText]      = useState('');
  const [sendingMsg,   setSendingMsg]   = useState(false);
  const messagesEndRef = useRef(null);

  // ── New ticket form ──
  const [showNewForm,  setShowNewForm]  = useState(false);
  const [newTitle,     setNewTitle]     = useState('');
  const [newDesc,      setNewDesc]      = useState('');
  const [newPriority,  setNewPriority]  = useState('MEDIUM');
  const [creating,     setCreating]     = useState(false);

  // ── DM chat ──
  const [dmTarget,     setDmTarget]     = useState(null);  // { id, name, role }
  const [dmMessages,   setDmMessages]   = useState([]);
  const [dmText,       setDmText]       = useState('');
  const [employees,    setEmployees]    = useState([]); // for admin — list of employees
  const [dmUnread,     setDmUnread]     = useState(0);
  const dmEndRef = useRef(null);

  // ── Socket ──
  const socketRef = useRef(null);
  // Socket handlers are registered once, so they read the open chat through refs
  const activeTicketRef = useRef(null);
  const dmTargetRef     = useRef(null);
  useEffect(() => { activeTicketRef.current = activeTicket; }, [activeTicket]);
  useEffect(() => { dmTargetRef.current = dmTarget; }, [dmTarget]);

  // ─── Init socket ──────────────────────────────────────────────────────────
  useEffect(() => {
    const socket = io(SOCKET_URL, { auth: { token: getToken() }, transports: ['websocket'] });
    socketRef.current = socket;

    // Join personal DM room
    socket.emit('joinDM', myId);

    // New ticket message
    socket.on('newTicketMessage', (msg) => {
      // Only messages of the ticket that is open right now
      if (msg.ticketId && msg.ticketId !== activeTicketRef.current?.id) return;
      setMessages(prev => (msg.id && prev.some(m => m.id === msg.id)) ? prev : [...prev, msg]);
    });

    // New DM
    socket.on('newDM', (msg) => {
      const openWith = dmTargetRef.current?.id;
      const inOpenChat = openWith && (msg.fromId === openWith || msg.toId === openWith);
      if (!inOpenChat) {
        if (msg.fromId !== myId) setDmUnread(n => n + 1);
        return;
      }
      setDmMessages(prev => {
        // Avoid duplicates (echo back to sender causes double)
        if (prev.some(m => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    });

    // Ticket status changed
    socket.on('ticketStatusChanged', ({ ticketId, newStatus }) => {
      setTickets(prev => prev.map(t => t.id === ticketId ? { ...t, status: newStatus } : t));
      if (activeTicketRef.current?.id === ticketId) setActiveTicket(prev => ({ ...prev, status: newStatus }));
    });

    return () => socket.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId]);

  // ─── Fetch ticket list ────────────────────────────────────────────────────
  const fetchTickets = useCallback(async () => {
    setLoadingList(true);
    try {
      const endpoint = isEmployee ? '/tickets/my' : isAdmin ? '/tickets' : '/tickets/all';
      const { data } = await api.get(endpoint);
      setTickets(toList(data, 'tickets'));
    } catch { toast.error('Could not load tickets'); }
    finally { setLoadingList(false); }
  }, [isEmployee, isAdmin]);

  useEffect(() => { fetchTickets(); }, [fetchTickets]);

  // ─── Fetch employees for admin DM ────────────────────────────────────────
  useEffect(() => {
    if (!isAdmin) return;
    api.get('/tickets/dm/my-employees/list')
      .then(r => setEmployees(toList(r.data, 'employees')))
      .catch(() => {});
  }, [isAdmin]);

  // ─── Fetch unread DM count ────────────────────────────────────────────────
  useEffect(() => {
    api.get('/tickets/dm/unread/count')
      .then(r => setDmUnread(r.data.count))
      .catch(() => {});
  }, []);

  // ─── Auto-scroll messages ────────────────────────────────────────────────
  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);
  useEffect(() => { dmEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [dmMessages]);

  // ─── Open ticket ─────────────────────────────────────────────────────────
  const openTicket = async (ticket) => {
    setActiveTicket(ticket);
    socketRef.current?.emit('joinTicket', ticket.id);
    try {
      const { data } = await api.get(`/tickets/${ticket.id}/messages`);
      setMessages(toList(data, 'messages'));
      // Update local list to reflect seen status
      await fetchTickets();
    } catch {}
  };

  // ─── Create ticket ────────────────────────────────────────────────────────
  const handleCreate = async () => {
    if (!newTitle.trim() || !newDesc.trim()) { toast.error('Title and description required'); return; }
    setCreating(true);
    try {
      const { data } = await api.post('/tickets', { title: newTitle, description: newDesc, priority: newPriority });
      setTickets(prev => [data, ...prev]);
      setShowNewForm(false); setNewTitle(''); setNewDesc(''); setNewPriority('MEDIUM');
      toast.success('Ticket raised successfully!');
    } catch (e) { toast.error(e.response?.data?.message || 'Failed to create ticket'); }
    finally { setCreating(false); }
  };

  // ─── Send message on ticket ───────────────────────────────────────────────
  const sendMessage = async () => {
    if (!msgText.trim() || !activeTicket) return;
    setSendingMsg(true);
    const text = msgText; setMsgText('');
    try {
      socketRef.current?.emit('ticketMessage', {
        ticketId: activeTicket.id, senderId: myId,
        senderRole: user.role, message: text,
      });
    } catch { toast.error('Failed to send'); }
    finally { setSendingMsg(false); }
  };

  // ─── Status update ────────────────────────────────────────────────────────
  const updateStatus = async (ticketId, newStatus) => {
    try {
      await api.put(`/tickets/${ticketId}/status`, { status: newStatus });
      setTickets(prev => prev.map(t => t.id === ticketId ? { ...t, status: newStatus } : t));
      if (activeTicket?.id === ticketId) setActiveTicket(prev => ({ ...prev, status: newStatus }));
      socketRef.current?.emit('ticketStatusChanged', { ticketId, newStatus });
      toast.success(`Status → ${STATUS_META[newStatus]?.label}`);
    } catch (e) { toast.error(e.response?.data?.message || 'Failed to update status'); }
  };

  // ─── Forward to SuperAdmin ────────────────────────────────────────────────
  const forwardTicket = async (ticketId) => {
    try {
      await api.put(`/tickets/${ticketId}/forward`);
      setTickets(prev => prev.map(t => t.id === ticketId ? { ...t, forwardedToSuperAdmin: true } : t));
      if (activeTicket?.id === ticketId) setActiveTicket(prev => ({ ...prev, forwardedToSuperAdmin: true }));
      toast.success('Ticket forwarded to SuperAdmin');
    } catch (e) { toast.error(e.response?.data?.message || 'Failed to forward'); }
  };

  // ─── Open DM conversation ─────────────────────────────────────────────────
  const openDM = async (target) => {
    setDmTarget(target);
    setDmUnread(0);
    try {
      const { data } = await api.get(`/tickets/dm/${target.id}`);
      setDmMessages(toList(data, 'messages'));
      socketRef.current?.emit('joinDM', myId);
    } catch {}
  };

  // For employee — auto-detect admin
  useEffect(() => {
    if (!isEmployee || tab !== 'dm') return;
    api.get('/tickets/dm/my-admin/id')
      .then(async r => {
        const adminId = r.data.adminId;
        // Get basic info about admin
        const msgs = await api.get(`/tickets/dm/${adminId}`);
        setDmTarget({ id: adminId, name: 'Admin', role: 'ADMIN' });
        setDmMessages(toList(msgs.data, 'messages'));
        socketRef.current?.emit('joinDM', myId);
      })
      .catch(() => toast.error('Could not connect to admin'));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEmployee, tab]);

  // ─── Send DM ──────────────────────────────────────────────────────────────
  const sendDM = async () => {
    if (!dmText.trim() || !dmTarget) return;
    const text = dmText; setDmText('');
    socketRef.current?.emit('sendDM', {
      fromId: myId, toId: dmTarget.id,
      fromName: user.name || user.mobile, fromRole: user.role,
      message: text,
    });
  };

  // ─── Unseen ticket count ──────────────────────────────────────────────────
  const unseenCount = tickets.filter(t => isAdmin ? !t.seenByAdmin : false).length;

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-[1400px] mx-auto h-[calc(100vh-100px)] flex flex-col transition-colors">

      {/* ── Page Header ── */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2 transition-colors">
            <LifeBuoy size={20} className="text-blue-600 dark:text-blue-400"/> Help & Support
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 transition-colors">
            {isEmployee ? 'Raise tickets or message your admin directly' : isAdmin ? 'Manage employee tickets and communications' : 'Review forwarded tickets from admins'}
          </p>
        </div>
        {isEmployee && (
          <button onClick={() => setShowNewForm(true)}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl font-black text-sm shadow-md transition-colors border border-transparent dark:border-blue-600">
            <Plus size={16}/> Raise Ticket
          </button>
        )}
        {isAdmin && (
          <button onClick={() => setShowNewForm(true)}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl font-black text-sm shadow-md transition-colors border border-transparent dark:border-blue-600">
            <Plus size={16}/> New Ticket
          </button>
        )}
      </div>

      {/* ── Tabs ── */}
      <div className="flex gap-1 bg-slate-100 dark:bg-slate-800/50 p-1 rounded-xl mb-4 w-fit transition-colors">
        <button onClick={() => setTab('tickets')}
          className={`px-4 py-2 rounded-lg text-sm font-black transition-all flex items-center gap-2 ${tab==='tickets'?'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm':'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'}`}>
          <Inbox size={15}/> Tickets
          {unseenCount > 0 && <span className="bg-red-500 text-white text-[9px] px-1.5 py-0.5 rounded-full">{unseenCount}</span>}
        </button>
        <button onClick={() => setTab('dm')}
          className={`px-4 py-2 rounded-lg text-sm font-black transition-all flex items-center gap-2 ${tab==='dm'?'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm':'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300'}`}>
          <MessageCircle size={15}/> Direct Message
          {dmUnread > 0 && <span className="bg-red-500 text-white text-[9px] px-1.5 py-0.5 rounded-full">{dmUnread}</span>}
        </button>
      </div>

      {/* ── TICKETS TAB ── */}
      {tab === 'tickets' && (
        <div className="flex flex-1 gap-4 min-h-0 transition-colors">

          {/* Left: Ticket List */}
          <div className="w-80 flex-shrink-0 flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
            <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 transition-colors">
              <p className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest transition-colors">
                {tickets.length} Ticket{tickets.length !== 1 ? 's' : ''}
              </p>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-50 dark:divide-slate-800/50 custom-scrollbar transition-colors">
              {loadingList ? (
                <div className="flex items-center justify-center h-32 transition-colors"><Loader2 className="animate-spin text-slate-400 dark:text-slate-500" size={20}/></div>
              ) : tickets.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-40 text-slate-400 dark:text-slate-500 transition-colors">
                  <Inbox size={28} opacity={0.3}/>
                  <p className="text-xs mt-2">No tickets yet</p>
                  {isEmployee && <button onClick={() => setShowNewForm(true)} className="mt-3 text-xs text-blue-600 dark:text-blue-400 font-bold transition-colors">Raise your first ticket</button>}
                </div>
              ) : tickets.map(t => (
                <button key={t.id} onClick={() => openTicket(t)}
                  className={`w-full text-left p-3 hover:bg-blue-50 dark:hover:bg-slate-800/80 transition-colors ${activeTicket?.id === t.id ? 'bg-blue-50 dark:bg-blue-900/20 border-l-2 border-blue-500' : 'border-l-2 border-transparent'}`}>
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <p className={`text-xs font-black leading-tight line-clamp-1 flex-1 transition-colors ${isAdmin && !t.seenByAdmin ? 'text-blue-700 dark:text-blue-400' : 'text-slate-800 dark:text-slate-200'}`}>
                      {isAdmin && !t.seenByAdmin && <span className="inline-block w-1.5 h-1.5 bg-blue-500 dark:bg-blue-400 rounded-full mr-1 mb-0.5 transition-colors"/>}
                      {t.title}
                    </p>
                    <StatusBadge status={t.status}/>
                  </div>
                  <div className="flex items-center justify-between transition-colors">
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium transition-colors">
                      {t.raisedBy?.name || 'Unknown'} · {timeAgo(t.updatedAt || t.createdAt)}
                    </p>
                    {t.forwardedToSuperAdmin && (
                      <span className="text-[9px] font-black text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-900/30 px-1.5 py-0.5 rounded transition-colors">↑ Escalated</span>
                    )}
                  </div>
                  {t.messages?.[0] && (
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 line-clamp-1 italic transition-colors">"{t.messages[0].message}"</p>
                  )}
                </button>
              ))}
            </div>
            <div className="p-2 border-t border-slate-100 dark:border-slate-800 transition-colors">
              <button onClick={fetchTickets} className="w-full flex items-center justify-center gap-2 text-xs text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 py-1.5 font-bold transition-colors">
                <RefreshCw size={12}/> Refresh
              </button>
            </div>
          </div>

          {/* Right: Ticket Chat or Placeholder */}
          <div className="flex-1 flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
            {!activeTicket ? (
              <div className="flex flex-col items-center justify-center flex-1 text-slate-400 dark:text-slate-500 transition-colors">
                <MessageSquare size={40} opacity={0.2}/>
                <p className="text-sm mt-3 font-bold">Select a ticket to view</p>
                <p className="text-xs mt-1">Or raise a new one using the button above</p>
              </div>
            ) : (
              <>
                {/* Ticket Header */}
                <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1 transition-colors">
                        <StatusBadge status={activeTicket.status}/>
                        <PriorityBadge priority={activeTicket.priority}/>
                        {activeTicket.forwardedToSuperAdmin && (
                          <span className="text-[9px] font-black text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-900/30 px-1.5 py-0.5 rounded border border-orange-200 dark:border-orange-800/50 transition-colors">↑ Escalated to SuperAdmin</span>
                        )}
                      </div>
                      <h2 className="font-black text-slate-800 dark:text-slate-100 text-sm leading-tight transition-colors">{activeTicket.title}</h2>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 transition-colors">
                        By {activeTicket.raisedBy?.name || 'Unknown'} · #{activeTicket.id.slice(-6)}
                      </p>
                    </div>

                    {/* Action buttons — role-based */}
                    <div className="flex items-center gap-1.5 flex-shrink-0 flex-wrap justify-end transition-colors">

                      {/* Admin can move to OBSERVATION (marks resolved for 24h check) */}
                      {isAdmin && ['SEEN','IN_PROGRESS','OPEN'].includes(activeTicket.status) && (
                        <button onClick={() => updateStatus(activeTicket.id, 'OBSERVATION')}
                          className="flex items-center gap-1 bg-purple-100 dark:bg-purple-900/30 hover:bg-purple-200 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-400 px-2.5 py-1.5 rounded-lg text-xs font-black transition-colors">
                          <HourglassIcon size={12}/> Mark Resolved
                        </button>
                      )}

                      {/* Admin can forward to SuperAdmin */}
                      {isAdmin && !activeTicket.forwardedToSuperAdmin && activeTicket.status !== 'CLOSED' && (
                        <button onClick={() => forwardTicket(activeTicket.id)}
                          className="flex items-center gap-1 bg-orange-100 dark:bg-orange-900/30 hover:bg-orange-200 dark:hover:bg-orange-900/50 text-orange-700 dark:text-orange-400 px-2.5 py-1.5 rounded-lg text-xs font-black transition-colors">
                          <Forward size={12}/> Escalate
                        </button>
                      )}

                      {/* Ticket raiser confirms observation → close early */}
                      {activeTicket.raisedById === myId && activeTicket.status === 'OBSERVATION' && (
                        <button onClick={() => updateStatus(activeTicket.id, 'RESOLVED')}
                          className="flex items-center gap-1 bg-emerald-100 dark:bg-emerald-900/30 hover:bg-emerald-200 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-400 px-2.5 py-1.5 rounded-lg text-xs font-black transition-colors">
                          <BadgeCheck size={12}/> Confirm Resolved
                        </button>
                      )}

                      {/* Reopen if in OBSERVATION (issue reappeared) */}
                      {activeTicket.raisedById === myId && activeTicket.status === 'OBSERVATION' && (
                        <button onClick={() => updateStatus(activeTicket.id, 'IN_PROGRESS')}
                          className="flex items-center gap-1 bg-red-100 dark:bg-red-900/30 hover:bg-red-200 dark:hover:bg-red-900/50 text-red-700 dark:text-red-400 px-2.5 py-1.5 rounded-lg text-xs font-black transition-colors">
                          <AlertTriangle size={12}/> Issue Returned
                        </button>
                      )}

                      <button onClick={() => setActiveTicket(null)} className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors">
                        <X size={16} className="text-slate-500 dark:text-slate-400"/>
                      </button>
                    </div>
                  </div>

                  {/* Description */}
                  <div className="mt-2 bg-white dark:bg-slate-900 rounded-lg p-2.5 border border-slate-200 dark:border-slate-800 transition-colors">
                    <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1 transition-colors">Description</p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed transition-colors">{activeTicket.description}</p>
                  </div>

                  {/* Observation countdown */}
                  {activeTicket.status === 'OBSERVATION' && activeTicket.observationEndsAt && (
                    <div className="mt-2 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800/50 rounded-lg p-2 flex items-center gap-2 transition-colors">
                      <HourglassIcon size={14} className="text-purple-600 dark:text-purple-400 flex-shrink-0 transition-colors"/>
                      <p className="text-[11px] text-purple-700 dark:text-purple-300 font-bold transition-colors">
                        In observation — auto-resolves {new Date(activeTicket.observationEndsAt).toLocaleString('en-IN', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' })}.
                        Ticket raiser can confirm early or report issue returned.
                      </p>
                    </div>
                  )}
                </div>

                {/* Messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50 dark:bg-slate-900/50 custom-scrollbar transition-colors">
                  {messages.length === 0 && (
                    <div className="text-center text-slate-400 dark:text-slate-500 text-xs py-6 transition-colors">No messages yet. Start the conversation.</div>
                  )}
                  {messages.map((msg, i) => {
                    const isMe = msg.senderId === myId || msg.sender?.id === myId;
                    return (
                      <div key={msg.id || i} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[70%] ${isMe ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'} rounded-2xl px-3.5 py-2.5 shadow-sm transition-colors`}>
                          <p className={`text-[10px] font-black mb-1 transition-colors ${isMe ? 'text-blue-200' : 'text-slate-400 dark:text-slate-500'}`}>
                            {msg.sender?.name || 'Unknown'} · {msg.sender?.role || msg.senderRole}
                          </p>
                          <p className="text-xs leading-relaxed">{msg.message}</p>
                          <p className={`text-[9px] mt-1 text-right transition-colors ${isMe ? 'text-blue-200' : 'text-slate-400 dark:text-slate-500'}`}>{timeAgo(msg.createdAt)}</p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef}/>
                </div>

                {/* Message Input */}
                {activeTicket.status !== 'CLOSED' ? (
                  <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex gap-2 transition-colors">
                    <input
                      value={msgText} onChange={e => setMsgText(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage()}
                      placeholder="Type your message..."
                      className="flex-1 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none focus:border-blue-400 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-50 dark:focus:ring-blue-900/30 transition-colors"
                    />
                    <button onClick={sendMessage} disabled={sendingMsg || !msgText.trim()}
                      className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 rounded-xl flex items-center gap-1.5 text-xs font-black transition-colors border border-transparent dark:border-blue-600">
                      {sendingMsg ? <Loader2 size={14} className="animate-spin"/> : <Send size={14}/>}
                    </button>
                  </div>
                ) : (
                  <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-center transition-colors">
                    <p className="text-xs text-slate-400 dark:text-slate-500 flex items-center justify-center gap-1.5 transition-colors">
                      <Lock size={12}/> This ticket is closed
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ── DM TAB ── */}
      {tab === 'dm' && (
        <div className="flex flex-1 gap-4 min-h-0 transition-colors">

          {/* Admin: employee selector */}
          {isAdmin && (
            <div className="w-72 flex-shrink-0 flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
              <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 transition-colors">
                <p className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest flex items-center gap-2 transition-colors">
                  <Users size={12}/> Your Staff ({employees.length})
                </p>
              </div>
              <div className="flex-1 overflow-y-auto divide-y divide-slate-50 dark:divide-slate-800/50 custom-scrollbar transition-colors">
                {employees.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-32 text-slate-400 dark:text-slate-500 transition-colors">
                    <Users size={24} opacity={0.3}/><p className="text-xs mt-2">No staff added</p>
                  </div>
                ) : employees.map(emp => (
                  <button key={emp.id} onClick={() => openDM({ id: emp.id, name: emp.name || emp.mobile, role: 'EMPLOYEE' })}
                    className={`w-full text-left p-3 hover:bg-blue-50 dark:hover:bg-slate-800/80 transition-colors ${dmTarget?.id === emp.id ? 'bg-blue-50 dark:bg-blue-900/20 border-l-2 border-blue-500' : 'border-l-2 border-transparent'}`}>
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 bg-indigo-100 dark:bg-indigo-900/30 rounded-full flex items-center justify-center flex-shrink-0 transition-colors">
                        <span className="text-indigo-700 dark:text-indigo-400 font-black text-xs transition-colors">{(emp.name||emp.mobile||'?')[0].toUpperCase()}</span>
                      </div>
                      <div>
                        <p className="text-xs font-black text-slate-800 dark:text-slate-200 transition-colors">{emp.name || emp.mobile}</p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 transition-colors">{emp.mobile}</p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* DM Chat window */}
          <div className="flex-1 flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
            {!dmTarget && isAdmin ? (
              <div className="flex flex-col items-center justify-center flex-1 text-slate-400 dark:text-slate-500 transition-colors">
                <MessageCircle size={40} opacity={0.2}/>
                <p className="text-sm mt-3 font-bold">Select a staff member to chat</p>
              </div>
            ) : dmTarget ? (
              <>
                <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center gap-3 transition-colors">
                  <div className="w-9 h-9 bg-indigo-100 dark:bg-indigo-900/30 rounded-full flex items-center justify-center transition-colors">
                    <span className="text-indigo-700 dark:text-indigo-400 font-black text-sm transition-colors">{(dmTarget.name||'?')[0].toUpperCase()}</span>
                  </div>
                  <div>
                    <p className="font-black text-slate-800 dark:text-slate-100 text-sm transition-colors">{dmTarget.name}</p>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 transition-colors">{dmTarget.role}</p>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50 dark:bg-slate-900/50 custom-scrollbar transition-colors">
                  {dmMessages.length === 0 && (
                    <div className="text-center text-slate-400 dark:text-slate-500 text-xs py-8 transition-colors">No messages yet. Say hello!</div>
                  )}
                  {dmMessages.map((msg, i) => {
                    const isMe = msg.fromId === myId;
                    return (
                      <div key={msg.id || i} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[70%] ${isMe ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'} rounded-2xl px-3.5 py-2.5 shadow-sm transition-colors`}>
                          <p className="text-xs leading-relaxed">{msg.message}</p>
                          <p className={`text-[9px] mt-1 text-right transition-colors ${isMe ? 'text-indigo-200' : 'text-slate-400 dark:text-slate-500'}`}>{timeAgo(msg.createdAt)}</p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={dmEndRef}/>
                </div>

                <div className="p-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex gap-2 transition-colors">
                  <input
                    value={dmText} onChange={e => setDmText(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendDM()}
                    placeholder={`Message ${dmTarget.name}...`}
                    className="flex-1 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs outline-none focus:border-indigo-400 dark:focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 dark:focus:ring-indigo-900/30 transition-colors"
                  />
                  <button onClick={sendDM} disabled={!dmText.trim()}
                    className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-4 rounded-xl flex items-center gap-1.5 text-xs font-black transition-colors border border-transparent dark:border-indigo-600">
                    <Send size={14}/>
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center flex-1 text-slate-400 dark:text-slate-500 transition-colors">
                <Loader2 size={24} className="animate-spin opacity-40"/>
                <p className="text-xs mt-2">Connecting to admin...</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── New Ticket Modal ── */}
      {showNewForm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-colors">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg transition-colors">
            <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-800 transition-colors">
              <h3 className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-2 transition-colors">
                <ShieldAlert size={18} className="text-blue-600 dark:text-blue-400"/> Raise a Ticket
              </h3>
              <button onClick={() => setShowNewForm(false)} className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors">
                <X size={18} className="text-slate-500 dark:text-slate-400"/>
              </button>
            </div>
            <div className="p-5 space-y-4 transition-colors">
              <div>
                <label className="block text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1.5 transition-colors">Title *</label>
                <input value={newTitle} onChange={e => setNewTitle(e.target.value)}
                  placeholder="Brief summary of the issue"
                  className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-blue-400 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-50 dark:focus:ring-blue-900/30 transition-colors"/>
              </div>
              <div>
                <label className="block text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1.5 transition-colors">Description *</label>
                <textarea value={newDesc} onChange={e => setNewDesc(e.target.value)}
                  placeholder="Explain the issue in detail..."
                  rows={4}
                  className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-blue-400 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-50 dark:focus:ring-blue-900/30 resize-none transition-colors"/>
              </div>
              <div>
                <label className="block text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1.5 transition-colors">Priority</label>
                <select value={newPriority} onChange={e => setNewPriority(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-blue-400 dark:focus:border-blue-500 transition-colors">
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
            </div>
            <div className="p-5 border-t border-slate-100 dark:border-slate-800 flex gap-3 transition-colors">
              <button onClick={() => setShowNewForm(false)}
                className="flex-1 py-2.5 border-2 border-slate-200 dark:border-slate-700 rounded-xl font-black text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm transition-colors">
                Cancel
              </button>
              <button onClick={handleCreate} disabled={creating}
                className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-colors border border-transparent dark:border-blue-600">
                {creating ? <><Loader2 size={15} className="animate-spin"/> Creating...</> : <><Plus size={15}/> Raise Ticket</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Support;