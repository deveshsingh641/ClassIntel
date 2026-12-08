import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Sparkles, TrendingUp, Users, Star } from "lucide-react";

interface RatingBucket {
  rating: number;
  count: number;
}

interface TeacherInsightsPanelProps {
  totalFeedback: number;
  averageRating: number;
  uniqueStudents: number;
  ratingDistribution: RatingBucket[];
}

export function TeacherInsightsPanel({
  totalFeedback,
  averageRating,
  uniqueStudents,
  ratingDistribution = [],
}: TeacherInsightsPanelProps) {
  const fiveStarCount = (ratingDistribution || []).find((r) => r.rating === 5)?.count ?? 0;
  const highRatingCount = (ratingDistribution || [])
    .filter((r) => r.rating >= 4)
    .reduce((sum, r) => sum + r.count, 0);

  const highRatingPercent = totalFeedback > 0 ? Math.round((highRatingCount / totalFeedback) * 100) : 0;

  let summaryLabel = "Building momentum";
  if (averageRating >= 4.5) summaryLabel = "Outstanding student satisfaction";
  else if (averageRating >= 4) summaryLabel = "Strong positive feedback";
  else if (averageRating >= 3) summaryLabel = "Solid but room to grow";
  else if (totalFeedback > 0) summaryLabel = "Needs focused improvement";

  return (
    <Card className="relative overflow-hidden border border-primary/20 bg-gradient-to-br from-background/60 via-background to-primary/5">
      <div className="pointer-events-none absolute -right-24 -top-24 h-56 w-56 rounded-full bg-primary/20 blur-3xl" />
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg font-semibold">
          <Sparkles className="h-5 w-5 text-primary" />
          Teacher Insights
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="text-muted-foreground">
          {totalFeedback === 0
            ? "You have not received any feedback yet. Once students start sharing their thoughts, you'll see personalized insights here."
            : summaryLabel + "."}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg border border-primary/25 bg-muted/60 dark:bg-black/25 px-3 py-2 flex items-center gap-2">
            <Star className="h-4 w-4 text-yellow-400" />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Average Rating</p>
              <p className="font-semibold text-sm">{averageRating.toFixed(1)} / 5</p>
            </div>
          </div>
          <div className="rounded-lg border border-primary/25 bg-muted/60 dark:bg-black/25 px-3 py-2 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-400" />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">High Ratings (4★+)</p>
              <p className="font-semibold text-sm">{highRatingPercent}% of feedback</p>
            </div>
          </div>
          <div className="rounded-lg border border-primary/25 bg-muted/60 dark:bg-black/25 px-3 py-2 flex items-center gap-2">
            <Users className="h-4 w-4 text-sky-400" />
            <div>
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Unique Students</p>
              <p className="font-semibold text-sm">{uniqueStudents}</p>
            </div>
          </div>
        </div>

        {totalFeedback > 0 && (
          <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
            <li>
              • You have received <span className="font-semibold">{totalFeedback}</span> feedback entries so far.
            </li>
            <li>
              • <span className="font-semibold">{fiveStarCount}</span> of those are 5-star ratings.
            </li>
            <li>
              • Keep encouraging students to leave detailed comments to unlock deeper AI-powered insights.
            </li>
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
