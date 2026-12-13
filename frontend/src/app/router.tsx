import { LessonStudio } from "../modules/lessons/LessonStudio";
import { MediaGallery } from "../modules/media/MediaGallery";
import {
  MatchingPreviewPage,
  MatchingPracticePage,
} from "../modules/matching/MatchingPage";
import {
  PatientHub,
  SpecialistDashboard,
} from "../modules/specialist/PatientHub";
import type { RouteObject } from "react-router";
import { AdminLayout } from "../components/layout/AdminLayout";
import { ChildLearningSpace } from "../modules/sensory/ChildLearningSpace";
import { SensoryStudio } from "../modules/sensory/SensoryStudio";
import { ParentLayout } from "../components/layout/ParentLayout";
import { PublicLayout } from "../components/layout/PublicLayout";
import { SpecialistLayout } from "../components/layout/SpecialistLayout";
import {
  GuestOnlyRoute,
  RequireAuth,
  RequireRole,
} from "../modules/auth/guards";
import { AuthPage } from "../pages/AuthPage";
import { AuthenticatedWorkspace } from "../pages/AuthenticatedWorkspace";
import { HomePage } from "../pages/HomePage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { ChildProfilesPage } from "../pages/ChildProfilesPage";
import { ChildSelectionProvider } from "../modules/children/ChildSelection";
import {
  ParentChildRecords,
  ParentOverview,
} from "../modules/children/ParentWorkspace";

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
    element: (
      <ChildSelectionProvider>
        <RequireAuth />
      </ChildSelectionProvider>
    ),
    children: [
      {
        path: "specialist",
        element: (
          <RequireRole role="SPECIALIST">
            <SpecialistLayout />
          </RequireRole>
        ),
        children: [
          { path: "children", element: <ChildProfilesPage specialist /> },
          {
            path: "children/:childId",
            element: <ChildProfilesPage specialist />,
          },
          { path: "match-studio", element: <MatchingPreviewPage /> },
          { path: "patients", element: <PatientHub /> },
          { path: "patients/:childId", element: <PatientHub /> },
          { path: "patients/:childId/sensory", element: <SensoryStudio /> },
          { path: "patients/:childId/lessons", element: <LessonStudio /> },
          { path: "patients/:childId/media", element: <MediaGallery /> },
          {
            path: "patients/:childId/learning-journey",
            element: <PatientHub section="journey" />,
          },
          {
            path: "patients/:childId/goals",
            element: <PatientHub section="goals" />,
          },
          {
            path: "patients/:childId/notes",
            element: <PatientHub section="notes" />,
          },
          {
            path: "patients/:childId/activity",
            element: <PatientHub section="activity" />,
          },
          {
            path: "invitations",
            element: <ChildProfilesPage specialist panel="invitations" />,
          },
          {
            path: "access-history",
            element: <ChildProfilesPage specialist panel="history" />,
          },
          { index: true, element: <SpecialistDashboard /> },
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
          ...(import.meta.env.DEV
            ? [{ path: "matching-practice", element: <MatchingPracticePage /> }]
            : []),
          { path: "children", element: <ChildProfilesPage /> },
          { path: "children/:childId", element: <ChildProfilesPage /> },
          {
            path: "children/:childId/sensory",
            element: <SensoryStudio parent />,
          },
          { path: "children/:childId/media", element: <MediaGallery /> },
          {
            path: "children/:childId/assignments",
            element: <ParentChildRecords section="assignments" />,
          },
          {
            path: "children/:childId/learning-journey",
            element: <ParentChildRecords section="journey" />,
          },
          {
            path: "children/:childId/notes",
            element: <ParentChildRecords section="notes" />,
          },
          {
            path: "children/:childId/access",
            element: <ChildProfilesPage panel="access" />,
          },
          {
            index: true,
            element: <ParentOverview />,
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
    children: [
      { index: true, element: <ChildLearningSpace /> },
      { path: "lessons/:assignmentId", element: <ChildLearningSpace /> },
    ],
  },
];
