import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Brain,
  Loader2,
  Target,
} from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

interface RatingPrediction {
  hasEnoughData?: boolean;
  predictedRating: number | null;
  trend: "improving" | "declining" | "stable";
  confidence: number;
  reasoning: string;
}

interface AIPredictiveTrendProps {
  teacherId: string;
}

const trendConfig = {
  improving: {
    icon: TrendingUp,
    color: "text-teal-600 dark:text-teal-400",
    bg: "from-muted/40 to-muted/20",
    border: "border-border",
    badge: "bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20",
    label: "Improving",
  },
  declining: {
    icon: TrendingDown,
    color: "text-rose-600 dark:text-rose-400",
    bg: "from-rose-500/5 to-rose-500/10",
    border: "border-rose-500/30",
    badge: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20",
    label: "Needs Attention",
  },
  stable: {
    icon: Minus,
    color: "text-primary",
    bg: "from-muted/40 to-muted/20",
    border: "border-border",
    badge: "bg-secondary text-secondary-foreground",
    label: "Stable",
  },
};

export function AIPredictiveTrend({ teacherId }: AIPredictiveTrendProps) {
  const { data: prediction, isLoading } = useQuery({
    queryKey: ["ai-predict-trend", teacherId],
    queryFn: async () => {
      try {
        const res = await apiRequest("GET", `/api/ai/predict-trend/${teacherId}`);
        return res.json() as Promise<RatingPrediction>;
      } catch {
        return null;
      }
    },
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  if (!prediction || prediction.hasEnoughData === false || prediction.predictedRating === null || prediction.predictedRating === 0) {
    return (
      <Card>
        <CardContent className="p-4 flex items-center gap-3 text-xs text-muted-foreground">
          <Brain className="h-4 w-4 text-primary shrink-0" />
          <span>{prediction?.reasoning || "Collect at least 2 feedback entries to unlock rating trend predictions."}</span>
        </CardContent>
      </Card>
    );
  }

  const config = trendConfig[prediction.trend] || trendConfig.stable;
  const TrendIcon = config.icon;
  const confidencePercent = Math.round(prediction.confidence * 100);

  return (
    <Card className={`border ${config.border} overflow-hidden`}>
      <div className={`bg-gradient-to-r ${config.bg} px-4 py-3`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-primary" />
            <span className="text-xs font-semibold">AI Rating Prediction</span>
          </div>
          <Badge variant="secondary" className={config.badge}>
            <TrendIcon className="h-3 w-3 mr-1" />
            {config.label}
          </Badge>
        </div>
      </div>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Predicted Next Month</p>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl font-bold">{prediction.predictedRating.toFixed(1)}</span>
              <span className="text-sm text-muted-foreground">/5</span>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Confidence</p>
            <div className="flex items-center gap-1">
              <div className="w-16 h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    confidencePercent >= 70
                      ? "bg-green-500"
                      : confidencePercent >= 40
                      ? "bg-amber-500"
                      : "bg-red-500"
                  }`}
                  style={{ width: `${confidencePercent}%` }}
                />
              </div>
              <span className="text-xs font-medium">{confidencePercent}%</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed">
          {prediction.reasoning}
        </p>

        <div className="flex items-center gap-1 text-[10px] text-muted-foreground pt-1 border-t">
          <Target className="h-3 w-3" />
          <span>Based on historical rating patterns</span>
        </div>
      </CardContent>
    </Card>
  );
}
