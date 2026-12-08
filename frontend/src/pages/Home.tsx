import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  GraduationCap,
  MessageSquare,
  BarChart3,
  ArrowRight,
  Shield,
  TrendingUp,
  Mic,
  Bell,
  Target,
  CheckCircle2,
  BookOpen,
  QrCode,
  Activity,
} from "lucide-react";
import { Leaderboard } from "@/components/Leaderboard";
import { ActivityFeed } from "@/components/ActivityFeed";
import { withApiBase } from "@/lib/queryClient";

interface PublicStats {
  totalTeachers: number;
  totalFeedback: number;
  totalDepartments: number;
  totalQuizzes: number;
  averageRating: number;
  responseRate: number;
  atRiskCount: number;
  sentiment: {
    positivePercent: number;
    neutralPercent: number;
    negativePercent: number;
  };
  topTopics: string[];
}

export default function Home() {
  const { data: publicStats } = useQuery<PublicStats>({
    queryKey: ["/api/stats/public"],
    queryFn: async () => {
      const res = await fetch(withApiBase("/api/stats/public"));
      if (!res.ok) throw new Error("Failed to load stats");
      return res.json();
    },
    staleTime: 60000,
  });

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-background text-foreground">
      {/* Split Architectural Hero */}
      <section className="relative border-b border-border overflow-hidden">
        <div className="absolute inset-0 bg-grid-subtle opacity-40 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-background/40 to-background pointer-events-none" />

        <div className="container px-4 md:px-6 py-14 md:py-20 lg:py-24 relative">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Value Prop */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-mono uppercase tracking-wider text-muted-foreground shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-primary" />
                Academic Feedback &amp; Performance Platform
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[3.35rem] font-bold tracking-tight leading-[1.08] text-foreground">
                Turn lecture feedback into clear academic signals.
              </h1>

              <p className="text-base sm:text-lg text-muted-foreground max-w-2xl leading-relaxed">
                Structured student evaluations, one-code attendance verification, proctored quizzes, early risk modeling, and searchable course materials in one unified institutional workspace.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link href="/signup">
                  <Button size="lg" className="gap-2 font-medium px-6" data-testid="button-get-started">
                    Create Student Account
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/login">
                  <Button size="lg" variant="outline" className="font-medium px-6" data-testid="button-sign-in">
                    Sign In with Demo
                  </Button>
                </Link>
              </div>

              {/* Inline Institution Telemetry Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t border-border/80 max-w-xl">
                <div>
                  <p className="text-2xl font-bold font-mono tabular-nums text-foreground">
                    {publicStats ? publicStats.totalTeachers : "—"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">Faculty Profiles</p>
                </div>
                <div>
                  <p className="text-2xl font-bold font-mono tabular-nums text-foreground">
                    {publicStats ? publicStats.totalFeedback : "—"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">Student Reviews</p>
                </div>
                <div>
                  <p className="text-2xl font-bold font-mono tabular-nums text-foreground">
                    {publicStats ? publicStats.totalDepartments : "—"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">Departments</p>
                </div>
                <div>
                  <p className="text-2xl font-bold font-mono tabular-nums text-foreground">
                    {publicStats ? publicStats.totalQuizzes : "—"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">Active Quizzes</p>
                </div>
              </div>
            </div>

            {/* Right Workbench Preview Card */}
            <div className="lg:col-span-5">
              <div className="rounded-xl border border-border bg-card shadow-lg overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/40">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-primary" />
                    <span className="text-xs font-mono font-medium text-foreground">
                      INSTITUTION TELEMETRY SNAPSHOT
                    </span>
                  </div>
                  <Badge variant="outline" className="text-[10px] font-mono">
                    REALTIME
                  </Badge>
                </div>

                <div className="p-5 space-y-5">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-lg border border-border bg-background p-3">
                      <p className="text-[11px] text-muted-foreground">Avg Rating</p>
                      <p className="text-xl font-bold font-mono tabular-nums mt-0.5">
                        {publicStats ? publicStats.averageRating.toFixed(1) : "—"}
                      </p>
                      <p className="text-[10px] text-muted-foreground">across reviews</p>
                    </div>
                    <div className="rounded-lg border border-border bg-background p-3">
                      <p className="text-[11px] text-muted-foreground">Response</p>
                      <p className="text-xl font-bold font-mono tabular-nums mt-0.5">
                        {publicStats ? `${publicStats.responseRate}%` : "—"}
                      </p>
                      <p className="text-[10px] text-muted-foreground">acknowledged</p>
                    </div>
                    <div className="rounded-lg border border-border bg-background p-3">
                      <p className="text-[11px] text-muted-foreground">At-Risk</p>
                      <p className="text-xl font-bold font-mono tabular-nums mt-0.5">
                        {publicStats ? publicStats.atRiskCount : "—"}
                      </p>
                      <p className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">cohort flags</p>
                    </div>
                  </div>

                  {/* Sentiment Breakdown */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">Lecture Sentiment Distribution</span>
                      <span className="font-mono text-muted-foreground">
                        {publicStats ? `${publicStats.sentiment.positivePercent}% positive` : "—"}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden flex">
                      <div
                        className="h-full bg-primary transition-all duration-500"
                        style={{ width: `${publicStats?.sentiment.positivePercent ?? 0}%` }}
                      />
                      <div
                        className="h-full bg-amber-500 transition-all duration-500"
                        style={{ width: `${publicStats?.sentiment.neutralPercent ?? 0}%` }}
                      />
                      <div
                        className="h-full bg-rose-500 transition-all duration-500"
                        style={{ width: `${publicStats?.sentiment.negativePercent ?? 0}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-primary" />
                        Positive ({publicStats ? `${publicStats.sentiment.positivePercent}%` : "—"})
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-amber-500" />
                        Neutral ({publicStats ? `${publicStats.sentiment.neutralPercent}%` : "—"})
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-rose-500" />
                        Needs Review ({publicStats ? `${publicStats.sentiment.negativePercent}%` : "—"})
                      </span>
                    </div>
                  </div>

                  {/* Detected Topics */}
                  <div className="space-y-2 pt-1 border-t border-border">
                    <p className="text-xs font-medium text-foreground">Extracted Lecture Topics</p>
                    <div className="flex flex-wrap gap-1.5">
                      {publicStats && publicStats.topTopics.length > 0 ? (
                        publicStats.topTopics.map((tag) => (
                          <Badge key={tag} variant="secondary" className="text-xs font-normal">
                            {tag}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {publicStats ? "No topic clusters extracted yet" : "Loading live topics..."}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* QR Workflow Highlight */}
                  <div className="rounded-lg border border-border bg-muted/30 p-3 flex items-start gap-2.5">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <p className="font-medium text-foreground">QR Classroom Feedback Ready</p>
                      <p className="text-muted-foreground mt-0.5">
                        Each faculty profile generates a scannable SVG QR card for anonymous post-lecture check-ins.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Role Architecture Section */}
      <section className="py-16 border-b border-border">
        <div className="container px-4 md:px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-mono uppercase tracking-wider text-primary font-semibold mb-2">
              Role-Based Workflows
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Built cleanly for every stakeholder
            </h2>
            <p className="text-muted-foreground mt-2">
              Strict role separation across Students, Faculty, and Administrators with dedicated analytics.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="bg-card border-border">
              <CardContent className="pt-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-muted-foreground">01 / STUDENT</span>
                  <div className="h-8 w-8 rounded-md border border-border bg-muted/50 flex items-center justify-center">
                    <GraduationCap className="h-4 w-4 text-primary" />
                  </div>
                </div>
                <div>
                  <h3 className="font-semibold text-lg">Student Workspace</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Track attendance, complete assessments, and share candid feedback.
                  </p>
                </div>
                <ul className="space-y-2 text-sm text-muted-foreground pt-2 border-t border-border">
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary shrink-0" />Named, anonymous, voice &amp; QR feedback</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary shrink-0" />6-digit session attendance verification</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary shrink-0" />Quizzes, assignments, doubts &amp; badges</li>
                </ul>
              </CardContent>
            </Card>

            <Card className="bg-card border-border">
              <CardContent className="pt-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-muted-foreground">02 / FACULTY</span>
                  <div className="h-8 w-8 rounded-md border border-border bg-muted/50 flex items-center justify-center">
                    <TrendingUp className="h-4 w-4 text-primary" />
                  </div>
                </div>
                <div>
                  <h3 className="font-semibold text-lg">Faculty Workbench</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Monitor lecture sentiment, reply to doubts, and catch struggling cohorts.
                  </p>
                </div>
                <ul className="space-y-2 text-sm text-muted-foreground pt-2 border-t border-border">
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary shrink-0" />Sentiment polarity, topics &amp; risk tables</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary shrink-0" />Shareable QR quick-feedback links</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary shrink-0" />Quiz builder, grading &amp; lecture notes</li>
                </ul>
              </CardContent>
            </Card>

            <Card className="bg-card border-border">
              <CardContent className="pt-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-muted-foreground">03 / ADMIN</span>
                  <div className="h-8 w-8 rounded-md border border-border bg-muted/50 flex items-center justify-center">
                    <Shield className="h-4 w-4 text-primary" />
                  </div>
                </div>
                <div>
                  <h3 className="font-semibold text-lg">Institutional Governance</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Department oversight, moderation workflows, and bulk CSV operations.
                  </p>
                </div>
                <ul className="space-y-2 text-sm text-muted-foreground pt-2 border-t border-border">
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary shrink-0" />Department rating &amp; volume comparisons</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary shrink-0" />Flagged review queue &amp; doubt SLA tracker</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-primary shrink-0" />CSV faculty/student onboarding &amp; audit logs</li>
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section className="py-16 border-b border-border">
        <div className="container px-4 md:px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-mono uppercase tracking-wider text-primary font-semibold mb-2">
              Platform Capabilities
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Engineered for high-signal classroom operations
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                icon: BarChart3,
                title: "Sentiment & Trend Engine",
                desc: "Tracks rating trajectories and polarity shifts across every course cohort.",
              },
              {
                icon: Shield,
                title: "Early Risk Evaluation",
                desc: "Combines attendance, quiz averages, and assignment completion into risk alerts.",
              },
              {
                icon: Target,
                title: "Topic Clustering",
                desc: "Surfaces recurring concepts and friction points from open-ended comments.",
              },
              {
                icon: BookOpen,
                title: "Indexed Course Notes",
                desc: "Upload PDF or Markdown notes for chunked retrieval and citation-backed answers.",
              },
              {
                icon: Mic,
                title: "Voice & QR Collection",
                desc: "Speech-to-text dictation plus frictionless anonymous QR links after lectures.",
              },
              {
                icon: Bell,
                title: "SLA & Escalation Alerts",
                desc: "Surfaces overdue student doubts and unresolved anomalies before exams.",
              },
            ].map((item) => (
              <Card key={item.title} className="bg-card border-border hover-lift">
                <CardContent className="pt-6 space-y-3">
                  <div className="h-9 w-9 rounded-md border border-border bg-muted/50 flex items-center justify-center">
                    <item.icon className="h-4 w-4 text-primary" />
                  </div>
                  <h3 className="font-semibold text-base">{item.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Live Campus Pulse & Leaderboards */}
      <section className="py-16 border-b border-border">
        <div className="container px-4 md:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-primary font-semibold mb-2">
                Institutional Benchmarks
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Recent Evaluations &amp; Faculty Benchmarks
              </h2>
            </div>
            <Link href="/login">
              <Button variant="outline" size="sm" className="gap-1.5">
                Explore Full Directory <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ActivityFeed limit={5} />
            <Leaderboard type="top-rated" limit={5} />
            <Leaderboard type="most-feedback" limit={5} />
            <Leaderboard type="most-improved" limit={5} />
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-16 border-b border-border">
        <div className="container px-4 md:px-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: "01",
                icon: MessageSquare,
                title: "Collect Feedback",
                desc: "Students submit ratings and detailed comments directly or via classroom QR codes.",
              },
              {
                step: "02",
                icon: QrCode,
                title: "Verify & Assess",
                desc: "Attendance codes, timed quizzes, and assignments feed clean telemetry per student.",
              },
              {
                step: "03",
                icon: TrendingUp,
                title: "Act on Insights",
                desc: "Faculty and department heads review topic clusters, alerts, and cohort progression.",
              },
            ].map((item) => (
              <div key={item.step} className="rounded-xl border border-border bg-card p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-muted-foreground">STEP {item.step}</span>
                  <item.icon className="h-4 w-4 text-primary" />
                </div>
                <h3 className="font-semibold text-base">{item.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 bg-card/40">
        <div className="container px-4 md:px-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="h-6 w-6 rounded bg-primary text-primary-foreground flex items-center justify-center">
                <GraduationCap className="h-3.5 w-3.5" />
              </div>
              <span className="font-semibold text-sm text-foreground">ClassIntel</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Classroom Feedback &amp; Academic Performance Analytics
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
