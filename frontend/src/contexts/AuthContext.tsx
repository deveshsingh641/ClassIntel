import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { withApiBase, getApiBaseUrl, queryClient } from "@/lib/queryClient";

export type UserRole = "student" | "teacher" | "admin";

export interface User {
  id: string;
  email: string;
  role: UserRole;
  name: string;
  department?: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (data: SignupData) => Promise<void>;
  logout: () => void;
  isLoading: boolean;
}

interface SignupData {
  name: string;
  email: string;
  password: string;
  role?: "student";
  department?: string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const isDev = import.meta.env.DEV;

  useEffect(() => {
    let cancelled = false;

    const initAuth = async () => {
      const base = getApiBaseUrl();
      if (isDev) {
        console.log("[auth] API base:", base || "(relative /api)");
      }
      
      const token = localStorage.getItem("token");
      const storedUser = localStorage.getItem("user");

      if (!token || !storedUser) {
        if (!cancelled) {
          setUser(null);
          setIsLoading(false);
        }
        return;
      }

      const MAX_RETRIES = 3;
      const RETRY_DELAY = 1500;

      for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        if (cancelled) return;
        try {
          const response = await fetch(withApiBase("/api/auth/me"), {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            credentials: "include",
          });

          if (response.ok) {
            const freshUser = await response.json();
            localStorage.setItem("user", JSON.stringify(freshUser));
            if (!cancelled) {
              setUser(freshUser);
              setIsLoading(false);
            }
            return;
          }

          if (response.status === 401 || response.status === 403 || response.status === 404) {
            localStorage.removeItem("token");
            localStorage.removeItem("user");
            queryClient.clear();
            if (!cancelled) {
              setUser(null);
              setIsLoading(false);
            }
            return;
          }
        } catch (networkError) {
          if (isDev) {
            console.warn(
              `Auth check network error (attempt ${attempt + 1}/${MAX_RETRIES + 1}):`,
              networkError
            );
          }
        }

        if (attempt < MAX_RETRIES) {
          await new Promise((r) => setTimeout(r, RETRY_DELAY));
        }
      }

      if (!cancelled) {
        try {
          setUser(JSON.parse(storedUser));
        } catch {
          setUser(null);
        }
        setIsLoading(false);
      }
    };

    initAuth();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const response = await fetch(withApiBase("/api/auth/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        credentials: "include",
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || `Login failed (HTTP ${response.status})`);
      }

      const data = await response.json();
      queryClient.clear();
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      setUser(data.user);
    } finally {
      setIsLoading(false);
    }
  };

  const signup = async (data: SignupData) => {
    setIsLoading(true);
    try {
      const response = await fetch(withApiBase("/api/auth/signup"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });

      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || `Signup failed (HTTP ${response.status})`);
      }

      const result = await response.json();
      queryClient.clear();
      localStorage.setItem("token", result.token);
      localStorage.setItem("user", JSON.stringify(result.user));
      setUser(result.user);
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    const token = localStorage.getItem("token");
    if (token) {
      void fetch(withApiBase("/api/auth/logout"), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        credentials: "include",
      }).catch(() => {});
    }
    setUser(null);
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    queryClient.clear();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        login,
        signup,
        logout,
        isLoading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
