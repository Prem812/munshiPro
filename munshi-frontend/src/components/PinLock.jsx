import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Lock, Shield, Eye, EyeOff, RefreshCw, KeyRound, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';
import { clearSession } from '../utils/session';

const MAX_IDLE_MS = 5 * 60 * 1000;
const PIN_LENGTH = 6;

const PinLock = () => {
  const [isLocked, setIsLocked] = useState(false);
  const [mode, setMode] = useState('verify'); // 'verify' | 'setup' | 'done'
  const [pin, setPin] = useState(['', '', '', '', '', '']);
  const [confirmPin, setConfirmPin] = useState(['', '', '', '', '', '']);
  const [showPin, setShowPin] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState(0);

  const pinRefs = useRef([]);
  const confirmRefs = useRef([]);
  const idleTimer = useRef(null);
  const user = JSON.parse(localStorage.getItem('munshi_user') || '{}');
  const isAdmin = user?.role === 'ADMIN';

  // --- 1. SPACEBAR TOGGLE LOGIC (Laptop/Desktop) ---
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (isLocked && (e.code === 'Space' || e.keyCode === 32)) {
        e.preventDefault(); // Space se scroll na ho aur input me space na jaye
        setShowPin(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLocked]);

  // --- 2. AUTO-SUBMIT LOGIC ---
  useEffect(() => {
    const pinStr = pin.join('');
    const confirmStr = confirmPin.join('');

    if (mode === 'verify' && pinStr.length === PIN_LENGTH && !isLoading) {
      handleVerify();
    } else if (mode === 'setup' && pinStr.length === PIN_LENGTH && confirmStr.length === PIN_LENGTH && !isLoading) {
      handleSetupPin();
    }
  }, [pin, confirmPin, mode]);

  const checkPinSetup = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const { data } = await api.get('/auth/session');
      if (!data.pinSet) {
        setMode('setup');
        setIsLocked(true);
      }
    } catch {}
  }, [isAdmin]);

  const lockScreen = useCallback(() => {
    if (!isAdmin) return;
    setIsLocked(true);
    setMode('verify');
    setPin(['', '', '', '', '', '']);
    setConfirmPin(['', '', '', '', '', '']);
    setError('');
    setTimeout(() => pinRefs.current[0]?.focus(), 100);
  }, [isAdmin]);

  const resetIdleTimer = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(lockScreen, MAX_IDLE_MS);
  }, [lockScreen]);

  useEffect(() => {
    if (!isAdmin) return;
    checkPinSetup();
    const handleVisibilityChange = () => { if (document.hidden) lockScreen(); };
    // Clicking into the Razorpay checkout iframe also blurs the window; that is not "away"
    const handleBlur = () => setTimeout(() => {
      if (document.activeElement?.tagName !== 'IFRAME') lockScreen();
    }, 0);
    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach(e => document.addEventListener(e, resetIdleTimer, { passive: true }));
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    resetIdleTimer();

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
      events.forEach(e => document.removeEventListener(e, resetIdleTimer));
      if (idleTimer.current) clearTimeout(idleTimer.current);
    };
  }, [isAdmin, checkPinSetup, lockScreen, resetIdleTimer]);

  const handlePinChange = (index, value, isConfirm = false) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const current = isConfirm ? [...confirmPin] : [...pin];
    current[index] = digit;
    isConfirm ? setConfirmPin(current) : setPin(current);
    setError('');
    if (digit && index < PIN_LENGTH - 1) {
      const refs = isConfirm ? confirmRefs : pinRefs;
      refs.current[index + 1]?.focus();
    }
  };

  const handlePinPaste = (e, isConfirm = false) => {
    const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, PIN_LENGTH);
    if (digits.length !== PIN_LENGTH) return;
    e.preventDefault();
    (isConfirm ? setConfirmPin : setPin)(digits.split(''));
    setError('');
  };

  const handlePinKeyDown = (index, e, isConfirm = false) => {
    if (e.key === 'Backspace') {
      const current = isConfirm ? [...confirmPin] : [...pin];
      if (!current[index] && index > 0) {
        const refs = isConfirm ? confirmRefs : pinRefs;
        refs.current[index - 1]?.focus();
      }
    }
  };

  const handleVerify = async () => {
    const pinStr = pin.join('');
    if (pinStr.length !== PIN_LENGTH) return;
    setIsLoading(true);
    try {
      await api.post('/auth/pin/verify', { pin: pinStr });
      setIsLocked(false);
      setMode('verify');
      setPin(['', '', '', '', '', '']);
      setAttempts(0);
      resetIdleTimer();
    } catch (err) {
      setError(err.isOffline ? 'Internet nahi hai, PIN verify nahi ho paya' : (err.response?.data?.message || 'Wrong PIN'));
      setPin(['', '', '', '', '', '']);
      if (!err.isOffline) setAttempts(a => a + 1);
      setTimeout(() => pinRefs.current[0]?.focus(), 100);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSetupPin = async () => {
    const pinStr = pin.join('');
    const confirmStr = confirmPin.join('');
    if (pinStr !== confirmStr) {
      setError('PINs do not match');
      setConfirmPin(['', '', '', '', '', '']);
      confirmRefs.current[0]?.focus();
      return;
    }
    setIsLoading(true);
    try {
      await api.post('/auth/pin/set', { pin: pinStr });
      toast.success('PIN set successfully!');
      setMode('done');
      setTimeout(() => { setIsLocked(false); resetIdleTimer(); }, 1500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to set PIN');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isAdmin || !isLocked) return null;

  const renderPinBoxes = (pinArr, refs, isConfirm = false) => (
    <div className="flex gap-2 sm:gap-3 justify-center">
      {pinArr.map((digit, i) => (
        <input
          key={i}
          ref={el => refs.current[i] = el}
          type={showPin ? 'text' : 'password'}
          inputMode="numeric"
          maxLength={1}
          value={digit}
          onChange={e => handlePinChange(i, e.target.value, isConfirm)}
          onKeyDown={e => handlePinKeyDown(i, e, isConfirm)}
          onPaste={e => handlePinPaste(e, isConfirm)}
          className={`w-10 h-12 sm:w-12 sm:h-14 text-center text-xl sm:text-2xl font-black border-2 rounded-xl outline-none transition-all
            ${error ? 'border-red-400 bg-red-50 text-red-600' 
                    : digit ? 'border-indigo-500 bg-indigo-50 text-indigo-700' 
                            : 'border-slate-200 bg-white shadow-sm'}
            focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100`}
        />
      ))}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[9999] bg-slate-900/95 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-[95%] sm:max-w-sm shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-300">
        
        {/* Header */}
        <div className="bg-gradient-to-br from-slate-900 to-indigo-900 p-6 sm:p-8 text-center relative overflow-hidden">
          <div className="relative z-10">
            <div className="w-12 h-12 sm:w-16 sm:h-16 bg-white/10 rounded-2xl flex items-center justify-center mx-auto mb-3 sm:mb-4 backdrop-blur-sm">
              {mode === 'done' ? <CheckCircle className="text-emerald-400 w-8 h-8" /> : <Lock className="text-indigo-300 w-8 h-8" />}
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white">
              {mode === 'setup' ? 'Set Session PIN' : mode === 'done' ? 'PIN Set!' : 'Session Locked'}
            </h2>
            <p className="text-slate-400 text-xs sm:text-sm mt-1">
              {mode === 'setup' ? 'Create a secure 6-digit PIN' : mode === 'done' ? 'You are all set' : `Welcome back, ${user.name || 'Admin'}`}
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5">
          {mode !== 'done' ? (
            <>
              <div className="space-y-4">
                {mode === 'setup' && <p className="text-center text-[10px] font-bold text-slate-400 uppercase tracking-tighter">Step 1: Create PIN</p>}
                {renderPinBoxes(pin, pinRefs)}
                
                {mode === 'setup' && (
                  <div className="space-y-4 pt-2">
                    <p className="text-center text-[10px] font-bold text-slate-400 uppercase tracking-tighter">Step 2: Confirm PIN</p>
                    {renderPinBoxes(confirmPin, confirmRefs, true)}
                  </div>
                )}
              </div>

              {error && <p className="text-red-500 text-[11px] text-center font-bold bg-red-50 py-2 rounded-lg">{error}</p>}

              <div className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                <button onClick={() => setShowPin(!showPin)} className="flex items-center gap-1.5 hover:text-indigo-600 transition-colors py-1 px-2 rounded-md hover:bg-slate-50">
                  {showPin ? <EyeOff size={14}/> : <Eye size={14}/>} 
                  {showPin ? 'Hide' : 'Show'} PIN <span className="hidden sm:inline-block opacity-40 ml-1">(Space)</span>
                </button>
                {mode === 'verify' && (attempts >= 3 || error) && (
                  <button onClick={() => { clearSession(); window.location.hash = '/'; }} className="text-red-500 hover:underline">Forgot? Logout</button>
                )}
              </div>

              <button 
                onClick={mode === 'verify' ? handleVerify : handleSetupPin} 
                disabled={isLoading}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3.5 sm:py-4 rounded-2xl font-black flex items-center justify-center gap-2 transition-all active:scale-[0.97] shadow-lg shadow-indigo-200"
              >
                {isLoading ? <RefreshCw className="animate-spin w-5 h-5"/> : <><Shield size={18}/> {mode === 'verify' ? 'Unlock' : 'Set PIN'}</>}
              </button>
            </>
          ) : (
            <div className="text-center py-10 space-y-3">
              <div className="flex justify-center"><RefreshCw className="animate-spin text-indigo-500" /></div>
              <p className="text-slate-500 font-medium">Verifying and Resuming...</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PinLock;