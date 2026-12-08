import { useCallback, useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { withApiBase } from "@/lib/queryClient";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Trophy, Zap, Check, Lock } from "lucide-react";
import { Confetti } from "@/components/Confetti";
import { formatDistanceToNow } from "date-fns";

function getHeaders() {
  const token = localStorage.getItem("token");
  return { Authorization: `Bearer ${token}` };
}

const rarityConfig = {
  common:    { label: "Common",    color: "from-slate-400 to-slate-500",   glow: "shadow-slate-500/15" },
  uncommon:  { label: "Uncommon",  color: "from-blue-400 to-indigo-500",   glow: "shadow-blue-500/20" },
  rare:      { label: "Rare",      color: "from-indigo-400 to-violet-500", glow: "shadow-indigo-500/25" },
  legendary: { label: "Legendary", color: "from-amber-400 to-orange-500",  glow: "shadow-amber-500/30" },
};

function AchievementCard({ achievement }: { achievement: any }) {
  const rarity = rarityConfig[achievement.rarity as keyof typeof rarityConfig] || rarityConfig.common;
  const unlockedDate = achievement.unlockedAt ? new Date(achievement.unlockedAt) : null;
  const unlockedRel =
    unlockedDate && !isNaN(unlockedDate.getTime())
      ? formatDistanceToNow(unlockedDate, { addSuffix: true })
      : null;

  return (
    <div className={`relative group rounded-2xl p-[1px] transition-all duration-300 ${achievement.unlocked ? `bg-gradient-to-br ${rarity.color} shadow-lg ${rarity.glow}` : "bg-border"}`}>
      <div className={`rounded-2xl p-5 h-full flex flex-col items-center text-center gap-3 ${achievement.unlocked ? "bg-card" : "bg-card/80"}`}>
        {!achievement.unlocked && (
          <div className="absolute inset-0 rounded-2xl bg-background/60 backdrop-blur-[2px] flex items-center justify-center z-10">
            <Lock className="h-6 w-6 text-muted-foreground/40" />
          </div>
        )}
        {/* Icon */}
        <div className={`text-4xl transition-transform group-hover:scale-110 duration-200 ${!achievement.unlocked ? "grayscale opacity-40" : ""}`}>
          {achievement.icon}
        </div>
        {/* Rarity badge */}
        <Badge variant="outline" className={`text-[10px] ${achievement.unlocked ? `bg-gradient-to-r ${rarity.color} bg-clip-text text-transparent border-0` : "text-muted-foreground"}`}>
          {rarity.label}
        </Badge>
        <div>
          <p className={`font-semibold text-sm mb-0.5 ${!achievement.unlocked ? "text-muted-foreground" : ""}`}>{achievement.title}</p>
          <p className="text-[11px] text-muted-foreground leading-tight">{achievement.description}</p>
        </div>
        {achievement.unlocked && unlockedRel && (
          <p className="text-[10px] text-muted-foreground/60">
            Unlocked {unlockedRel}
          </p>
        )}
        {achievement.unlocked && (
          <div className="absolute top-2 right-2 h-5 w-5 rounded-full bg-emerald-500 flex items-center justify-center">
            <Check className="h-3 w-3 text-white" />
          </div>
        )}
      </div>
    </div>
  );
}

export default function AchievementsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [showConfetti, setShowConfetti] = useState(false);

  const { data: achievements = [], isLoading, isError, refetch } = useQuery<any[]>({
    queryKey: ["/api/achievements/my"],
    queryFn: async () => {
      const res = await fetch(withApiBase("/api/achievements/my"), { headers: getHeaders() });
      if (!res.ok) throw new Error("Failed to load achievements");
      return res.json();
    },
  });

  const handleConfettiComplete = useCallback(() => {
    setShowConfetti(false);
  }, []);

  const evaluateMut = useMutation({
    mutationFn: async (_manual?: boolean) => {
      const res = await fetch(withApiBase("/api/achievements/evaluate"), {
        method: "POST",
        headers: { ...getHeaders(), "Content-Type": "application/json" },
      });
      if (!res.ok) throw new Error("Evaluation failed");
      return res.json();
    },
    onSuccess: (data, manual) => {
      queryClient.invalidateQueries({ queryKey: ["/api/achievements/my"] });
      if (data.newlyUnlocked?.length > 0) {
        setShowConfetti(true);
        toast({
          title: `${data.newlyUnlocked.length} new milestone${data.newlyUnlocked.length > 1 ? "s" : ""} unlocked`,
          description: data.newlyUnlocked.map((a: any) => a.title).join(", "),
        });
      } else if (manual) {
        toast({ title: "All caught up!", description: "No new badges unlocked right now. Keep engaging!" });
      }
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  // Auto-evaluate quietly on mount for students
  useEffect(() => {
    if (user?.role === "student") evaluateMut.mutate(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role]);

  const unlocked = achievements.filter((a: any) => a.unlocked);
  const total = achievements.length;
  const progress = total > 0 ? Math.round((unlocked.length / total) * 100) : 0;

  const rarestUnlocked = unlocked.some((a: any) => a.rarity === "legendary")
    ? "Legendary"
    : unlocked.some((a: any) => a.rarity === "rare")
      ? "Rare"
      : unlocked.some((a: any) => a.rarity === "uncommon")
        ? "Uncommon"
        : unlocked.length > 0
          ? "Common"
          : "—";

  const categories = ["all", "academic", "attendance", "social", "engagement"];
  const [activeCategory, setActiveCategory] = useState("all");
  const filtered = activeCategory === "all" ? achievements : achievements.filter((a: any) => a.category === activeCategory);

  return (
    <div className="container max-w-5xl mx-auto px-4 py-8 space-y-8">
      {showConfetti && <Confetti active={showConfetti} onComplete={handleConfettiComplete} />}

      {/* Header */}
      <div className="rounded-xl p-6 border border-border bg-card shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex items-center gap-4 flex-1">
            <div className="h-12 w-12 rounded-lg border border-border bg-muted/50 flex items-center justify-center">
              <Trophy className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Achievements</h1>
              <p className="text-sm text-muted-foreground">
                {unlocked.length} of {total} badges unlocked
              </p>
              <div className="flex items-center gap-3 mt-2">
                <Progress value={progress} className="w-40 h-2" />
                <span className="text-sm font-mono font-medium text-primary">{progress}%</span>
              </div>
            </div>
          </div>
          {user?.role === "student" && (
            <Button variant="outline" className="gap-2" onClick={() => evaluateMut.mutate(true)} disabled={evaluateMut.isPending}>
              <Zap className="h-4 w-4 text-primary" />
              {evaluateMut.isPending ? "Checking..." : "Check Progress"}
            </Button>
          )}
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total Earned", value: unlocked.length },
          { label: "Remaining", value: total - unlocked.length },
          { label: "Completion", value: `${progress}%` },
          { label: "Rarest", value: rarestUnlocked },
        ].map((stat) => (
          <Card key={stat.label} className="bg-card border-border">
            <CardContent className="p-4 text-center">
              <div className="text-2xl font-bold font-mono tabular-nums text-foreground">{stat.value}</div>
              <div className="text-xs text-muted-foreground mt-1">{stat.label}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Category filters */}
      <div className="flex gap-2 flex-wrap">
        {categories.map((c) => (
          <Button key={c} variant={activeCategory === c ? "default" : "outline"} size="sm"
            onClick={() => setActiveCategory(c)}>
            {c === "all" ? "All" : c.charAt(0).toUpperCase() + c.slice(1)}
          </Button>
        ))}
      </div>

      {/* Badge Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
          {[...Array(10)].map((_, i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}
        </div>
      ) : isError ? (
        <Card className="border-destructive/30">
          <CardContent className="p-8 text-center space-y-3">
            <p className="font-medium text-destructive">Failed to load achievements.</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Try Again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
          {filtered.map((a: any) => <AchievementCard key={a.id} achievement={a} />)}
        </div>
      )}
    </div>
  );
}
