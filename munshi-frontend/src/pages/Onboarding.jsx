import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Store, ShieldCheck, ArrowRight, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';

const Onboarding = () => {
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    firmName: '',
    gstin: '',
    newPassword: '',
    confirmPassword: ''
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formData.newPassword !== formData.confirmPassword) {
      return toast.error("Passwords do not match!");
    }
    if (formData.newPassword.length < 6) {
      return toast.error("Password must be at least 6 characters long.");
    }

    setIsSubmitting(true);
    try {
      // Calling exact API from your users.controller.ts
      await api.put('/users/admin/onboarding', {
        newPassword: formData.newPassword,
        name: formData.name,
        email: formData.email,
        firmName: formData.firmName,
        gstin: formData.gstin
      });

      toast.success("Profile setup complete! Welcome to munshiPro 🎉");
      
      // Update local storage to avoid redirecting back to onboarding
      const user = JSON.parse(localStorage.getItem('munshi_user'));
      if(user) {
        user.requiresPasswordReset = false;
        localStorage.setItem('munshi_user', JSON.stringify(user));
      }

      navigate('/dashboard');
    } catch (error) {
      toast.error(error.response?.data?.message || "Something went wrong!");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl overflow-hidden flex flex-col md:flex-row">
        
        {/* Left Side - Info */}
        <div className="bg-blue-600 text-white p-8 md:w-2/5 flex flex-col justify-center">
          <h1 className="text-3xl font-black mb-4">Welcome Aboard! 🚀</h1>
          <p className="text-blue-100 text-sm mb-8 leading-relaxed">
            Please complete your profile and set a secure password to activate your account and start using the POS system.
          </p>
          <ul className="space-y-4 text-sm font-medium">
            <li className="flex items-center gap-2"><CheckCircle size={18} className="text-emerald-400"/> Change Default Password</li>
            <li className="flex items-center gap-2"><CheckCircle size={18} className="text-emerald-400"/> Setup Firm Details</li>
            <li className="flex items-center gap-2"><CheckCircle size={18} className="text-emerald-400"/> Ready for Billing</li>
          </ul>
        </div>

        {/* Right Side - Form */}
        <div className="p-8 md:w-3/5">
          <h2 className="text-xl font-bold text-slate-800 mb-6 flex items-center gap-2">
            <Store className="text-blue-600"/> Setup Business Profile
          </h2>
          
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-600 mb-1 block">Full Name *</label>
                <input type="text" required value={formData.name} onChange={e=>setFormData({...formData, name: e.target.value})} className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 mb-1 block">Email Address</label>
                <input type="email" value={formData.email} onChange={e=>setFormData({...formData, email: e.target.value})} className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm" />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-600 mb-1 block">Firm / Shop Name *</label>
                <input type="text" required value={formData.firmName} onChange={e=>setFormData({...formData, firmName: e.target.value})} className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 mb-1 block">GSTIN Number</label>
                <input type="text" value={formData.gstin} onChange={e=>setFormData({...formData, gstin: e.target.value.toUpperCase()})} className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm uppercase" />
              </div>
            </div>

            <hr className="border-slate-200 my-4" />
            <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2 mb-2">
              <ShieldCheck className="text-emerald-600" size={18}/> Security Update
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-600 mb-1 block">New Password *</label>
                <input type="password" required value={formData.newPassword} onChange={e=>setFormData({...formData, newPassword: e.target.value})} className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-emerald-500 text-sm" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-600 mb-1 block">Confirm Password *</label>
                <input type="password" required value={formData.confirmPassword} onChange={e=>setFormData({...formData, confirmPassword: e.target.value})} className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-emerald-500 text-sm" />
              </div>
            </div>

            <button disabled={isSubmitting} type="submit" className="w-full mt-6 bg-slate-800 hover:bg-slate-900 text-white py-3 rounded-xl font-bold flex justify-center items-center gap-2 transition-all disabled:opacity-70">
              {isSubmitting ? 'Saving Data...' : 'Complete Setup & Continue'} <ArrowRight size={18}/>
            </button>
          </form>

        </div>
      </div>
    </div>
  );
};

export default Onboarding;