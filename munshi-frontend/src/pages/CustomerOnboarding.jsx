import React, { useState } from 'react';
import { ShieldCheck, Lock, User, Mail, MapPin, Building, FileText, Phone, Save, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import api from '../api/axiosConfig';

const INDIA_STATES = [
  "Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chhattisgarh","Goa","Gujarat","Haryana",
  "Himachal Pradesh","Jharkhand","Karnataka","Kerala","Madhya Pradesh","Maharashtra","Manipur",
  "Meghalaya","Mizoram","Nagaland","Odisha","Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana",
  "Tripura","Uttar Pradesh","Uttarakhand","West Bengal","Delhi","Chandigarh","Puducherry",
  "Jammu and Kashmir","Ladakh"
];

// Outside the page component: inside it, every keystroke rebuilt the inputs and lost focus
const Field = ({ icon: Icon, label, required, children }) => (
  <div className="space-y-1">
    <label className="flex items-center gap-1 text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase ml-1">
      {label} {required && <span className="text-red-500 dark:text-red-400">*</span>}
      {!required && <span className="text-slate-300 dark:text-slate-600 font-medium normal-case">(optional)</span>}
    </label>
    <div className="relative">
      <Icon className="absolute left-3 top-3 text-slate-400 dark:text-slate-500" size={16}/>
      {children}
    </div>
  </div>
);

const CustomerOnboarding = () => {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem('munshi_user')) || {};

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    newPassword: '',
    confirmPassword: '',
    state: 'Madhya Pradesh',
    firmName: '',
    gstin: '',
  });

  const [loading, setLoading] = useState(false);
  const hasGstin = formData.gstin.trim().length > 0;

  const isValid =
    formData.name.trim().length >= 2 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email) &&
    formData.newPassword.length >= 6 &&
    formData.newPassword === formData.confirmPassword &&
    formData.state !== '';

  const handleSetup = async (e) => {
    e.preventDefault();
    if (!isValid) return toast.error("Please fill all required fields correctly.");
    if (formData.newPassword !== formData.confirmPassword) return toast.error("Passwords do not match!");

    // If GSTIN entered, firmName becomes required
    if (formData.gstin.trim() && !formData.firmName.trim()) {
      return toast.error("GSTIN ke saath Firm Name bhi zaroori hai.");
    }

    setLoading(true);
    try {
      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim(),
        newPassword: formData.newPassword,
        confirmPassword: formData.confirmPassword,
        state: formData.state,
        // Only send if filled
        ...(formData.firmName.trim() && { firmName: formData.firmName.trim() }),
        ...(formData.gstin.trim()     && { gstin: formData.gstin.trim().toUpperCase() }),
      };

      const res = await api.put('/users/customer/onboarding', payload);
      toast.success(res.data.message || "Account setup complete! 🎉");

      const updatedUser = {
        ...user,
        requiresPasswordReset: false,
        name: formData.name,
        email: formData.email,
        state: formData.state,
        firmName: formData.firmName || null,
        gstin: formData.gstin || null,
      };
      localStorage.setItem('munshi_user', JSON.stringify(updatedUser));
      navigate('/customer-dashboard');
    } catch (err) {
      toast.error(err.response?.data?.message || "Setup failed! Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-950 dark:to-slate-900 flex items-center justify-center p-4 transition-colors">
      <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl shadow-xl border border-slate-100 dark:border-slate-800 overflow-hidden transition-colors">
        <div className="p-8 bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700 text-white text-center">
          <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <ShieldCheck size={36} className="text-white"/>
          </div>
          <h1 className="text-2xl font-black">Welcome! Set Up Your Account</h1>
          <p className="text-blue-100 dark:text-blue-200 text-sm mt-2">
            Pehli baar login — apna profile complete karein.
            <br/>
            <span className="text-blue-200 dark:text-blue-300 text-xs">GST wale apna GSTIN bhi daal sakte hain (B2B bills ke liye)</span>
          </p>
        </div>
        <form onSubmit={handleSetup} className="p-8 space-y-4">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4 space-y-4">
            <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Personal Details</p>
            <Field icon={User} label="Full Name" required>
              <input type="text" required value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="Apna poora naam likhein" className="w-full pl-10 p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500 dark:focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 font-medium text-slate-700 dark:text-slate-200 transition-colors" />
            </Field>
            <Field icon={Mail} label="Email Address" required>
              <input type="email" required value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} placeholder="email@example.com" className="w-full pl-10 p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500 dark:focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 font-medium text-slate-700 dark:text-slate-200 transition-colors" />
            </Field>
            <Field icon={MapPin} label="State (GST State)" required>
              <select value={formData.state} onChange={e => setFormData({...formData, state: e.target.value})} className="w-full pl-10 p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500 dark:focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 font-medium text-slate-700 dark:text-slate-200 appearance-none transition-colors" >
                {INDIA_STATES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Business Details</p>
              <span className="text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 px-2 py-0.5 rounded-full font-bold">Optional — GST waalon ke liye</span>
            </div>
            <Field icon={Building} label="Firm / Shop Name">
              <input type="text" value={formData.firmName} onChange={e => setFormData({...formData, firmName: e.target.value})} placeholder="Aapke shop ka naam" className="w-full pl-10 p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500 dark:focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 font-medium text-slate-700 dark:text-slate-200 transition-colors" />
            </Field>
            <Field icon={FileText} label="GSTIN Number">
              <input type="text" value={formData.gstin} onChange={e => setFormData({...formData, gstin: e.target.value.toUpperCase()})} placeholder="22AAAAA0000A1Z5" maxLength={15} className="w-full pl-10 p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500 dark:focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 font-medium text-slate-700 dark:text-slate-200 uppercase tracking-widest transition-colors" />
            </Field>
            {hasGstin && (
              <div className="flex items-center gap-2 bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-100 dark:border-indigo-800/50 rounded-xl px-4 py-3 transition-colors">
                <CheckCircle size={16} className="text-indigo-500 dark:text-indigo-400 shrink-0"/>
                <p className="text-xs font-bold text-indigo-700 dark:text-indigo-300">GSTIN detect hua! Aapke bills automatically <strong>B2B Tax Invoice</strong> format mein generate honge.</p>
              </div>
            )}
          </div>
          <div className="space-y-4 border-t border-slate-100 dark:border-slate-800 pt-4">
            <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Set New Password</p>
            <Field icon={Lock} label="New Password" required>
              <input type="password" required value={formData.newPassword} onChange={e => setFormData({...formData, newPassword: e.target.value})} placeholder="Min. 6 characters" className="w-full pl-10 p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:border-blue-500 dark:focus:border-blue-400 focus:ring-2 focus:ring-blue-100 dark:focus:ring-blue-900/30 font-medium text-slate-700 dark:text-slate-200 transition-colors" />
            </Field>
            <Field icon={Lock} label="Confirm Password" required>
              <input type="password" required value={formData.confirmPassword} onChange={e => setFormData({...formData, confirmPassword: e.target.value})} placeholder="Password dobara likhein" className={`w-full pl-10 p-3 bg-white dark:bg-slate-800 border rounded-xl outline-none focus:ring-2 font-medium text-slate-700 dark:text-slate-200 transition-colors ${
                  formData.confirmPassword && formData.newPassword !== formData.confirmPassword
                    ? 'border-red-300 dark:border-red-700 focus:ring-red-100 dark:focus:ring-red-900/30 focus:border-red-400 dark:focus:border-red-500'
                    : 'border-slate-200 dark:border-slate-700 focus:ring-blue-100 dark:focus:ring-blue-900/30 focus:border-blue-500 dark:focus:border-blue-400'
                }`} />
            </Field>
            {formData.confirmPassword && formData.newPassword !== formData.confirmPassword && (
              <p className="text-xs text-red-500 dark:text-red-400 font-bold ml-1">⚠ Passwords match nahi kar rahe</p>
            )}
          </div>
          <button type="submit" disabled={!isValid || loading} className={`w-full py-4 rounded-2xl font-black text-base flex items-center justify-center gap-2 transition-all mt-2 ${
              isValid && !loading
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700 text-white shadow-lg shadow-blue-100 dark:shadow-none hover:shadow-xl hover:scale-[1.01]'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
            }`} >
            <Save size={20}/>
            {loading ? 'Setting up...' : 'Complete Setup & Enter'}
          </button>
          <p className="text-center text-[10px] text-slate-400 dark:text-slate-500">* marked fields are mandatory. GSTIN aur Firm Name optional hain.</p>
        </form>
      </div>
    </div>
  );
};

export default CustomerOnboarding;