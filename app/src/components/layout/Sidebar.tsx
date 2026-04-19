import { Link, useMatchRoute } from '@tanstack/react-router';
import {
  LayoutDashboard,
  Building2,
  ArrowLeftRight,
  PieChart,
  Receipt,
  FileText,
  Tags,
  Settings,
} from 'lucide-react';

import { cn } from '@/lib/cn';

const navItems = [
  { icon: LayoutDashboard, label: 'Dashboard', to: '/' },
  { icon: Building2, label: 'Accounts', to: '/accounts' },
  { icon: ArrowLeftRight, label: 'Transactions', to: '/transactions' },
  { icon: PieChart, label: 'Budgets', to: '/budgets' },
  { icon: Receipt, label: 'Receipts', to: '/receipts' },
  { icon: FileText, label: 'Statements', to: '/statements' },
  { icon: Tags, label: 'Categories', to: '/categories' },
] as const;

export function Sidebar() {
  const matchRoute = useMatchRoute();

  return (
    <aside className="hidden md:flex flex-col w-60 h-screen border-r border-border bg-bg-card fixed left-0 top-0">
      <div className="p-5 border-b border-border">
        <h1 className="text-xl font-bold text-accent">Cashflow</h1>
      </div>

      <nav className="flex-1 py-3 px-3 space-y-1 overflow-y-auto">
        {navItems.map(({ icon: Icon, label, to }) => {
          const isActive = to === '/'
            ? matchRoute({ fuzzy: false, to })
            : matchRoute({ fuzzy: true, to });
          return (
            <Link
              key={to}
              to={to}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                isActive
                  ? 'bg-accent-muted text-accent'
                  : 'text-text-secondary hover:bg-bg-elevated hover:text-text-primary',
              )}
            >
              <Icon size={18} />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-border">
        <Link
          to="/settings"
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-text-secondary hover:bg-bg-elevated hover:text-text-primary transition-colors"
        >
          <Settings size={18} />
          Settings
        </Link>
      </div>
    </aside>
  );
}
