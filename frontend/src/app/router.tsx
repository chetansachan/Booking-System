import { Suspense, lazy, type ReactNode } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { PublicLayout } from './layouts/public-layout';
import { AuthLayout } from './layouts/auth-layout';
import { AdminLayout } from './layouts/admin-layout';
import { GuestOnly, RequireAdmin, RequireAuth } from '@/features/auth/guards';
import LandingPage from '@/pages/landing-page';
import ResourcesPage from '@/pages/resources-page';
import ResourceDetailPage from '@/pages/resource-detail-page';
import LoginPage from '@/pages/login-page';
import RegisterPage from '@/pages/register-page';
import ConfirmationPage from '@/pages/confirmation-page';
import MyBookingsPage from '@/pages/my-bookings-page';
import NotFoundPage from '@/pages/not-found-page';
import ErrorPage from '@/pages/error-page';
import { Skeleton } from '@/components/ui/skeleton';

const AdminDashboardPage = lazy(() => import('@/pages/admin/dashboard-page'));
const AdminResourcesPage = lazy(() => import('@/pages/admin/resources-page'));
const AdminBookingsPage = lazy(() => import('@/pages/admin/bookings-page'));

function AdminFallback() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

function AdminPage({ children }: { children: ReactNode }) {
  return <Suspense fallback={<AdminFallback />}>{children}</Suspense>;
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <PublicLayout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <LandingPage /> },
      { path: 'resources', element: <ResourcesPage /> },
      { path: 'resources/:id', element: <ResourceDetailPage /> },
      {
        path: 'bookings/:id/confirmed',
        element: (
          <RequireAuth>
            <ConfirmationPage />
          </RequireAuth>
        ),
      },
      {
        path: 'me/bookings',
        element: (
          <RequireAuth>
            <MyBookingsPage />
          </RequireAuth>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: '/',
    element: <AuthLayout />,
    children: [
      {
        path: 'login',
        element: (
          <GuestOnly>
            <LoginPage />
          </GuestOnly>
        ),
      },
      {
        path: 'register',
        element: (
          <GuestOnly>
            <RegisterPage />
          </GuestOnly>
        ),
      },
    ],
  },
  {
    path: '/admin',
    element: (
      <RequireAuth>
        <RequireAdmin>
          <AdminLayout />
        </RequireAdmin>
      </RequireAuth>
    ),
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <AdminPage><AdminDashboardPage /></AdminPage> },
      { path: 'resources', element: <AdminPage><AdminResourcesPage /></AdminPage> },
      { path: 'bookings', element: <AdminPage><AdminBookingsPage /></AdminPage> },
    ],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
