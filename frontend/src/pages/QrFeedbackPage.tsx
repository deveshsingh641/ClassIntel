import { useEffect, useState } from "react";
import { useRoute } from "wouter";
import { withApiBase } from "@/lib/queryClient";
import { Star, CheckCircle2, GraduationCap } from "lucide-react";

interface ApiError {
  error?: string;
}

interface TeacherInfo {
  id: string;
  name: string;
  subject: string;
  department: string;
}

export default function QrFeedbackPage() {
  const [match, params] = useRoute("/qr-feedback/:teacherId");
  const teacherId = params?.teacherId || "";

  const [teacher, setTeacher] = useState<TeacherInfo | null>(null);
  const [teacherStatus, setTeacherStatus] = useState<"loading" | "found" | "not_found">("loading");
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!teacherId) return;
    let cancelled = false;
    setTeacherStatus("loading");
    fetch(withApiBase(`/api/teachers/${teacherId}`))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data && data.name) {
          setTeacher(data);
          setTeacherStatus("found");
        } else {
          setTeacherStatus("not_found");
        }
      })
      .catch(() => {
        if (!cancelled) setTeacherStatus("not_found");
      });
    return () => {
      cancelled = true;
    };
  }, [teacherId]);

  useEffect(() => {
    setError(null);
  }, [rating, comment]);

  if (!match || !teacherId || teacherStatus === "not_found") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="text-center px-4 max-w-md space-y-2">
          <h1 className="text-2xl font-bold">Invalid or Expired QR Link</h1>
          <p className="text-muted-foreground text-sm">
            {teacherStatus === "not_found"
              ? "This faculty evaluation profile could not be found."
              : "This feedback link is not valid."}
          </p>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rating) {
      setError("Please select a rating before submitting.");
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      const res = await fetch(withApiBase(`/api/qr-feedback/${teacherId}`), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          rating,
          comment: comment.trim() || undefined,
        }),
        credentials: "include",
      });

      if (!res.ok) {
        const data: ApiError = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to submit feedback. Please try again.");
      }

      setSuccess(true);
    } catch (err: any) {
      setError(err?.message || "Failed to submit feedback. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="rounded-xl border border-border bg-card p-6 sm:p-8 max-w-md w-full text-center space-y-3 shadow-sm">
          <div className="mx-auto h-11 w-11 rounded-full bg-primary/10 flex items-center justify-center">
            <CheckCircle2 className="h-6 w-6 text-primary" />
          </div>
          <h1 className="text-2xl font-bold">Thank you!</h1>
          <p className="text-muted-foreground text-sm">
            Your anonymous feedback{teacher ? ` for ${teacher.name}` : ""} has been recorded.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="rounded-xl border border-border bg-card p-6 sm:p-8 max-w-md w-full shadow-sm">
        <div className="text-center mb-6 space-y-2">
          <div className="mx-auto h-10 w-10 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
            <GraduationCap className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">Quick Lecture Feedback</h1>
          {teacher ? (
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-foreground">{teacher.name}</p>
              <p className="text-xs text-muted-foreground">
                {teacher.subject} &bull; {teacher.department}
              </p>
            </div>
          ) : (
            <p className="text-muted-foreground text-xs">
              Anonymous 10-second classroom feedback — no login required.
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2.5">
            <p className="text-sm font-medium text-foreground text-center">How was this lecture?</p>
            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => {
                const selected = rating !== null && star <= rating;
                return (
                  <button
                    key={star}
                    type="button"
                    aria-label={`Rate ${star} stars`}
                    onClick={() => setRating(star)}
                    className={`w-11 h-11 rounded-xl flex items-center justify-center border transition-all ${
                      selected
                        ? "bg-amber-500/15 border-amber-500/50 text-amber-500 scale-105"
                        : "bg-background text-muted-foreground border-input hover:bg-muted"
                    }`}
                  >
                    <Star className={`h-5 w-5 ${selected ? "fill-amber-500 text-amber-500" : ""}`} />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="comment" className="text-sm font-medium text-foreground">
              Optional comment
            </label>
            <textarea
              id="comment"
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, 300))}
              className="w-full min-h-[90px] rounded-md border border-input bg-background px-3 py-2 text-sm resize-none"
              placeholder="In one short sentence, what stood out or could be better?"
            />
            <p className="text-xs text-muted-foreground text-right">{comment.length}/300</p>
          </div>

          {error && (
            <p className="text-sm text-destructive text-center">{error}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors"
          >
            {submitting ? "Submitting..." : "Submit Anonymous Feedback"}
          </button>
        </form>
      </div>
    </div>
  );
}
