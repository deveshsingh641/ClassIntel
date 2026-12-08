import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { TrendingUp, BarChart3, PieChart as PieChartIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import type { Teacher } from "@shared/schema";

const COLORS = ["#10b981", "#3b82f6", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4"];

const tooltipStyle = {
  backgroundColor: "hsl(var(--popover))",
  borderColor: "hsl(var(--border))",
  color: "hsl(var(--popover-foreground))",
  borderRadius: "8px",
};

export function EnhancedAnalytics({ className }: { className?: string }) {
  const teachersQuery = useQuery<Teacher[]>({
    queryKey: ["/api/teachers"],
  });
  const teachers: Teacher[] = Array.isArray(teachersQuery.data) ? teachersQuery.data : [];
  const isLoading = teachersQuery.isLoading;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const ratedTeachers = teachers.filter((t) => (t.totalFeedback || 0) > 0 && (t.averageRating || 0) > 0);

  // Rating Distribution Chart (excludes unrated teachers from 1-star bucket and includes 5.0!)
  const ratingDistribution = [
    { name: "5 Stars", count: ratedTeachers.filter((t) => (t.averageRating || 0) >= 4.5 && (t.averageRating || 0) <= 5).length },
    { name: "4 Stars", count: ratedTeachers.filter((t) => (t.averageRating || 0) >= 3.5 && (t.averageRating || 0) < 4.5).length },
    { name: "3 Stars", count: ratedTeachers.filter((t) => (t.averageRating || 0) >= 2.5 && (t.averageRating || 0) < 3.5).length },
    { name: "2 Stars", count: ratedTeachers.filter((t) => (t.averageRating || 0) >= 1.5 && (t.averageRating || 0) < 2.5).length },
    { name: "1 Star", count: ratedTeachers.filter((t) => (t.averageRating || 0) > 0 && (t.averageRating || 0) < 1.5).length },
  ];

  // Department Performance (feedback-weighted average)
  const departmentData = teachers.reduce((acc, teacher) => {
    const dept = teacher.department || "Unknown";
    const fbCount = teacher.totalFeedback || 0;
    if (!acc[dept]) {
      acc[dept] = { department: dept, ratingSum: 0, totalFeedback: 0 };
    }
    acc[dept].ratingSum += (teacher.averageRating || 0) * fbCount;
    acc[dept].totalFeedback += fbCount;
    return acc;
  }, {} as Record<string, { department: string; ratingSum: number; totalFeedback: number }>);

  const departmentChartData = Object.values(departmentData)
    .filter((dept) => dept.totalFeedback > 0)
    .map((dept) => ({
      department: dept.department.length > 22 ? `${dept.department.slice(0, 20)}…` : dept.department,
      fullDepartment: dept.department,
      avgRating: Number((dept.ratingSum / dept.totalFeedback).toFixed(2)),
      totalFeedback: dept.totalFeedback,
    }));

  // Top 10 Teachers by Rating
  const topTeachers = [...ratedTeachers]
    .sort((a, b) => (b.averageRating || 0) - (a.averageRating || 0) || (b.totalFeedback || 0) - (a.totalFeedback || 0))
    .slice(0, 10)
    .map((t) => ({
      name: t.name.split(" ")[0],
      rating: Number((t.averageRating || 0).toFixed(2)),
      feedback: t.totalFeedback || 0,
    }));

  return (
    <div className={className}>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Rating Distribution */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary" />
              Rating Distribution
            </CardTitle>
          </CardHeader>
          <CardContent>
            {ratedTeachers.length === 0 ? (
              <div className="h-[300px] flex items-center justify-center text-sm text-muted-foreground">
                No rated teachers yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={ratingDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                  <Bar dataKey="count" name="Teachers" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Department Performance */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PieChartIcon className="h-5 w-5 text-primary" />
              Department Feedback Share
            </CardTitle>
          </CardHeader>
          <CardContent>
            {departmentChartData.length === 0 ? (
              <div className="h-[300px] flex items-center justify-center text-sm text-muted-foreground">
                No department feedback yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={departmentChartData}
                    cx="50%"
                    cy="46%"
                    innerRadius={45}
                    outerRadius={78}
                    paddingAngle={3}
                    dataKey="totalFeedback"
                    nameKey="department"
                  >
                    {departmentChartData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: any, _name: any, props: any) => [
                      `${val} reviews (Avg ${props?.payload?.avgRating ?? 0}/5)`,
                      props?.payload?.fullDepartment || "Department",
                    ]}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Top Teachers Comparison */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" />
              Top 10 Teachers Comparison
            </CardTitle>
          </CardHeader>
          <CardContent>
            {topTeachers.length === 0 ? (
              <div className="h-[300px] flex items-center justify-center text-sm text-muted-foreground">
                No teacher comparisons available yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={topTeachers}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                  <YAxis yAxisId="left" domain={[0, 5]} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                  <YAxis yAxisId="right" orientation="right" allowDecimals={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend />
                  <Line yAxisId="left" type="monotone" dataKey="rating" stroke="#10b981" strokeWidth={2.5} name="Avg Rating (0-5)" />
                  <Line yAxisId="right" type="monotone" dataKey="feedback" stroke="#3b82f6" strokeWidth={2} name="Feedback Count" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

