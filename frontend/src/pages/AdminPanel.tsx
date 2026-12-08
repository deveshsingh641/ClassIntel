import { useState, useMemo, useEffect } from "react";
import { Link } from "wouter";
import { StatCard } from "@/components/StatCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Users, MessageSquare, Star, Plus, GraduationCap, AlertTriangle, ShieldAlert, Check, Trash2, Settings, BarChart3, Brain, Zap, Activity, Lightbulb, Shield } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Teacher } from "@shared/schema";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { BulkTeacherImport } from "@/components/BulkTeacherImport";
import { UserManagement } from "@/components/UserManagement";
import { EnhancedAnalytics } from "@/components/EnhancedAnalytics";
import { ActivityFeed } from "@/components/ActivityFeed";
import { SentimentPieChart } from "@/components/SentimentPieChart";
import { TopicFrequencyChart } from "@/components/TopicFrequencyChart";
import { AISuggestionsPanel } from "@/components/AISuggestionsPanel";
import { StudentRiskTable } from "@/components/StudentRiskTable";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BulkStudentImport } from "@/components/BulkStudentImport";
import { DepartmentManagement } from "@/components/DepartmentManagement";
import { AuditLogViewer } from "@/components/AuditLogViewer";

export default function AdminPanel() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("overview");
  const [slaDays, setSlaDays] = useState(5);
  const [overdueDeptFilter, setOverdueDeptFilter] = useState<string>("all");
  const [selectedIntelTeacherId, setSelectedIntelTeacherId] = useState<string | "">("");
  const [overdueTeacherFilter, setOverdueTeacherFilter] = useState<string>("all");

  const teachersQuery = useQuery<Teacher[]>({
    queryKey: ["/api/teachers"],
  });
  const teachers: Teacher[] = Array.isArray(teachersQuery.data) ? teachersQuery.data : [];
  const isLoading = teachersQuery.isLoading;
  const error = teachersQuery.error;

  // Intelligence tab queries
  const { data: aiHealth } = useQuery<{ status: string }>({
    queryKey: ["/api/intelligence/health"],
    refetchInterval: 60000,
  });
  const intelTeacherId = selectedIntelTeacherId || ((teachers[0] as any)?.id ?? (teachers[0] as any)?._id ?? "");
  const { data: intelSentiment, isLoading: intelSentimentLoading } = useQuery<any>({
    queryKey: [`/api/intelligence/sentiment/${intelTeacherId}`],
    enabled: !!intelTeacherId,
  });
  const { data: intelTopics, isLoading: intelTopicsLoading } = useQuery<any>({
    queryKey: [`/api/intelligence/topics/${intelTeacherId}`],
    enabled: !!intelTeacherId,
  });
  const { data: intelSuggestions, isLoading: intelSuggestionsLoading } = useQuery<any>({
    queryKey: [`/api/intelligence/suggestions/${intelTeacherId}`],
    enabled: !!intelTeacherId,
  });
  const aiOnline = aiHealth?.status === "healthy";

  const overdueDoubtsQuery = useQuery<{
    id: string;
    teacherId: string;
    studentName: string;
    question: string;
    status: string;
    createdAt: string | null;
    answeredAt: string | null;
    teacherName: string | null;
    department: string | null;
  }[]>({
    queryKey: [`/api/admin/doubts/overdue?days=${slaDays}`],
    refetchInterval: 30000,
  });
  const overdueDoubts = Array.isArray(overdueDoubtsQuery.data) ? overdueDoubtsQuery.data : [];

  type FlaggedFeedback = {
    id: string;
    feedbackId: string;
    userId: string;
    reason: string | null;
    status: string;
    createdAt: string | null;
    feedback?: {
      id: string;
      teacherId: string;
      studentId: string;
      studentName: string;
      rating: number;
      comment?: string | null;
      subject?: string | null;
      createdAt?: string | null;
    };
  };

  const flaggedFeedbackQuery = useQuery<FlaggedFeedback[]>({
    queryKey: ["/api/admin/feedback/flagged"],
    refetchInterval: 30000,
  });
  const flaggedFeedback = (Array.isArray(flaggedFeedbackQuery.data) ? flaggedFeedbackQuery.data : []).filter(
    (f) => f.status !== "dismissed" && f.status !== "resolved"
  );

  const dismissFlagMutation = useMutation({
    mutationFn: async (flagId: string) => {
      const res = await apiRequest("POST", `/api/feedback/flags/${flagId}/status`, { status: "dismissed" });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/feedback/flagged"] });
      toast({ title: "Flag dismissed", description: "Feedback kept active." });
    },
    onError: (err: Error) => {
      toast({ title: "Failed to dismiss flag", description: err.message, variant: "destructive" });
    },
  });

  const deleteFlaggedFeedbackMutation = useMutation({
    mutationFn: async ({ feedbackId, flagId }: { feedbackId: string; flagId: string }) => {
      await apiRequest("DELETE", `/api/admin/feedback/${feedbackId}`);
      await apiRequest("POST", `/api/feedback/flags/${flagId}/status`, { status: "resolved" }).catch(() => {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/feedback/flagged"] });
      queryClient.invalidateQueries({ queryKey: ["/api/teachers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/feedback/received"] });
      queryClient.invalidateQueries({ queryKey: ["/api/feedback/my"] });
      queryClient.invalidateQueries({
        predicate: (q) => typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("/api/feedback/teacher/"),
      });
      queryClient.invalidateQueries({ queryKey: ["/api/stats/public"] });
      queryClient.invalidateQueries({
        predicate: (q) => typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("/api/activity/recent"),
      });
      toast({ title: "Feedback deleted", description: "Removed flagged feedback from system." });
    },
    onError: (err: Error) => {
      toast({ title: "Failed to delete feedback", description: err.message, variant: "destructive" });
    },
  });

  const overdueDepartments = useMemo(
    () =>
      Array.from(
        new Set(
          overdueDoubts
            .map((d) => d.department)
            .filter((dept): dept is string => Boolean(dept)),
        ),
      ),
    [overdueDoubts],
  );

  const overdueTeachers = useMemo(
    () =>
      Array.from(
        new Set(
          overdueDoubts
            .map((d) => d.teacherName)
            .filter((name): name is string => Boolean(name)),
        ),
      ),
    [overdueDoubts],
  );

  const filteredOverdueDoubts = useMemo(() =>
    overdueDoubts.filter((doubt) => {
      const matchesDept = overdueDeptFilter === "all" || doubt.department === overdueDeptFilter;
      const matchesTeacher = overdueTeacherFilter === "all" || doubt.teacherName === overdueTeacherFilter;
      return matchesDept && matchesTeacher;
    }),
    [overdueDoubts, overdueDeptFilter, overdueTeacherFilter]
  );

  useEffect(() => {
    if (error) {
      console.error("Failed to fetch teachers:", error);
      toast({
        title: "Failed to load teachers",
        description: error instanceof Error ? error.message : "Unable to fetch teachers. Please try again later.",
        variant: "destructive",
      });
    }
  }, [error, toast]);

  const departments = useMemo(() => 
    Array.from(new Set(teachers.map((t) => t.department))),
    [teachers]
  );

  const totalFeedback = teachers.reduce((sum, t) => sum + (t.totalFeedback || 0), 0);
  const ratedTeachers = teachers.filter((t) => (t.totalFeedback || 0) > 0);
  const averageRating = totalFeedback > 0
    ? teachers.reduce((sum, t) => sum + (t.averageRating || 0) * (t.totalFeedback || 0), 0) / totalFeedback
    : ratedTeachers.length > 0
      ? ratedTeachers.reduce((sum, t) => sum + (t.averageRating || 0), 0) / ratedTeachers.length
      : 0;

  if (isLoading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-background">
        <div className="container px-4 md:px-6 py-8">
          <div className="mb-8">
            <Skeleton className="h-9 w-48 mb-2" />
            <Skeleton className="h-5 w-64" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-32" />
            ))}
          </div>
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-background">
        <div className="container px-4 md:px-6 py-8">
          <div className="text-center py-12">
            <h2 className="text-2xl font-bold mb-2">Failed to load teachers</h2>
            <p className="text-muted-foreground mb-4">
              {error instanceof Error ? error.message : "Unable to fetch teachers. Please check your connection and try again."}
            </p>
            <Button
              onClick={() => queryClient.invalidateQueries({ queryKey: ["/api/teachers"] })}
            >
              Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <div className="container px-4 md:px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold" data-testid="text-admin-title">Admin Dashboard</h1>
            <p className="text-muted-foreground mt-1">
              Manage teachers and monitor feedback
            </p>
          </div>
          <Link href="/admin/teachers">
            <Button data-testid="button-add-teacher">
              <Plus className="mr-2 h-4 w-4" />
              Manage Teachers
            </Button>
          </Link>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="flex flex-wrap h-auto w-full gap-1 p-1 bg-muted rounded-lg">
            <TabsTrigger value="overview" className="flex-1 min-w-[80px]">Overview</TabsTrigger>
            <TabsTrigger value="intelligence" className="flex-grow flex items-center justify-center gap-1 min-w-[100px]">
              <Brain className="h-3.5 w-3.5" />
              <span>Intelligence</span>
            </TabsTrigger>
            <TabsTrigger value="analytics" className="flex-1 min-w-[80px]">Analytics</TabsTrigger>
            <TabsTrigger value="departments" className="flex-grow flex items-center justify-center gap-1 min-w-[110px]">
              <Settings className="h-3.5 w-3.5" />
              <span>Departments</span>
            </TabsTrigger>
            <TabsTrigger value="users" className="flex-1 min-w-[80px]">Users</TabsTrigger>
            <TabsTrigger value="import" className="flex-1 min-w-[80px]">Import</TabsTrigger>
            <TabsTrigger value="audit-logs" className="flex-grow flex items-center justify-center gap-1 min-w-[110px]">
              <Shield className="h-3.5 w-3.5" />
              <span>Audit Logs</span>
            </TabsTrigger>
            <TabsTrigger value="activity" className="flex-grow min-w-[80px]">Activity</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                title="Total Teachers"
                value={teachers.length}
                subtitle="Active in system"
                icon={GraduationCap}
              />
              <StatCard
                title="Total Feedback"
                value={totalFeedback}
                subtitle="All time"
                icon={MessageSquare}
              />
              <StatCard
                title="Avg. Rating"
                value={averageRating.toFixed(1)}
                subtitle="Across all teachers"
                icon={Star}
              />
              <StatCard
                title="Departments"
                value={departments.length}
                subtitle="Active"
                icon={Users}
              />
            </div>

            {/* Doubt SLA monitoring & moderation overview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <div>
                    <CardTitle className="text-sm font-medium flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-500" />
                      Overdue Doubts
                    </CardTitle>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className="text-xs text-muted-foreground">Open &gt;</span>
                    <select
                      aria-label="Overdue doubts SLA threshold in days"
                      className="border border-border bg-background rounded px-1.5 py-0.5 text-xs"
                      value={slaDays}
                      onChange={(e) => setSlaDays(Number(e.target.value))}
                    >
                      <option value={3}>3 days</option>
                      <option value={5}>5 days</option>
                      <option value={7}>7 days</option>
                      <option value={14}>14 days</option>
                    </select>
                  </div>
                  </div>
                  <span className="text-2xl font-semibold">{overdueDoubts.length}</span>
                </CardHeader>
                <CardContent>
                  {overdueDoubts.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No overdue doubts at the moment.
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-2 mb-3 text-[11px]">
                        <div className="flex items-center gap-1">
                          <span className="text-muted-foreground">Dept:</span>
                          <select
                            aria-label="Filter overdue doubts by department"
                            className="border border-border bg-background rounded px-1 py-0.5 text-[11px]"
                            value={overdueDeptFilter}
                            onChange={(e) => setOverdueDeptFilter(e.target.value)}
                          >
                            <option value="all">All</option>
                            {overdueDepartments.map((dept) => (
                              <option key={dept} value={dept}>
                                {dept}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-muted-foreground">Teacher:</span>
                          <select
                            aria-label="Filter overdue doubts by teacher"
                            className="border border-border bg-background rounded px-1 py-0.5 text-[11px]"
                            value={overdueTeacherFilter}
                            onChange={(e) => setOverdueTeacherFilter(e.target.value)}
                          >
                            <option value="all">All</option>
                            {overdueTeachers.map((name) => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {filteredOverdueDoubts.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                          No overdue doubts match current filters.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-48 overflow-y-auto">
                          {filteredOverdueDoubts.slice(0, 5).map((doubt) => (
                            <div
                              key={doubt.id}
                              className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2"
                            >
                              <p className="font-medium text-sm">{doubt.studentName}</p>
                              <p className="text-xs text-muted-foreground">
                                {doubt.teacherName || "Unknown teacher"} · {doubt.department || "Unknown dept"}
                              </p>
                              <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                                {doubt.question}
                              </p>
                            </div>
                          ))}
                          {filteredOverdueDoubts.length > 5 && (
                            <p className="text-xs text-muted-foreground text-center">
                              +{filteredOverdueDoubts.length - 5} more
                            </p>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <div>
                    <CardTitle className="text-sm font-medium flex items-center gap-2">
                      <ShieldAlert className="h-4 w-4 text-red-500" />
                      Moderation Queue
                    </CardTitle>
                    <p className="text-xs text-muted-foreground mt-1">
                      Flagged feedback for review
                    </p>
                  </div>
                  <span className="text-2xl font-semibold">{flaggedFeedback.length}</span>
                </CardHeader>
                <CardContent>
                  {flaggedFeedback.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No flagged feedback at the moment.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {flaggedFeedback.map((fb) => {
                        const targetTeacher = teachers.find(
                          (t) => (t.id ?? (t as any)._id) === fb.feedback?.teacherId
                        );
                        return (
                          <div
                            key={fb.id}
                            className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-medium text-sm truncate">
                                  {fb.feedback?.studentName || "Unknown student"} &rarr; {targetTeacher?.name || fb.feedback?.teacherId || "Unknown teacher"}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {fb.feedback?.subject || "No subject"} · Rating {fb.feedback?.rating ?? "?"}/5
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 text-xs gap-1"
                                  disabled={dismissFlagMutation.isPending}
                                  onClick={() => dismissFlagMutation.mutate(fb.id)}
                                  title="Dismiss flag"
                                >
                                  <Check className="h-3 w-3" /> Dismiss
                                </Button>
                                {fb.feedbackId && (
                                  <Button
                                    size="sm"
                                    variant="destructive"
                                    className="h-7 px-2 text-xs gap-1"
                                    disabled={deleteFlaggedFeedbackMutation.isPending}
                                    onClick={() =>
                                      deleteFlaggedFeedbackMutation.mutate({
                                        feedbackId: fb.feedbackId,
                                        flagId: fb.id,
                                      })
                                    }
                                    title="Delete offending feedback"
                                  >
                                    <Trash2 className="h-3 w-3" /> Delete
                                  </Button>
                                )}
                              </div>
                            </div>
                            {fb.feedback?.comment && (
                              <p className="text-xs text-muted-foreground line-clamp-2">
                                {fb.feedback.comment}
                              </p>
                            )}
                            {fb.reason && (
                              <p className="text-[11px] text-destructive">
                                Report: {fb.reason}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="intelligence" className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold flex items-center gap-2 tracking-tight">
                  <Brain className="h-5 w-5 text-primary" />
                  <span>Faculty Intelligence</span>
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Sentiment analysis, topic trends, risk evaluation, and suggestions per teacher.
                </p>
              </div>
              <Badge variant={aiOnline ? "default" : "destructive"} className="gap-1.5 self-start sm:self-auto">
                <Zap className="h-3 w-3" />
                AI Engine: {aiOnline ? "Online" : "Offline"}
              </Badge>
            </div>

            {/* Teacher selector */}
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-medium text-muted-foreground">Inspect Teacher:</span>
              <Select value={intelTeacherId} onValueChange={setSelectedIntelTeacherId}>
                <SelectTrigger className="w-full sm:w-[280px]">
                  <SelectValue placeholder="Choose a teacher..." />
                </SelectTrigger>
                <SelectContent>
                  {teachers.map((t) => {
                    const tid = (t as any).id ?? (t as any)._id;
                    return (
                      <SelectItem key={tid} value={tid}>
                        {t.name} — {t.subject}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            {/* Intelligence grid */}
            <Tabs defaultValue="sentiment" className="space-y-4">
              <TabsList className="grid grid-cols-4 w-full max-w-lg">
                <TabsTrigger value="sentiment" className="text-xs flex items-center gap-1">
                  <Activity className="h-3.5 w-3.5" />Sentiment
                </TabsTrigger>
                <TabsTrigger value="topics" className="text-xs flex items-center gap-1">
                  <BarChart3 className="h-3.5 w-3.5" />Topics
                </TabsTrigger>
                <TabsTrigger value="risk" className="text-xs flex items-center gap-1">
                  <Shield className="h-3.5 w-3.5" />Risk
                </TabsTrigger>
                <TabsTrigger value="suggestions" className="text-xs flex items-center gap-1">
                  <Lightbulb className="h-3.5 w-3.5" />Suggestions
                </TabsTrigger>
              </TabsList>
              <TabsContent value="sentiment">
                <SentimentPieChart data={intelSentiment} isLoading={intelSentimentLoading} />
              </TabsContent>
              <TabsContent value="topics">
                <TopicFrequencyChart data={intelTopics} isLoading={intelTopicsLoading} />
              </TabsContent>
              <TabsContent value="risk">
                {intelTeacherId ? <StudentRiskTable teacherId={intelTeacherId} /> : <p className="text-muted-foreground text-sm">Select a teacher to view risk data.</p>}
              </TabsContent>
              <TabsContent value="suggestions">
                <AISuggestionsPanel data={intelSuggestions} isLoading={intelSuggestionsLoading} />
              </TabsContent>
            </Tabs>
          </TabsContent>

          <TabsContent value="analytics">
            <EnhancedAnalytics />
          </TabsContent>

          <TabsContent value="users">
            <UserManagement />
          </TabsContent>

          <TabsContent value="departments">
            <DepartmentManagement />
          </TabsContent>

          <TabsContent value="import" className="space-y-6">
            <Tabs defaultValue="teachers-import" className="space-y-4">
              <TabsList className="grid grid-cols-2 w-full max-w-md mx-auto">
                <TabsTrigger value="teachers-import">Import Teachers</TabsTrigger>
                <TabsTrigger value="students-import">Import Students</TabsTrigger>
              </TabsList>
              <TabsContent value="teachers-import">
                <BulkTeacherImport onImportComplete={() => queryClient.invalidateQueries({ queryKey: ["/api/teachers"] })} />
              </TabsContent>
              <TabsContent value="students-import">
                <BulkStudentImport onImportComplete={() => queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] })} />
              </TabsContent>
            </Tabs>
          </TabsContent>

          <TabsContent value="audit-logs">
            <AuditLogViewer />
          </TabsContent>

          <TabsContent value="activity">
            <ActivityFeed limit={20} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
