import { 
  HashRouter as Router, 
  Routes, 
  Route, Navigate } from 'react-router-dom';
import { 
  useState, 
  useEffect 
} from 'react';
import api                  from './api/axiosConfig';
import Layout               from './components/Layout';
import CustomerLayout       from './components/CustomerLayout';
import SuperAdminLayout     from './components/SuperAdminLayout';
import PinLock              from './components/PinLock';
import PermissionGuard      from './components/PermissionGuard';
import SyncManager          from './components/SyncManager';
import AIChatbot            from './components/AIChatbot';
import FeatureGate          from './components/FeatureGate';
import Login                from './pages/Login';
import MaintenancePage      from './pages/MaintenancePage';
import Onboarding           from './pages/Onboarding';
import Dashboard            from './pages/Dashboard';
import Inventory            from './pages/Inventory';
import BarcodeManager       from './pages/BarcodeManager';
import StockMovements       from './pages/StockMovements';
import Billing              from './pages/Billing';
import Customers            from './pages/Customers';
import Coupons              from './pages/Coupons';
import Support              from './pages/Support';
import Settings             from './pages/Settings';
import Orders               from './pages/Orders';
import Reports              from './pages/Reports';
import Purchases            from './pages/Purchases';
import OrderList            from './pages/OrderList';
import Expenses             from './pages/Expenses';
import Employees            from './pages/Employees';
import GstReturn            from './pages/GstReturn';
import AnnualReport         from './pages/AnnualReport';
import EInvoice             from './pages/EInvoice';
import TallyExport          from './pages/TallyExport';
import SmartInventory       from './pages/SmartInventory';
import Documents            from './pages/Documents';
import Dues                 from './pages/Dues';
import AuditLogs            from './pages/AuditLogs';
import LoyaltySummary       from './pages/LoyaltySummary';
import MultiStore           from './pages/MultiStore';
import AIFeatures           from './pages/AIFeatures';
import Subscription         from './pages/Subscription';
import AdminBookings        from './pages/AdminBookings';
import ManageShops          from './pages/ManageShops';
import SuperAdminTickets    from './pages/SuperAdminTickets';
import SuperAdminDashboard  from './pages/SuperAdminDashboard';
import SuperAdminSettings   from './pages/SuperAdminSettings';
import DemoAccounts         from './pages/DemoAccounts';
import CRM                  from './pages/CRM';
import SuperAdminPlans      from './pages/SuperAdminPlans';      
import SuperAdminRevenue    from './pages/SuperAdminRevenue';    
import SuperAdminEmployees  from './pages/SuperAdminEmployees';  
import SuperAdminChurn      from './pages/SuperAdminChurn';
import SuperAdminAiControl  from './pages/SuperAdminAiControl';
import SuperAdminBillThemes from './pages/SuperAdminBillThemes';
import CustomerOnboarding   from './pages/CustomerOnboarding';
import CustomerDashboard    from './pages/CustomerDashboard';
import CustomerBills        from './pages/CustomerBills';
import CustomerCart         from './pages/CustomerCart';
import CustomerSettings     from './pages/CustomerSettings';
import CustomerOrders       from './pages/CustomerOrders';
import CustomerLoyalty      from './pages/CustomerLoyalty';
import CustomerBookings     from './pages/CustomerBookings';
import { AUTH_EVENT, clearSession, getToken, getUser, homePath } from './utils/session';       

const IpBlockedPage = ({ ip }) => (
  <div className="min-h-screen bg-slate-900 flex items-center justify-center p-6">
    <div className="bg-white rounded-3xl p-10 max-w-md text-center shadow-2xl">
      <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
        <span className="text-4xl">🔒</span>
      </div>
      <h1 className="text-2xl font-black text-slate-800 mb-2">Access Restricted</h1>
      <p className="text-slate-500 text-sm mb-4">Aapka IP address allowed nahi hai.</p>
      <div className="bg-slate-100 rounded-xl px-4 py-3 mb-6 font-mono text-sm">
        Your IP: <strong className="text-red-500">{ip}</strong>
      </div>
      <button onClick={() => { clearSession(); window.location.hash = '/'; window.location.reload(); }} className="bg-slate-800 text-white px-6 py-2.5 rounded-xl font-bold text-sm" >Back to Login</button>
    </div>
  </div>
);

function App() {
  const [maintenance,       setMaintenance]       = useState(false);
  const [maintenanceLoaded, setMaintenanceLoaded] = useState(false);
  const [ipBlocked,         setIpBlocked]         = useState(false);
  const [myIp,              setMyIp]              = useState('');
  const [staffLogin,        setStaffLogin]        = useState(false);
  const [user,              setUser]              = useState(getUser);
  const role   = user?.role;
  const userId = user?.id;
  // First login: the server accepts nothing but the new password, so the PIN screen must not cover that form
  const settingUp = !!user?.requiresPasswordReset;

  // Login / logout happen without a page reload, so follow them here
  useEffect(() => {
    const sync = () => setUser(getUser());
    window.addEventListener(AUTH_EVENT, sync);
    return () => window.removeEventListener(AUTH_EVENT, sync);
  }, []);

  useEffect(() => {
    // Short timeout: a sleeping backend must not leave the user on a blank screen
    api.get('/users/maintenance', { timeout: 8000 })
      .then(res => setMaintenance(res.data.enabled ?? false))
      .catch(() => setMaintenance(false))
      .finally(() => setMaintenanceLoaded(true));
  }, []);

  useEffect(() => {
    if (settingUp || (role !== 'ADMIN' && role !== 'EMPLOYEE')) return;
    let active = true;
    api.get('/settings/check-ip')
      .then(res => { if (active) { setMyIp(res.data.ip); setIpBlocked(!!res.data.blocked); } })
      .catch(() => {});
    return () => { active = false; };
  }, [role, userId, settingUp]);

  if (!maintenanceLoaded) return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center text-slate-300 font-bold text-sm">
      munshiPro load ho raha hai…
    </div>
  );
  // Staff must still be able to sign in, otherwise nobody can turn maintenance off again
  if (maintenance && (role === 'CUSTOMER' || (!role && !staffLogin))) {
    return <MaintenancePage onStaffLogin={role ? undefined : () => setStaffLogin(true)}/>;
  }
  if (ipBlocked) return <IpBlockedPage ip={myIp}/>;

  return (
    <Router>
      {getToken() && !settingUp && (role === 'ADMIN' || role === 'EMPLOYEE') && <SyncManager/>}
      {!settingUp && <PinLock key={userId || 'guest'}/>}
      {getToken() && !settingUp && role && role !== 'CUSTOMER' && <AIChatbot/>}
      <Routes>
        {/* ── Public ─────────────────────────────────────────────────────── */}
        <Route path="/"                    element={<Login/>}/>
        <Route path="/onboarding"          element={<Onboarding/>}/>
        <Route path="/customer-onboarding" element={<CustomerOnboarding/>}/>

        {/* ── Admin / Employee ─────────────────────────────────────────────── */}
        <Route element={settingUp ? <Navigate to={homePath(user)} replace/> : <Layout/>}>
          <Route path="/dashboard" element={<PermissionGuard perm="canViewDashboard"><Dashboard/></PermissionGuard>}/>
          <Route path="/billing" element={<PermissionGuard perm="canBill"><Billing/></PermissionGuard>}/>
          <Route path="/subscription" element={<PermissionGuard perm="canViewSubscription"><Subscription/></PermissionGuard>}/>
          <Route path="/inventory" element={<PermissionGuard perm="canViewInventory"><Inventory/></PermissionGuard>}/>
          <Route path="/documents" element={<PermissionGuard perm="canBill"><Documents/></PermissionGuard>}/>
          <Route path="/dues" element={<PermissionGuard perm="canBill"><Dues/></PermissionGuard>}/>
          <Route path="/smart-inventory" element={<PermissionGuard adminOnly={true}><SmartInventory/></PermissionGuard>}/>
          <Route path="/barcodes" element={<PermissionGuard perm="canViewInventory"><BarcodeManager/></PermissionGuard>}/>
          <Route path="/stock-movements" element={<PermissionGuard perm="canViewInventory"><StockMovements/></PermissionGuard>}/>
          <Route path="/customers" element={<PermissionGuard perm="canViewCustomers"><Customers/></PermissionGuard>}/>
          <Route path="/orders" element={<PermissionGuard perm="canViewOrders"><Orders/></PermissionGuard>}/>
          <Route path="/coupons" element={<PermissionGuard perm="canManageCoupons"><Coupons/></PermissionGuard>}/>
          <Route path="/purchases" element={<PermissionGuard perm="canManagePurchases"><Purchases/></PermissionGuard>}/>
          <Route path="/expenses" element={<PermissionGuard perm="canManageExpenses"><Expenses/></PermissionGuard>}/>
          <Route path="/reports" element={<PermissionGuard perm="canViewReports" adminOnly={true}><Reports/></PermissionGuard>}/>
          <Route path="/annual-report" element={<PermissionGuard adminOnly={true}><AnnualReport/></PermissionGuard>}/>
          <Route path="/support" element={<PermissionGuard><Support/></PermissionGuard>}/>
          <Route path="/settings" element={<PermissionGuard adminOnly={true}><Settings/></PermissionGuard>}/>
          <Route path="/order-list" element={<PermissionGuard adminOnly={true}><OrderList/></PermissionGuard>}/>
          <Route path="/employees" element={<PermissionGuard adminOnly={true}><Employees/></PermissionGuard>}/>
          <Route path="/gst-return" element={<PermissionGuard adminOnly={true}><GstReturn user={user}/></PermissionGuard>}/>
          <Route path="/e-invoice" element={<PermissionGuard adminOnly={true}><EInvoice/></PermissionGuard>}/>
          <Route path="/tally-export" element={<PermissionGuard adminOnly={true}><TallyExport/></PermissionGuard>}/>
          <Route path="/audit-logs" element={<PermissionGuard adminOnly={true}><AuditLogs/></PermissionGuard>}/>
          <Route path="/loyalty" element={<PermissionGuard adminOnly={true}><LoyaltySummary/></PermissionGuard>}/>
          <Route path="/multi-store" element={<PermissionGuard adminOnly={true}><MultiStore/></PermissionGuard>}/>
          <Route path="/ai-features" element={<PermissionGuard adminOnly={true}><AIFeatures/></PermissionGuard>}/>
          {/* ── NEW: Advance Bookings (plan-gated) ─────────────────────────── */}
          <Route path="/bookings" element={<PermissionGuard adminOnly={true}><AdminBookings/></PermissionGuard>}/>
        </Route>

        {/* ── SuperAdmin ───────────────────────────────────────────────────── */}
        <Route element={<SuperAdminLayout/>}>
          <Route path="/superadmin"                    element={<SuperAdminDashboard/>}/>
          <Route path="/superadmin/shops"              element={<ManageShops/>}/>
          <Route path="/superadmin/demo-accounts"      element={<DemoAccounts/>}/>
          <Route path="/superadmin/crm"                element={<CRM/>}/>
          <Route path="/superadmin/tickets"            element={<SuperAdminTickets/>}/>
          <Route path="/superadmin/gst-return"         element={<GstReturn user={user}/>}/>
          <Route path="/superadmin/audit-logs"         element={<AuditLogs/>}/>
          <Route path="/superadmin/SuperAdminSettings" element={<SuperAdminSettings/>}/>
          {/* ── NEW SA routes ───────────────────────────────────────────────── */}
          <Route path="/superadmin/plans"              element={<SuperAdminPlans/>}/>
          <Route path="/superadmin/revenue"            element={<SuperAdminRevenue/>}/>
          <Route path="/superadmin/team"               element={<SuperAdminEmployees/>}/>
          <Route path="/superadmin/churn"              element={<SuperAdminChurn/>}/>
          <Route path="/superadmin/ai-control"         element={<SuperAdminAiControl/>}/>
          <Route path="/superadmin/bill-themes"        element={<SuperAdminBillThemes/>}/>
        </Route>

        {/* ── Customer ─────────────────────────────────────────────────────── */}
        <Route element={<CustomerLayout/>}>
          <Route path="/customer-dashboard" element={<CustomerDashboard/>}/>
          <Route path="/customer/bills"     element={<CustomerBills/>}/>
          <Route path="/customer/cart"      element={<CustomerCart/>}/>
          <Route path="/customer/settings"  element={<CustomerSettings/>}/>
          <Route path="/customer/orders"    element={<CustomerOrders/>}/>
          <Route path="/customer/loyalty"   element={<CustomerLoyalty/>}/>
          {/* ── NEW: Customer Bookings ──────────────────────────────────────── */}
          <Route path="/customer/bookings"  element={<CustomerBookings/>}/>
        </Route>

        {/* Galat pata: khaali page ki jagah wapas ghar */}
        <Route path="*" element={<Navigate to="/" replace/>}/>
      </Routes>
    </Router>
  );
}
export default App;