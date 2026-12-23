import React, { useEffect, useState } from 'react';

const MaintenancePage = ({ onStaffLogin }) => {
  const [dots, setDots] = useState('');

  // Animated dots
  useEffect(() => {
    const interval = setInterval(() => {
      setDots(prev => prev.length >= 3 ? '' : prev + '.');
    }, 500);
    return () => clearInterval(interval);
  }, []);

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 50%, #0f172a 100%)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: "'Segoe UI', Arial, sans-serif",
      color: '#fff',
      padding: '24px',
      textAlign: 'center',
      position: 'relative',
      overflow: 'hidden',
    }}>

      {/* Glowing background circles */}
      <div style={{ position: 'absolute', top: '-100px', left: '-100px', width: '400px', height: '400px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(37,99,235,0.15) 0%, transparent 70%)', pointerEvents: 'none' }}/>
      <div style={{ position: 'absolute', bottom: '-100px', right: '-100px', width: '400px', height: '400px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(99,102,241,0.15) 0%, transparent 70%)', pointerEvents: 'none' }}/>

      {/* Gear animation */}
      <div style={{ marginBottom: '40px', position: 'relative' }}>
        <svg width="100" height="100" viewBox="0 0 100 100" style={{ animation: 'spin 4s linear infinite' }}>
          <defs>
            <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } } @keyframes spin-reverse { from { transform: rotate(0deg); } to { transform: rotate(-360deg); } } @keyframes pulse { 0%,100% { opacity: 0.6; } 50% { opacity: 1; } }`}</style>
          </defs>
          <circle cx="50" cy="50" r="30" fill="none" stroke="#2563eb" strokeWidth="3" strokeDasharray="8 4" opacity="0.6"/>
          <circle cx="50" cy="50" r="18" fill="none" stroke="#6366f1" strokeWidth="2" strokeDasharray="4 3" style={{ animation: 'spin-reverse 3s linear infinite' }} />
          <circle cx="50" cy="50" r="8" fill="#2563eb" opacity="0.8"/>
          {[0, 45, 90, 135, 180, 225, 270, 315].map((angle, i) => (
            <rect key={i} x="47" y="10" width="6" height="14" rx="2" fill="#2563eb" opacity="0.7"
              transform={`rotate(${angle} 50 50)`}/>
          ))}
        </svg>
      </div>

      {/* Main text */}
      <div style={{ marginBottom: '16px' }}>
        <span style={{
          background: 'linear-gradient(135deg, #2563eb, #6366f1)',
          padding: '6px 20px',
          borderRadius: '100px',
          fontSize: '11px',
          fontWeight: '800',
          letterSpacing: '3px',
          textTransform: 'uppercase',
          display: 'inline-block',
          marginBottom: '24px',
        }}>munshiPro</span>
      </div>

      <h1 style={{
        fontSize: 'clamp(28px, 5vw, 44px)',
        fontWeight: '900',
        margin: '0 0 16px',
        lineHeight: 1.2,
        letterSpacing: '-0.5px',
      }}>
        We're Upgrading Things
        <span style={{ color: '#2563eb' }}>{dots}</span>
      </h1>

      <p style={{
        fontSize: 'clamp(14px, 2vw, 18px)',
        color: 'rgba(255,255,255,0.6)',
        maxWidth: '480px',
        lineHeight: 1.7,
        margin: '0 0 48px',
        fontWeight: '400',
      }}>
        Our team is working hard to bring you a better experience.
        We'll be back shortly. Thank you for your patience! 🙏
      </p>

      {/* Progress bar */}
      <div style={{
        width: '280px',
        height: '4px',
        background: 'rgba(255,255,255,0.1)',
        borderRadius: '100px',
        overflow: 'hidden',
        marginBottom: '48px',
      }}>
        <div style={{
          height: '100%',
          background: 'linear-gradient(90deg, #2563eb, #6366f1)',
          borderRadius: '100px',
          animation: 'progress 2s ease-in-out infinite alternate',
        }}/>
        <style>{`@keyframes progress { from { width: 30%; } to { width: 85%; } }`}</style>
      </div>

      {/* Info cards */}
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center', marginBottom: '48px' }}>
        {[
          { icon: '🔧', label: 'Maintenance', sub: 'In Progress' },
          { icon: '⚡', label: 'Estimated', sub: 'Back Soon' },
          { icon: '📞', label: 'Support', sub: 'Available' },
        ].map((card, i) => (
          <div key={i} style={{
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '16px',
            padding: '16px 24px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '4px',
            minWidth: '100px',
          }}>
            <span style={{ fontSize: '24px' }}>{card.icon}</span>
            <span style={{ fontSize: '12px', fontWeight: '800', letterSpacing: '1px', textTransform: 'uppercase', opacity: 0.8 }}>{card.label}</span>
            <span style={{ fontSize: '11px', color: '#2563eb', fontWeight: '700' }}>{card.sub}</span>
          </div>
        ))}
      </div>

      {onStaffLogin && (
        <button type="button" onClick={onStaffLogin}
          style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.55)', fontSize: '13px', textDecoration: 'underline', cursor: 'pointer', marginBottom: '16px' }}>
          Staff / Admin login
        </button>
      )}

      {/* Footer */}
      <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: '12px', fontWeight: '500' }}>
        Powered by <strong style={{ color: 'rgba(255,255,255,0.5)' }}>munshiPro</strong> — Smart Billing for Indian Businesses
      </p>
    </div>
  );
};

export default MaintenancePage;