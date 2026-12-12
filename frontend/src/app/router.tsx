import type { RouteObject } from "react-router";
import { AdminLayout } from "../components/layout/AdminLayout";
import { ChildLayout } from "../components/layout/ChildLayout";
import { ParentLayout } from "../components/layout/ParentLayout";
import { PublicLayout } from "../components/layout/PublicLayout";
import { SpecialistLayout } from "../components/layout/SpecialistLayout";
import {
  ChildModeGuard,
  GuestOnlyRoute,
  RequireAuth,
  RequireRole,
} from "../modules/auth/guards";
import { AuthPage } from "../pages/AuthPage";
import { AuthenticatedWorkspace } from "../pages/AuthenticatedWorkspace";
import { HomePage } from "../pages/HomePage";
import { NotFoundPage } from "../pages/NotFoundPage";

export const routes: RouteObject[] = [
  {
    element: <PublicLayout />,
    children: [
      { index: true, element: <HomePage /> },
      {
        path: "login",
        element: (
          <GuestOnlyRoute>
            <AuthPage />
          </GuestOnlyRoute>
        ),
      },
      {
        path: "register",
        element: (
          <GuestOnlyRoute>
            <AuthPage key="register" register />
          </GuestOnlyRoute>
        ),
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        path: "specialist",
        element: (
          <RequireRole role="SPECIALIST">
            <SpecialistLayout />
          </RequireRole>
        ),
        children: [
          {
            index: true,
            element: <AuthenticatedWorkspace title="Specialist Workspace" />,
          },
        ],
      },
      {
        path: "parent",
        element: (
          <RequireRole role="PARENT">
            <ParentLayout />
          </RequireRole>
        ),
        children: [
          {
            index: true,
            element: <AuthenticatedWorkspace title="Parent Workspace" />,
          },
        ],
      },
      {
        path: "admin",
        element: (
          <RequireRole role="ADMIN">
            <AdminLayout />
          </RequireRole>
        ),
        children: [
          {
            index: true,
            element: <AuthenticatedWorkspace title="System Administration" />,
          },
        ],
      },
    ],
  },
  {
    path: "child",
    element: <ChildLayout />,
    children: [{ index: true, element: <ChildModeGuard /> }],
  },
];
