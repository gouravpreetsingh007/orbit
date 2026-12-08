import {
  LayoutDashboard, ReceiptText, Table2, PiggyBank, Shapes, Images, Sparkles, Settings,
  Wallet, Repeat, HandCoins, Users, Target, FileUp, UserPlus,
} from 'lucide-react';

export const NAV_GROUPS = [
  { label: 'Overview', items: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/assistant', label: 'Assistant', icon: Sparkles, badge: 'AI' },
  ] },
  { label: 'Money', items: [
    { to: '/expenses', label: 'Expenses', icon: ReceiptText },
    { to: '/income', label: 'Income', icon: Wallet },
    { to: '/recurring', label: 'Recurring', icon: Repeat },
    { to: '/sheet', label: 'Sheet', icon: Table2 },
  ] },
  { label: 'People', items: [
    { to: '/lending', label: 'Lent & borrowed', icon: HandCoins },
    { to: '/splits', label: 'Split bills', icon: Users },
    { to: '/friends', label: 'Friends', icon: UserPlus },
  ] },
  { label: 'Plan', items: [
    { to: '/budgets', label: 'Budgets', icon: PiggyBank },
    { to: '/goals', label: 'Goals', icon: Target },
    { to: '/categories', label: 'Categories', icon: Shapes },
  ] },
  { label: 'Files', items: [
    { to: '/invoices', label: 'Invoices', icon: Images },
    { to: '/import', label: 'Import statement', icon: FileUp },
    { to: '/settings', label: 'Settings', icon: Settings },
  ] },
];

export const NAV = NAV_GROUPS.flatMap((g) => g.items);

/** The phone tab bar: four destinations plus the add button in the middle. */
export const TABS = [
  { to: '/', label: 'Home', icon: LayoutDashboard },
  { to: '/expenses', label: 'Expenses', icon: ReceiptText },
  null,
  { to: '/lending', label: 'People', icon: HandCoins },
  { to: '/assistant', label: 'Assistant', icon: Sparkles },
];
