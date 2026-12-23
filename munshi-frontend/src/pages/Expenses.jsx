import React, { useState, useEffect } from 'react';
import { WalletCards, Plus, Trash2, Calendar, TrendingDown, Receipt } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axiosConfig';

const Expenses = () => {
  const [expenses, setExpenses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [newExpense, setNewExpense] = useState({ title: '', amount: '', date: new Date().toISOString().split('T')[0] });

  useEffect(() => { 
    fetchExpenses(); 
  }, [selectedMonth]);

  const fetchExpenses = async () => {
    setIsLoading(true);
    try {
      const res = await api.get(`/expenses?month=${selectedMonth}`);
      setExpenses(res.data);
    } catch (e) { toast.error("Failed to load expenses"); }
    finally { setIsLoading(false); }
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!newExpense.title || !newExpense.amount) return toast.error("Please fill title and amount");
    try {
      await api.post('/expenses', newExpense);
      toast.success("Expense added successfully!");
      setNewExpense({ title: '', amount: '', date: new Date().toISOString().split('T')[0] });
      fetchExpenses(); // List refresh
    } catch(e) { toast.error("Failed to add expense"); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this expense?")) return;
    try {
      await api.delete(`/expenses/${id}`);
      toast.success("Expense deleted");
      fetchExpenses();
    } catch(e) { toast.error("Failed to delete expense"); }
  };

  const totalExpense = expenses.reduce((sum, exp) => sum + exp.amount, 0);
  const todayStr = new Date().toISOString().split('T')[0];
  const todaysExpense = expenses
    .filter(exp => new Date(exp.date).toISOString().split('T')[0] === todayStr)
    .reduce((sum, exp) => sum + exp.amount, 0);

  const categories = ["Chai & Snacks ☕", "Electricity Bill ⚡", "Shop Rent 🏠", "Staff Salary 👥", "Stationery 📝", "Maintenance 🔧"];
  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-10">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white dark:bg-slate-900 p-5 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 transition-colors">
        <div className="flex items-center gap-3">
          <WalletCards className="text-orange-500 dark:text-orange-400" size={28}/>
          <div>
            <h1 className="text-xl font-black text-slate-800 dark:text-slate-100 transition-colors">Expense Tracker</h1>
            <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 transition-colors">Manage shop operations and daily expenditures.</p>
          </div>
        </div>
        <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors">
          <Calendar size={18} className="text-slate-500 dark:text-slate-400 ml-1 transition-colors"/>
          <input type="month" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} className="bg-transparent border-none outline-none font-bold text-slate-700 dark:text-slate-100 text-sm cursor-pointer dark:[color-scheme:dark] transition-colors" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-gradient-to-br from-orange-500 to-red-500 dark:from-orange-600 dark:to-red-600 p-6 rounded-2xl shadow-md text-white flex justify-between items-center transition-colors">
          <div>
            <p className="text-orange-100 dark:text-orange-200 font-bold text-sm uppercase tracking-wider mb-1 transition-colors">Total Expense ({selectedMonth})</p>
            <h2 className="text-4xl font-black">₹{totalExpense.toFixed(2)}</h2>
          </div>
          <TrendingDown size={40} className="text-white opacity-50"/>
        </div>
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex justify-between items-center transition-colors">
          <div>
            <p className="text-slate-400 dark:text-slate-500 font-bold text-sm uppercase tracking-wider mb-1 transition-colors">Today's Expense</p>
            <h2 className="text-4xl font-black text-slate-800 dark:text-slate-100 transition-colors">₹{todaysExpense.toFixed(2)}</h2>
          </div>
          <Receipt size={40} className="text-orange-200 dark:text-orange-900/40 transition-colors"/>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-6 h-fit transition-colors">
          <h2 className="font-bold text-slate-800 dark:text-slate-100 mb-5 flex items-center gap-2 text-lg transition-colors"><Plus size={20} className="text-orange-500 dark:text-orange-400"/> New Expense</h2>
          <form onSubmit={handleAddExpense} className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-2 block transition-colors">Expense Reason *</label>
              <input type="text" placeholder="e.g. Chai, Sweeper, Repair" value={newExpense.title} onChange={e=>setNewExpense({...newExpense, title: e.target.value})} className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg outline-none focus:border-orange-500 dark:focus:border-orange-400 font-medium bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-slate-800 dark:text-slate-100 transition-colors" required/>
              <div className="flex flex-wrap gap-1 mt-2">
                {categories.map(cat => (
                  <span key={cat} onClick={() => setNewExpense({...newExpense, title: cat})} className="text-[10px] bg-slate-100 dark:bg-slate-800 hover:bg-orange-100 dark:hover:bg-orange-900/30 hover:text-orange-700 dark:hover:text-orange-400 text-slate-500 dark:text-slate-400 px-2 py-1 rounded cursor-pointer border border-slate-200 dark:border-slate-700 transition-colors">{cat}</span>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-2 block transition-colors">Amount (₹) *</label>
              <input type="number" min="0" placeholder="0.00" value={newExpense.amount} onChange={e=>setNewExpense({...newExpense, amount: e.target.value})} className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg outline-none focus:border-orange-500 dark:focus:border-orange-400 font-black text-lg bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-slate-800 dark:text-slate-100 transition-colors" required/>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-2 block transition-colors">Date</label>
              <input type="date" value={newExpense.date} onChange={e=>setNewExpense({...newExpense, date: e.target.value})} className="w-full p-2.5 border border-slate-300 dark:border-slate-700 rounded-lg outline-none focus:border-orange-500 dark:focus:border-orange-400 font-medium bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 text-slate-800 dark:text-slate-100 dark:[color-scheme:dark] transition-colors" required/>
            </div>
            <button type="submit" className="w-full bg-orange-500 hover:bg-orange-600 text-white font-bold py-3 rounded-lg transition-colors shadow-md mt-2">Save Expense</button>
          </form>
        </div>
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden transition-colors">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 transition-colors">
            <h2 className="font-bold text-slate-800 dark:text-slate-100 text-sm transition-colors">Expense History ({selectedMonth})</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white dark:bg-slate-900 text-slate-400 dark:text-slate-500 uppercase text-[10px] tracking-wider border-b border-slate-100 dark:border-slate-800 transition-colors">
                <tr>
                  <th className="p-4 font-bold">Date</th>
                  <th className="p-4 font-bold">Description</th>
                  <th className="p-4 font-bold text-right">Amount</th>
                  <th className="p-4 font-bold text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-800 transition-colors">
                {isLoading ? <tr><td colSpan="4" className="text-center p-8 text-slate-400 dark:text-slate-500 transition-colors">Loading expenses...</td></tr> : 
                 expenses.length === 0 ? <tr><td colSpan="4" className="text-center p-10 font-bold text-slate-400 dark:text-slate-500 transition-colors">No expenses recorded for this month. You're saving money! 🤑</td></tr> :
                 expenses.map(exp => (
                  <tr key={exp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="p-4 font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap transition-colors">{new Date(exp.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                    <td className="p-4 font-bold text-slate-800 dark:text-slate-200 transition-colors">{exp.title}</td>
                    <td className="p-4 text-right font-black text-orange-600 dark:text-orange-400 transition-colors">₹{exp.amount.toFixed(2)}</td>
                    <td className="p-4 text-center">
                      <button onClick={() => handleDelete(exp.id)} className="text-red-400 dark:text-red-500 hover:text-red-600 dark:hover:text-red-400 p-2 rounded-full hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"><Trash2 size={16}/></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
export default Expenses;