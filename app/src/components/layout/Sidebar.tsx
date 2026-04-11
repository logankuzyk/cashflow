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
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/accounts', label: 'Accounts', icon: Building2 },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/budgets', label: 'Budgets', icon: PieChart },
  { to: '/receipts', label: 'Receipts', icon: Receipt },
  { to: '/statements', label: 'Statements', icon: FileText },
  { to: '/categories', label: 'Categories', icon: Tags },
] as const;

export function Sidebar() {
  const matchRoute = useMatchRoute();

  return (
    <aside className="hidden md:flex flex-col w-60 h-screen border-r border-border bg-bg-card fixed left-0 top-0">
      <div className="p-5 border-b border-border">
        <h1 className="text-xl font-bold text-accent">Cashflow</h1>
      </div>

      <nav className="flex-1 py-3 px-3 space-y-1 overflow-y-auto">
        {navItems.map(({ to, label, icon: Icon }) => {
          const isActive = to === '/'
            ? matchRoute({ to, fuzzy: false })
            : matchRoute({ to, fuzzy: true });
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
