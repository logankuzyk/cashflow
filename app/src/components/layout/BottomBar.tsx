import { Link, useMatchRoute } from '@tanstack/react-router';
import { LayoutDashboard, ArrowLeftRight, Plus, PieChart, Settings } from 'lucide-react';
import { useState } from 'react';

import { cn } from '@/lib/cn';

const tabs = [
  { icon: LayoutDashboard, label: 'Dashboard', to: '/' },
  { icon: ArrowLeftRight, label: 'Transactions', to: '/transactions' },
  { icon: PieChart, label: 'Budgets', to: '/budgets' },
  { icon: Settings, label: 'Settings', to: '/settings' },
] as const;

type BottomBarProps = {
  onUpload: (type: 'statement' | 'receipt') => void;
};

export function BottomBar({ onUpload }: BottomBarProps) {
  const matchRoute = useMatchRoute();
  const [showMenu, setShowMenu] = useState(false);

  return (
    <>
      {showMenu && (
        <div
          className="fixed inset-0 z-40 bg-black/50"
          onClick={() => setShowMenu(false)}
        />
      )}

      {showMenu && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-bg-card border border-border rounded-xl p-2 shadow-xl flex flex-col gap-1 min-w-[200px]">
          <button
            onClick={() => { onUpload('statement'); setShowMenu(false); }}
            className="px-4 py-3 text-sm text-text-primary hover:bg-bg-elevated rounded-lg text-left"
          >
            Upload Statement
          </button>
          <button
            onClick={() => { onUpload('receipt'); setShowMenu(false); }}
            className="px-4 py-3 text-sm text-text-primary hover:bg-bg-elevated rounded-lg text-left"
          >
            Upload Receipt
          </button>
        </div>
      )}

      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-bg-card border-t border-border safe-area-bottom">
        <div className="flex items-center justify-around h-16 relative">
          {tabs.slice(0, 2).map(({ icon: Icon, label, to }) => {
            const isActive = to === '/'
              ? matchRoute({ fuzzy: false, to })
              : matchRoute({ fuzzy: true, to });
            return (
              <Link
                key={to}
                to={to}
                className={cn(
                  'flex flex-col items-center gap-1 px-3 py-1 text-xs',
                  isActive ? 'text-accent' : 'text-text-secondary',
                )}
              >
                <Icon size={20} />
                {label}
              </Link>
            );
          })}

          <button
            onClick={() => setShowMenu(!showMenu)}
            className="flex items-center justify-center w-12 h-12 rounded-full bg-accent text-text-on-accent -mt-6 shadow-lg shadow-accent/25"
          >
            <Plus size={24} />
          </button>

          {tabs.slice(2).map(({ icon: Icon, label, to }) => {
            const isActive = matchRoute({ fuzzy: true, to });
            return (
              <Link
                key={to}
                to={to}
                className={cn(
                  'flex flex-col items-center gap-1 px-3 py-1 text-xs',
                  isActive ? 'text-accent' : 'text-text-secondary',
                )}
              >
                <Icon size={20} />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
