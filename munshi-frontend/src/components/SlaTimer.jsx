import React, { useState, useEffect } from 'react';
import { AlertTriangle, Clock } from 'lucide-react';

export default function SlaTimer({ slaDeadline, slaBreached, isCompact = false }) {
  const [timeLeft, setTimeLeft] = useState({ h: 0, m: 0, s: 0, overdue: false });

  useEffect(() => {
    if (!slaDeadline) return;

    const calc = () => {
      const ms = new Date(slaDeadline).getTime() - Date.now();
      if (ms <= 0) {
        setTimeLeft({ h: 0, m: 0, s: 0, overdue: true });
        return;
      }
      setTimeLeft({
        h:       Math.floor(ms / (1000 * 60 * 60)),
        m:       Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60)),
        s:       Math.floor((ms % (1000 * 60)) / 1000),
        overdue: false,
      });
    };

    calc();
    const interval = setInterval(calc, 1000);
    return () => clearInterval(interval);
  }, [slaDeadline]);

  if (!slaDeadline) return null;

  const isRed    = slaBreached || timeLeft.overdue;
  const isOrange = !isRed && timeLeft.h < 6;

  if (isCompact) {
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black
        ${isRed ? 'bg-red-100 text-red-700' : isOrange ? 'bg-orange-100 text-orange-700' : 'bg-green-100 text-green-700'}`}>
        <Clock size={9}/>
        {isRed
          ? 'SLA Breached'
          : `${String(timeLeft.h).padStart(2,'0')}:${String(timeLeft.m).padStart(2,'0')}:${String(timeLeft.s).padStart(2,'0')}`
        }
      </span>
    );
  }

  return (
    <div className={`rounded-xl px-4 py-3 flex items-center gap-3
      ${isRed
        ? 'bg-red-50 border border-red-200'
        : isOrange
          ? 'bg-orange-50 border border-orange-200'
          : 'bg-green-50 border border-green-200'
      }`}
    >
      <AlertTriangle size={18} className={isRed ? 'text-red-500' : isOrange ? 'text-orange-500' : 'text-green-500'}/>
      <div className="flex-1">
        <p className={`text-xs font-black uppercase tracking-wider ${isRed ? 'text-red-700' : isOrange ? 'text-orange-700' : 'text-green-700'}`}>
          {isRed ? 'SLA Breached — Critical' : 'SLA Timer (24hr)'}
        </p>
        {!isRed && (
          <p className={`text-lg font-black mt-0.5 font-mono ${isOrange ? 'text-orange-800' : 'text-green-800'}`}>
            {String(timeLeft.h).padStart(2,'0')}:{String(timeLeft.m).padStart(2,'0')}:{String(timeLeft.s).padStart(2,'0')}
          </p>
        )}
      </div>
      {isRed && (
        <span className="text-xs text-red-600 font-bold">Immediate action required</span>
      )}
      {isOrange && !isRed && (
        <span className="text-xs text-orange-600 font-bold">Resolve soon</span>
      )}
    </div>
  );
}