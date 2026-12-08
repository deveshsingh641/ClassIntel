import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { escapeCsvCell } from "@/components/ExportButton";
import { ProgressBar } from "@/components/ProgressBar";
import { apiRequest } from "@/lib/queryClient";
import { FeedbackForm } from "@/components/FeedbackForm";
import { FeedbackDetailModal } from "@/components/FeedbackDetailModal";

const mockAuthState: { user: { id: string; email: string; name: string; role: "student" | "teacher" | "admin" } | null } = {
  user: { id: "stu-1", email: "stu@edu.com", name: "Student One", role: "student" },
};

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: mockAuthState.user,
    token: "mock-token",
    isAuthenticated: Boolean(mockAuthState.user),
    isLoading: false,
    login: vi.fn(),
    signup: vi.fn(),
    logout: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("frontend components & helpers", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("neutralizes spreadsheet formula injection in CSV export cells", () => {
    expect(escapeCsvCell("=CMD()")).toBe(`"'=CMD()"`);
    expect(escapeCsvCell("+1+1")).toBe(`"'+1+1"`);
    expect(escapeCsvCell("-2+3")).toBe(`"'-2+3"`);
    expect(escapeCsvCell("@SUM(A1)")).toBe(`"'@SUM(A1)"`);
    expect(escapeCsvCell('Great "clear" lecture')).toBe(`"Great ""clear"" lecture"`);
  });

  it("clamps ProgressBar percentages safely including max=0 and overflow", () => {
    const { rerender } = render(<ProgressBar value={50} max={0} label="Zero Max" />);
    expect(screen.getByText("0%")).toBeInTheDocument();

    rerender(<ProgressBar value={150} max={100} label="Overflow" />);
    expect(screen.getByText("100%")).toBeInTheDocument();

    rerender(<ProgressBar value={-25} max={100} label="Negative" />);
    expect(screen.getByText("0%")).toBeInTheDocument();
  });

  it("sends falsy JSON payloads and throws parsed API error messages in apiRequest", async () => {
    localStorage.setItem("token", "abc-jwt");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "Content-Type": "application/json" } })
    );

    await apiRequest("POST", "/api/test-falsy", false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, init] = fetchSpy.mock.calls[0];
    expect(init?.body).toBe("false");
    expect((init?.headers as Record<string, string>)["Authorization"]).toBe("Bearer abc-jwt");

    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Validation failed" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(apiRequest("POST", "/api/test-err", { x: 1 })).rejects.toThrow("Validation failed");
  });

  it("disables FeedbackForm submit until a rating is selected and omits Submit Anyway bypass", () => {
    const onSubmit = vi.fn();
    renderWithQuery(
      <FeedbackForm
        teacher={{
          id: "t-1",
          name: "Prof. Test",
          department: "CS",
          subject: "Algorithms",
          averageRating: 4.5,
          totalFeedback: 10,
        }}
        open={true}
        onOpenChange={vi.fn()}
        onSubmit={onSubmit}
      />
    );

    const submitBtn = screen.getByTestId("button-submit-feedback");
    expect(submitBtn).toBeDisabled();
    expect(screen.queryByText(/Submit Anyway/i)).not.toBeInTheDocument();
    fireEvent.click(submitBtn);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("gates FeedbackDetailModal AI Analysis and Acknowledge actions by role and ownership", () => {
    const sampleFeedback: any = {
      id: "fb-1",
      teacherId: "t-1",
      studentId: "other-student",
      studentName: "Other Student",
      isAnonymous: false,
      rating: 4,
      comment: "Well structured class",
      createdAt: new Date().toISOString(),
    };

    mockAuthState.user = { id: "stu-1", email: "stu@edu.com", name: "Student One", role: "student" };
    const { rerender } = renderWithQuery(
      <FeedbackDetailModal feedback={sampleFeedback} isOpen={true} onClose={vi.fn()} />
    );
    expect(screen.queryByRole("button", { name: /Analyze with AI/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Acknowledge/i })).not.toBeInTheDocument();

    mockAuthState.user = { id: "tea-1", email: "tea@edu.com", name: "Teacher", role: "teacher" };
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <FeedbackDetailModal feedback={sampleFeedback} isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );
    expect(screen.getByRole("button", { name: /Analyze with AI/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Acknowledge/i })).toBeInTheDocument();
  });
});
