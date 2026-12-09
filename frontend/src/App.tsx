import { lazy, Suspense } from "react";
import { Switch, Route, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { AppShell } from "@/components/AppShell";
import { DatabaseStatusAlert } from "@/components/DatabaseStatusAlert";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Analytics as VercelAnalytics } from "@vercel/analytics/react";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import Login from "@/pages/Login";
import Signup from "@/pages/Signup";

const StudentHub = lazy(() => import("@/pages/StudentHub"));
const StudentTeachers = lazy(() => import("@/pages/StudentTeachers"));
const MyFeedback = lazy(() => import("@/pages/MyFeedback"));
const TeacherDashboard = lazy(() => import("@/pages/TeacherDashboard"));
const TeacherProfile = lazy(() => import("@/pages/TeacherProfile"));
const EditTeacherProfile = lazy(() => import("@/pages/EditTeacherProfile"));
const Analytics = lazy(() => import("@/pages/Analytics"));
const AdminPanel = lazy(() => import("@/pages/AdminPanel"));
const AdminTeachers = lazy(() => import("@/pages/AdminTeachers"));
const QrFeedbackPage = lazy(() => import("@/pages/QrFeedbackPage"));
const IntelligenceDashboard = lazy(() => import("@/pages/IntelligenceDashboard"));
const AttendancePage = lazy(() => import("@/pages/AttendancePage"));
const LectureSummarizer = lazy(() => import("@/pages/LectureSummarizer"));
const QuizPage = lazy(() => import("@/pages/QuizPage"));
const PerformanceDashboard = lazy(() => import("@/pages/PerformanceDashboard"));
const RAGChatbot = lazy(() => import("@/pages/RAGChatbot"));
const AnnouncementsPage = lazy(() => import("@/pages/AnnouncementsPage"));
const AchievementsPage = lazy(() => import("@/pages/AchievementsPage"));
const AssignmentsPage = lazy(() => import("@/pages/AssignmentsPage"));

function PageLoader() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
    </div>
  );
}

function ProtectedRoute({ 
  children, 
  allowedRoles 
}: { 
  children: React.ReactNode; 
  allowedRoles?: string[];
}) {
  const { isAuthenticated, user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Redirect to="/login" />;
  }

  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    return <Redirect to="/" />;
  }

  return <>{children}</>;
}

function Router() {
  const { isAuthenticated, user } = useAuth();

  return (
    <Suspense fallback={<PageLoader />}>
      <Switch>
      <Route path="/">
        {isAuthenticated ? (
          user?.role === "admin" ? (
            <Redirect to="/admin" />
          ) : user?.role === "teacher" ? (
            <Redirect to="/teacher" />
          ) : (
            <Redirect to="/student" />
          )
        ) : (
          <Home />
        )}
      </Route>
      
      <Route path="/login">
        {isAuthenticated ? <Redirect to="/" /> : <Login />}
      </Route>
      
      <Route path="/signup">
        {isAuthenticated ? <Redirect to="/" /> : <Signup />}
      </Route>
      
      {/* Student Routes */}
      <Route path="/student">
        <ProtectedRoute allowedRoles={["student"]}>
          <StudentHub />
        </ProtectedRoute>
      </Route>
      
      <Route path="/student/teachers">
        <ProtectedRoute allowedRoles={["student"]}>
          <StudentTeachers />
        </ProtectedRoute>
      </Route>

      <Route path="/student/feedback">
        <ProtectedRoute allowedRoles={["student"]}>
          <MyFeedback />
        </ProtectedRoute>
      </Route>

      {/* Teacher Routes */}
      <Route path="/teacher/intelligence">
        <ProtectedRoute allowedRoles={["teacher", "admin"]}>
          <IntelligenceDashboard />
        </ProtectedRoute>
      </Route>

      <Route path="/teacher/:id/edit">
        <ProtectedRoute allowedRoles={["teacher", "admin"]}>
          <EditTeacherProfile />
        </ProtectedRoute>
      </Route>
      
      <Route path="/teacher/:id">
        <ProtectedRoute>
          <TeacherProfile />
        </ProtectedRoute>
      </Route>
      
      <Route path="/teacher">
        <ProtectedRoute allowedRoles={["teacher"]}>
          <TeacherDashboard />
        </ProtectedRoute>
      </Route>

      {/* Shared Module Routes */}
      <Route path="/attendance">
        <ProtectedRoute>
          <AttendancePage />
        </ProtectedRoute>
      </Route>

      <Route path="/lectures">
        <ProtectedRoute>
          <LectureSummarizer />
        </ProtectedRoute>
      </Route>

      <Route path="/quizzes">
        <ProtectedRoute>
          <QuizPage />
        </ProtectedRoute>
      </Route>

      <Route path="/performance">
        <ProtectedRoute>
          <PerformanceDashboard />
        </ProtectedRoute>
      </Route>

      <Route path="/study-assistant">
        <ProtectedRoute>
          <RAGChatbot />
        </ProtectedRoute>
      </Route>

      <Route path="/announcements">
        <ProtectedRoute>
          <AnnouncementsPage />
        </ProtectedRoute>
      </Route>

      <Route path="/achievements">
        <ProtectedRoute allowedRoles={["student"]}>
          <AchievementsPage />
        </ProtectedRoute>
      </Route>

      <Route path="/assignments">
        <ProtectedRoute>
          <AssignmentsPage />
        </ProtectedRoute>
      </Route>

      {/* Admin Routes */}
      <Route path="/admin">
        <ProtectedRoute allowedRoles={["admin"]}>
          <AdminPanel />
        </ProtectedRoute>
      </Route>
      
      <Route path="/admin/teachers">
        <ProtectedRoute allowedRoles={["admin"]}>
          <AdminTeachers />
        </ProtectedRoute>
      </Route>



      <Route path="/analytics">
        <ProtectedRoute allowedRoles={["teacher", "admin"]}>
          <Analytics />
        </ProtectedRoute>
      </Route>

      <Route path="/analytics/:id">
        <ProtectedRoute allowedRoles={["teacher", "admin"]}>
          <Analytics />
        </ProtectedRoute>
      </Route>

      {/* Public Routes */}
      <Route path="/qr-feedback/:teacherId">
        <QrFeedbackPage />
      </Route>
      
      <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <TooltipProvider>
            <ErrorBoundary>
              <AppShell>
                <Router />
                <DatabaseStatusAlert />
              </AppShell>
            </ErrorBoundary>
            <Toaster />
            <VercelAnalytics />
          </TooltipProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
