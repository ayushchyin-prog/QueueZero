import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  ChefHat,
  ClipboardList,
  Monitor,
  Package,
  QrCode,
  Trash2,
  Utensils,
} from 'lucide-react';
import { MainLayout } from './MainLayout';

const STAFF_NAV = [
  { to: '/staff', label: 'Order Queue', icon: ClipboardList, end: true },
  { to: '/staff/kitchen', label: 'Kitchen Display', icon: ChefHat },
  { to: '/staff/pickup', label: 'QR Pickup Verify', icon: QrCode },
  { to: '/staff/menu', label: 'Menu Stock', icon: Utensils },
  { to: '/staff/inventory', label: 'Inventory', icon: Package },
  { to: '/staff/waste', label: 'Food Waste', icon: Trash2 },
  { to: '/analytics', label: 'Sales & AI', icon: BarChart3 },
  { to: '/now-serving', label: 'Now Serving TV', icon: Monitor },
];

export function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <MainLayout>
      <div className="flex flex-col lg:flex-row gap-6">
        <aside className="lg:w-60 shrink-0">
          <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm flex lg:flex-col gap-1 overflow-x-auto">
            {STAFF_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </aside>
        <div className="flex-1 min-w-0">{children}</div>
      </div>
    </MainLayout>
  );
}
