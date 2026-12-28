import React, { useMemo, useState } from 'react';
import { Layers, Filter, RefreshCw, Sparkles, AlertCircle } from 'lucide-react';
import { Skeleton } from '../components/Skeleton';
import { SkillHeatmap, SkillClusterCard } from '../components/SkillHeatmap';
import { CompanyHiringAnalysis } from '../components/CompanyHiringAnalysis';
import { useSkillClustering, useCompanyHiringPatterns } from '../hooks/useClustering';

const AUTO_FREQ_BY_CATEGORY: Record<string, number> = {
  all: 4,
  backend: 3,
  ai: 2,
  data: 2,
  devops: 2,
  cybersecurity: 2,
  qa: 2,
  frontend: 2,
  fullstack: 2,
  mobile: 1,
};

export const ClusteringAnalysisPage: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>();
  const [manualFrequency, setManualFrequency] = useState<number | null>(null);

  const autoFrequency = useMemo(() => {
    const key = selectedCategory || 'all';
    return AUTO_FREQ_BY_CATEGORY[key] ?? 2;
  }, [selectedCategory]);

  const effectiveFrequency = manualFrequency ?? autoFrequency;

  const skillClustering = useSkillClustering(effectiveFrequency, selectedCategory);
  const companyPatterns = useCompanyHiringPatterns();

  const categories = [
    'backend', 'frontend', 'fullstack', 'data', 'ai', 'devops', 'cybersecurity', 'mobile', 'qa',
  ];

  const hasSkillData = (skillClustering.data?.skills?.length ?? 0) > 0;
  const hasCompanyData = (companyPatterns.data?.companies?.length ?? 0) > 0;
  const apiMessage = skillClustering.data?.message || skillClustering.data?.error;

  const clearFilters = () => {
    setSelectedCategory(undefined);
    setManualFrequency(null);
  };

  return (
    <div className="space-y-6">
      {/* Compact Header + Inline Controls & KPIs so Heatmap sits above the fold */}
      <div className="rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-[hsl(var(--primary))/0.15] p-2.5 text-[hsl(var(--primary))]">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[hsl(var(--foreground))]">Clustering Analysis</h1>
              <p className="text-sm text-[hsl(var(--muted-foreground))]">
                Computer Engineering skill co-occurrence, related technology stacks, and employer hiring patterns.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--muted))/0.35] px-3.5 py-2 text-center">
              <p className="text-[11px] text-[hsl(var(--muted-foreground))]">Jobs</p>
              <p className="text-lg font-bold text-[hsl(var(--foreground))]">{(skillClustering.data?.job_count ?? 0).toLocaleString()}</p>
            </div>
            <div className="rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--muted))/0.35] px-3.5 py-2 text-center">
              <p className="text-[11px] text-[hsl(var(--muted-foreground))]">CE Skills</p>
              <p className="text-lg font-bold text-[hsl(var(--foreground))]">{skillClustering.data?.unique_skill_count ?? 0}</p>
            </div>
            <div className="rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--muted))/0.35] px-3.5 py-2 text-center">
              <p className="text-[11px] text-[hsl(var(--muted-foreground))]">Companies</p>
              <p className="text-lg font-bold text-[hsl(var(--foreground))]">{companyPatterns.data?.total_companies_analyzed ?? 0}</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-[hsl(var(--border))] pt-4 md:grid-cols-12 md:items-end">
          <div className="md:col-span-5">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[hsl(var(--muted-foreground))]">
              <Filter className="h-3.5 w-3.5" /> Engineering Track / Major
            </label>
            <select
              value={selectedCategory || ''}
              onChange={(e) => {
                setSelectedCategory(e.target.value || undefined);
                setManualFrequency(null); // Auto-adjust frequency for the newly chosen major!
              }}
              className="w-full rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--background))] px-3.5 py-2 text-sm text-[hsl(var(--foreground))] focus:border-[hsl(var(--primary))] focus:outline-none"
            >
              <option value="">All Computer Engineering Tracks</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.toUpperCase() === 'AI' || cat.toUpperCase() === 'QA' ? cat.toUpperCase() : cat.charAt(0).toUpperCase() + cat.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-medium text-[hsl(var(--muted-foreground))]">Min. Skill Frequency</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[hsl(var(--primary))/0.15] px-2 py-0.5 font-semibold text-[hsl(var(--primary))]">
                <Sparkles className="h-3 w-3" />
                {manualFrequency === null ? `Auto (${effectiveFrequency})` : `Manual (${effectiveFrequency})`}
              </span>
            </div>
            <input
              type="range"
              min="1"
              max="10"
              value={effectiveFrequency}
              onChange={(e) => setManualFrequency(parseInt(e.target.value, 10))}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[hsl(var(--muted))] accent-[hsl(var(--primary))]"
            />
          </div>

          <div className="md:col-span-2 flex justify-end">
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex w-full md:w-auto items-center justify-center gap-1.5 rounded-lg border border-[hsl(var(--border))] px-3.5 py-2 text-sm text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--accent))]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Auto Reset
            </button>
          </div>
        </div>
      </div>

      {apiMessage && (
        <div className="flex items-start gap-2 rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--muted))/0.4] p-4 text-sm text-[hsl(var(--muted-foreground))]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{apiMessage}</span>
        </div>
      )}

      <div className="space-y-6">
        <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6">
          {skillClustering.isLoading ? (
            <Skeleton className="h-[420px] w-full" />
          ) : skillClustering.error ? (
            <InlineError text="Error loading skill clustering data." />
          ) : hasSkillData ? (
            <>
              <SkillHeatmap
                skills={skillClustering.data?.skills || []}
                heatmapData={skillClustering.data?.heatmap || []}
                title="Skill Co-Occurrence Heatmap"
                width={900}
                height={580}
              />
              <div className="mt-6">
                <h3 className="mb-3 text-lg font-semibold text-[hsl(var(--foreground))]">Identified Skill Stacks</h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {(skillClustering.data?.clusters || []).map((cluster, idx) => (
                    <SkillClusterCard key={idx} name={cluster.name} skills={cluster.skills} strength={cluster.strength} />
                  ))}
                </div>
              </div>
            </>
          ) : (
            <EmptyState
              title="No skill clustering data for these filters"
              description="Reset to automatic frequency tuning to include more jobs."
              onReset={clearFilters}
            />
          )}
        </div>

        <div className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-6">
          {companyPatterns.isLoading ? (
            <Skeleton className="h-[320px] w-full" />
          ) : companyPatterns.error ? (
            <InlineError text="Error loading company hiring data." />
          ) : hasCompanyData ? (
            <CompanyHiringAnalysis companies={companyPatterns.data?.companies || []} />
          ) : (
            <EmptyState title="No company data available" description="No company records were found for the current selection." />
          )}
        </div>
      </div>
    </div>
  );
};

function InlineError({ text }: { text: string }) {
  return (
    <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-center text-sm text-red-400">
      {text}
    </div>
  );
}

function EmptyState({
  title,
  description,
  onReset,
}: {
  title: string;
  description: string;
  onReset?: () => void;
}) {
  return (
    <div className="rounded-lg border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--muted))/0.35] px-6 py-10 text-center">
      <h3 className="mb-1 text-lg font-semibold text-[hsl(var(--foreground))]">{title}</h3>
      <p className="mb-4 text-sm text-[hsl(var(--muted-foreground))]">{description}</p>
      {onReset && (
        <button
          type="button"
          onClick={onReset}
          className="rounded-lg bg-[hsl(var(--primary))] px-4 py-2 text-sm font-medium text-[hsl(var(--primary-foreground))] hover:opacity-90"
        >
          Reset to Auto
        </button>
      )}
    </div>
  );
}

export default ClusteringAnalysisPage;
