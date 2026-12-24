import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { FileText, MessageCircle, Printer, Receipt, X } from 'lucide-react';
import { amountInWords, hsnSummary, stateCode, stateTax } from '../utils/gst';
import Qr from './Qr';

const money = (n) => (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Settings → Invoice → Default Print Theme. Everything except THERMAL is an A4 page.
const A4_THEMES = {
  MODERN:  { accent: '#1d4ed8', font: 'Inter, Arial, sans-serif' },
  CLASSIC: { accent: '#000000', font: 'Arial, sans-serif' },
  VINTAGE: { accent: '#78350f', font: 'Georgia, serif' },
  LATEST:  { accent: '#047857', font: 'Inter, Arial, sans-serif' },
};

// Rules 46, 46A and 49: a bill without GST may not be called a tax invoice
const LEGAL_NAME = { BILL_OF_SUPPLY: 'BILL OF SUPPLY', COMPOSITION: 'BILL OF SUPPLY', INVOICE_CUM_BILL: 'INVOICE-CUM-BILL OF SUPPLY', NON_GST: 'BILL' };
const noTax = (inv) => ['COMPOSITION', 'NON_GST'].includes(inv.docType);
const COMPOSITION_LINE = 'Composition taxable person, not eligible to collect tax on supplies';
const COPIES = ['ORIGINAL FOR RECIPIENT', 'DUPLICATE FOR TRANSPORTER', 'TRIPLICATE FOR SUPPLIER'];
/** Rule 46(r): an e-invoice is only valid with its QR code on the paper */
const Irn = ({ inv, size }) => inv.irn && !inv.isCreditNote ? (
  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, breakInside: 'avoid', flexWrap: 'wrap' }}>
    {inv.signedQr && <Qr value={inv.signedQr} size={size}/>}
    <div style={{ fontSize: 9, flex: 1, minWidth: 120, wordBreak: 'break-all' }}><b>IRN:</b> {inv.irn}<br/><b>Ack:</b> {inv.ackNo} · {inv.ackDate}{!inv.signedQr && <><br/><b>QR code abhi nahi dala gaya</b></>}</div>
  </div>
) : null;

const docTitle = (inv) => inv.isCreditNote ? 'CREDIT NOTE' : inv.kind === 'QT' ? 'QUOTATION' : inv.kind === 'DC' ? 'DELIVERY CHALLAN' : inv.isEstimate ? 'ESTIMATE' : inv.invoiceNumber === 'SYNC-PENDING' ? 'PROVISIONAL BILL' : LEGAL_NAME[inv.docType] || 'TAX INVOICE';
const billNo   = (inv) => inv.invoiceNumber === 'SYNC-PENDING' ? 'Internet aane par milega' : inv.invoiceNumber;

/** Has this paper anything to do with money already received? */
const isBill = (inv) => !inv.isEstimate && !inv.kind && !inv.isCreditNote;
const docName = (inv) => inv.isCreditNote ? 'Credit note' : inv.kind === 'QT' ? 'Quotation' : inv.kind === 'DC' ? 'Challan' : inv.isEstimate ? 'Estimate' : 'Bill';
const footNote = (inv) => inv.isCreditNote && inv.gstAdjust === false ? 'Purane bill ka credit note: GST return me tax kam nahi hota.' : inv.kind === 'QT' ? `Ye quotation hai, tax invoice nahi.${inv.validUntil ? ` ${new Date(inv.validUntil).toLocaleDateString('en-IN')} tak valid.` : ''}` : inv.kind === 'DC' ? 'Ye bill nahi hai. Bill baad me diya jayega.' : null;
// Old bills have no gross value saved: their discount was taken off after tax
const beforeTax = (inv) => inv.grossTaxable > 0 && inv.discount > 0 ? r2(inv.grossTaxable + (inv.chargeTotal || 0) - inv.totalTaxable) : 0;
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
/** Freight sits inside each line's taxable value; on paper it gets a row of its own, so quantity x rate still reads right */
const paperLines = (inv) => {
  const cut = (i, k) => i.chargeAmt > 0 && i.taxableAmt > 0 ? r2((i[k] || 0) * i.chargeAmt / i.taxableAmt) : 0;
  const taxes = ['cgstAmt', 'sgstAmt', 'igstAmt'], freight = { taxable: 0, tax: 0 };
  const items = (inv.items || []).map(i => {
    const off = Object.fromEntries(taxes.map(k => [k, cut(i, k)])), tax = r2(taxes.reduce((s, k) => s + off[k], 0)), ch = i.chargeAmt || 0;
    freight.taxable = r2(freight.taxable + ch); freight.tax = r2(freight.tax + tax);
    return { ...i, taxableAmt: r2((i.taxableAmt || 0) - ch), ...Object.fromEntries(taxes.map(k => [k, r2((i[k] || 0) - off[k])])), total: r2(i.total - ch - tax) };
  });
  return { items, freight: freight.taxable > 0 ? { ...freight, total: r2(freight.taxable + freight.tax), name: (inv.charges || []).map(c => c.name).join(' + ') || 'Bhada' } : null };
};
const unitOf = (i) => i.unit || i.product?.unit || '';
const dueBy = (inv) => isBill(inv) && inv.dueAmount > 0 && inv.dueDate ? new Date(inv.dueDate).toLocaleDateString('en-IN') : null;
const batchLine = (i) => [...(i.batches || []).map(b => [b.batchNo && `Batch ${b.batchNo}`, b.expiryDate && `Exp ${b.expiryDate.split('-').reverse().join('/')}`].filter(Boolean).join(' ')), i.serials?.length && `S/N: ${i.serials.join(', ')}`].filter(Boolean).join(' · ');

const whatsappLink = (inv, shop) => {
  const mobile = String(inv.party?.mobile || '').replace(/\D/g, '').slice(-10);
  if (mobile.length !== 10) return null;
  const lines = [
    `*${shop.firmName || 'munshiPro'}*`,
    `${docName(inv)}${inv.invoiceNumber === 'SYNC-PENDING' ? '' : ` No: ${inv.invoiceNumber}`}`,
    `Date: ${new Date(inv.date).toLocaleDateString('en-IN')}`, '',
    ...(inv.site ? [`Site: ${inv.site}`, ''] : []),
    ...paperLines(inv).items.map(i => `${i.product?.name} x ${i.quantity} ${unitOf(i)} = ₹${money(i.total)}`), ...(paperLines(inv).freight ? [`${paperLines(inv).freight.name} = ₹${money(paperLines(inv).freight.total)}`] : []), '',
    ...(inv.discount > 0 ? [`Discount: ₹${money(inv.discount)}`] : []),
    `*Total: ₹${money(inv.grandTotal)}*`,
    ...(isBill(inv) && inv.dueAmount > 0 ? [`Baaki: ₹${money(inv.dueAmount)}${dueBy(inv) ? ` (${dueBy(inv)} tak)` : ''}`] : []),
    '', 'Dhanyavaad!',
  ];
  return `https://wa.me/91${mobile}?text=${encodeURIComponent(lines.join('\n'))}`;
};

const Row = ({ label, value, bold }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontWeight: bold ? 700 : 400 }}><span>{label}</span><span>{value}</span></div>
);

const MODES = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card', BANK: 'Bank', CHEQUE: 'Cheque', RAZORPAY: 'Online', ONLINE: 'Online', ADVANCE: 'Advance' };
/** Money received on the bill, by mode. Refunds are on the credit note. */
const received = (inv) => Object.entries((inv.payments || []).filter(p => p.amount > 0).reduce((m, p) => { const k = MODES[p.mode] || p.mode; m[k] = (m[k] || 0) + p.amount; return m; }, {}));
const Notes = ({ inv, sign = '' }) => <>{inv.dueReduced > 0 && <Row label="Udhaar me kam" value={`${sign}${money(inv.dueReduced)}`}/>}{inv.refunded > 0 && <Row bold label="Refund" value={`${sign}${money(inv.refunded)}`}/>}</>;

const Thermal = ({ inv, shop }) => {
  const { items, freight } = paperLines(inv);
  const line = <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }}/>;
  return (
    <div className="font-mono" style={{ color: '#000', background: '#fff', fontSize: 11, lineHeight: 1.3 }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 17, fontWeight: 700, textTransform: 'uppercase' }}>{shop.firmName || 'MY FIRM'}</div>
        {shop.address && <div>{shop.address}</div>}
        <div>{shop.state}</div>
        {shop.gstin && <div>GSTIN: {shop.gstin}</div>}
        {shop.mobile && <div>Ph: {shop.mobile}</div>}
        <div style={{ fontWeight: 700, marginTop: 3 }}>{docTitle(inv)}</div>
        {inv.docType === 'COMPOSITION' && <div style={{ fontSize: 9 }}>{COMPOSITION_LINE}</div>}
      </div>
      {line}
      <div>{docName(inv)} No: {billNo(inv)}</div>
      {inv.against && <div>Bill No: {inv.against}</div>}
      <div>Date: {new Date(inv.date).toLocaleString('en-IN')}</div>
      <div>Customer: {inv.party?.firmName || inv.partyName}</div>
      {inv.party?.mobile && <div>Ph: {inv.party.mobile}</div>}
      {inv.party?.gstin && <div>GSTIN: {inv.party.gstin}</div>}
      {inv.site && <div>Site: {inv.site}</div>}
      {inv.vehicleNo && <div>Gaadi: {inv.vehicleNo}</div>}
      {inv.party?.address && (inv.party.gstin || inv.totalTaxable >= 50000) && <div>{inv.party.address}</div>}
      {!noTax(inv) && (inv.totalIgst > 0 || inv.party?.gstin || inv.totalTaxable >= 50000) && <div>Place of supply: {inv.party?.state || shop.state} ({stateCode(inv.party?.state || shop.state)})</div>}
      {line}
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr style={{ borderBottom: '1px solid #000' }}><th style={{ textAlign: 'left' }}>Item</th><th>Qty</th><th style={{ textAlign: 'right' }}>Total</th></tr></thead>
        <tbody>
          {items.map(i => (
            <tr key={i.id} style={{ verticalAlign: 'top' }}>
              <td style={{ padding: '2px 4px 2px 0' }}>{i.product?.name}<br/><span style={{ fontSize: 9 }}>{i.product?.hsnCode ? `HSN ${i.product.hsnCode} · ` : ''}₹{i.rate}/{unitOf(i)}{!noTax(inv) && Number(i.gstRate ?? i.product?.gstRate) > 0 && ' + GST'}{batchLine(i) && <><br/>{batchLine(i)}</>}</span></td>
              <td style={{ textAlign: 'center' }}>{i.quantity} {unitOf(i)}</td>
              <td style={{ textAlign: 'right' }}>{money(i.total)}</td>
            </tr>
          ))}
          {freight && <tr><td>{freight.name}</td><td/><td style={{ textAlign: 'right' }}>{money(freight.total)}</td></tr>}
        </tbody>
      </table>
      {line}
      <Row label="Subtotal" value={`₹${money(inv.grossTaxable || inv.totalTaxable)}`}/>
      {freight && (inv.charges?.length ? inv.charges : [{ name: freight.name, amount: freight.taxable }]).map(c => <Row key={c.name} label={c.name} value={`₹${money(c.amount)}`}/>)}
      {beforeTax(inv) > 0 && <><Row label="Discount" value={`- ₹${money(beforeTax(inv))}`}/><Row label="Taxable" value={`₹${money(inv.totalTaxable)}`}/></>}
      {hsnSummary(inv.items).filter(h => h.rate > 0).reduce((rates, h) => {
        const r = rates.find(x => x.rate === h.rate);
        if (r) { r.cgst += h.cgst; r.sgst += h.sgst; r.igst += h.igst; } else rates.push({ ...h });
        return rates;
      }, []).map(h => h.igst > 0
        ? <Row key={h.rate} label={`IGST ${h.rate}%`} value={`₹${money(h.igst)}`}/>
        : <React.Fragment key={h.rate}><Row label={`CGST ${h.rate / 2}%`} value={`₹${money(h.cgst)}`}/><Row label={`${stateTax(shop.state)} ${h.rate / 2}%`} value={`₹${money(h.sgst)}`}/></React.Fragment>)}
      {inv.discount > 0 && !beforeTax(inv) && <Row label="Discount" value={`- ₹${money(inv.discount)}`}/>}
      {!!inv.roundOff && <Row label="Round off" value={money(inv.roundOff)}/>}
      {line}
      <div style={{ fontSize: 15 }}><Row bold label="GRAND TOTAL" value={`₹${money(inv.grandTotal)}`}/></div>
      {isBill(inv) && (received(inv).length ? received(inv) : [[`Paid (${inv.paymentStatus})`, inv.paidAmount]]).map(([m, a]) => <Row key={m} label={m} value={`₹${money(a)}`}/>)}
      {inv.isCreditNote && <Notes inv={inv} sign="₹"/>}
      {isBill(inv) && inv.dueAmount > 0 && <Row bold label={dueBy(inv) ? `Due (${dueBy(inv)} tak)` : 'Due'} value={`₹${money(inv.dueAmount)}`}/>}
      <Irn inv={inv} size={130}/>
      {line}
      <div style={{ textAlign: 'center', fontSize: 10 }}>
        <div>{footNote(inv) || (inv.isEstimate ? 'Ye bill nahi hai. Rate badal sakte hain.' : 'Thank you for shopping with us!')}</div>
        <div style={{ fontSize: 8, color: '#666', marginTop: 3 }}>Powered by munshiPro</div>
      </div>
    </div>
  );
};

const A4 = ({ inv, shop, theme, custom, copy }) => {
  const base = A4_THEMES[custom?.layout] || A4_THEMES[theme] || A4_THEMES.MODERN;
  const accent = custom?.primaryColor || base.accent, font = custom?.fontFamily ? `${custom.fontFamily}, Arial, sans-serif` : base.font;
  const inter = (inv.totalIgst || 0) > 0;
  const cell = { border: '1px solid #94a3b8', padding: '5px 6px' };
  const right = { ...cell, textAlign: 'right' };
  const head = { ...cell, background: accent, color: '#fff', fontWeight: 700, WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' };
  const place = inv.party?.state || shop.state;
  const hsn = hsnSummary(inv.items), { items, freight } = paperLines(inv);
  return (
    <div style={{ color: '#000', background: '#fff', fontFamily: font, fontSize: 12, lineHeight: 1.4 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: `3px solid ${accent}`, paddingBottom: 10, gap: 20 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 800, color: accent }}>{shop.firmName || 'MY FIRM'}</div>
          {shop.address && <div>{shop.address}</div>}
          <div>{shop.state}{stateCode(shop.state) && ` (Code ${stateCode(shop.state)})`}{shop.mobile && ` · Ph: ${shop.mobile}`}</div>
          {shop.gstin && <div><b>GSTIN:</b> {shop.gstin}</div>}
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: 18, fontWeight: 800 }}>{docTitle(inv)}</div>
          {inv.docType === 'COMPOSITION' && <div style={{ fontSize: 10, maxWidth: 230, marginLeft: 'auto' }}>{COMPOSITION_LINE}</div>}
          {copy && <div style={{ fontSize: 10 }}>({copy})</div>}
          <div><b>No:</b> {billNo(inv)}</div>
          {inv.against && <div><b>Against bill:</b> {inv.against} ({new Date(inv.againstDate || inv.date).toLocaleDateString('en-IN')})</div>}
          {inv.site && <div><b>Site:</b> {inv.site}</div>}
          {inv.vehicleNo && <div><b>Vehicle:</b> {inv.vehicleNo}</div>}
          <div><b>Date:</b> {new Date(inv.date).toLocaleDateString('en-IN')}</div>
          {!noTax(inv) && <><div><b>Place of supply:</b> {place}{stateCode(place) && ` (${stateCode(place)})`}</div><div><b>Reverse charge:</b> No</div></>}
        </div>
      </div>
      <div style={{ margin: '10px 0' }}>
        <div style={{ fontSize: 10, color: '#475569', textTransform: 'uppercase', fontWeight: 700 }}>Bill to</div>
        <div style={{ fontWeight: 700, fontSize: 14 }}>{inv.party?.firmName || inv.partyName}</div>
        {inv.party?.firmName && <div>{inv.partyName}</div>}
        {inv.party?.address && <div>{inv.party.address}</div>}
        <div>{[inv.party?.mobile && `Ph: ${inv.party.mobile}`, inv.party?.gstin && `GSTIN: ${inv.party.gstin}`].filter(Boolean).join(' · ')}</div>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr>
          <th style={head}>#</th><th style={{ ...head, textAlign: 'left' }}>Item</th><th style={head}>HSN</th><th style={head}>Qty</th>
          <th style={head}>Rate</th>{!noTax(inv) && <><th style={head}>Taxable</th><th style={head}>GST</th></>}<th style={head}>Amount</th>
        </tr></thead>
        <tbody>
          {items.map((i, n) => {
            const tax = (i.cgstAmt || 0) + (i.sgstAmt || 0) + (i.igstAmt || 0);
            const rate = hsnSummary([i])[0].rate;
            return (
              <tr key={i.id} style={{ breakInside: 'avoid' }}>
                <td style={{ ...cell, textAlign: 'center' }}>{n + 1}</td><td style={cell}>{i.product?.name}{batchLine(i) && <div style={{ fontSize: 10, color: '#475569' }}>{batchLine(i)}</div>}</td>
                <td style={{ ...cell, textAlign: 'center' }}>{i.product?.hsnCode || '-'}</td>
                <td style={right}>{i.quantity} {unitOf(i)}</td><td style={right}>{money(i.rate)}</td>
                {!noTax(inv) && <><td style={right}>{money(i.taxableAmt)}</td><td style={right}>{money(tax)}<br/><span style={{ fontSize: 10 }}>{rate}%</span></td></>}
                <td style={{ ...right, fontWeight: 700 }}>{money(i.total)}</td>
              </tr>
            );
          })}
          {freight && <tr style={{ breakInside: 'avoid' }}><td style={cell}/><td style={cell} colSpan={4}>{freight.name}{(inv.charges || []).length > 1 && <span style={{ fontSize: 10, color: '#475569' }}> ({inv.charges.map(c => `${c.name} ${money(c.amount)}`).join(', ')})</span>}</td>{!noTax(inv) && <><td style={right}>{money(freight.taxable)}</td><td style={right}>{money(freight.tax)}</td></>}<td style={{ ...right, fontWeight: 700 }}>{money(freight.total)}</td></tr>}
        </tbody>
      </table>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 24, marginTop: 10, breakInside: 'avoid' }}>
        <div style={{ flex: 1 }}>
          <div><b>Amount in words:</b><br/>{amountInWords(inv.grandTotal)}</div>
        </div>
        <div style={{ width: 240 }}>
          {beforeTax(inv) > 0 && <><Row label={freight ? 'Maal + bhada' : 'Subtotal'} value={money(inv.grossTaxable + (inv.chargeTotal || 0))}/><Row label="Discount" value={`- ${money(beforeTax(inv))}`}/></>}
          {!noTax(inv) && <><Row label="Taxable value" value={money(inv.totalTaxable)}/>
          {inter ? <Row label="IGST" value={money(inv.totalIgst)}/> : <><Row label="CGST" value={money(inv.totalCgst)}/><Row label={stateTax(shop.state)} value={money(inv.totalSgst)}/></>}</>}
          {inv.discount > 0 && !beforeTax(inv) && <Row label="Discount" value={`- ${money(inv.discount)}`}/>}
          {!!inv.roundOff && <Row label="Round off" value={money(inv.roundOff)}/>}
          <div style={{ borderTop: `2px solid ${accent}`, marginTop: 4, paddingTop: 4, fontSize: 16 }}><Row bold label="Total" value={`₹${money(inv.grandTotal)}`}/></div>
          {isBill(inv) && (received(inv).length ? received(inv) : [['Paid', inv.paidAmount]]).map(([m, a]) => <Row key={m} label={m} value={money(a)}/>)}
          {inv.isCreditNote && <Notes inv={inv}/>}
          {isBill(inv) && inv.dueAmount > 0 && <Row bold label={dueBy(inv) ? `Balance due (${dueBy(inv)} tak)` : 'Balance due'} value={money(inv.dueAmount)}/>}
        </div>
      </div>
      <Irn inv={inv} size={120}/>
      {!noTax(inv) && <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 14, fontSize: 11, breakInside: 'avoid' }}>
        <thead><tr><th style={cell}>HSN</th><th style={cell}>GST %</th><th style={cell}>Taxable</th>{inter ? <th style={cell}>IGST</th> : <><th style={cell}>CGST</th><th style={cell}>{stateTax(shop.state)}</th></>}</tr></thead>
        <tbody>{hsn.map(h => (
          <tr key={`${h.hsn}${h.rate}`}><td style={{ ...cell, textAlign: 'center' }}>{h.hsn}</td><td style={{ ...cell, textAlign: 'center' }}>{h.rate}%</td><td style={right}>{money(h.taxable)}</td>
            {inter ? <td style={right}>{money(h.igst)}</td> : <><td style={right}>{money(h.cgst)}</td><td style={right}>{money(h.sgst)}</td></>}</tr>
        ))}</tbody>
      </table>}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 40, breakInside: 'avoid' }}>
        <div style={{ fontSize: 10, color: '#475569' }}>{footNote(inv) || (inv.isEstimate ? 'Ye estimate hai, tax invoice nahi.' : custom?.footerText || 'Thank you for your business.')} · Powered by munshiPro</div>
        <div style={{ textAlign: 'center', borderTop: '1px solid #000', paddingTop: 4, width: 200 }}>For {shop.firmName || 'MY FIRM'}<br/>Authorised signatory</div>
      </div>
    </div>
  );
};

const FORMAT_KEY = 'munshi_bill_format';
const savedFormat = () => { try { return localStorage.getItem(FORMAT_KEY); } catch { return null; } };

/** Bill / estimate preview with thermal and A4 formats, print and WhatsApp. */
const InvoicePrint = ({ invoice, shop: shopFromSettings, layout = 'THERMAL', theme = null, onClose }) => {
  const shop = { ...shopFromSettings, ...Object.fromEntries(Object.entries(invoice.admin || {}).filter(([, v]) => v)) };
  const [picked, setPicked] = useState(savedFormat);          // this device's own choice wins (counter PC vs office PC)
  const isA4 = picked ? picked === 'A4' : layout !== 'THERMAL';
  const pick = (f) => { setPicked(f); try { localStorage.setItem(FORMAT_KEY, f); } catch { /* only a convenience */ } };
  const [copy, setCopy] = useState(COPIES[0]);               // rule 48
  const named = isBill(invoice) && !noTax(invoice) && invoice.docType !== 'BILL_OF_SUPPLY';
  const wa = whatsappLink(invoice, shop);
  const page = isA4 ? <A4 inv={invoice} shop={shop} theme={layout} custom={theme} copy={named && copy}/> : <Thermal inv={invoice} shop={shop}/>;
  const tab = (on) => `flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold ${on ? 'bg-white dark:bg-slate-600 text-indigo-700 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400'}`;

  return (
    <div className="fixed inset-0 bg-slate-900/80 flex items-center justify-center p-2 sm:p-4 z-50">
      <div className="bg-slate-100 dark:bg-slate-800 rounded-xl shadow-2xl w-full max-w-5xl h-[95vh] flex flex-col overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 flex flex-wrap gap-2 justify-between items-center flex-shrink-0">
          <div className="flex items-center gap-3">
            <h2 className="font-bold text-slate-800 dark:text-slate-100">{docName(invoice)}</h2>
            <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
              <button onClick={() => pick('THERMAL')} className={tab(!isA4)}><Receipt size={14}/> Thermal</button>
              <button onClick={() => pick('A4')} className={tab(isA4)}><FileText size={14}/> A4</button>
            </div>
            {isA4 && named && <select value={copy} onChange={e => setCopy(e.target.value)} aria-label="Bill ki copy" className="text-xs font-bold rounded-lg px-2 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">{COPIES.map(c => <option key={c}>{c}</option>)}</select>}
          </div>
          <div className="flex items-center gap-2">
            {wa && <a href={wa} target="_blank" rel="noreferrer" className="bg-green-600 hover:bg-green-700 text-white px-3 py-2 rounded-lg font-bold text-sm flex items-center gap-1.5"><MessageCircle size={16}/> WhatsApp</a>}
            <button onClick={() => window.print()} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-1.5"><Printer size={16}/> Print Now</button>
            <button onClick={onClose} aria-label="Band karein" className="bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 p-2 rounded-lg"><X size={18}/></button>
          </div>
        </div>
        <div className="flex-1 overflow-auto p-3 md:p-8 bg-slate-200 dark:bg-slate-800">
          <div className="shadow-xl mx-auto" style={{ background: '#fff', width: isA4 ? '210mm' : '80mm', padding: isA4 ? '10mm' : '3mm' }}>{page}</div>
        </div>
      </div>
      {/* Printed copy sits outside the app, so a long bill can run over several pages */}
      {createPortal(
        <div id="print-root">
          <style>{`#print-root{display:none}@media print{#root{display:none!important}#print-root{display:block}@page{${isA4 ? 'size:A4;margin:10mm' : 'margin:3mm'}}}`}</style>
          {page}
        </div>, document.body)}
    </div>
  );
};

export default InvoicePrint;
