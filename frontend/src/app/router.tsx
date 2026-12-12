import type { RouteObject } from "react-router";
import { AdminLayout } from "../components/layout/AdminLayout";
import { ChildLayout } from "../components/layout/ChildLayout";
import { ParentLayout } from "../components/layout/ParentLayout";
import { PublicLayout } from "../components/layout/PublicLayout";
import { SpecialistLayout } from "../components/layout/SpecialistLayout";
import { HomePage } from "../pages/HomePage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { PlaceholderPage } from "../pages/PlaceholderPage";

export const routes: RouteObject[] = [
  {
    element: <PublicLayout />,
    children: [
      { index: true, element: <HomePage /> },
      {
        path: "login",
        element: <PlaceholderPage title="Public Workspace · Log in" />,
      },
      {
        path: "register",
        element: <PlaceholderPage title="Public Workspace · Register" />,
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
  {
    path: "specialist",
    element: <SpecialistLayout />,
    children: [
      {
        index: true,
        element: <PlaceholderPage title="Specialist Workspace" />,
      },
    ],
  },
  {
    path: "parent",
    element: <ParentLayout />,
    children: [
      { index: true, element: <PlaceholderPage title="Parent Workspace" /> },
    ],
  },
  {
    path: "child",
    element: <ChildLayout />,
    children: [
      {
        index: true,
        element: <PlaceholderPage title="Child Learning Space" />,
      },
    ],
  },
  {
    path: "admin",
    element: <AdminLayout />,
    children: [
      {
        index: true,
        element: <PlaceholderPage title="System Administration" />,
      },
    ],
  },
];
