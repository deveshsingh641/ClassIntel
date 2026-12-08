import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface ComparisonData {
  department: string;
  avgRating: number;
  totalFeedback: number;
}

interface ComparisonChartProps {
  data: ComparisonData[];
  title?: string;
  description?: string;
}

const tooltipStyle = {
  backgroundColor: "hsl(var(--popover))",
  borderColor: "hsl(var(--border))",
  color: "hsl(var(--popover-foreground))",
  borderRadius: "8px",
};

export function ComparisonChart({ data, title = "Department Comparison", description }: ComparisonChartProps) {
  const chartData = data.map(item => {
    const deptName = item.department || "Unassigned";
    return {
      department: deptName.length > 18 ? `${deptName.slice(0, 16)}…` : deptName,
      fullDepartment: deptName,
      "Average Rating": Number((item.avgRating || 0).toFixed(2)),
      "Total Feedback": item.totalFeedback || 0,
    };
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData} margin={{ bottom: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="department" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
              <YAxis yAxisId="left" domain={[0, 5]} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
              <YAxis yAxisId="right" orientation="right" allowDecimals={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
              <Tooltip
                contentStyle={tooltipStyle}
                labelFormatter={(_label, payload) => payload?.[0]?.payload?.fullDepartment || _label}
              />
              <Legend />
              <Bar yAxisId="left" dataKey="Average Rating" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              <Bar yAxisId="right" dataKey="Total Feedback" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex items-center justify-center h-[300px] text-muted-foreground">
            No data available
          </div>
        )}
      </CardContent>
    </Card>
  );
}

