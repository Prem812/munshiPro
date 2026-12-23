import React, { useEffect, useState } from 'react';
import { browserSupportsWebAuthn, startRegistration } from '@simplewebauthn/browser';
import { Fingerprint, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';

const deviceName = () => { const u = navigator.userAgent; return u.match(/iPhone|iPad|Android|Windows|Macintosh|Linux/)?.[0].replace('Macintosh', 'Mac') || 'Mera device'; };
export const faceError = (e) => e.response?.data?.message || (e.name === 'NotAllowedError' ? 'Cancel hua ya samay khatam ho gaya' : e.name === 'InvalidStateError' ? 'Ye device pehle se juda hai' : 'Is device par nahi chala. Screen lock (face/finger/PIN) set hai?');

/** Face, finger or screen lock of this device as login. The device keeps the face; the server only gets a public key. */
const FaceLogin = () => {
  const [list, setList] = useState([]);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api.get('/auth/passkeys').then(r => setList(r.data)).catch(() => {});
  useEffect(() => { load(); }, []);
  const add = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const { data } = await api.post('/auth/passkeys/register/options', { password });
      const response = await startRegistration({ optionsJSON: data.options });
      const { data: done } = await api.post('/auth/passkeys/register/verify', { requestId: data.requestId, name: deviceName(), response });
      toast.success(done.message); setPassword(''); load();
    } catch (err) { toast.error(faceError(err), { duration: 6000 }); } finally { setBusy(false); }
  };
  const remove = async (k) => {
    if (!window.confirm(`${k.name} se face/fingerprint login band karein?`)) return;
    try { await api.delete(`/auth/passkeys/${k.id}`); load(); } catch (err) { toast.error(faceError(err)); }
  };
  const when = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  return (
    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100">
      <h3 className="font-black flex items-center gap-2 mb-1"><Fingerprint size={18} className="text-blue-600 dark:text-blue-400"/> Face / fingerprint login</h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Is phone ya computer ke apne face, fingerprint ya screen lock se login. Aapka chehra isi device me rehta hai, server par nahi jaata.</p>
      {list.map(k => (
        <div key={k.id} className="flex items-center justify-between gap-2 py-2 border-t border-slate-100 dark:border-slate-800 text-sm">
          <span><b>{k.name}</b> <span className="text-xs text-slate-500 dark:text-slate-400">juda {when(k.createdAt)}{k.lastUsedAt && `, pichhla login ${when(k.lastUsedAt)}`}</span></span>
          <button onClick={() => remove(k)} aria-label={`${k.name} hatayein`} className="text-red-500 p-1"><Trash2 size={15}/></button>
        </div>
      ))}
      {browserSupportsWebAuthn() ? (
        <form onSubmit={add} className="flex flex-wrap gap-2 mt-2">
          <input type="password" autoComplete="current-password" aria-label="Apna password" placeholder="Apna password" value={password} onChange={e => setPassword(e.target.value)} className="flex-1 min-w-[150px] px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 outline-none focus:border-blue-500"/>
          <button disabled={busy || !password} className="bg-blue-600 disabled:opacity-50 text-white font-bold text-sm px-4 py-2 rounded-lg">{busy ? 'Device dekhein…' : 'Ye device jodein'}</button>
        </form>
      ) : <p className="text-xs text-amber-700 dark:text-amber-400">Is browser me ye nahi chalta. App https address par khuli honi chahiye.</p>}
    </div>
  );
};
export default FaceLogin;
