import { useState } from "react";
import { Link, useLocation } from "wouter";
import { LogOut, User, Menu, GraduationCap, BookOpen, ClipboardCheck, FileText, BarChart3, Megaphone, ClipboardList, Trophy, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "./ThemeToggle";
import { NotificationCenter } from "./NotificationCenter";
import { useAuth } from "@/contexts/AuthContext";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

export function Navbar() {
  const { user, logout, isAuthenticated } = useAuth();
  const [location, setLocation] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const roleColors = {
    student: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20",
    teacher: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20",
    admin: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20",
  };

  const navLinks = isAuthenticated
    ? user?.role === "admin"
      ? [
          { href: "/admin", label: "Dashboard", icon: BarChart3 },
          { href: "/admin/teachers", label: "Teachers", icon: GraduationCap },
          { href: "/teacher/intelligence", label: "Insights", icon: BarChart3 },
          { href: "/announcements", label: "Announcements", icon: Megaphone },
          { href: "/assignments", label: "Assignments", icon: ClipboardList },
          { href: "/quizzes", label: "Quizzes", icon: FileText },
          { href: "/lectures", label: "Lectures", icon: BookOpen },
        ]
      : user?.role === "teacher"
      ? [
          { href: "/teacher", label: "Dashboard", icon: BarChart3 },
          { href: "/teacher/intelligence", label: "Insights", icon: BarChart3 },
          { href: "/announcements", label: "Announcements", icon: Megaphone },
          { href: "/assignments", label: "Assignments", icon: ClipboardList },
          { href: "/quizzes", label: "Quizzes", icon: FileText },
          { href: "/lectures", label: "Lectures", icon: BookOpen },
          { href: "/attendance", label: "Attendance", icon: ClipboardCheck },
          { href: "/study-assistant", label: "Course Notes", icon: BookOpen },
        ]
      : [
          { href: "/student", label: "My Hub", icon: GraduationCap },
          { href: "/announcements", label: "Announcements", icon: Megaphone },
          { href: "/assignments", label: "Assignments", icon: ClipboardList },
          { href: "/achievements", label: "Achievements", icon: Trophy },
          { href: "/attendance", label: "Attendance", icon: ClipboardCheck },
          { href: "/quizzes", label: "Quizzes", icon: FileText },
          { href: "/lectures", label: "Lectures", icon: BookOpen },
          { href: "/performance", label: "Performance", icon: BarChart3 },
          { href: "/study-assistant", label: "Course Notes", icon: BookOpen },
        ]
    : [];

  return (
    <header className="sticky top-0 z-50 w-full bg-background/90 backdrop-blur-md border-b border-border">
      <div className="container flex h-14 items-center justify-between gap-4 px-4 md:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded-md bg-primary text-primary-foreground flex items-center justify-center shadow-xs">
            <GraduationCap className="h-4 w-4" />
          </div>
          <span className="font-semibold text-base tracking-tight hidden sm:inline-block text-foreground">
            ClassIntel
          </span>
        </Link>

        {isAuthenticated && (
          <nav className="hidden lg:flex items-center gap-1">
            {navLinks.slice(0, 6).map((link) => {
              const Icon = link.icon;
              const isActive = location === link.href;
              return (
                <Link key={link.href} href={link.href}>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={`h-8 px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                    }`}
                    data-testid={`nav-${link.label.toLowerCase().replace(" ", "-")}`}
                  >
                    <Icon className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                    {link.label}
                  </Button>
                </Link>
              );
            })}
            {navLinks.length > 6 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={`h-8 px-2.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                      navLinks.slice(6).some((l) => l.href === location)
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    More
                    <ChevronDown className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-48">
                  {navLinks.slice(6).map((link) => {
                    const Icon = link.icon;
                    return (
                      <DropdownMenuItem
                        key={link.href}
                        onClick={() => setLocation(link.href)}
                        className={location === link.href ? "bg-secondary font-medium" : ""}
                      >
                        <Icon className="h-4 w-4 mr-2" />
                        {link.label}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </nav>
        )}

        <div className="flex items-center gap-2">
          <ThemeToggle />

          {isAuthenticated && user && (
            <NotificationCenter />
          )}

          {isAuthenticated && user ? (
            <>
              <Badge
                variant="secondary"
                className={`hidden sm:flex ${roleColors[user.role]}`}
              >
                {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
              </Badge>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="rounded-full" data-testid="button-user-menu">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-primary/10 text-primary">
                        {(user.name ?? "U")
                          .trim()
                          .split(/\s+/)
                          .filter(Boolean)
                          .map((n) => n[0])
                          .join("")
                          .toUpperCase() || "U"}
                      </AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 glass-card">
                  <div className="px-2 py-1.5">
                    <p className="font-medium">{user.name}</p>
                    <p className="text-xs text-muted-foreground">{user.email}</p>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() =>
                      setLocation(
                        user.role === "admin"
                          ? "/admin"
                          : user.role === "teacher"
                          ? "/teacher"
                          : "/student"
                      )
                    }
                    data-testid="menu-profile"
                  >
                    <User className="mr-2 h-4 w-4" />
                    My Dashboard
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={logout} className="text-destructive" data-testid="menu-logout">
                    <LogOut className="mr-2 h-4 w-4" />
                    Logout
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                <SheetTrigger asChild className="lg:hidden">
                  <Button variant="ghost" size="icon" aria-label="Open navigation menu" data-testid="button-mobile-menu">
                    <Menu className="h-5 w-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-72 glass-card border border-border/60">
                  <nav className="flex flex-col gap-1.5 mt-6">
                    {navLinks.map((link) => {
                      const Icon = link.icon;
                      return (
                        <Link key={link.href} href={link.href} onClick={() => setMobileOpen(false)}>
                          <Button
                            variant={location === link.href ? "secondary" : "ghost"}
                            className="w-full justify-start"
                          >
                            <Icon className="h-4 w-4 mr-2" />
                            {link.label}
                          </Button>
                        </Link>
                      );
                    })}
                  </nav>
                </SheetContent>
              </Sheet>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/login">
                <Button variant="ghost" size="sm" data-testid="button-login">
                  Login
                </Button>
              </Link>
              <Link href="/signup">
                <Button size="sm" data-testid="button-signup">
                  Sign Up
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
