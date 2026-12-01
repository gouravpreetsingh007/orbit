import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from './useAuth';
import ExpenseForm from '../components/ExpenseForm';
import InvoiceViewer from '../components/InvoiceViewer';
import { ContributionForm, GoalForm, IncomeForm, LoanForm, RecurringForm, RepayForm, SplitForm } from '../components/forms';

const UIContext = createContext(null);

export function UIProvider({ children }) {
  const { user } = useAuth();
  const [categories, setCategories] = useState([]);
  const [editing, setEditing] = useState(null); // null | {} (new) | expense
  const [viewer, setViewer] = useState(null); // { items, index }
  const [chatOpen, setChatOpen] = useState(false);
  const [form, setForm] = useState(null); // { kind, data }

  const loadCategories = useCallback(() => api('/categories').then((r) => setCategories(r.categories)).catch(() => {}), []);
  useEffect(() => { if (user) loadCategories(); }, [user, loadCategories]);
  useEffect(() => {
    window.addEventListener('orbit:changed', loadCategories);
    return () => window.removeEventListener('orbit:changed', loadCategories);
  }, [loadCategories]);

  const close = useCallback(() => setForm(null), []);
  const value = useMemo(() => ({
    categories, reloadCategories: loadCategories,
    openExpense: (expense = {}) => setEditing(expense),
    openInvoices: (items, index = 0) => setViewer({ items, index }),
    /** kind: income | loan | repay | split | goal | contribution | recurring */
    openForm: (kind, data = {}) => setForm({ kind, data }),
    chatOpen, setChatOpen,
  }), [categories, loadCategories, chatOpen]);

  return (
    <UIContext.Provider value={value}>
      {children}
      <ExpenseForm open={editing !== null} expense={editing} categories={categories} onClose={() => setEditing(null)} />
      <InvoiceViewer state={viewer} onClose={() => setViewer(null)} onChange={setViewer} />
      <IncomeForm open={form?.kind === 'income'} income={form?.data} onClose={close} />
      <LoanForm open={form?.kind === 'loan'} loan={form?.data} onClose={close} />
      <RepayForm open={form?.kind === 'repay'} loan={form?.kind === 'repay' ? form.data : null} onClose={close} />
      <SplitForm open={form?.kind === 'split'} split={form?.data} categories={categories} onClose={close} />
      <GoalForm open={form?.kind === 'goal'} goal={form?.data} onClose={close} />
      <ContributionForm open={form?.kind === 'contribution'} goal={form?.kind === 'contribution' ? form.data : null} onClose={close} />
      <RecurringForm open={form?.kind === 'recurring'} item={form?.data} categories={categories} onClose={close} />
    </UIContext.Provider>
  );
}

export const useUI = () => useContext(UIContext);
