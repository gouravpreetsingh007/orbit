import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { useAuth } from './hooks/useAuth';
import { UIProvider } from './hooks/useUI';
import { useTheme } from './hooks/useTheme';
import Layout from './components/Layout';
import Logo from './components/Logo';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Expenses from './pages/Expenses';
import Sheet from './pages/Sheet';
import Budgets from './pages/Budgets';
import Categories from './pages/Categories';
import Invoices from './pages/Invoices';
import Assistant from './pages/Assistant';
import Settings from './pages/Settings';

const Income = lazy(() => import('./pages/Income'));
const Recurring = lazy(() => import('./pages/Recurring'));
const Lending = lazy(() => import('./pages/Lending'));
const Splits = lazy(() => import('./pages/Splits'));
const Friends = lazy(() => import('./pages/Friends'));
const Goals = lazy(() => import('./pages/Goals'));
const Import = lazy(() => import('./pages/Import'));

function Protected({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="grid h-screen place-items-center"><div className="animate-pulse"><Logo size={48} /></div></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return children;
}

const L = ({ children }) => <Suspense fallback={<div className="grid h-64 place-items-center"><div className="animate-pulse"><Logo size={36} withText={false} /></div></div>}>{children}</Suspense>;

export default function App() {
  const { user } = useAuth();
  const { isDark } = useTheme();
  return (
    <>
      <Toaster theme={isDark ? 'dark' : 'light'} position="top-right" richColors closeButton toastOptions={{ style: { borderRadius: 14 } }} />
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Auth mode="login" />} />
        <Route path="/register" element={user ? <Navigate to="/" replace /> : <Auth mode="register" />} />
        <Route element={<Protected><UIProvider><Layout /></UIProvider></Protected>}>
          <Route index element={<Dashboard />} />
          <Route path="expenses" element={<Expenses />} />
          <Route path="sheet" element={<Sheet />} />
          <Route path="budgets" element={<Budgets />} />
          <Route path="categories" element={<Categories />} />
          <Route path="invoices" element={<Invoices />} />
          <Route path="assistant" element={<Assistant />} />
          <Route path="settings" element={<Settings />} />
          <Route path="income" element={<L><Income /></L>} />
          <Route path="recurring" element={<L><Recurring /></L>} />
          <Route path="lending" element={<L><Lending /></L>} />
          <Route path="splits" element={<L><Splits /></L>} />
          <Route path="friends" element={<L><Friends /></L>} />
          <Route path="goals" element={<L><Goals /></L>} />
          <Route path="import" element={<L><Import /></L>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
