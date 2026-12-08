import { useState, useEffect, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { StarRating } from "./StarRating";
import { FeedbackTemplates } from "./FeedbackTemplates";
import { BookOpen, ShieldAlert } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useToxicDetection } from "@/hooks/useToxicDetection";
import { VoiceFeedback } from "./VoiceFeedback";
import { useToast } from "@/hooks/use-toast";

export interface TeacherData {
  id: string;
  name: string;
  department: string;
  subject: string;
  averageRating: number;
  totalFeedback: number;
}

export interface RubricScores {
  clarity?: number;
  pacing?: number;
  examples?: number;
  support?: number;
}

interface FeedbackFormProps {
  teacher: TeacherData | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (
    teacherId: string,
    rating: number,
    comment: string,
    anonymous: boolean,
    doubt?: string,
    rubric?: RubricScores
  ) => void;
  isSubmitting?: boolean;
}

export function FeedbackForm({ teacher, open, onOpenChange, onSubmit, isSubmitting = false }: FeedbackFormProps) {
  const { toast } = useToast();
  const [rating, setRating] = useState(0);
  const [rubric, setRubric] = useState<RubricScores>({});
  const [comment, setComment] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [doubt, setDoubt] = useState("");
  const [isImproving, setIsImproving] = useState(false);
  const { isChecking: isToxicChecking, result: toxicResult, checkToxicity, clearResult: clearToxicResult } = useToxicDetection();

  useEffect(() => {
    if (!open) {
      setRating(0);
      setRubric({});
      setComment("");
      setIsAnonymous(false);
      setDoubt("");
      clearToxicResult();
    }
  }, [open, clearToxicResult]);

  const handleTemplateSelect = (template: string) => {
    setComment(template);
  };

  const hasRubric = Object.values(rubric).some((v) => typeof v === "number" && v >= 1);

  const handleSubmit = async () => {
    if (!teacher || rating === 0) return;

    if (comment.trim()) {
      const toxicCheck = await checkToxicity(comment);
      if (toxicCheck && toxicCheck.isToxic) {
        return;
      }
    }

    onSubmit(
      teacher.id,
      rating,
      comment,
      isAnonymous,
      doubt.trim() || undefined,
      hasRubric ? rubric : undefined
    );
  };

  const handleClose = () => {
    setRating(0);
    setRubric({});
    setComment("");
    setIsAnonymous(false);
    setDoubt("");
    clearToxicResult();
    onOpenChange(false);
  };

  const handleImproveFeedback = useCallback(async () => {
    if (!comment.trim()) return;
    try {
      setIsImproving(true);
      const res = await apiRequest("POST", "/api/ai/improve-feedback", { comment });
      const data = (await res.json()) as { improvedComment?: string };
      const improved = typeof data.improvedComment === "string" ? data.improvedComment : "";

      if (!improved || !improved.trim()) {
        toast({ title: "No suggestions", description: "Could not improve your feedback right now.", variant: "destructive" });
        return;
      }

      const normalizedImproved = improved.trim();
      if (normalizedImproved === comment.trim()) {
        toast({ title: "Looks great already", description: "Your feedback already looks clear and constructive." });
        return;
      }

      setComment(normalizedImproved.slice(0, 500));
    } catch (error: any) {
      toast({ title: "Error", description: error?.message || "Failed to improve feedback", variant: "destructive" });
    } finally {
      setIsImproving(false);
    }
  }, [comment, toast]);

  if (!teacher) return null;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="flex flex-col max-h-[90vh] gap-0 p-0 sm:max-w-lg">
          <DialogHeader className="px-6 pt-6 pb-4 flex-shrink-0 border-b">
            <DialogTitle data-testid="dialog-title-feedback">Submit Feedback</DialogTitle>
            <DialogDescription>
              Share your experience with this course
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 py-4">
            <div className="space-y-4">
              <div className="bg-muted/50 rounded-lg p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-medium" data-testid="text-teacher-feedback-name">{teacher.name}</span>
                  <Badge variant="secondary">{teacher.department}</Badge>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="doubt">Your Doubt (Optional)</Label>
                    <span className="text-xs text-muted-foreground">
                      {doubt.length}/300
                    </span>
                  </div>
                  <Textarea
                    id="doubt"
                    placeholder="Ask any question or doubt you still have about this lecture..."
                    value={doubt}
                    onChange={(e) => setDoubt(e.target.value.slice(0, 300))}
                    className="min-h-[80px] resize-none"
                  />
                </div>
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <BookOpen className="h-4 w-4" />
                  <span>{teacher.subject}</span>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Your Rating</Label>
                  <div className="flex justify-center py-2">
                    <StarRating
                      rating={rating}
                      size="lg"
                      interactive
                      onRatingChange={setRating}
                    />
                  </div>
                  {rating > 0 && (
                    <p className="text-center text-sm text-muted-foreground" data-testid="text-rating-label">
                      {rating === 1 && "Poor"}
                      {rating === 2 && "Fair"}
                      {rating === 3 && "Good"}
                      {rating === 4 && "Very Good"}
                      {rating === 5 && "Excellent"}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="comment">Your Feedback (Optional)</Label>
                    <div className="flex items-center gap-2">
                      <VoiceFeedback
                        onTranscript={(text) => setComment((prev) => (prev + " " + text).trim().slice(0, 500))}
                        disabled={isSubmitting}
                      />
                      <FeedbackTemplates onSelectTemplate={handleTemplateSelect} />
                      <span className="text-xs text-muted-foreground">
                        {comment.length}/500
                      </span>
                    </div>
                  </div>
                  <Textarea
                    id="comment"
                    placeholder="Share your thoughts about the teaching style, course content, and overall experience..."
                    value={comment}
                    onChange={(e) => setComment(e.target.value.slice(0, 500))}
                    className="min-h-[120px] resize-none"
                    data-testid="input-feedback-comment"
                  />
                  <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-medium text-foreground">Course Rubric Criteria (Optional)</Label>
                      <span className="text-[11px] text-muted-foreground">1 = Poor · 5 = Excellent</span>
                    </div>
                    <div className="space-y-2">
                      {(
                        [
                          { key: "clarity", label: "Concept Clarity" },
                          { key: "pacing", label: "Lecture Pacing" },
                          { key: "examples", label: "Practical Examples" },
                          { key: "support", label: "Doubt Resolution" },
                        ] as const
                      ).map((criterion) => (
                        <div key={criterion.key} className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-muted-foreground">{criterion.label}</span>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <button
                                key={n}
                                type="button"
                                onClick={() =>
                                  setRubric((prev) => ({
                                    ...prev,
                                    [criterion.key]: prev[criterion.key] === n ? undefined : n,
                                  }))
                                }
                                className={`h-6 w-6 rounded border text-[11px] font-mono transition-colors ${
                                  rubric[criterion.key] === n
                                    ? "bg-primary text-primary-foreground border-primary"
                                    : "bg-background text-muted-foreground border-border hover:border-primary/40"
                                }`}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end mt-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="text-xs"
                      onClick={handleImproveFeedback}
                      disabled={isImproving || !comment.trim()}
                    >
                      {isImproving ? "Improving..." : "Improve my feedback with AI"}
                    </Button>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <div className="flex items-center gap-2">
                    <input
                      id="anonymous"
                      type="checkbox"
                      className="h-4 w-4 rounded border border-input"
                      checked={isAnonymous}
                      onChange={(e) => setIsAnonymous(e.target.checked)}
                    />
                    <Label htmlFor="anonymous" className="text-sm">
                      Submit anonymously
                    </Label>
                  </div>
                  <p className="text-xs text-muted-foreground max-w-xs text-right">
                    Your name is hidden from teachers, but the system may still use your account to prevent duplicate feedback.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 px-6 py-4 border-t flex-shrink-0">
            {toxicResult && toxicResult.isToxic && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800">
                <ShieldAlert className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
                <div className="flex-1">
                  <p className="text-xs font-semibold text-red-700 dark:text-red-400">
                    AI Content Warning
                  </p>
                  <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">
                    {toxicResult.reason || "Your feedback may contain inappropriate language."}{" "}
                    Please revise for a constructive tone, or submit anyway.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2 text-xs h-7 border-red-300 text-red-700 hover:bg-red-100 dark:border-red-700 dark:text-red-400"
                    onClick={() => {
                      if (!teacher) return;
                      clearToxicResult();
                      onSubmit(
                        teacher.id,
                        rating,
                        comment,
                        isAnonymous,
                        doubt.trim() || undefined,
                        hasRubric ? rubric : undefined
                      );
                    }}
                  >
                    Submit Anyway
                  </Button>
                </div>
              </div>
            )}
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={handleClose} data-testid="button-cancel-feedback">
                Cancel
              </Button>
              <Button
                onClick={handleSubmit}
                disabled={rating === 0 || isSubmitting || isToxicChecking}
                data-testid="button-submit-feedback"
              >
                {isToxicChecking ? "Checking..." : isSubmitting ? "Submitting..." : "Submit Feedback"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
  );
}
