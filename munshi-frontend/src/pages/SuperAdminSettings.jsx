import React, { useState } from 'react';
// 🔥 FIX: Added RefreshCcw to the import list
import { 
  Settings as SettingsIcon, 
  User, 
  Lock, 
  Building, 
  Save, 
  Mail, 
  RefreshCcw 
} from 'lucide-react';
import FaceLogin from '../components/FaceLogin';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';

const Settings = () => {
  const user = JSON.parse(localStorage.getItem('munshi_user')) || {};
  const [profileData, setProfileData] = useState({
    name: user.name || '',
    email: user.email || '',
    firmName: user.firmName || '',
    gstin: user.gstin || ''
  });
  const [passwords, setPasswords] = useState({ current: '', new: '', confirm: '' });
  const [loading, setLoading] = useState(false);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.patch('/users/profile/update', profileData);
      // Local storage update karein taaki header mein naam badal jaye
      const updatedUser = { ...user, ...res.data };
      localStorage.setItem('munshi_user', JSON.stringify(updatedUser));
      toast.success("Profile Updated!");
    } catch (err) {
      toast.error("Update failed!");
    } finally { setLoading(false); }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwords.new !== passwords.confirm) return toast.error("Passwords do not match!");
    setLoading(true);
    try {
      await api.put('/settings/password', { oldPassword: passwords.current, newPassword: passwords.new });
      toast.success("Password changed successfully!");
      setPasswords({ current: '', new: '', confirm: '' });
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to change password!");
    } finally { setLoading(false); }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3 mb-2">
        <div className="p-2 bg-blue-600 text-white rounded-lg"><SettingsIcon size={24}/></div>
        <h1 className="text-2xl font-black text-slate-800 dark:text-slate-100">Account Settings</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Profile Info Section */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700">
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-6 border-b pb-3">
            <User size={18} className="text-blue-600 dark:text-blue-400"/> Personal & Firm Details
          </h2>
          <form onSubmit={handleUpdateProfile} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">Full Name</label>
              <input type="text" value={profileData.name} onChange={e=>setProfileData({...profileData, name:e.target.value})} className="w-full p-2.5 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">Email Address</label>
              <input type="email" value={profileData.email} onChange={e=>setProfileData({...profileData, email:e.target.value})} className="w-full p-2.5 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">Firm/Shop Name</label>
              <input type="text" value={profileData.firmName} onChange={e=>setProfileData({...profileData, firmName:e.target.value})} className="w-full p-2.5 border rounded-xl outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <button disabled={loading} type="submit" className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-blue-700 transition-colors">
              <Save size={18}/> Save Changes
            </button>
          </form>
        </div>

        {/* Password Section */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700">
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-6 border-b pb-3">
            <Lock size={18} className="text-orange-500"/> Security & Password
          </h2>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">New Password</label>
              <input type="password" value={passwords.new} onChange={e=>setPasswords({...passwords, new:e.target.value})} className="w-full p-2.5 border rounded-xl outline-none focus:ring-2 focus:ring-orange-500" placeholder="••••••••" />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase block mb-1">Confirm New Password</label>
              <input type="password" value={passwords.confirm} onChange={e=>setPasswords({...passwords, confirm:e.target.value})} className="w-full p-2.5 border rounded-xl outline-none focus:ring-2 focus:ring-orange-500" placeholder="••••••••" />
            </div>
            <button disabled={loading} type="submit" className="w-full bg-slate-800 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-slate-900 transition-colors">
              <RefreshCcw size={18}/> Update Password
            </button>
          </form>
        </div>
      </div>
      <div className="bg-white dark:bg-slate-900 rounded-xl"><FaceLogin/></div>
    </div>
  );
};

export default Settings;