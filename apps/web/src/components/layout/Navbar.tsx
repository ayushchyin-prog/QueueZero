import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChefHat,
  LogOut,
  Monitor,
  ShieldCheck,
  ShoppingBag,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useSocket } from '../../context/SocketContext';
import { Button } from '../ui/Button';

export function Navbar({ unreadCount = 0 }: { unreadCount?: number }) {
  const { user, logout } = useAuth();
  const { totalItemsCount } = useCart();
  const { connected } = useSocket();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <UtensilsCrossed className="h-5 w-5" />
            </span>
            <div>
              <span className="text-base font-extrabold tracking-tight text-slate-900">
                CampusBite
              </span>
              <span className="hidden sm:block text-[10px] font-medium text-slate-500 -mt-1">
                Smart Canteen Tokens
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            <NavLink
              to="/menu"
              className={({ isActive }) =>
                `rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                }`
              }
            >
              Menu
            </NavLink>
            <NavLink
              to="/now-serving"
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                }`
              }
            >
              <Monitor className="h-4 w-4" />
              Now Serving
            </NavLink>
            {user?.role === 'STUDENT' && (
              <>
                <NavLink
                  to="/dashboard"
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-1.5 text-sm font-medium ${
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                    }`
                  }
                >
                  Dashboard
                </NavLink>
                <NavLink
                  to="/orders"
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-1.5 text-sm font-medium ${
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                    }`
                  }
                >
                  My Orders
                </NavLink>
              </>
            )}
            {user && ['STAFF', 'MANAGER', 'ADMIN'].includes(user.role) && (
              <>
                {['ADMIN', 'MANAGER'].includes(user.role) && (
                  <NavLink
                    to="/admin"
                    className={({ isActive }) =>
                      `rounded-lg px-3 py-1.5 text-sm font-semibold ${
                        isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                      }`
                    }
                  >
                    Admin Portal
                  </NavLink>
                )}
                <NavLink
                  to="/staff"
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                    }`
                  }
                >
                  <ChefHat className="h-4 w-4" />
                  Staff Board
                </NavLink>
                <NavLink
                  to="/analytics"
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-1.5 text-sm font-medium ${
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                    }`
                  }
                >
                  Analytics
                </NavLink>
              </>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {user && (
            <span
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600"
              title={connected ? 'Real-time updates connected' : 'Connecting...'}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  connected ? 'bg-emerald-500' : 'bg-amber-400'
                }`}
              />
              {connected ? 'Live' : 'Syncing'}
            </span>
          )}

          {user && (
            <Link
              to="/cart"
              className="relative inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <ShoppingBag className="h-4 w-4 text-brand-400" />
              <span>Cart</span>
              {totalItemsCount > 0 && (
                <span className="rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold">
                  {totalItemsCount}
                </span>
              )}
            </Link>
          )}

          {user?.role === 'STUDENT' && (
            <Link
              to="/notifications"
              className="relative rounded-xl p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>
          )}

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                to={
                  user.role === 'STUDENT'
                    ? '/profile'
                    : ['ADMIN', 'MANAGER'].includes(user.role)
                    ? '/admin'
                    : '/staff'
                }
                className="hidden sm:block text-right"
              >
                <p className="text-xs font-bold text-slate-900 leading-tight">{user.name}</p>
                <p className="text-[10px] font-medium text-slate-500">{user.role}</p>
              </Link>
              <Button variant="ghost" size="sm" onClick={handleLogout} aria-label="Log out">
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link to="/login">
                <Button variant="outline" size="sm">
                  Login
                </Button>
              </Link>
              <Link to="/register" className="hidden sm:block">
                <Button size="sm">Register</Button>
              </Link>
              <Link to="/admin/login">
                <Button variant="secondary" size="sm">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Admin
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
