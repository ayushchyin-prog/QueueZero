import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { SocketProvider } from './context/SocketContext';
import { CartProvider } from './context/CartContext';
import { RoleName } from './types';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { MenuPage } from './pages/MenuPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { OrdersPage } from './pages/OrdersPage';
import { OrderTrackPage } from './pages/OrderTrackPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';
import { NowServingPage } from './pages/NowServingPage';
import { StaffDashboardPage } from './pages/staff/StaffDashboardPage';
import { KitchenDisplayPage } from './pages/staff/KitchenDisplayPage';
import { PickupVerifyPage } from './pages/staff/PickupVerifyPage';
import { StaffMenuPage } from './pages/staff/StaffMenuPage';
import { StaffInventoryPage } from './pages/staff/StaffInventoryPage';
import { StaffWastePage } from './pages/staff/StaffWastePage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      refetchInterval: 7000,
      refetchIntervalInBackground: false,
      placeholderData: (prev: unknown) => prev,
    },
  },
});

function ProtectedRoute({
  children,
  roles,
  loginPath = '/login',
}: {
  children: React.ReactNode;
  roles?: RoleName[];
  loginPath?: string;
}) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Loading Smart Canteen...
      </div>
    );
  }
  if (!user) return <Navigate to={loginPath} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <SocketProvider>
              <CartProvider>
                <BrowserRouter>
                  <Routes>
                    {/* Admin Portal */}
                    <Route path="/admin/login" element={<AdminLoginPage />} />
                    <Route
                      path="/admin"
                      element={
                        <ProtectedRoute roles={['ADMIN', 'MANAGER']} loginPath="/admin/login">
                          <AdminDashboardPage />
                        </ProtectedRoute>
                      }
                    />

                    {/* Public */}
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/menu" element={<MenuPage />} />
                    <Route path="/now-serving" element={<NowServingPage />} />

                    {/* Student */}
                    <Route
                      path="/dashboard"
                      element={
                        <ProtectedRoute roles={['STUDENT']}>
                          <StudentDashboardPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/cart"
                      element={
                        <ProtectedRoute>
                          <CartPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/checkout"
                      element={
                        <ProtectedRoute>
                          <CheckoutPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/payment/:orderId"
                      element={<Navigate to="/checkout" replace />}
                    />
                    <Route
                      path="/orders"
                      element={
                        <ProtectedRoute roles={['STUDENT']}>
                          <OrdersPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/orders/:id"
                      element={
                        <ProtectedRoute>
                          <OrderTrackPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/orders/:id/track"
                      element={
                        <ProtectedRoute>
                          <OrderTrackPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/notifications"
                      element={
                        <ProtectedRoute>
                          <NotificationsPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/profile"
                      element={
                        <ProtectedRoute>
                          <ProfilePage />
                        </ProtectedRoute>
                      }
                    />

                    {/* Staff / Manager / Admin */}
                    <Route
                      path="/staff"
                      element={
                        <ProtectedRoute roles={['STAFF', 'MANAGER', 'ADMIN']}>
                          <StaffDashboardPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/staff/kitchen"
                      element={
                        <ProtectedRoute roles={['STAFF', 'MANAGER', 'ADMIN']}>
                          <KitchenDisplayPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/staff/pickup"
                      element={
                        <ProtectedRoute roles={['STAFF', 'MANAGER', 'ADMIN']}>
                          <PickupVerifyPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/staff/menu"
                      element={
                        <ProtectedRoute roles={['STAFF', 'MANAGER', 'ADMIN']}>
                          <StaffMenuPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/staff/inventory"
                      element={
                        <ProtectedRoute roles={['STAFF', 'MANAGER', 'ADMIN']}>
                          <StaffInventoryPage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/staff/waste"
                      element={
                        <ProtectedRoute roles={['STAFF', 'MANAGER', 'ADMIN']}>
                          <StaffWastePage />
                        </ProtectedRoute>
                      }
                    />
                    <Route
                      path="/analytics"
                      element={
                        <ProtectedRoute roles={['STAFF', 'MANAGER', 'ADMIN']}>
                          <AnalyticsPage />
                        </ProtectedRoute>
                      }
                    />

                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </BrowserRouter>
              </CartProvider>
            </SocketProvider>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </MotionConfig>
  );
}

export default App;
