import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Brain, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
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
        title: "Error",
        description: "Please fill in all fields",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);
    try {
      await login(email, password);
      toast({
        title: "Welcome back!",
        description: "You have successfully logged in",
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
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4">
      <Card className="w-full max-w-md glass-card">
        <CardHeader className="text-center space-y-2">
          <div className="flex justify-center">
            <div className="rounded-full bg-gradient-to-br from-emerald-500 to-green-600 p-3 shadow-lg shadow-emerald-500/30 dark:shadow-emerald-500/40">
              <Brain className="h-8 w-8 text-white" />
            </div>
          </div>
          <CardTitle className="text-2xl" data-testid="text-login-title">Welcome Back</CardTitle>
          <CardDescription>
            Sign in to <span className="font-medium bg-gradient-to-r from-emerald-600 to-green-600 dark:from-emerald-400 dark:to-green-500 bg-clip-text text-transparent">ClassIntel AI</span>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email or Username</Label>
              <Input
                id="email"
                type="text"
                placeholder="admin@edu.com or devesh@college.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                data-testid="input-email"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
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
              className="w-full"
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

          <div className="mt-6 text-center text-sm">
            <span className="text-muted-foreground">Don&apos;t have an account? </span>
            <Link href="/signup" className="text-primary hover:underline" data-testid="link-signup">
              Sign up
            </Link>
          </div>

          <div className="mt-6 p-4 glass rounded-lg space-y-3">
            <p className="text-xs text-muted-foreground text-center font-semibold">
              Quick-Fill Demo Accounts
            </p>
            <div className="grid grid-cols-3 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs h-8"
                onClick={() => fillDemoCredentials("devesh@college.edu", "student123")}
              >
                Student
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs h-8"
                onClick={() => fillDemoCredentials("shweta.kaushik@college.edu", "teacher123")}
              >
                Teacher
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs h-8"
                onClick={() => fillDemoCredentials("admin@edu.com", "admin123")}
              >
                Admin
              </Button>
            </div>
            <div className="space-y-0.5 text-[11px] text-muted-foreground text-center">
              <p><span className="font-medium text-foreground">Student:</span> devesh@college.edu / student123</p>
              <p><span className="font-medium text-foreground">Teacher:</span> shweta.kaushik@college.edu / teacher123</p>
              <p><span className="font-medium text-foreground">Admin:</span> admin@edu.com / admin123</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
