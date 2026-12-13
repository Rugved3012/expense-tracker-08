import { NavLink } from 'react-router-dom';
import { BarChart3, Home, ListOrdered, Plus, Target } from 'lucide-react';

const TABS = [
  { to: '/', label: 'Home', Icon: Home },
  { to: '/activity', label: 'Activity', Icon: ListOrdered },
  { to: '/add', label: 'Add', Icon: Plus, big: true },
  { to: '/plan', label: 'Plan', Icon: Target },
  { to: '/report', label: 'Report', Icon: BarChart3 },
];

export function TabBar() {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/95 backdrop-blur-md">
      <ul className="mx-auto flex max-w-[460px] items-end justify-around px-2 pt-1.5 pb-[calc(8px+env(safe-area-inset-bottom))]">
        {TABS.map(({ to, label, Icon, big }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 text-micro font-semibold ${isActive ? 'text-note' : 'text-ink-2'}`
              }
            >
              {big ? (
                <span className="-mt-5 grid h-14 w-14 place-items-center rounded-[20px] bg-note text-white shadow-[0_10px_22px_-10px_rgba(91,63,196,.9)]">
                  <Icon size={28} strokeWidth={2.4} />
                </span>
              ) : (
                <Icon size={23} />
              )}
              <span className={big ? 'sr-only' : ''}>{label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
