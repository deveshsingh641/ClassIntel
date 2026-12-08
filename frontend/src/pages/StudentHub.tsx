import { useState, useEffect, useMemo } from "react";
import { Link } from "wouter";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, getApiBaseUrl } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { FeedbackThread } from "@/components/FeedbackThread";
import {
  GraduationCap, BookOpen, Brain, ClipboardCheck,
  TrendingUp, MessageSquare, Star, Clock,
  CheckCircle2, XCircle, AlertTriangle, Send,
  BarChart3, Target, Award, Zap, FileText,
  ChevronRight, ChevronDown, ChevronUp, Sparkles, CalendarDays, Users,
  ThumbsUp, ThumbsDown, HelpCircle, Search,
  ArrowUpRight, Flame, Trophy, Activity, Lightbulb, Rocket, Bell, Megaphone, ClipboardList,
} from "lucide-react";

const API = getApiBaseUrl();

function getHeaders() {
  const token = localStorage.getItem("token");
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

function AnnouncementBanner() {
  const { data: announcements = [] } = useQuery<any[]>({
    queryKey: ["/api/announcements"],
    queryFn: async () => {
      const res = await fetch(`${API}/api/announcements`, { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } });
      if (!res.ok) return [];
      return res.json();
    },
    refetchInterval: 60000,
  });

  if (!announcements || announcements.length === 0) return null;

  const urgent = announcements.filter((a: any) => a.priority === "urgent");
  const recent = announcements[0];
  const display = urgent.length > 0 ? urgent[0] : recent;
  if (!display) return null;

  const isUrgent = display.priority === "urgent";
  const isImportant = display.priority === "important";

  return (
    <Link href="/announcements">
      <Card className={`cursor-pointer hover-lift transition-all overflow-hidden glass-card border ${
        isUrgent ? "border-red-500/30 bg-red-500/5" : isImportant ? "border-amber-500/30 bg-amber-500/5" : "border-blue-500/30 bg-blue-500/5"
      }`}>
        <div className={`h-1 bg-gradient-to-r ${
          isUrgent ? "from-red-500 to-rose-400" : isImportant ? "from-amber-500 to-yellow-400" : "from-blue-500 to-cyan-400"
        }`} />
        <CardContent className="p-3">
          <div className="flex items-center gap-3">
            <div className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
              isUrgent ? "bg-red-500/15" : isImportant ? "bg-amber-500/15" : "bg-blue-500/15"
            }`}>
              {isUrgent ? <Megaphone className="h-4 w-4 text-red-500" /> : <Bell className={`h-4 w-4 ${isImportant ? "text-amber-500" : "text-blue-500"}`} />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-medium text-sm truncate">{display.title}</span>
                <Badge variant="outline" className="text-[10px] shrink-0">{display.subject}</Badge>
              </div>
              <p className="text-xs text-muted-foreground truncate">{display.body}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {announcements.length > 1 && (
                <Badge variant="secondary" className="text-[10px]">{announcements.length} total</Badge>
              )}
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good Morning";
  if (h < 17) return "Good Afternoon";
  return "Good Evening";
}

// Animated Counter
function AnimatedNumber({ value, suffix = "" }: { value: number; suffix?: string }) {
  const safeVal = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (safeVal <= 0) { setDisplay(safeVal); return; }
    const duration = 800;
    const steps = 30;
    const increment = safeVal / steps;
    let current = 0;
    const timer = setInterval(() => {
      current += increment;
      if (current >= safeVal) { setDisplay(safeVal); clearInterval(timer); }
      else setDisplay(Math.round(current));
    }, duration / steps);
    return () => clearInterval(timer);
  }, [safeVal]);
  return <>{display}{suffix}</>;
}

// Circular Progress
function CircularProgress({ value, size = 80, strokeWidth = 8, color = "text-primary" }: {
  value: number; size?: number; strokeWidth?: number; color?: string;
}) {
  const clamped = Math.max(0, Math.min(Number(value) || 0, 100));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none"
          stroke="currentColor" strokeWidth={strokeWidth}
          className="text-muted/40" />
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none"
          strokeWidth={strokeWidth} strokeLinecap="round"
          className={color} stroke="currentColor"
          strokeDasharray={circumference} strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 1s ease-out" }} />
      </svg>
      <span className="absolute text-lg font-bold">{Math.round(clamped)}%</span>
    </div>
  );
}

// Overview Tab
function OverviewTab({ stats }: { stats: any }) {
  const { user } = useAuth();

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Overview Workspace Header Card */}
      <Card className="bg-card border-border shadow-sm">
        <CardContent className="p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
              {getGreeting()} &bull; Student Workspace
            </p>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-foreground">
              {user?.name || "Student"}
            </h1>
            <p className="text-sm text-muted-foreground max-w-lg">
              {stats.attendancePercent >= 75
                ? "Attendance is in good standing above the 75% requirement."
                : stats.attendancePercent > 0
                  ? "Attendance is below 75% — attend upcoming sessions to improve standing."
                  : "Track your attendance, quizzes, assignments, and faculty feedback here."}
            </p>
          </div>
          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="flex-1 md:flex-initial rounded-lg border border-border bg-muted/40 px-4 py-2.5 text-center min-w-[100px]">
              <p className="text-2xl font-bold font-mono tabular-nums text-foreground">
                <AnimatedNumber value={stats.attendancePercent} suffix="%" />
              </p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider mt-0.5">Attendance</p>
            </div>
            <div className="flex-1 md:flex-initial rounded-lg border border-border bg-muted/40 px-4 py-2.5 text-center min-w-[100px]">
              <p className="text-2xl font-bold font-mono tabular-nums text-foreground">
                <AnimatedNumber value={stats.quizzesTaken} />
              </p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider mt-0.5">Quizzes</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Attendance", value: `${stats.attendancePercent}%`, icon: ClipboardCheck },
          { label: "Quizzes Taken", value: stats.quizzesTaken, icon: FileText },
          { label: "Feedback Given", value: stats.feedbackGiven, icon: MessageSquare },
          { label: "Doubts Asked", value: stats.doubtsAsked, icon: HelpCircle },
        ].map((s, i) => (
          <Card key={i} className="bg-card border-border hover-lift">
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground font-medium">{s.label}</p>
                <p className="text-2xl font-bold font-mono tabular-nums tracking-tight mt-1">{s.value}</p>
              </div>
              <div className="h-9 w-9 rounded-md border border-border bg-muted/50 flex items-center justify-center shrink-0">
                <s.icon className="h-4 w-4 text-primary" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Announcements Banner */}
      <AnnouncementBanner />

      {/* Quick Actions */}
      <Card className="bg-card border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Zap className="h-4 w-4 text-primary" />
            Quick Navigation
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {[
              { href: "/attendance", icon: ClipboardCheck, label: "Attendance" },
              { href: "/quizzes", icon: FileText, label: "Quizzes" },
              { href: "/assignments", icon: ClipboardList, label: "Assignments" },
              { href: "/announcements", icon: Bell, label: "Notices" },
              { href: "/achievements", icon: Trophy, label: "Badges" },
              { href: "/study-assistant", icon: BookOpen, label: "Course Notes" },
            ].map((action) => (
              <Link key={action.href} href={action.href}>
                <Button variant="outline" className="w-full h-auto py-4 flex flex-col items-center gap-2 hover:border-primary/40 hover:bg-muted/40 transition-colors group">
                  <action.icon className="h-4 w-4 text-primary" />
                  <span className="text-xs font-medium text-foreground">{action.label}</span>
                </Button>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Two-column: Recent Activity + Performance */}
      <div className="grid md:grid-cols-2 gap-4">
        {/* Recent Doubts */}
        <Card className="bg-card border-border">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-primary" />
                Recent Doubts
              </CardTitle>
              <Badge variant="outline" className="text-[10px] font-mono">{stats.recentDoubts.length} total</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {stats.recentDoubts.length === 0 ? (
              <div className="text-center py-6">
                <HelpCircle className="h-10 w-10 mx-auto mb-3 text-muted-foreground/20" />
                <p className="text-sm text-muted-foreground">No doubts asked yet</p>
                <p className="text-xs text-muted-foreground/60 mt-1">Ask your first doubt in the Doubts tab</p>
              </div>
            ) : (
              stats.recentDoubts.slice(0, 4).map((d: any, i: number) => (
                <div key={d._id || d.id || i}
                  className="flex items-start gap-3 p-3 rounded-xl bg-muted/30 hover:bg-muted/50 transition-colors border border-transparent hover:border-border/50"
                >
                  <div className={`h-2.5 w-2.5 mt-1.5 rounded-full shrink-0 ${d.status === "answered" ? "bg-green-500 shadow-sm shadow-green-500/50" : "bg-amber-500 animate-pulse shadow-sm shadow-amber-500/50"}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{d.question}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {d.teacherName ? `${d.teacherName} · ` : ""}{d.status === "answered" ? "Answered" : "Awaiting faculty reply"}
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* AI Performance Prediction */}
        <Card className="bg-card border-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              Performance Insight
            </CardTitle>
          </CardHeader>
          <CardContent>
            {stats.performance ? (
              <div className="space-y-4">
                <div className="flex items-center gap-6">
                  <CircularProgress
                    value={stats.performance.engagementScore ?? stats.performance.score ?? stats.attendancePercent ?? 0}
                    color={stats.performance.riskLevel === "low" ? "text-primary" : stats.performance.riskLevel === "medium" ? "text-amber-500" : "text-rose-500"}
                  />
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Evaluated Grade</span>
                      <Badge className="font-mono text-sm px-2.5 py-0.5">
                        {stats.performance.predictedGrade || "—"}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Risk Level</span>
                      <Badge variant={stats.performance.riskLevel === "low" ? "secondary" : "destructive"} className="gap-1">
                        {stats.performance.riskLevel === "low" ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                        {stats.performance.riskLevel || "Unknown"}
                      </Badge>
                    </div>
                  </div>
                </div>
                {stats.performance.recommendations && (
                  <div className="p-3 bg-muted/40 rounded-lg border border-border">
                    <div className="flex items-start gap-2">
                      <Lightbulb className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {typeof stats.performance.recommendations === "string"
                          ? stats.performance.recommendations
                          : stats.performance.recommendations[0] || "Keep up the consistent engagement."}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-6">
                <div className="mx-auto w-14 h-14 rounded-xl bg-muted flex items-center justify-center mb-3">
                  <BarChart3 className="h-7 w-7 text-muted-foreground/40" />
                </div>
                <p className="text-sm text-muted-foreground">Take quizzes &amp; attend classes to unlock evaluations</p>
                <Link href="/performance">
                  <Button variant="ghost" size="sm" className="mt-3 text-primary gap-1">
                    View Performance <ChevronRight className="h-3 w-3" />
                  </Button>
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Standing Bar */}
      <Card className="bg-card border-border">
        <CardContent className="p-4 flex items-center gap-4">
          <div className="h-10 w-10 rounded-lg border border-border bg-muted/50 flex items-center justify-center shrink-0">
            <Flame className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1">
            <p className="font-semibold text-sm">Attendance Standing</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {stats.attendancePercent >= 75
                ? `Maintaining ${stats.attendancePercent}% attendance — meets institutional threshold.`
                : stats.attendancePercent > 0
                  ? `${75 - stats.attendancePercent}% below the 75% requirement.`
                  : "Check in during active sessions to build your record."}
            </p>
          </div>
          <div className="hidden sm:flex items-center gap-1">
            {[1,2,3,4,5].map(i => (
              <div key={i} className={`h-7 w-2 rounded-full transition-all ${i * 20 <= stats.attendancePercent ? "bg-primary" : "bg-muted"}`} />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Attendance Tab
function AttendanceTab() {
  const { data: summaryData, isLoading } = useQuery<any>({
    queryKey: ["/api/attendance/my-summary"],
  });
  const summary: any[] = summaryData?.subjects || [];

  const attendanceData = summary;

  if (isLoading) return <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{[1,2,3,4].map(i => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>;

  const overallPercent = Math.round(summaryData?.percentage ?? 0);

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Overall Attendance Hero */}
      <div className={`relative overflow-hidden rounded-2xl p-6 ${overallPercent >= 75
        ? "bg-gradient-to-br from-green-500/10 via-emerald-500/5 to-teal-500/10 border border-green-500/20"
        : "bg-gradient-to-br from-red-500/10 via-orange-500/5 to-amber-500/10 border border-red-500/20"
      }`}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground font-medium">Overall Attendance</p>
            <p className="text-4xl font-bold mt-1"><AnimatedNumber value={overallPercent} suffix="%" /></p>
            <p className="text-xs text-muted-foreground mt-2">
              {overallPercent >= 75 ? "Meets 75% attendance threshold" : "Below 75% minimum requirement"}
            </p>
          </div>
          <CircularProgress value={overallPercent} size={90} strokeWidth={10}
            color={overallPercent >= 75 ? "text-green-500" : "text-red-500"} />
        </div>
      </div>

      {attendanceData.length === 0 ? (
        <Card className="glass-card">
          <CardContent className="p-10 text-center">
            <div className="mx-auto w-20 h-20 rounded-2xl bg-muted/30 flex items-center justify-center mb-4">
              <ClipboardCheck className="h-10 w-10 text-muted-foreground/25" />
            </div>
            <p className="font-medium text-muted-foreground">No attendance records yet</p>
            <p className="text-xs text-muted-foreground/60 mt-1">Mark attendance to get started</p>
            <div className="flex gap-3 justify-center mt-5">
              <Link href="/attendance">
                <Button size="sm">
                  <ClipboardCheck className="h-4 w-4 mr-1.5" /> Mark Attendance
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-stagger">
          {attendanceData.map((subj: any, i: number) => {
            const pct = subj.percentage || subj.attendancePercent || 0;
            const total = subj.totalClasses || subj.totalSessions || 0;
            const attended = subj.attended || subj.present || 0;
            return (
              <Card key={i} className="glass-card hover-lift overflow-hidden">
                <div className={`h-1 bg-gradient-to-r ${pct >= 75 ? "from-green-500 to-emerald-400" : pct >= 50 ? "from-amber-500 to-orange-400" : "from-red-500 to-rose-400"}`} />
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm truncate">{subj.subject || subj.sessionName || "Unknown"}</p>
                      {subj.teacherName && <p className="text-xs text-muted-foreground mt-0.5">{subj.teacherName}</p>}
                    </div>
                    <Badge variant={pct >= 75 ? "secondary" : "destructive"} className="ml-2 shrink-0 font-bold">
                      {Math.round(pct)}%
                    </Badge>
                  </div>
                  <div className="w-full bg-muted/50 rounded-full h-2.5">
                    <div
                      className={`h-2.5 rounded-full transition-all duration-1000 ${pct >= 75 ? "bg-gradient-to-r from-green-500 to-emerald-400" : pct >= 50 ? "bg-gradient-to-r from-amber-500 to-orange-400" : "bg-gradient-to-r from-red-500 to-rose-400"}`}
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <p className="text-xs text-muted-foreground">{attended}/{total} classes</p>
                    {pct < 75 && total > 0 && (
                      <p className="text-[10px] text-red-500 font-medium">
                        Need {Math.max(0, Math.ceil((0.75 * total - attended) / 0.25))} more
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Doubts Tab
function DoubtsTab() {
  const { toast } = useToast();
  const [question, setQuestion] = useState("");
  const [selectedTeacher, setSelectedTeacher] = useState("");

  const { data: myDoubts = [], isLoading } = useQuery<any[]>({
    queryKey: ["/api/doubts/my"],
    refetchInterval: 15000,
  });

  const { data: teachers = [] } = useQuery<any[]>({
    queryKey: ["/api/teachers"],
  });

  const teacherKey = (t: any) => (t?.id ?? t?._id) as string | undefined;

  const askDoubt = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${API}/api/doubts`, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({ teacherId: selectedTeacher, question }),
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || errData.message || "Failed");
      }
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Doubt submitted!", description: "Your teacher will answer soon." });
      setQuestion("");
      queryClient.invalidateQueries({ queryKey: ["/api/doubts/my"] });
    },
    onError: (e: any) => {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    },
  });

  const pending = myDoubts.filter((d: any) => d.status !== "answered");
  const answered = myDoubts.filter((d: any) => d.status === "answered");

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Ask a Doubt */}
      <Card className="bg-card border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-primary" />
            Ask a Doubt
          </CardTitle>
          <CardDescription>Select a faculty member and submit your question</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <select
            aria-label="Select teacher"
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            value={selectedTeacher}
            onChange={(e) => setSelectedTeacher(e.target.value)}
          >
            <option value="">Select a teacher...</option>
            {teachers.map((t: any) => (
              <option key={teacherKey(t) || t.name} value={teacherKey(t) || ""}>
                {t.name} — {t.subject || t.department}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <Input
              placeholder="Type your doubt or question..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && question.trim() && selectedTeacher && !askDoubt.isPending) {
                  askDoubt.mutate();
                }
              }}
            />
            <Button
              onClick={() => askDoubt.mutate()}
              disabled={!question.trim() || !selectedTeacher || askDoubt.isPending}
              className="px-4"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Stats Row */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-muted/30 p-3 text-center">
          <p className="text-xl font-bold">{myDoubts.length}</p>
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Total</p>
        </div>
        <div className="rounded-xl bg-amber-500/5 border border-amber-500/10 p-3 text-center">
          <p className="text-xl font-bold text-amber-600">{pending.length}</p>
          <p className="text-[10px] text-amber-600/70 uppercase tracking-wider">Pending</p>
        </div>
        <div className="rounded-xl bg-green-500/5 border border-green-500/10 p-3 text-center">
          <p className="text-xl font-bold text-green-600">{answered.length}</p>
          <p className="text-[10px] text-green-600/70 uppercase tracking-wider">Answered</p>
        </div>
      </div>

      {/* Pending Doubts */}
      {pending.length > 0 && (
        <Card className="glass-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-500" />
              Pending <Badge variant="outline" className="ml-auto text-[10px]">{pending.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {pending.map((d: any) => (
              <div key={d._id || d.id} className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/10 hover:border-amber-500/30 transition-colors">
                <p className="text-sm font-medium">{d.question}</p>
                <div className="flex items-center gap-2 mt-2">
                  <Badge variant="outline" className="text-[10px] gap-1">
                    <Users className="h-2.5 w-2.5" />
                    {d.teacherName || teachers.find((t: any) => teacherKey(t) === d.teacherId)?.name || "Faculty"}
                  </Badge>
                  <span className="text-[10px] text-muted-foreground">
                    {d.createdAt ? new Date(d.createdAt).toLocaleDateString() : ""}
                  </span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Answered Doubts */}
      {answered.length > 0 && (
        <Card className="glass-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-green-500" />
              Answered <Badge variant="outline" className="ml-auto text-[10px]">{answered.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {answered.map((d: any) => (
              <div key={d._id || d.id} className="p-4 rounded-xl bg-green-500/5 border border-green-500/10">
                <p className="text-sm font-semibold">{d.question}</p>
                {d.answer && (
                  <div className="mt-2 pl-3 border-l-2 border-green-500/40 ml-1">
                    <p className="text-sm text-green-700 dark:text-green-300 leading-relaxed">{d.answer}</p>
                  </div>
                )}
                <p className="text-[10px] text-muted-foreground mt-2">
                  By: {d.teacherName || teachers.find((t: any) => teacherKey(t) === d.teacherId)?.name || "Faculty"}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {myDoubts.length === 0 && !isLoading && (
        <Card className="glass-card">
          <CardContent className="p-10 text-center">
            <div className="mx-auto w-20 h-20 rounded-2xl bg-emerald-500/5 flex items-center justify-center mb-4">
              <HelpCircle className="h-10 w-10 text-muted-foreground/25" />
            </div>
            <p className="font-medium text-muted-foreground">No doubts yet</p>
            <p className="text-xs text-muted-foreground/60 mt-1">Ask your teachers anything — they're here to help!</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// My Feedback Tab
function FeedbackTab() {
  const { toast } = useToast();
  const [expandedFeedbackId, setExpandedFeedbackId] = useState<string | null>(null);

  const { data: submissions = [], isLoading } = useQuery<any[]>({
    queryKey: ["/api/feedback/my"],
    refetchInterval: 15000,
  });

  const { data: teachers = [] } = useQuery<any[]>({
    queryKey: ["/api/teachers"],
  });

  const resolveMutation = useMutation({
    mutationFn: async (feedbackId: string) => {
      const res = await fetch(`${API}/api/feedback/${feedbackId}/resolve`, {
        method: "POST",
        headers: getHeaders(),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Failed to mark resolved" }));
        throw new Error(err.error || "Failed to mark resolved");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/feedback/my"] });
      queryClient.invalidateQueries({ queryKey: ["/api/feedback/received"] });
      queryClient.invalidateQueries({
        predicate: (q) => typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("/api/feedback/teacher/"),
      });
      queryClient.invalidateQueries({ queryKey: ["/api/stats/public"] });
      toast({ title: "Marked as resolved" });
    },
    onError: (e: Error) => {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    },
  });

  if (isLoading) return <div className="space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>;

  return (
    <div className="space-y-5 animate-fadeIn">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg border border-border bg-muted/50 flex items-center justify-center">
            <MessageSquare className="h-5 w-5 text-primary" />
          </div>
          <div>
            <p className="font-semibold text-sm">{submissions.length} Feedback Submitted</p>
            <p className="text-xs text-muted-foreground">Your reviews help teachers improve</p>
          </div>
        </div>
        <Link href="/student/teachers">
          <Button size="sm" className="gap-1.5">
            <Star className="h-3.5 w-3.5" /> Give Feedback
          </Button>
        </Link>
      </div>

      {submissions.length === 0 ? (
        <Card className="bg-card border-border">
          <CardContent className="p-10 text-center">
            <div className="mx-auto w-16 h-16 rounded-xl bg-muted flex items-center justify-center mb-4">
              <MessageSquare className="h-8 w-8 text-muted-foreground/40" />
            </div>
            <p className="font-medium text-muted-foreground">No feedback given yet</p>
            <p className="text-xs text-muted-foreground/70 mt-1">Share constructive feedback to help your teachers</p>
            <Link href="/student/teachers">
              <Button className="mt-5" size="sm">
                Browse Teachers
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {submissions.map((fb: any) => {
            const fbId = fb.id || fb._id;
            const teacher = teachers.find((t: any) => (t._id || t.id) === fb.teacherId);
            const displayTeacherName = fb.teacherName || teacher?.name || "Faculty";
            const displayTeacherMeta = fb.subject || fb.department || teacher?.subject || teacher?.department || "";
            const isExpanded = expandedFeedbackId === fbId;
            const statusLabel = fb.resolvedAt ? "Resolved" : fb.readAt ? "Read" : "Sent";
            const statusVariant = fb.resolvedAt ? "secondary" : fb.readAt ? "outline" : "default";
            return (
              <Card key={fbId} className="bg-card border-border hover-lift">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-bold text-sm shrink-0">
                        {displayTeacherName.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase() || "??"}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm">{displayTeacherName}</p>
                        <p className="text-xs text-muted-foreground">{displayTeacherMeta}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={statusVariant as any} className="text-[10px]">
                        {statusLabel}
                      </Badge>
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star key={i} className={`h-3.5 w-3.5 ${i < fb.rating ? "fill-amber-500 text-amber-500" : "text-muted-foreground/20"}`} />
                        ))}
                      </div>
                    </div>
                  </div>
                  {fb.comment && <p className="text-sm mt-3 text-muted-foreground leading-relaxed">{fb.comment}</p>}
                  <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        <CalendarDays className="h-2.5 w-2.5 mr-1" />
                        {fb.createdAt ? new Date(fb.createdAt).toLocaleDateString() : ""}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      {!fb.resolvedAt && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          onClick={() => resolveMutation.mutate(fbId)}
                          disabled={resolveMutation.isPending && resolveMutation.variables === fbId}
                        >
                          {resolveMutation.isPending && resolveMutation.variables === fbId ? "Saving..." : "Mark Resolved"}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs gap-1"
                        onClick={() => setExpandedFeedbackId(isExpanded ? null : fbId)}
                      >
                        <MessageSquare className="h-3 w-3" />
                        Discussion
                        {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                      </Button>
                    </div>
                  </div>
                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-border">
                      <FeedbackThread feedbackId={fbId} feedbackComment={fb.comment} />
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Teachers Tab
function TeachersTab() {
  const [search, setSearch] = useState("");

  const { data: teachers = [], isLoading } = useQuery<any[]>({
    queryKey: ["/api/teachers"],
  });

  const { data: favoriteIds = [] } = useQuery<string[]>({
    queryKey: ["/api/favorites/my"],
    staleTime: 0,  // always refetch from DB — prevents UI showing stale favourites
  });

  const filtered = useMemo(() => {
    if (!search.trim()) return teachers;
    const q = search.toLowerCase();
    return teachers.filter((t: any) =>
      t.name?.toLowerCase().includes(q) || t.department?.toLowerCase().includes(q) || t.subject?.toLowerCase().includes(q)
    );
  }, [teachers, search]);

  const toggleFav = useMutation({
    mutationFn: async (teacherId: string) => {
      const isFav = favoriteIds.includes(teacherId);
      const res = await fetch(`${API}/api/favorites/${teacherId}`, {
        method: isFav ? "DELETE" : "POST",
        headers: getHeaders(),
      });
      if (!res.ok) {
        let msg = `Request failed (${res.status})`;
        try {
          const data = await res.json();
          msg = data.error || data.message || msg;
        } catch {}
        throw new Error(msg);
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/favorites/my"] }),
    onError: () => queryClient.invalidateQueries({ queryKey: ["/api/favorites/my"] }),
  });

  if (isLoading) return <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{[1,2,3,4].map(i => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>;

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search by name, subject, or department..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-10 rounded-xl"
        />
      </div>

      {/* Favorite Teachers */}
      {favoriteIds.length > 0 && !search && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Favorites</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {teachers.filter((t: any) => favoriteIds.includes(t.id || t._id)).map((t: any) => {
              const tid = t.id || t._id;
              return <TeacherMiniCard key={tid} teacher={t} isFav onToggleFav={() => toggleFav.mutate(tid)} />;
            })}
          </div>
        </div>
      )}

      {/* All Teachers */}
      <div>
        {favoriteIds.length > 0 && !search && (
          <div className="flex items-center gap-2 mb-3">
            <Users className="h-4 w-4 text-muted-foreground" />
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">All Teachers</p>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 animate-stagger">
          {filtered.map((t: any) => {
            const tid = t.id || t._id;
            return (
              <TeacherMiniCard
                key={tid}
                teacher={t}
                isFav={favoriteIds.includes(tid)}
                onToggleFav={() => toggleFav.mutate(tid)}
              />
            );
          })}
        </div>
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-10">
          <Users className="h-10 w-10 mx-auto mb-3 text-muted-foreground/20" />
          <p className="font-medium text-muted-foreground">No teachers found</p>
          <p className="text-xs text-muted-foreground/60 mt-1">Try a different search term</p>
        </div>
      )}
    </div>
  );
}

function TeacherMiniCard({ teacher, isFav, onToggleFav }: { teacher: any; isFav: boolean; onToggleFav: () => void }) {
  return (
    <Card className="bg-card border-border hover-lift transition-all">
      <CardContent className="p-4 flex items-center gap-3.5">
        <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center font-semibold text-xs shrink-0">
          {teacher.name?.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <Link href={`/teacher/${teacher.id || teacher._id}`}>
            <p className="font-semibold text-sm hover:text-primary transition-colors cursor-pointer truncate">{teacher.name}</p>
          </Link>
          <p className="text-xs text-muted-foreground">{teacher.subject || teacher.department}</p>
          {teacher.averageRating > 0 && (
            <div className="flex items-center gap-1 mt-1">
              <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
              <span className="text-xs font-medium">{teacher.averageRating?.toFixed(1)}</span>
              <span className="text-[10px] text-muted-foreground">({teacher.totalFeedback || 0})</span>
            </div>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleFav}
          aria-label={isFav ? "Remove favorite teacher" : "Favorite teacher"}
          className="shrink-0 h-9 w-9 rounded-xl hover:bg-amber-500/10"
        >
          <Star className={`h-4 w-4 transition-colors ${isFav ? "fill-amber-500 text-amber-500" : "text-muted-foreground"}`} />
        </Button>
      </CardContent>
    </Card>
  );
}

// Main StudentHub Component
export default function StudentHub() {
  const [activeTab, setActiveTab] = useState("overview");

  // Fetch all data needed
  const { data: submittedIds = [] } = useQuery<string[]>({
    queryKey: ["/api/feedback/my-submissions"],
    refetchInterval: 15000,
  });
  const { data: myDoubts = [] } = useQuery<any[]>({
    queryKey: ["/api/doubts/my"],
    refetchInterval: 15000,
  });
  const { data: attendanceSummary } = useQuery<any>({
    queryKey: ["/api/attendance/my-summary"],
    refetchInterval: 15000,
  });
  const { data: quizzesList = [] } = useQuery<any[]>({
    queryKey: ["/api/quizzes"],
    refetchInterval: 15000,
  });
  const { data: performanceData } = useQuery<any>({
    queryKey: ["/api/performance/my"],
    retry: false,
  });

  const stats = useMemo(() => {
    const attPct = attendanceSummary?.percentage ?? 0;
    const safeQuizzes = Array.isArray(quizzesList) ? quizzesList : [];
    const safeDoubts = Array.isArray(myDoubts) ? myDoubts : [];
    const safeSubmitted = Array.isArray(submittedIds) ? submittedIds : [];

    return {
      attendancePercent: attPct,
      quizzesTaken: safeQuizzes.filter((q: any) => Boolean(q.attempted)).length,
      feedbackGiven: safeSubmitted.length,
      doubtsAsked: safeDoubts.length,
      recentDoubts: safeDoubts.slice(0, 5),
      performance: performanceData || null,
    };
  }, [attendanceSummary, quizzesList, submittedIds, myDoubts, performanceData]);

  return (
    <div className="container mx-auto px-4 py-6 space-y-6 max-w-5xl">
      {/* Main Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-5 h-auto rounded-2xl bg-muted/50 p-1">
          {[
            { value: "overview", icon: BarChart3, label: "Overview" },
            { value: "attendance", icon: ClipboardCheck, label: "Attendance" },
            { value: "doubts", icon: HelpCircle, label: "Doubts" },
            { value: "feedback", icon: MessageSquare, label: "Feedback" },
            { value: "teachers", icon: Users, label: "Teachers" },
          ].map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              aria-label={tab.label}
              className="flex flex-col items-center gap-1 py-2.5 text-xs rounded-xl data-[state=active]:bg-background data-[state=active]:shadow-sm transition-all relative"
            >
              <tab.icon className="h-4 w-4" />
              <span className="hidden sm:inline font-medium">{tab.label}</span>
              {tab.value === "doubts" && myDoubts.filter((d: any) => d.status !== "answered").length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-[9px] text-white flex items-center justify-center font-bold shadow-sm">
                  {myDoubts.filter((d: any) => d.status !== "answered").length}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="mt-5">
          <OverviewTab stats={stats} />
        </TabsContent>

        <TabsContent value="attendance" className="mt-5">
          <AttendanceTab />
        </TabsContent>

        <TabsContent value="doubts" className="mt-5">
          <DoubtsTab />
        </TabsContent>

        <TabsContent value="feedback" className="mt-5">
          <FeedbackTab />
        </TabsContent>

        <TabsContent value="teachers" className="mt-5">
          <TeachersTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
