import { useState } from "react";
import { X, Plus, Search, Building2, Layers } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useDashboard } from "@/hooks/useInsights";
import { useCategoryHiringTrends, useCompanySkillMatrix } from "@/hooks/useClustering";
import {
  Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ResponsiveContainer, Legend, BarChart, Bar, XAxis, YAxis, Tooltip,
} from "recharts";
import { ChartSkeleton } from "@/components/Skeleton";

const COLORS = ["hsl(221, 83%, 53%)", "hsl(160, 60%, 45%)", "hsl(340, 75%, 55%)"];

export function ComparePage() {
  const { data, isLoading } = useDashboard();
  const categoryTrends = useCategoryHiringTrends();
  const companyMatrix = useCompanySkillMatrix();
  const [selected, setSelected] = useState<string[]>(["Python", "SQL", "React"]);
  const [search, setSearch] = useState("");

  const allSkills = data?.top_skills || [];
  const filtered = allSkills.filter(
    (s) =>
      s.skill.toLowerCase().includes(search.toLowerCase()) &&
      !selected.includes(s.skill)
  );

  const addSkill = (skill: string) => {
    if (selected.length < 3) {
      setSelected([...selected, skill]);
      setSearch("");
    }
  };
  const removeSkill = (skill: string) => {
    setSelected(selected.filter((s) => s !== skill));
  };

  const maxCount = Math.max(...allSkills.map((s) => s.count), 1);
  const radarData = [
    { metric: "Demand" },
    { metric: "Relative Rank" },
    { metric: "Market Share %" },
  ].map((item) => {
    const out: Record<string, string | number> = { metric: item.metric };
    selected.forEach((skill) => {
      const entry = allSkills.find((s) => s.skill === skill);
      if (!entry) return;
      const rank = allSkills.findIndex((s) => s.skill === skill) + 1;
      if (item.metric === "Demand") out[skill] = Math.round((entry.count / maxCount) * 100);
      else if (item.metric === "Relative Rank") out[skill] = Math.round(((allSkills.length - rank + 1) / allSkills.length) * 100);
      else out[skill] = data ? Math.round((entry.count / data.total_jobs) * 100) : 0;
    });
    return out;
  });

  const tracks = categoryTrends.data?.category_trends || [];
  const matrix = companyMatrix.data;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Skill &amp; Track Comparison</h1>
        <ChartSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Skill &amp; Track Comparison</h1>
        <p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">
          Compare up to 3 Computer Engineering skills side by side, evaluate majors by demand &amp; salary, and inspect top employer skill matrices.
        </p>
      </div>

      {/* Selected chips */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <AnimatePresence>
            {selected.map((skill, i) => (
              <motion.span
                key={skill}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium text-white"
                style={{ backgroundColor: COLORS[i] }}
              >
                {skill}
                <button onClick={() => removeSkill(skill)} className="hover:opacity-70">
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.span>
            ))}
          </AnimatePresence>

          {selected.length < 3 && (
            <div className="relative">
              <div className="flex items-center gap-1 rounded-full border border-dashed border-[hsl(var(--border))] px-3 py-1.5">
                <Search className="h-3.5 w-3.5 text-[hsl(var(--muted-foreground))]" />
                <input
                  type="text"
                  placeholder="Add skill..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-32 bg-transparent text-sm outline-none placeholder:text-[hsl(var(--muted-foreground))]"
                />
              </div>
              {search && filtered.length > 0 && (
                <div className="absolute top-full left-0 z-10 mt-1 max-h-48 w-56 overflow-y-auto rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] shadow-lg">
                  {filtered.slice(0, 8).map((s) => (
                    <button
                      key={s.skill}
                      onClick={() => addSkill(s.skill)}
                      className="flex w-full items-center justify-between px-3 py-2 text-sm hover:bg-[hsl(var(--muted))] transition-colors"
                    >
                      <span>{s.skill}</span>
                      <span className="text-xs text-[hsl(var(--muted-foreground))]">{s.count}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Quick-pick Computer Engineering skills */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[hsl(var(--muted-foreground))]">Quick compare:</span>
          {allSkills
            .filter((s) => !selected.includes(s.skill))
            .slice(0, 8)
            .map((s) => (
              <button
                key={s.skill}
                disabled={selected.length >= 3}
                onClick={() => addSkill(s.skill)}
                className="rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-2.5 py-1 text-xs text-[hsl(var(--muted-foreground))] hover:border-[hsl(var(--primary))] hover:text-[hsl(var(--foreground))] disabled:opacity-40 transition-colors"
              >
                + {s.skill}
              </button>
            ))}
        </div>
      </div>

      {/* Section 1: Skill Radar + Detailed Stats */}
      {selected.length >= 2 ? (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6">
            <h3 className="text-base font-semibold mb-4">Relative Skill Demand Radar</h3>
            <ResponsiveContainer width="100%" height={290}>
              <RadarChart data={radarData}>
                <PolarGrid stroke="hsl(var(--border))" />
                <PolarAngleAxis dataKey="metric" tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} />
                {selected.map((skill, i) => (
                  <Radar
                    key={skill}
                    name={skill}
                    dataKey={skill}
                    stroke={COLORS[i]}
                    fill={COLORS[i]}
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                ))}
                <Legend />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6">
            <h3 className="text-base font-semibold mb-4">Detailed Skill Stats</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[hsl(var(--border))]">
                  <th className="pb-2 text-left font-medium text-[hsl(var(--muted-foreground))]">Metric</th>
                  {selected.map((skill, i) => (
                    <th key={skill} className="pb-2 text-right font-medium" style={{ color: COLORS[i] }}>
                      {skill}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[hsl(var(--border))]">
                <tr>
                  <td className="py-3 text-[hsl(var(--muted-foreground))]">Job Count</td>
                  {selected.map((skill) => {
                    const entry = allSkills.find((s) => s.skill === skill);
                    return <td key={skill} className="py-3 text-right font-semibold">{entry?.count || 0}</td>;
                  })}
                </tr>
                <tr>
                  <td className="py-3 text-[hsl(var(--muted-foreground))]">Market Rank</td>
                  {selected.map((skill) => {
                    const rank = allSkills.findIndex((s) => s.skill === skill) + 1;
                    return <td key={skill} className="py-3 text-right font-semibold">#{rank}</td>;
                  })}
                </tr>
                <tr>
                  <td className="py-3 text-[hsl(var(--muted-foreground))]">Market Share</td>
                  {selected.map((skill) => {
                    const entry = allSkills.find((s) => s.skill === skill);
                    const pct = data ? ((entry?.count || 0) / data.total_jobs * 100).toFixed(1) : "0";
                    return <td key={skill} className="py-3 text-right font-semibold">{pct}%</td>;
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--card))] p-10 text-center">
          <Plus className="mx-auto h-8 w-8 text-[hsl(var(--muted-foreground))]" />
          <p className="mt-3 text-sm text-[hsl(var(--muted-foreground))]">
            Select at least 2 skills to compare them side by side.
          </p>
        </div>
      )}

      {/* Section 2: Engineering Track Comparison (Jobs vs Avg Salary & Companies) */}
      {tracks.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6">
            <div className="mb-4 flex items-center gap-2">
              <Layers className="h-4 w-4 text-[hsl(var(--primary))]" />
              <h3 className="text-base font-semibold">Openings by Engineering Track</h3>
            </div>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart
                data={tracks.map((t) => ({
                  name: t.category === "ai" || t.category === "qa" ? t.category.toUpperCase() : t.category.charAt(0).toUpperCase() + t.category.slice(1),
                  jobs: t.total_jobs,
                  companies: t.unique_companies,
                }))}
                layout="vertical"
                margin={{ left: 10, right: 16 }}
                className="[&_.recharts-cartesian-axis-tick-value]:fill-[hsl(var(--muted-foreground))]"
              >
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={96} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                    fontSize: 13,
                  }}
                />
                <Bar dataKey="jobs" name="Open Jobs" fill="hsl(221, 83%, 53%)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 overflow-x-auto">
            <h3 className="text-base font-semibold mb-4">Major / Track Benchmark Table</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[hsl(var(--border))] text-xs text-[hsl(var(--muted-foreground))]">
                  <th className="pb-2 text-left font-medium">Track</th>
                  <th className="pb-2 text-right font-medium">Jobs</th>
                  <th className="pb-2 text-right font-medium">Companies</th>
                  <th className="pb-2 text-right font-medium">Avg Salary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[hsl(var(--border))]">
                {tracks.map((t) => (
                  <tr key={t.category} className="hover:bg-[hsl(var(--muted))/0.35]">
                    <td className="py-2.5 font-medium">
                      {t.category === "ai" || t.category === "qa" ? t.category.toUpperCase() : t.category.charAt(0).toUpperCase() + t.category.slice(1)}
                    </td>
                    <td className="py-2.5 text-right">{t.total_jobs}</td>
                    <td className="py-2.5 text-right text-[hsl(var(--muted-foreground))]">{t.unique_companies}</td>
                    <td className="py-2.5 text-right font-semibold text-emerald-500">
                      ${t.avg_salary.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Section 3: Top Employers x CE Skills Matrix */}
      {matrix && matrix.heatmap?.length > 0 && (
        <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6 overflow-x-auto">
          <div className="mb-4 flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[hsl(var(--primary))]" />
            <h3 className="text-base font-semibold">Top Employers × Core CE Skills Matrix</h3>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[hsl(var(--border))] text-[hsl(var(--muted-foreground))]">
                <th className="py-2 pr-4 text-left font-semibold">Employer</th>
                {matrix.skills.map((sk) => (
                  <th key={sk} className="px-2 py-2 text-center font-semibold">{sk}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[hsl(var(--border))]">
              {matrix.heatmap.slice(0, 8).map((row) => (
                <tr key={row.company}>
                  <td className="py-2.5 pr-4 font-medium whitespace-nowrap">{row.company}</td>
                  {row.skill_counts.map((cnt, idx) => (
                    <td key={idx} className="px-2 py-2 text-center">
                      <span
                        className="inline-flex h-6 w-8 items-center justify-center rounded font-semibold"
                        style={{
                          backgroundColor: cnt === 0 ? "hsl(var(--muted) / 0.35)" : cnt >= 5 ? "#059669" : "#0e7490",
                          color: cnt === 0 ? "hsl(var(--muted-foreground))" : "#f8fafc",
                        }}
                      >
                        {cnt}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
