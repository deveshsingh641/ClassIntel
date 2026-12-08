import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  GraduationCap,
  MessageSquare,
  BarChart3,
  Users,
  ArrowRight,
  Shield,
  Zap,
  TrendingUp,
  Mic,
  Bell,
  Target,
  Sparkles,
  CheckCircle2,
  BookOpen,
} from "lucide-react";
import { Leaderboard } from "@/components/Leaderboard";
import { ActivityFeed } from "@/components/ActivityFeed";

interface PublicStats {
  totalTeachers: number;
  totalFeedback: number;
  totalDepartments: number;
  totalQuizzes: number;
}

export default function Home() {
  const { data: publicStats } = useQuery<PublicStats>({
    queryKey: ["/api/stats/public"],
    queryFn: async () => {
      const res = await fetch("/api/stats/public");
      if (!res.ok) throw new Error("Failed to load stats");
      return res.json();
    },
    staleTime: 60000,
  });

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      {/* Hero Section */}
      <section className="py-14 md:py-22 lg:py-28 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/8 via-green-500/4 to-teal-500/8 pointer-events-none" />
        <div className="container px-4 md:px-6 relative">
          <div className="flex flex-col items-center text-center">
            <div className="glass-card rounded-3xl px-6 py-10 md:px-12 md:py-14 max-w-4xl w-full border border-emerald-500/20 shadow-xl">
              <div className="flex flex-col items-center text-center space-y-7">
                <Badge
                  variant="outline"
                  className="px-3.5 py-1 text-xs font-medium border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 gap-1.5"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Academic Intelligence &amp; Classroom Feedback Platform
                </Badge>
                <div className="rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 p-4 shadow-lg shadow-emerald-500/25 dark:shadow-emerald-500/40">
                  <GraduationCap className="h-12 w-12 text-white" />
                </div>
                <div className="space-y-4 max-w-3xl">
                  <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight">
                    <span className="bg-gradient-to-r from-emerald-600 via-green-600 to-teal-600 dark:from-emerald-400 dark:via-green-400 dark:to-teal-400 bg-clip-text text-transparent">
                      ClassIntel
                    </span>
                  </h1>
                  <p className="text-xl md:text-2xl font-medium text-foreground/90 max-w-2xl mx-auto">
                    Turn Every Lecture Into Actionable Classroom Insights
                  </p>
                  <p className="text-base text-muted-foreground max-w-xl mx-auto">
                    Structured faculty feedback, live attendance check-ins, adaptive quizzes, performance predictions, and study-material RAG assistance in one unified workspace.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-4 justify-center pt-1">
                  <Link href="/signup">
                    <Button
                      size="lg"
                      className="gap-2 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 shadow-lg shadow-emerald-500/25 dark:shadow-emerald-500/40"
                      data-testid="button-get-started"
                    >
                      Get Started Free <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link href="/login">
                    <Button
                      size="lg"
                      variant="outline"
                      className="glass border-emerald-500/30"
                      data-testid="button-sign-in"
                    >
                      Sign In with Demo Account
                    </Button>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Features Section */}
      <section className="py-14">
        <div className="container px-4 md:px-6">
          <div className="text-center mb-12">
            <Badge variant="outline" className="mb-4 gap-1.5">
              <Zap className="h-3 w-3 text-emerald-500" />
              Core Capabilities
            </Badge>
            <h2 className="text-3xl font-bold mb-4">
              Why{" "}
              <span className="bg-gradient-to-r from-emerald-600 to-green-600 dark:from-emerald-400 dark:to-green-500 bg-clip-text text-transparent">
                ClassIntel
              </span>
              ?
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Built to close the loop between students, faculty, and academic leadership
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card className="glass-card hover-elevate group border-emerald-500/15 hover:border-emerald-500/35 transition-all">
              <CardContent className="pt-6 text-center">
                <div className="rounded-xl bg-emerald-500/15 p-3 w-fit mx-auto mb-4 group-hover:scale-110 transition-transform">
                  <BarChart3 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                </div>
                <h3 className="font-semibold mb-2">Sentiment Analytics</h3>
                <p className="text-sm text-muted-foreground">
                  Automatic sentiment polarity and aspect scoring across anonymous and named lecture reviews
                </p>
              </CardContent>
            </Card>
            <Card className="glass-card hover-elevate group border-green-500/15 hover:border-green-500/35 transition-all">
              <CardContent className="pt-6 text-center">
                <div className="rounded-xl bg-green-500/15 p-3 w-fit mx-auto mb-4 group-hover:scale-110 transition-transform">
                  <Shield className="h-6 w-6 text-green-600 dark:text-green-400" />
                </div>
                <h3 className="font-semibold mb-2">Early Risk Detection</h3>
                <p className="text-sm text-muted-foreground">
                  Identifies at-risk students early by correlating attendance, quiz accuracy, and study pace
                </p>
              </CardContent>
            </Card>
            <Card className="glass-card hover-elevate group border-teal-500/15 hover:border-teal-500/35 transition-all">
              <CardContent className="pt-6 text-center">
                <div className="rounded-xl bg-teal-500/15 p-3 w-fit mx-auto mb-4 group-hover:scale-110 transition-transform">
                  <Target className="h-6 w-6 text-teal-600 dark:text-teal-400" />
                </div>
                <h3 className="font-semibold mb-2">Topic Extraction</h3>
                <p className="text-sm text-muted-foreground">
                  Clusters recurring concepts and friction points from classroom comments into actionable summaries
                </p>
              </CardContent>
            </Card>
            <Card className="glass-card hover-elevate group border-cyan-500/15 hover:border-cyan-500/35 transition-all">
              <CardContent className="pt-6 text-center">
                <div className="rounded-xl bg-cyan-500/15 p-3 w-fit mx-auto mb-4 group-hover:scale-110 transition-transform">
                  <BookOpen className="h-6 w-6 text-cyan-600 dark:text-cyan-400" />
                </div>
                <h3 className="font-semibold mb-2">Study Notes Q&amp;A</h3>
                <p className="text-sm text-muted-foreground">
                  Upload lecture notes and get cited RAG answers grounded strictly in your course materials
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Role Showcase Section */}
      <section className="py-12">
        <div className="container px-4 md:px-6">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold mb-3">Designed for Every Academic Role</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Dedicated workspaces tailored for students, teachers, and department heads
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="glass-card border-emerald-500/20">
              <CardContent className="pt-6 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-lg bg-emerald-500/15 p-2">
                    <GraduationCap className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <h3 className="font-semibold text-lg">For Students</h3>
                </div>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />Anonymous text, voice &amp; QR lecture feedback</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />One-code attendance check-in &amp; live summary</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />Quizzes, assignments, doubts &amp; achievement badges</li>
                </ul>
              </CardContent>
            </Card>
            <Card className="glass-card border-green-500/20">
              <CardContent className="pt-6 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-lg bg-green-500/15 p-2">
                    <TrendingUp className="h-5 w-5 text-green-600 dark:text-green-400" />
                  </div>
                  <h3 className="font-semibold text-lg">For Faculty</h3>
                </div>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />Live sentiment trends, topic clusters &amp; risk alerts</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />Classroom QR feedback links &amp; direct student replies</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />Quiz builder, assignment grading &amp; lecture summarizer</li>
                </ul>
              </CardContent>
            </Card>
            <Card className="glass-card border-teal-500/20">
              <CardContent className="pt-6 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-lg bg-teal-500/15 p-2">
                    <Users className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                  </div>
                  <h3 className="font-semibold text-lg">For Administrators</h3>
                </div>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-teal-500 shrink-0" />Cross-department comparison &amp; engagement KPIs</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-teal-500 shrink-0" />Flagged review moderation &amp; overdue doubt escalation</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-teal-500 shrink-0" />Bulk CSV faculty/student onboarding &amp; audit trails</li>
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Secondary Features */}
      <section className="py-10">
        <div className="container px-4 md:px-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="glass-card hover-elevate">
              <CardContent className="pt-6 flex items-start gap-4">
                <div className="rounded-lg bg-emerald-500/10 p-2.5 shrink-0">
                  <Mic className="h-5 w-5 text-emerald-500" />
                </div>
                <div>
                  <h3 className="font-semibold mb-1">Voice Feedback</h3>
                  <p className="text-sm text-muted-foreground">
                    Browser-native speech-to-text for hands-free feedback submission
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card className="glass-card hover-elevate">
              <CardContent className="pt-6 flex items-start gap-4">
                <div className="rounded-lg bg-rose-500/10 p-2.5 shrink-0">
                  <Bell className="h-5 w-5 text-rose-500" />
                </div>
                <div>
                  <h3 className="font-semibold mb-1">Real-Time Alerts</h3>
                  <p className="text-sm text-muted-foreground">
                    Instant notifications for grading anomalies and query backlogs
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card className="glass-card hover-elevate">
              <CardContent className="pt-6 flex items-start gap-4">
                <div className="rounded-lg bg-teal-500/10 p-2.5 shrink-0">
                  <TrendingUp className="h-5 w-5 text-teal-500" />
                </div>
                <div>
                  <h3 className="font-semibold mb-1">Performance Trends</h3>
                  <p className="text-sm text-muted-foreground">
                    Historical analytics mapping student grades and attendance charts
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="py-16">
        <div className="container px-4 md:px-6">
          <div className="glass-card rounded-2xl p-8 border border-emerald-500/15 neon-border">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
              <div>
                <p className="text-4xl font-bold bg-gradient-to-r from-emerald-600 to-green-600 dark:from-emerald-400 dark:to-green-500 bg-clip-text text-transparent">
                  {publicStats ? publicStats.totalTeachers : "—"}
                </p>
                <p className="text-muted-foreground mt-1">Active Faculty</p>
              </div>
              <div>
                <p className="text-4xl font-bold bg-gradient-to-r from-green-600 to-teal-600 dark:from-green-400 dark:to-teal-400 bg-clip-text text-transparent">
                  {publicStats ? publicStats.totalFeedback : "—"}
                </p>
                <p className="text-muted-foreground mt-1">Feedback Reviews</p>
              </div>
              <div>
                <p className="text-4xl font-bold bg-gradient-to-r from-teal-600 to-cyan-600 dark:from-teal-400 dark:to-cyan-400 bg-clip-text text-transparent">
                  {publicStats ? publicStats.totalDepartments : "—"}
                </p>
                <p className="text-muted-foreground mt-1">Departments</p>
              </div>
              <div>
                <p className="text-4xl font-bold bg-gradient-to-r from-cyan-600 to-emerald-600 dark:from-cyan-400 dark:to-emerald-400 bg-clip-text text-transparent">
                  {publicStats ? publicStats.totalQuizzes : "—"}
                </p>
                <p className="text-muted-foreground mt-1">Active Quizzes</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Activity & Leaderboard Section */}
      <section className="py-16">
        <div className="container px-4 md:px-6">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Live Activity & Top Performers</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Real-time insights into student check-ins and teaching metrics
            </p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            <div className="lg:col-span-1">
              <ActivityFeed limit={6} />
            </div>
            <div className="lg:col-span-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Leaderboard type="top-rated" limit={5} />
                <Leaderboard type="most-feedback" limit={5} />
                <Leaderboard type="most-improved" limit={5} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Architecture Section */}
      <section className="py-16">
        <div className="container px-4 md:px-6">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">How It Works</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Three-layer workflow for structured classroom analytics
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="glass-card text-center">
              <CardContent className="pt-6 space-y-3">
                <div className="rounded-full bg-emerald-500/10 p-3 w-fit mx-auto">
                  <MessageSquare className="h-6 w-6 text-emerald-500" />
                </div>
                <h3 className="font-semibold">1. Collect</h3>
                <p className="text-sm text-muted-foreground">
                  Students submit ratings and text/voice feedback directly or via QR code.
                </p>
              </CardContent>
            </Card>
            <Card className="glass-card text-center">
              <CardContent className="pt-6 space-y-3">
                <div className="rounded-full bg-green-500/10 p-3 w-fit mx-auto">
                  <GraduationCap className="h-6 w-6 text-green-500" />
                </div>
                <h3 className="font-semibold">2. Analyze</h3>
                <p className="text-sm text-muted-foreground">
                  Backend services calculate student performance metrics, check-in averages, and sentiment trends.
                </p>
              </CardContent>
            </Card>
            <Card className="glass-card text-center">
              <CardContent className="pt-6 space-y-3">
                <div className="rounded-full bg-teal-500/10 p-3 w-fit mx-auto">
                  <TrendingUp className="h-6 w-6 text-teal-500" />
                </div>
                <h3 className="font-semibold">3. Insight</h3>
                <p className="text-sm text-muted-foreground">
                  Teachers access dashboards tracking stats, check-in records, and suggestions.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-16">
        <div className="container px-4 md:px-6">
          <div className="glass-card rounded-3xl p-10 text-center max-w-2xl mx-auto border border-emerald-500/20 neon-border">
            <div className="rounded-full bg-gradient-to-br from-emerald-500 to-green-600 p-4 w-fit mx-auto mb-6 shadow-lg shadow-emerald-500/30 dark:shadow-emerald-500/40">
              <GraduationCap className="h-8 w-8 text-white" />
            </div>
            <h2 className="text-3xl font-bold mb-4">Ready to Get Started?</h2>
            <p className="text-muted-foreground mb-8">
              Join ClassIntel and unlock the power of classroom analytics
            </p>
            <Link href="/signup">
              <Button
                size="lg"
                className="bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 shadow-lg shadow-emerald-500/25"
                data-testid="button-join-now"
              >
                Join Now
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t py-8">
        <div className="container px-4 md:px-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-emerald-500" />
              <span className="font-bold bg-gradient-to-r from-emerald-400 to-green-500 bg-clip-text text-transparent">
                ClassIntel
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              Classroom Feedback &amp; Performance Analytics
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
