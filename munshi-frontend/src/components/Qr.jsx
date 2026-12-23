import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** QR made on this device. Nothing is fetched from another site, so it also works offline. */
const Qr = ({ value, size = 200, dark = '#000000', ...rest }) => {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let on = true;
    if (!value) { setSrc(''); return undefined; }
    // Four pixels per point, so small printed codes stay sharp
    QRCode.toDataURL(value, { width: size * 4, margin: 1, errorCorrectionLevel: value.length > 600 ? 'L' : 'M', color: { dark, light: '#ffffff' } }).then(s => { if (on) setSrc(s); }).catch(() => { if (on) setSrc(''); });
    return () => { on = false; };
  }, [value, size, dark]);
  return src ? <img src={src} width={size} height={size} alt="QR code" {...rest}/> : <div style={{ width: size, height: size }}/>;
};
export default Qr;
