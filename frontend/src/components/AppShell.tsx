import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import {
  LogOut,
  User,
  Menu,
  GraduationCap,
  BookOpen,
  ClipboardCheck,
  FileText,
  BarChart3,
  Megaphone,
  ClipboardList,
  Trophy,
  MessageSquare,
  Users,
  Brain,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "./ThemeToggle";
import { NotificationCenter } from "./NotificationCenter";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtimeEvents } from "@/hooks/useRealtimeEvents";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: typeof GraduationCap;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

const PAGE_TITLES: Record<string, string> = {
  "/student": "Academic Hub",
  "/student/teachers": "Faculty Directory",
  "/student/feedback": "Submitted Feedback",
  "/teacher": "Faculty Dashboard",
  "/teacher/intelligence": "Intelligence Suite",
  "/admin": "Admin Console",
  "/admin/teachers": "Manage Faculty",
  "/attendance": "Attendance Verification",
  "/assignments": "Assignments",
  "/quizzes": "Assessments & Quizzes",
  "/lectures": "Course Lectures & Notes",
  "/study-assistant": "Course Materials RAG",
  "/performance": "Performance Analytics",
  "/announcements": "Institutional Notices",
  "/achievements": "Academic Milestones",
};

function getPageTitle(path: string): string {
  if (PAGE_TITLES[path]) return PAGE_TITLES[path];
  if (path.startsWith("/teacher/") && path.endsWith("/edit")) return "Edit Faculty Profile";
  if (path.startsWith("/teacher/")) return "Faculty Evaluation Profile";
  if (path === "/analytics" || path.startsWith("/analytics/")) return "Course Analytics";
  return "Workspace";
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout, isAuthenticated } = useAuth();
  const [location, setLocation] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useRealtimeEvents(isAuthenticated);

  // Public QR feedback page renders clean standalone UI without app chrome
  if (location.startsWith("/qr-feedback/")) {
    return <main className="min-h-screen">{children}</main>;
  }

  // Public unauthenticated header (Home, Login, Signup)
  if (!isAuthenticated || !user) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <header className="sticky top-0 z-50 w-full bg-background/90 backdrop-blur-md border-b border-border">
          <div className="container flex h-14 items-center justify-between gap-4 px-4 md:px-6">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="h-7 w-7 rounded-md bg-primary text-primary-foreground flex items-center justify-center shadow-xs">
                <GraduationCap className="h-4 w-4" />
              </div>
              <span className="font-semibold text-base tracking-tight text-foreground">
                ClassIntel
              </span>
            </Link>

            <div className="flex items-center gap-2">
              <ThemeToggle />
              <Button variant="ghost" size="sm" data-testid="button-login" onClick={() => setLocation("/login")}>
                Login
              </Button>
              <Button size="sm" data-testid="button-signup" onClick={() => setLocation("/signup")}>
                Sign Up
              </Button>
            </div>
          </div>
        </header>
        <main className="flex-1">{children}</main>
      </div>
    );
  }

  const navGroups: NavGroup[] =
    user.role === "admin"
      ? [
          {
            heading: "Governance",
            items: [
              { href: "/admin", label: "Admin Console", icon: LayoutDashboard },
              { href: "/admin/teachers", label: "Faculty Roster", icon: Users },
            ],
          },
          {
            heading: "Analytics",
            items: [
              { href: "/teacher/intelligence", label: "Intelligence Suite", icon: Brain },
              { href: "/performance", label: "Student Risk", icon: TrendingUp },
            ],
          },
          {
            heading: "Academics",
            items: [
              { href: "/attendance", label: "Attendance", icon: ClipboardCheck },
              { href: "/announcements", label: "Notices", icon: Megaphone },
              { href: "/assignments", label: "Assignments", icon: ClipboardList },
              { href: "/quizzes", label: "Quizzes", icon: FileText },
              { href: "/lectures", label: "Lectures", icon: BookOpen },
              { href: "/study-assistant", label: "Study Assistant", icon: BookOpen },
            ],
          },
        ]
      : user.role === "teacher"
      ? [
          {
            heading: "Workspace",
            items: [
              { href: "/teacher", label: "Faculty Dashboard", icon: LayoutDashboard },
              { href: "/teacher/intelligence", label: "Intelligence Suite", icon: Brain },
            ],
          },
          {
            heading: "Teaching",
            items: [
              { href: "/attendance", label: "Attendance", icon: ClipboardCheck },
              { href: "/assignments", label: "Assignments", icon: ClipboardList },
              { href: "/quizzes", label: "Quizzes", icon: FileText },
              { href: "/lectures", label: "Lectures", icon: BookOpen },
            ],
          },
          {
            heading: "Resources",
            items: [
              { href: "/study-assistant", label: "Course Notes", icon: BookOpen },
              { href: "/performance", label: "Cohort Metrics", icon: BarChart3 },
              { href: "/announcements", label: "Notices", icon: Megaphone },
            ],
          },
        ]
      : [
          {
            heading: "Workspace",
            items: [
              { href: "/student", label: "Academic Hub", icon: LayoutDashboard },
              { href: "/student/teachers", label: "Faculty Directory", icon: Users },
              { href: "/student/feedback", label: "My Feedback", icon: MessageSquare },
            ],
          },
          {
            heading: "Academics",
            items: [
              { href: "/attendance", label: "Attendance", icon: ClipboardCheck },
              { href: "/assignments", label: "Assignments", icon: ClipboardList },
              { href: "/quizzes", label: "Quizzes", icon: FileText },
              { href: "/lectures", label: "Lectures", icon: BookOpen },
            ],
          },
          {
            heading: "Insights & Notes",
            items: [
              { href: "/study-assistant", label: "Course Notes", icon: BookOpen },
              { href: "/performance", label: "Performance", icon: BarChart3 },
              { href: "/achievements", label: "Milestones", icon: Trophy },
              { href: "/announcements", label: "Notices", icon: Megaphone },
            ],
          },
        ];

  const roleBadgeClass =
    user.role === "admin"
      ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20"
      : user.role === "teacher"
      ? "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20"
      : "bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20";

  const initials =
    (user.name ?? "U")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "U";

  const dashboardHome =
    user.role === "admin" ? "/admin" : user.role === "teacher" ? "/teacher" : "/student";

  const renderNavGroups = (isMobile = false) => (
    <div className="space-y-5 py-3">
      {navGroups.map((group) => (
        <div key={group.heading} className="space-y-1">
          {(!collapsed || isMobile) && (
            <p className="px-3 text-[10px] font-mono uppercase tracking-wider text-muted-foreground font-semibold">
              {group.heading}
            </p>
          )}
          <div className="space-y-0.5 px-2">
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = location === item.href;
              return (
                <button
                  key={item.href}
                  type="button"
                  title={collapsed && !isMobile ? item.label : undefined}
                  data-testid={`nav-${item.label.toLowerCase().replace(/\s+/g, "-")}`}
                  onClick={() => {
                    setLocation(item.href);
                    if (isMobile) setMobileOpen(false);
                  }}
                  className={cn(
                    "w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors text-left",
                    collapsed && !isMobile && "justify-center px-0",
                    isActive
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop Left Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col shrink-0 border-r border-border bg-sidebar sticky top-0 h-screen transition-[width] duration-200",
          collapsed ? "w-16" : "w-60"
        )}
      >
        <div className="h-14 px-3 border-b border-border flex items-center justify-between gap-2 shrink-0">
          <Link href={dashboardHome} className="flex items-center gap-2.5 min-w-0">
            <div className="h-7 w-7 rounded-md bg-primary text-primary-foreground flex items-center justify-center shrink-0">
              <GraduationCap className="h-4 w-4" />
            </div>
            {!collapsed && (
              <span className="font-semibold text-sm tracking-tight truncate text-foreground">
                ClassIntel
              </span>
            )}
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto">{renderNavGroups(false)}</div>

        <div className="border-t border-border p-3 shrink-0">
          <div className={cn("flex items-center gap-2.5", collapsed && "justify-center")}>
            <Avatar className="h-8 w-8 shrink-0">
              <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                {initials}
              </AvatarFallback>
            </Avatar>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium truncate">{user.name}</p>
                <p className="text-[11px] text-muted-foreground truncate">{user.role.toUpperCase()}</p>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-40 h-14 border-b border-border bg-background/90 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild className="lg:hidden">
                <Button variant="ghost" size="icon" aria-label="Open navigation menu" data-testid="button-mobile-menu">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-64 p-0 bg-sidebar border-r border-border flex flex-col">
                <div className="h-14 px-4 border-b border-border flex items-center gap-2.5">
                  <div className="h-7 w-7 rounded-md bg-primary text-primary-foreground flex items-center justify-center">
                    <GraduationCap className="h-4 w-4" />
                  </div>
                  <span className="font-semibold text-sm">ClassIntel</span>
                </div>
                <div className="flex-1 overflow-y-auto">{renderNavGroups(true)}</div>
              </SheetContent>
            </Sheet>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-muted-foreground font-mono text-xs">ClassIntel</span>
              <span className="hidden sm:inline text-muted-foreground/50">/</span>
              <span className="font-semibold tracking-tight truncate">{getPageTitle(location)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Badge variant="secondary" className={cn("hidden sm:inline-flex text-xs", roleBadgeClass)}>
              {user.role === "teacher" ? "Faculty" : user.role.charAt(0).toUpperCase() + user.role.slice(1)}
            </Badge>
            <NotificationCenter />
            <ThemeToggle />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full" data-testid="button-user-menu">
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="px-2 py-1.5">
                  <p className="font-medium text-sm">{user.name}</p>
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setLocation(dashboardHome)} data-testid="menu-profile">
                  <User className="mr-2 h-4 w-4" />
                  My Workspace
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={logout} className="text-destructive" data-testid="menu-logout">
                  <LogOut className="mr-2 h-4 w-4" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
