import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { GraduationCap, Loader2, ShieldCheck, BarChart3, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetStep, setResetStep] = useState<"request" | "confirm">("request");
  const [resetBusy, setResetBusy] = useState(false);
  const { login } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  const fillDemoCredentials = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast({
        title: "Missing credentials",
        description: "Please enter both email/username and password.",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    try {
      await login(email, password);
      toast({
        title: "Signed in",
        description: "Redirecting to your workspace.",
      });

      const storedUser = localStorage.getItem("user");
      let role = "student";
      if (storedUser) {
        try {
          role = JSON.parse(storedUser)?.role || "student";
        } catch {
          role = "student";
        }
      }

      if (role === "admin") {
        setLocation("/admin");
      } else if (role === "teacher") {
        setLocation("/teacher");
      } else {
        setLocation("/student");
      }
    } catch (error) {
      toast({
        title: "Login failed",
        description: error instanceof Error ? error.message : "Invalid credentials",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center p-4 md:p-8 bg-background">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Context Panel */}
        <div className="hidden lg:block lg:col-span-5 space-y-6 pr-4">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-md bg-primary text-primary-foreground flex items-center justify-center">
              <GraduationCap className="h-4 w-4" />
            </div>
            <span className="font-semibold text-lg tracking-tight">ClassIntel</span>
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight">
              Institutional Academic Intelligence
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Sign in with your institutional account or select one of the seeded demo roles to explore each portal.
            </p>
          </div>

          <div className="space-y-3 pt-2 border-t border-border text-sm text-muted-foreground">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <span>Role-scoped access for Students, Faculty, and Admins</span>
            </div>
            <div className="flex items-start gap-2.5">
              <BarChart3 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <span>Live feedback analytics, attendance, and risk alerts</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <span>Anonymized submission privacy enforced server-side</span>
            </div>
          </div>
        </div>

        {/* Right Sign In Card */}
        <Card className="lg:col-span-7 w-full bg-card border border-border shadow-sm">
          <CardHeader className="space-y-1">
            <CardTitle className="text-xl font-bold" data-testid="text-login-title">
              Sign in to ClassIntel
            </CardTitle>
            <CardDescription>
              Enter your account credentials below to access your dashboard.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email or Username</Label>
                <Input
                  id="email"
                  type="text"
                  placeholder="name@college.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  data-testid="input-email"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  <Dialog
                    open={resetOpen}
                    onOpenChange={(open) => {
                      setResetOpen(open);
                      if (open) {
                        setResetEmail(email.includes("@") ? email : "");
                        setResetStep("request");
                        setResetCode("");
                        setResetNewPassword("");
                      }
                    }}
                  >
                    <DialogTrigger asChild>
                      <button
                        type="button"
                        className="text-xs text-primary hover:underline font-medium"
                      >
                        Forgot password?
                      </button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                      <DialogHeader>
                        <DialogTitle>Reset Password</DialogTitle>
                        <DialogDescription>
                          {resetStep === "request"
                            ? "Enter your account email to generate a 6-digit password reset code."
                            : "Enter the reset code and choose a new password (at least 6 characters)."}
                        </DialogDescription>
                      </DialogHeader>
                      {resetStep === "request" ? (
                        <div className="space-y-3 pt-2">
                          <Input
                            type="email"
                            placeholder="name@college.edu"
                            value={resetEmail}
                            onChange={(e) => setResetEmail(e.target.value)}
                          />
                          <Button
                            type="button"
                            className="w-full"
                            disabled={resetBusy || !resetEmail.trim()}
                            onClick={async () => {
                              setResetBusy(true);
                              try {
                                const res = await apiRequest("POST", "/api/auth/forgot-password", {
                                  email: resetEmail.trim(),
                                });
                                const data = await res.json();
                                if (data.resetCode) {
                                  setResetCode(data.resetCode);
                                }
                                setResetStep("confirm");
                                toast({
                                  title: "Reset code generated",
                                  description: data.resetCode
                                    ? `Verification code: ${data.resetCode}`
                                    : data.message,
                                });
                              } catch (err: any) {
                                toast({
                                  title: "Request failed",
                                  description: err?.message || "Could not process reset request.",
                                  variant: "destructive",
                                });
                              } finally {
                                setResetBusy(false);
                              }
                            }}
                          >
                            {resetBusy ? "Sending..." : "Send Reset Code"}
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-3 pt-2">
                          <Input
                            placeholder="6-digit reset code"
                            value={resetCode}
                            onChange={(e) => setResetCode(e.target.value)}
                          />
                          <Input
                            type="password"
                            placeholder="New password (min 6 chars)"
                            value={resetNewPassword}
                            onChange={(e) => setResetNewPassword(e.target.value)}
                          />
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              className="flex-1"
                              onClick={() => setResetStep("request")}
                            >
                              Back
                            </Button>
                            <Button
                              type="button"
                              className="flex-1"
                              disabled={resetBusy || !resetCode.trim() || resetNewPassword.length < 6}
                              onClick={async () => {
                                setResetBusy(true);
                                try {
                                  await apiRequest("POST", "/api/auth/reset-password", {
                                    email: resetEmail.trim(),
                                    code: resetCode.trim(),
                                    newPassword: resetNewPassword,
                                  });
                                  setEmail(resetEmail.trim());
                                  setPassword("");
                                  setResetOpen(false);
                                  toast({
                                    title: "Password updated",
                                    description: "You can now sign in with your new password.",
                                  });
                                } catch (err: any) {
                                  toast({
                                    title: "Reset failed",
                                    description: err?.message || "Invalid or expired reset code.",
                                    variant: "destructive",
                                  });
                                } finally {
                                  setResetBusy(false);
                                }
                              }}
                            >
                              {resetBusy ? "Updating..." : "Update Password"}
                            </Button>
                          </div>
                        </div>
                      )}
                    </DialogContent>
                  </Dialog>
                </div>
                <Input
                  id="password"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  data-testid="input-password"
                />
              </div>
              <Button
                type="submit"
                className="w-full font-medium"
                disabled={isLoading}
                data-testid="button-login-submit"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  "Sign In"
                )}
              </Button>
            </form>

            {/* Demo Quick-Fill */}
            <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground font-medium">
                  Quick-Fill Demo Accounts
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs h-8 bg-background"
                  onClick={() => fillDemoCredentials("devesh@college.edu", "student123")}
                >
                  Student
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs h-8 bg-background"
                  onClick={() => fillDemoCredentials("shweta.kaushik@college.edu", "teacher123")}
                >
                  Teacher
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs h-8 bg-background"
                  onClick={() => fillDemoCredentials("admin@edu.com", "admin123")}
                >
                  Admin
                </Button>
              </div>
              <div className="space-y-1 text-[11px] font-mono text-muted-foreground pt-1 border-t border-border/60">
                <p><span className="text-foreground font-medium">Student:</span> devesh@college.edu / student123</p>
                <p><span className="text-foreground font-medium">Teacher:</span> shweta.kaushik@college.edu / teacher123</p>
                <p><span className="text-foreground font-medium">Admin:</span> admin@edu.com / admin123</p>
              </div>
            </div>

            <div className="text-center text-sm">
              <span className="text-muted-foreground">Need a student account? </span>
              <Link href="/signup" className="text-primary font-medium hover:underline" data-testid="link-signup">
                Sign up
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
