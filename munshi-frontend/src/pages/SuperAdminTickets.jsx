import React, { useState, useEffect, useRef } from 'react';
import { LifeBuoy, Send, MessageSquare, Clock, ArrowLeft, CheckCircle2, ShieldAlert, HourglassIcon, Lock, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { SOCKET_URL } from '../config';
import { getToken } from '../utils/session';
import { toList } from '../utils/list';
import { io } from 'socket.io-client';

const STATUS_COLOR = {
  OPEN:        'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400',
  SEEN:        'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',
  IN_PROGRESS: 'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400',
  OBSERVATION: 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400',
  RESOLVED:    'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400',
  CLOSED:      'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400',
};

const SuperAdminTickets = () => {
  const [tickets, setTickets]             = useState([]);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [messages, setMessages]           = useState([]);
  const [newMessage, setNewMessage]       = useState('');
  const [isLoading, setIsLoading]         = useState(true);
  const socketRef                         = useRef(null);
  const messagesEndRef                    = useRef(null);

  const currentUser   = JSON.parse(localStorage.getItem('munshi_user') || '{}');
  const currentUserId = currentUser.id;

  // ── Init socket ────────────────────────────────────────────────────────────
  useEffect(() => {
    fetchGlobalTickets();

    const socket = io(SOCKET_URL, {
      auth: { token: getToken() },
      transports: ['websocket'],
    });
    socketRef.current = socket;

    // ✅ Correct event name: newTicketMessage (not newMessage)
    socket.on('newTicketMessage', (msg) => {
      if (selectedTicketRef.current?.id === msg.ticketId) {
        setMessages(prev => [...prev, msg]);
      }
      fetchGlobalTickets();
    });

    socket.on('ticketStatusChanged', ({ ticketId, newStatus }) => {
      setTickets(prev => prev.map(t => t.id === ticketId ? { ...t, status: newStatus } : t));
      if (selectedTicketRef.current?.id === ticketId) {
        setSelectedTicket(prev => ({ ...prev, status: newStatus }));
      }
    });

    return () => socket.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep a ref to selectedTicket so socket callback can access current value
  const selectedTicketRef = useRef(selectedTicket);
  useEffect(() => { selectedTicketRef.current = selectedTicket; }, [selectedTicket]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const fetchGlobalTickets = async () => {
    try {
      const res = await api.get('/tickets/all');
      setTickets(toList(res.data, 'tickets'));
    } catch {
      console.error('Failed to load tickets');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectTicket = async (ticket) => {
    setSelectedTicket(ticket);
    try {
      const res = await api.get(`/tickets/${ticket.id}/messages`);
      setMessages(toList(res.data, 'messages'));
      // Join the ticket's socket room
      socketRef.current?.emit('joinTicket', ticket.id);
    } catch {
      toast.error('Failed to load chat history');
    }
  };

  const handleSendMessage = () => {
    if (!newMessage.trim() || !selectedTicket || !socketRef.current) return;

    // ✅ Correct event name: ticketMessage (not sendMessage)
    socketRef.current.emit('ticketMessage', {
      ticketId:   selectedTicket.id,
      senderId:   currentUserId,
      senderRole: 'SUPERADMIN',
      message:    newMessage,
    });
    setNewMessage('');
  };

  const updateStatus = async (status) => {
    if (selectedTicket?.status === 'CLOSED') {
      toast.error('This ticket is closed and cannot be modified.');
      return;
    }
    try {
      await api.put(`/tickets/${selectedTicket.id}/status`, { status });
      setSelectedTicket(prev => ({ ...prev, status }));
      setTickets(prev => prev.map(t => t.id === selectedTicket.id ? { ...t, status } : t));
      toast.success(`Status updated to ${status}`);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Update failed');
    }
  };

  return (
    <div className="max-w-[1600px] mx-auto h-[calc(100vh-6rem)] flex flex-col gap-4">

      {/* Header */}
      <div className="flex justify-between items-center bg-white dark:bg-slate-900 p-4 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700">
        <h1 className="text-xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <ShieldAlert className="text-red-600 dark:text-red-400" /> Admin Support Center
        </h1>
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full text-slate-500 dark:text-slate-400">
            Total: {tickets.length}
          </span>
          <button onClick={fetchGlobalTickets}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors">
            <RefreshCw size={14} className="text-slate-500 dark:text-slate-400"/>
          </button>
        </div>
      </div>

      <div className="flex flex-1 min-h-0 bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">

        {/* LEFT: Ticket List */}
        <div className={`w-full md:w-1/3 flex flex-col border-r border-slate-200 dark:border-slate-700 ${selectedTicket ? 'hidden md:flex' : 'flex'}`}>
          <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700">
            <h2 className="font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider text-xs">Forwarded Tickets</h2>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-2">
            {isLoading ? (
              <p className="p-4 text-center text-slate-400 text-sm">Loading...</p>
            ) : tickets.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-40 text-slate-400">
                <MessageSquare size={28} opacity={0.3}/>
                <p className="text-xs mt-2">No forwarded tickets yet</p>
              </div>
            ) : tickets.map(t => (
              <div key={t.id} onClick={() => handleSelectTicket(t)}
                className={`p-3 rounded-lg cursor-pointer border transition-colors ${selectedTicket?.id === t.id ? 'bg-indigo-50 dark:bg-indigo-900/20 border-indigo-200 dark:border-indigo-800' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                <div className="flex justify-between items-start mb-1">
                  <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/20 px-2 py-0.5 rounded uppercase">
                    {t.admin?.firmName || 'Shop'}
                  </span>
                  <span className={`text-[9px] font-black px-2 py-0.5 rounded uppercase tracking-widest ${STATUS_COLOR[t.status] || STATUS_COLOR.OPEN}`}>
                    {t.status}
                  </span>
                </div>
                <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm truncate">{t.title}</h3>
                <p className="text-[10px] text-slate-400 mt-1.5 flex items-center justify-between">
                  <span>By: {t.raisedBy?.name || t.admin?.name || '—'}</span>
                  <span className="flex items-center gap-1">
                    <Clock size={10}/> {new Date(t.createdAt).toLocaleDateString('en-IN')}
                  </span>
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT: Chat Panel */}
        <div className={`w-full md:w-2/3 flex flex-col bg-slate-50/50 dark:bg-slate-950/40 ${!selectedTicket ? 'hidden md:flex' : 'flex'}`}>
          {!selectedTicket ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
              <MessageSquare size={48} className="mb-4 opacity-20"/>
              <p className="font-medium text-sm">Select a ticket to respond</p>
            </div>
          ) : (
            <>
              {/* Ticket Header */}
              <div className="p-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <button className="md:hidden p-1.5 bg-slate-100 dark:bg-slate-800 rounded-md mt-0.5"
                      onClick={() => setSelectedTicket(null)}>
                      <ArrowLeft size={16}/>
                    </button>
                    <div>
                      <h2 className="font-black text-slate-800 dark:text-slate-100 text-base leading-tight">{selectedTicket.title}</h2>
                      <p className="text-xs text-indigo-600 dark:text-indigo-400 font-bold mt-0.5">
                        {selectedTicket.admin?.name} · {selectedTicket.admin?.firmName}
                      </p>
                      {selectedTicket.raisedBy && (
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Raised by: {selectedTicket.raisedBy.name} ({selectedTicket.raisedBy.role})
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Status selector */}
                  {selectedTicket.status === 'CLOSED' ? (
                    <span className="flex items-center gap-1.5 text-xs font-black text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg">
                      <Lock size={12}/> Closed
                    </span>
                  ) : (
                    <select
                      value={selectedTicket.status}
                      onChange={e => updateStatus(e.target.value)}
                      className="text-xs font-bold border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 outline-none bg-white dark:bg-slate-900 focus:border-indigo-400">
                      <option value="OPEN">OPEN</option>
                      <option value="IN_PROGRESS">IN PROGRESS</option>
                      <option value="OBSERVATION">OBSERVATION</option>
                      <option value="RESOLVED">RESOLVED</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                  )}
                </div>

                {/* Observation notice */}
                {selectedTicket.status === 'OBSERVATION' && selectedTicket.observationEndsAt && (
                  <div className="mt-2 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-lg p-2 flex items-center gap-2">
                    <HourglassIcon size={13} className="text-purple-600 dark:text-purple-400 flex-shrink-0"/>
                    <p className="text-[11px] text-purple-700 dark:text-purple-400 font-bold">
                      Observation period ends: {new Date(selectedTicket.observationEndsAt).toLocaleString('en-IN')}
                    </p>
                  </div>
                )}
              </div>

              {/* Issue description */}
              <div className="px-4 pt-3">
                <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800 p-3 rounded-xl text-indigo-900 dark:text-indigo-400 text-sm">
                  <p className="font-bold text-xs uppercase tracking-widest text-indigo-500 mb-1">Issue Reported</p>
                  <p>{selectedTicket.description}</p>
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.length === 0 && (
                  <p className="text-center text-slate-400 text-xs py-4">No messages yet</p>
                )}
                {messages.map((msg, i) => {
                  const isMe = msg.senderId === currentUserId;
                  return (
                    <div key={msg.id || i} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                      <div className={`rounded-2xl p-3 max-w-[75%] shadow-sm text-sm ${isMe ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}>
                        {!isMe && (
                          <p className="text-[10px] font-black text-slate-400 mb-1">
                            {msg.sender?.name || 'Unknown'} · {msg.sender?.role || msg.senderRole}
                          </p>
                        )}
                        <p>{msg.message}</p>
                        <p className={`text-[9px] mt-1 text-right ${isMe ? 'text-indigo-200' : 'text-slate-400'}`}>
                          {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef}/>
              </div>

              {/* Message input */}
              {selectedTicket.status === 'CLOSED' ? (
                <div className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 text-center">
                  <p className="text-xs text-slate-400 flex items-center justify-center gap-1.5">
                    <Lock size={12}/> Ticket is closed — no new messages
                  </p>
                </div>
              ) : (
                <div className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 flex gap-2">
                  <input
                    value={newMessage}
                    onChange={e => setNewMessage(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                    placeholder="Type your response..."
                    className="flex-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 outline-none focus:border-indigo-400 text-sm"
                  />
                  <button onClick={handleSendMessage} disabled={!newMessage.trim()}
                    className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white p-2.5 rounded-xl">
                    <Send size={18}/>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default SuperAdminTickets;