// src/pages/Login.jsx — REPLACE EXISTING with dark mode support
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Package2, RefreshCw, ArrowRight, Smartphone, Fingerprint } from 'lucide-react';
import api from '../api/axiosConfig';
import { clearSession, getToken, homePath, setSession } from '../utils/session';
import toast from 'react-hot-toast';
import { browserSupportsWebAuthn, startAuthentication } from '@simplewebauthn/browser';
import { faceError } from '../components/FaceLogin';

export default function Login() {
  const navigate = useNavigate();

  const [step,     setStep]     = useState('login');  // login | otp
  const [mobile,   setMobile]   = useState('');
  const [password, setPassword] = useState('');
  const [otp,      setOtp]      = useState(['','','','','','']);
  const [showPass, setShowPass] = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [otpTimer, setOtpTimer] = useState(0);

  // Redirect if already logged in
  useEffect(() => {
    if (!getToken()) return;
    const path = homePath();
    if (path === '/') clearSession();   // token without a usable profile
    else navigate(path, { replace: true });
  }, [navigate]);

  // OTP countdown timer
  useEffect(() => {
    if (otpTimer <= 0) return;
    const id = setInterval(() => setOtpTimer(t => t - 1), 1000);
    return () => clearInterval(id);
  }, [otpTimer]);

  const handleLogin = async (e) => {
    e?.preventDefault();
    if (!mobile || !password) return toast.error('Mobile aur password daalo');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', { mobile, password });
      if (data.access_token) {
        finishLogin(data);
      } else if (data.requiresOtp) {
        setOtp(['','','','','','']);
        setStep('otp');
        setOtpTimer(120);
        toast.success('OTP bheja gaya!');
      } else {
        toast.error('Login response samajh nahi aaya. Dobara try karein.');
      }
    } catch (e) {
      toast.error(e.response?.data?.message || 'Login fail ho gaya');
    } finally {
      setLoading(false);
    }
  };

  const faceLogin = async () => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/passkeys/login/options');
      const response = await startAuthentication({ optionsJSON: data.options });
      finishLogin((await api.post('/auth/passkeys/login/verify', { requestId: data.requestId, response })).data);
    } catch (e) { toast.error(faceError(e), { duration: 6000 }); } finally { setLoading(false); }
  };

  // `digits` is passed in by auto-submit: state is not updated yet at that moment
  const handleOtp = async (digits = otp) => {
    if (loading) return;
    const code = digits.join('');
    if (code.length !== 6) return toast.error('6 digit OTP daalo');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/verify-otp', { mobile, otp: code });
      finishLogin(data);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Galat OTP');
      setOtp(['','','','','','']);
    } finally {
      setLoading(false);
    }
  };

  const finishLogin = (data) => {
    setSession(data.access_token, data.user);
    navigate(homePath(data.user));
    toast.success('Login successful! 🎉');
  };

  const handleOtpDigit = (i, val) => {
    const digit = val.replace(/\D/g,'').slice(-1);
    const next  = [...otp];
    next[i] = digit;
    setOtp(next);
    if (digit && i < 5) document.getElementById(`otp-${i+1}`)?.focus();
    if (digit && next.every(Boolean)) handleOtp(next);
  };

  const handleOtpPaste = (e) => {
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6).split('');
    if (digits.length !== 6) return;
    e.preventDefault();
    setOtp(digits);
    handleOtp(digits);
  };

  const handleOtpKey = (i, e) => {
    if (e.key === 'Backspace' && !otp[i] && i > 0) {
      document.getElementById(`otp-${i-1}`)?.focus();
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 flex items-center justify-center p-4">

      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-blue-600 rounded-2xl mb-4 shadow-lg">
            <Package2 size={32} className="text-white"/>
          </div>
          <h1 className="text-2xl font-black text-white">
            munshi<span className="text-blue-400">Pro</span>
          </h1>
          <p className="text-slate-400 text-sm mt-1">Smart GST Billing for India</p>
        </div>

        {/* Card */}
        <div className="bg-white dark:bg-slate-800 rounded-3xl p-7 shadow-2xl">

          {step === 'login' && (
            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <h2 className="text-xl font-black text-slate-800 dark:text-white mb-1">Welcome back</h2>
                <p className="text-slate-500 dark:text-slate-400 text-sm">Apna account login karein</p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Mobile Number</label>
                  <div className="relative">
                    <Smartphone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"/>
                    <input
                      type="tel" inputMode="numeric" maxLength={10}
                      value={mobile} onChange={e => setMobile(e.target.value.replace(/\D/g,''))}
                      placeholder="10-digit mobile"
                      className="w-full pl-10 pr-4 py-3 border border-slate-200 dark:border-slate-600 rounded-xl text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900 bg-white dark:bg-slate-700 text-slate-800 dark:text-white placeholder-slate-400"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">Password</label>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      value={password} onChange={e => setPassword(e.target.value)}
                      placeholder="Password"
                      className="w-full pl-4 pr-10 py-3 border border-slate-200 dark:border-slate-600 rounded-xl text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900 bg-white dark:bg-slate-700 text-slate-800 dark:text-white placeholder-slate-400"
                    />
                    <button type="button" onClick={() => setShowPass(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                      {showPass ? <EyeOff size={16}/> : <Eye size={16}/>}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white py-3.5 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-colors shadow-md"
              >
                {loading ? <RefreshCw size={16} className="animate-spin"/> : <ArrowRight size={16}/>}
                {loading ? 'Logging in...' : 'Login'}
              </button>
              {browserSupportsWebAuthn() && <button type="button" onClick={faceLogin} disabled={loading} className="w-full border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"><Fingerprint size={17}/> Face / fingerprint se login</button>}
            </form>
          )}

          {step === 'otp' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-black text-slate-800 dark:text-white mb-1">Enter OTP</h2>
                <p className="text-slate-500 dark:text-slate-400 text-sm">
                  OTP bheja gaya <strong className="text-slate-700 dark:text-slate-200">+91 {mobile}</strong> par
                </p>
              </div>

              <div className="flex gap-2 justify-center">
                {otp.map((digit, i) => (
                  <input
                    key={i} id={`otp-${i}`}
                    type="text" inputMode="numeric" maxLength={1}
                    value={digit}
                    onChange={e => handleOtpDigit(i, e.target.value)}
                    onKeyDown={e => handleOtpKey(i, e)}
                    onPaste={handleOtpPaste}
                    className={`w-11 h-13 text-center text-lg font-black border-2 rounded-xl outline-none transition-colors
                      text-slate-800 dark:text-white
                      ${digit ? 'border-blue-500 bg-blue-50 dark:bg-slate-700' : 'border-slate-200 dark:border-slate-600 dark:bg-slate-700'
                    } focus:border-blue-500`}
                  />
                ))}
              </div>

              <button
                onClick={() => handleOtp()}
                disabled={loading || otp.join('').length !== 6}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white py-3.5 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {loading ? <RefreshCw size={16} className="animate-spin"/> : null}
                {loading ? 'Verifying...' : 'Verify OTP'}
              </button>

              <div className="text-center">
                {otpTimer > 0 ? (
                  <p className="text-slate-400 text-xs">Resend in {otpTimer}s</p>
                ) : (
                  <button onClick={() => { setStep('login'); setOtp(['','','','','','']); }}
                    className="text-blue-600 text-xs font-bold hover:underline">
                    ← Wapas jao / Resend OTP
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-slate-500 text-xs mt-6">
          © {new Date().getFullYear()} munshiPro · Smart ERP for Indian Businesses
        </p>
      </div>
    </div>
  );
}