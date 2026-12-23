import React, { useState, useEffect, useMemo } from 'react';
import { User, Lock, Mail, Save, Building, FileText, MapPin, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';

const CustomerSettings = () => {
  const [profileData, setProfileData] = useState({
    name: '',
    email: '',
    firmName: '',
    gstin: '',
    state: 'Madhya Pradesh'
  });

  const [savedUser, setSavedUser] = useState({});
  const [passwords, setPasswords] = useState({ old: '', new: '', confirm: '' });
  const [loading, setLoading] = useState(false);
  const [passLoading, setPassLoading] = useState(false);

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem('munshi_user'));
    if (user) {
      setSavedUser(user);
      setProfileData({
        name: user.name || '',
        email: user.email || '',
        firmName: user.firmName || '',
        gstin: user.gstin || '',
        state: user.state || 'Madhya Pradesh'
      });
    }
  }, []);

  const isProfileChanged = useMemo(() => {
    return (
      profileData.name !== (savedUser.name || '') ||
      profileData.email !== (savedUser.email || '') ||
      profileData.firmName !== (savedUser.firmName || '') ||
      profileData.gstin !== (savedUser.gstin || '') ||
      profileData.state !== (savedUser.state || 'Madhya Pradesh')
    );
  }, [profileData, savedUser]);

  const isPasswordValid =
    passwords.old.length >= 1 &&
    passwords.new.length >= 6 &&
    passwords.new === passwords.confirm;

  const states = [
    "Andhra Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi", "Gujarat",
    "Haryana", "Jharkhand", "Karnataka", "Madhya Pradesh", "Maharashtra",
    "Punjab", "Rajasthan", "Uttar Pradesh", "West Bengal"
  ];

  const handleUpdate = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.patch('/users/profile/update', profileData);
      const updatedUser = { ...savedUser, ...res.data };
      localStorage.setItem('munshi_user', JSON.stringify(updatedUser));
      setSavedUser(updatedUser);
      toast.success("Profile updated successfully!");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update profile");
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordChange = async () => {
    if (!isPasswordValid) return;
    if (passwords.new !== passwords.confirm) {
      return toast.error("New passwords do not match!");
    }
    setPassLoading(true);
    try {
      await api.put('/settings/password', {
        oldPassword: passwords.old,
        newPassword: passwords.new,
      });
      toast.success("Password changed successfully! 🎉");
      setPasswords({ old: '', new: '', confirm: '' });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to change password. Check your old password.");
    } finally {
      setPassLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-4 md:py-8 space-y-6">
      <div className="flex flex-col gap-1 mb-2">
        <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100 transition-colors">Settings</h1>
        <p className="text-slate-500 dark:text-slate-400 text-sm transition-colors">Update your personal and business information.</p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 order-2 lg:order-1">
          <form onSubmit={handleUpdate} className="bg-white dark:bg-slate-900 p-4 md:p-8 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-sm space-y-6 transition-colors">
            <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4 transition-colors">
              <div className="p-2 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-lg transition-colors"><Building size={20}/></div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 transition-colors">Business Profile</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase ml-1 transition-colors">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-3 text-slate-400 dark:text-slate-500 transition-colors" size={16}/>
                  <input type="text" value={profileData.name} onChange={e => setProfileData({...profileData, name: e.target.value})} className="w-full pl-10 p-3 border border-slate-200 dark:border-slate-700 rounded-2xl focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 outline-none bg-slate-50/50 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 transition-colors"/>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase ml-1 transition-colors">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 text-slate-400 dark:text-slate-500 transition-colors" size={16}/>
                  <input type="email" value={profileData.email} onChange={e => setProfileData({...profileData, email: e.target.value})} className="w-full pl-10 p-3 border border-slate-200 dark:border-slate-700 rounded-2xl focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 outline-none bg-slate-50/50 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 transition-colors"/>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase ml-1 transition-colors">Firm/Shop Name</label>
                <div className="relative">
                  <Building className="absolute left-3 top-3 text-slate-400 dark:text-slate-500 transition-colors" size={16}/>
                  <input type="text" value={profileData.firmName} onChange={e => setProfileData({...profileData, firmName: e.target.value})} className="w-full pl-10 p-3 border border-slate-200 dark:border-slate-700 rounded-2xl focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 outline-none bg-slate-50/50 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 transition-colors"/>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase ml-1 transition-colors">GSTIN</label>
                <div className="relative">
                  <FileText className="absolute left-3 top-3 text-slate-400 dark:text-slate-500 transition-colors" size={16}/>
                  <input type="text" value={profileData.gstin} onChange={e => setProfileData({...profileData, gstin: e.target.value})} className="w-full pl-10 p-3 border border-slate-200 dark:border-slate-700 rounded-2xl focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 outline-none bg-slate-50/50 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 uppercase transition-colors"/>
                </div>
              </div>
              <div className="space-y-1 md:col-span-2">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase ml-1 transition-colors">GST State</label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-3 text-slate-400 dark:text-slate-500 transition-colors" size={16}/>
                  <select value={profileData.state} onChange={e => setProfileData({...profileData, state: e.target.value})} className="w-full pl-10 p-3 border border-slate-200 dark:border-slate-700 rounded-2xl focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 outline-none bg-slate-50/50 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 appearance-none transition-colors">
                    {states.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
            </div>
            <button disabled={!isProfileChanged || loading} type="submit" className={`w-full md:w-auto px-10 py-3.5 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all ${isProfileChanged ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-lg shadow-blue-100 dark:shadow-none' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'}`}>
              <Save size={18}/> {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </form>
        </div>
        <div className="order-1 lg:order-2 h-fit space-y-6">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-sm space-y-6 transition-colors">
            <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4 transition-colors">
              <div className="p-2 bg-orange-50 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 rounded-lg transition-colors"><Lock size={20}/></div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 transition-colors">Security</h3>
            </div>
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase ml-1 transition-colors">Current Password</label>
                <input type="password" placeholder="Enter current password" value={passwords.old} onChange={e => setPasswords({...passwords, old: e.target.value})} className="w-full p-3 border border-slate-200 dark:border-slate-700 rounded-2xl focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 outline-none bg-slate-50/50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors" />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase ml-1 transition-colors">New Password</label>
                <input type="password" placeholder="Min. 6 characters" value={passwords.new} onChange={e => setPasswords({...passwords, new: e.target.value})} className="w-full p-3 border border-slate-200 dark:border-slate-700 rounded-2xl focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 outline-none bg-slate-50/50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors" />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase ml-1 transition-colors">Confirm New Password</label>
                <input type="password" placeholder="Re-enter new password" value={passwords.confirm} onChange={e => setPasswords({...passwords, confirm: e.target.value})} className="w-full p-3 border border-slate-200 dark:border-slate-700 rounded-2xl focus:ring-2 focus:ring-orange-500 dark:focus:ring-orange-400 outline-none bg-slate-50/50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors" />
              </div>
              <button onClick={handlePasswordChange} disabled={!isPasswordValid || passLoading} className={`w-full py-3.5 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all ${ isPasswordValid && !passLoading ? 'bg-slate-900 dark:bg-slate-700 text-white hover:bg-black dark:hover:bg-slate-600 shadow-lg dark:shadow-none' : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed' }`} >
                <RefreshCw size={18} className={passLoading ? 'animate-spin' : ''}/>
                {passLoading ? 'Changing...' : 'Update Password'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomerSettings;