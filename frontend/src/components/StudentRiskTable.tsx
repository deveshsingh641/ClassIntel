import { Fragment, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, ChevronDown, ChevronUp, ShieldAlert, ShieldCheck, User, X } from "lucide-react";

interface StudentRisk {
  studentName: string;
  studentId?: string;
  riskLevel: "high" | "medium" | "low";
  riskScore: number;
  safetyScore: number;
  riskColor: string;
  components: {
    attendance: { value: number };
    marks: { value: number };
    sentiment: { value: number };
    engagement: { value: number };
  };
  factors: { factor: string; severity: string; value: string }[];
  recommendations: string[];
}

interface RiskData {
  students: StudentRisk[];
  summary: {
    total: number;
    highRisk: number;
    mediumRisk: number;
    lowRisk: number;
    highRiskPercent: number;
    mediumRiskPercent: number;
    lowRiskPercent: number;
  };
}

interface StudentRiskTableProps {
  teacherId: string;
}

export function StudentRiskTable({ teacherId }: StudentRiskTableProps) {
  const { toast } = useToast();
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newStudents, setNewStudents] = useState<{ name: string; attendance: string; marks: string; engagementScore: string }[]>([
    { name: "", attendance: "75", marks: "50", engagementScore: "65" },
  ]);

  const { data: riskData, isLoading, isError } = useQuery<RiskData>({
    queryKey: [`/api/intelligence/risk/${teacherId}`],
  });

  const predictMutation = useMutation({
    mutationFn: async (students: any[]) => {
      const res = await apiRequest("POST", `/api/intelligence/risk/${teacherId}`, { students });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/intelligence/risk/${teacherId}`] });
      setShowAddForm(false);
      setNewStudents([{ name: "", attendance: "75", marks: "50", engagementScore: "65" }]);
      toast({ title: "Risk assessment updated" });
    },
    onError: (err: Error) => {
      toast({ title: "Prediction failed", description: err.message, variant: "destructive" });
    },
  });

  const syncCohortMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("GET", "/api/performance/all");
      const perfs: any[] = await res.json();
      if (!Array.isArray(perfs) || perfs.length === 0) {
        throw new Error("No evaluated student performance records found yet.");
      }
      const mapped = perfs.map((p) => ({
        name: p.studentName || "Student",
        attendance: Number(p.attendance ?? 75),
        marks: Number(p.quizAverage ?? 50),
        engagementScore: Number(p.engagementScore ?? 50),
      }));
      const saveRes = await apiRequest("POST", `/api/intelligence/risk/${teacherId}`, { students: mapped });
      return saveRes.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: [`/api/intelligence/risk/${teacherId}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats/public"] });
      toast({
        title: "Cohort synced",
        description: `Evaluated ${data.count ?? 0} students from live attendance, quiz, and engagement telemetry.`,
      });
    },
    onError: (err: Error) => {
      toast({ title: "Sync failed", description: err.message, variant: "destructive" });
    },
  });

  const addStudentRow = () => {
    setNewStudents([...newStudents, { name: "", attendance: "75", marks: "50", engagementScore: "65" }]);
  };

  const removeStudentRow = (idx: number) => {
    setNewStudents((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateStudent = (idx: number, field: string, value: string) => {
    const updated = [...newStudents];
    (updated[idx] as any)[field] = value;
    setNewStudents(updated);
  };

  const submitPrediction = () => {
    const valid = newStudents.filter(s => s.name.trim());
    if (valid.length === 0) {
      toast({
        title: "Missing student data",
        description: "Please enter at least one student name.",
        variant: "destructive",
      });
      return;
    }
    predictMutation.mutate(
      valid.map(s => {
        const parsedAtt = parseFloat(s.attendance);
        const parsedMarks = parseFloat(s.marks);
        const parsedEng = parseFloat(s.engagementScore);
        return {
          name: s.name.trim(),
          attendance: Number.isFinite(parsedAtt) ? parsedAtt : 75,
          marks: Number.isFinite(parsedMarks) ? parsedMarks : 50,
          engagementScore: Number.isFinite(parsedEng) ? parsedEng : 50,
        };
      })
    );
  };

  const getRiskIcon = (level: string) => {
    switch (level) {
      case "high": return <ShieldAlert className="h-4 w-4 text-red-500" />;
      case "medium": return <AlertTriangle className="h-4 w-4 text-amber-500" />;
      default: return <ShieldCheck className="h-4 w-4 text-green-500" />;
    }
  };

  const getRiskBadge = (level: string) => {
    const variants: Record<string, "destructive" | "secondary" | "default"> = {
      high: "destructive", medium: "secondary", low: "default",
    };
    return <Badge variant={variants[level] || "default"}>{level.toUpperCase()}</Badge>;
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Student Risk Evaluation
            </CardTitle>
            <CardDescription>AI-powered student risk assessment</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => syncCohortMutation.mutate()}
              disabled={syncCohortMutation.isPending}
            >
              {syncCohortMutation.isPending ? "Syncing..." : "Sync Live Cohort"}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setShowAddForm(!showAddForm)}>
              {showAddForm ? "Cancel" : "+ Add Students"}
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {/* Add Students Form */}
        {showAddForm && (
          <div className="mb-6 p-4 border rounded-lg bg-muted/50 space-y-3">
            <p className="text-sm font-medium">Enter student data for risk prediction:</p>
            <div className="hidden sm:grid grid-cols-4 gap-2 text-[11px] font-medium text-muted-foreground px-0.5 pr-10">
              <span>Student Name</span>
              <span>Attendance %</span>
              <span>Marks %</span>
              <span>Engagement %</span>
            </div>
            {newStudents.map((s, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 flex-1">
                  <Input
                    placeholder="Student name"
                    value={s.name}
                    onChange={e => updateStudent(idx, "name", e.target.value)}
                  />
                  <Input
                    placeholder="Attendance %"
                    type="number"
                    min="0"
                    max="100"
                    value={s.attendance}
                    onChange={e => updateStudent(idx, "attendance", e.target.value)}
                  />
                  <Input
                    placeholder="Marks %"
                    type="number"
                    min="0"
                    max="100"
                    value={s.marks}
                    onChange={e => updateStudent(idx, "marks", e.target.value)}
                  />
                  <Input
                    placeholder="Engagement %"
                    type="number"
                    min="0"
                    max="100"
                    value={s.engagementScore}
                    onChange={e => updateStudent(idx, "engagementScore", e.target.value)}
                  />
                </div>
                {newStudents.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                    onClick={() => removeStudentRow(idx)}
                    aria-label={`Remove student row ${idx + 1}`}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={addStudentRow}>+ Add Row</Button>
              <Button size="sm" onClick={submitPrediction} disabled={predictMutation.isPending}>
                {predictMutation.isPending ? "Predicting..." : "🧠 Predict Risk"}
              </Button>
            </div>
          </div>
        )}

        {/* Summary Cards */}
        {riskData?.summary && riskData.summary.total > 0 && (
          <div className="grid grid-cols-3 gap-3 mb-4">
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 text-center">
              <p className="text-2xl font-bold text-red-600">{riskData.summary.highRisk}</p>
              <p className="text-xs text-red-600/80">High Risk</p>
            </div>
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-center">
              <p className="text-2xl font-bold text-amber-600">{riskData.summary.mediumRisk}</p>
              <p className="text-xs text-amber-600/80">Medium Risk</p>
            </div>
            <div className="p-3 rounded-lg bg-green-50 dark:bg-green-950/30 text-center">
              <p className="text-2xl font-bold text-green-600">{riskData.summary.lowRisk}</p>
              <p className="text-xs text-green-600/80">Low Risk</p>
            </div>
          </div>
        )}

        {/* Risk Table */}
        {isLoading ? (
          <div className="text-center py-8 text-muted-foreground animate-pulse">Loading risk data...</div>
        ) : isError ? (
          <div className="text-center py-8 text-destructive text-sm">Failed to load risk assessments.</div>
        ) : !riskData?.students?.length ? (
          <div className="text-center py-8 text-muted-foreground">
            <User className="h-12 w-12 mx-auto mb-3 opacity-30" />
            <p>No risk assessments yet. Add students above to get started.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="text-left py-2 px-2">Student</th>
                  <th className="text-center py-2 px-2">Risk</th>
                  <th className="text-center py-2 px-2">Score</th>
                  <th className="text-center py-2 px-2">Attendance</th>
                  <th className="text-center py-2 px-2">Marks</th>
                  <th className="text-center py-2 px-2"></th>
                </tr>
              </thead>
              <tbody>
                {riskData.students.map((student, idx) => (
                  <Fragment key={student.studentName || idx}>
                    <tr
                      className="border-b hover:bg-muted/50 cursor-pointer transition-colors"
                      onClick={() => setExpandedRow(expandedRow === student.studentName ? null : student.studentName)}
                    >
                      <td className="py-2.5 px-2 flex items-center gap-2">
                        {getRiskIcon(student.riskLevel)}
                        <span className="font-medium">{student.studentName}</span>
                      </td>
                      <td className="text-center py-2.5 px-2">{getRiskBadge(student.riskLevel)}</td>
                      <td className="text-center py-2.5 px-2">
                        <span
                          className="font-mono font-bold"
                          style={{ color: student.riskColor }}
                        >
                          {student.riskScore}
                        </span>
                      </td>
                      <td className="text-center py-2.5 px-2">{student.components?.attendance?.value ?? "-"}%</td>
                      <td className="text-center py-2.5 px-2">{student.components?.marks?.value ?? "-"}%</td>
                      <td className="text-center py-2.5 px-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label={expandedRow === student.studentName ? `Collapse details for ${student.studentName}` : `Expand details for ${student.studentName}`}
                          aria-expanded={expandedRow === student.studentName}
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedRow(expandedRow === student.studentName ? null : student.studentName);
                          }}
                        >
                          {expandedRow === student.studentName ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </Button>
                      </td>
                    </tr>
                    {expandedRow === student.studentName && (
                      <tr>
                        <td colSpan={6} className="px-4 py-3 bg-muted/30">
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <p className="text-xs font-semibold mb-1">Risk Factors:</p>
                              {(student.factors || []).map((f, fi) => (
                                <div key={fi} className="flex items-center gap-2 text-xs mb-1">
                                  <Badge variant={f.severity === "high" ? "destructive" : "secondary"} className="text-[10px]">
                                    {f.severity}
                                  </Badge>
                                  <span>{f.factor} ({f.value})</span>
                                </div>
                              ))}
                              {(!student.factors || student.factors.length === 0) && (
                                <p className="text-xs text-muted-foreground">No specific risk factors</p>
                              )}
                            </div>
                            <div>
                              <p className="text-xs font-semibold mb-1">Recommendations:</p>
                              <ul className="text-xs space-y-1">
                                {(student.recommendations || []).map((r, ri) => (
                                  <li key={ri} className="flex items-start gap-1">
                                    <span className="text-primary mt-0.5">•</span>
                                    <span>{r}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
