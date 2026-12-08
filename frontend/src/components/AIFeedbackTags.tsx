import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tag, Loader2 } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

interface AIFeedbackTagsProps {
  feedbackId: string;
  existingCategories?: string[];
}

const categoryColors: Record<string, string> = {
  "teaching-style": "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20",
  "content-clarity": "bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20",
  engagement: "bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20",
  pace: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20",
  assessment: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20",
  communication: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20",
  resources: "bg-orange-500/10 text-orange-700 dark:text-orange-300 border border-orange-500/20",
  support: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20",
  general: "bg-muted text-muted-foreground border border-border",
};

export function AIFeedbackTags({ feedbackId, existingCategories }: AIFeedbackTagsProps) {
  const [categories, setCategories] = useState<string[]>(existingCategories || []);
  const [hasFetched, setHasFetched] = useState(!!existingCategories?.length);

  const categorizeMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/ai/categorize-feedback/${feedbackId}`);
      return res.json() as Promise<{
        categories: string[];
        primaryCategory: string;
        confidence: number;
      }>;
    },
    onSuccess: (data) => {
      setCategories(data.categories);
      setHasFetched(true);
    },
  });

  if (!hasFetched && categories.length === 0) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="text-[11px] h-6 px-2 gap-1 text-muted-foreground hover:text-foreground"
        onClick={() => categorizeMutation.mutate()}
        disabled={categorizeMutation.isPending}
      >
        {categorizeMutation.isPending ? (
          <>
            <Loader2 className="h-3 w-3 animate-spin" />
            Tagging...
          </>
        ) : (
          <>
            <Tag className="h-3 w-3" />
            AI Tag
          </>
        )}
      </Button>
    );
  }

  if (categories.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {categories.map((cat) => {
        const badgeColor = categoryColors[cat] || categoryColors.general;
        return (
          <Badge
            key={cat}
            variant="secondary"
            className={`text-[10px] px-1.5 py-0 font-medium ${badgeColor}`}
          >
            {cat.replace(/-/g, " ")}
          </Badge>
        );
      })}
    </div>
  );
}
