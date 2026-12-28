import axios from "axios";

const API_BASE_URL = (import.meta as any).env.VITE_API_URL || "";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: { "Content-Type": "application/json" },
});

let cachedJobs: any[] | null = null;
let cachedInsights: any | null = null;

async function loadJobs(): Promise<any[]> {
  if (!cachedJobs) {
    const res = await fetch("/data/jobs.json");
    cachedJobs = await res.json();
  }
  return cachedJobs || [];
}

async function loadInsights(): Promise<any> {
  if (!cachedInsights) {
    const res = await fetch("/data/insights.json");
    cachedInsights = await res.json();
  }
  return cachedInsights || {};
}

function computeSkillClustering(jobs: any[], minFreq: number, category?: string) {
  const filteredJobs = category
    ? jobs.filter((j) => String(j.category || "").toLowerCase() === category.toLowerCase())
    : jobs;

  const skillCounts: Record<string, number> = {};
  const jobSkillSets: string[][] = [];

  for (const j of filteredJobs) {
    const unique = Array.from(
      new Set(
        ((j.normalized_skills as string[]) || [])
          .filter((s) => typeof s === "string" && s.trim().length > 0)
      )
    ).sort();
    jobSkillSets.push(unique);
    for (const s of unique) {
      skillCounts[s] = (skillCounts[s] || 0) + 1;
    }
  }

  const topSkills = Object.entries(skillCounts)
    .filter(([, c]) => c >= minFreq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([s]) => s);

  const topSet = new Set(topSkills);
  const cooc: Record<string, Record<string, number>> = {};
  for (const s of topSkills) cooc[s] = {};

  for (const sk of jobSkillSets) {
    const present = sk.filter((s) => topSet.has(s));
    for (let i = 0; i < present.length; i++) {
      for (let j = i + 1; j < present.length; j++) {
        const a = present[i];
        const b = present[j];
        cooc[a][b] = (cooc[a][b] || 0) + 1;
        cooc[b][a] = (cooc[b][a] || 0) + 1;
      }
    }
  }

  const heatmap = topSkills.map((s1) =>
    topSkills.map((s2) => (s1 === s2 ? skillCounts[s1] : cooc[s1][s2] || 0))
  );

  const visited = new Set<string>();
  const clusters: Array<{ name: string; skills: string[]; strength: number }> = [];
  for (const s1 of topSkills) {
    if (visited.has(s1)) continue;
    const group = [s1];
    visited.add(s1);
    const pairs = topSkills
      .filter((s2) => !visited.has(s2) && (cooc[s1][s2] || 0) >= 2)
      .map((s2) => ({ s2, cnt: cooc[s1][s2] || 0 }))
      .sort((a, b) => b.cnt - a.cnt)
      .slice(0, 4);

    let totalStr = 0;
    for (const p of pairs) {
      group.push(p.s2);
      visited.add(p.s2);
      totalStr += p.cnt;
    }
    if (group.length >= 2) {
      clusters.push({
        name: `${group[0]} & ${group[1]} Stack`,
        skills: group,
        strength: Math.round((totalStr / (group.length - 1)) * 10) / 10,
      });
    }
  }

  return {
    skills: topSkills,
    heatmap,
    clusters,
    job_count: filteredJobs.length,
    unique_skill_count: Object.keys(skillCounts).length,
  };
}

// Fallback to local static JSON only when no live backend URL (VITE_API_URL) is configured
apiClient.interceptors.request.use(async (config) => {
  if (API_BASE_URL) {
    return config;
  }

  const url = config.url || "";

  if (url.startsWith("/api/jobs") && config.method === "get") {
    const jobs = await loadJobs();

    const match = url.match(/^\/api\/jobs\/([^?]+)/);
    if (match) {
      const jobId = decodeURIComponent(match[1]);
      const job = jobs.find((j: any) => j.id === jobId || j._id === jobId);
      config.adapter = async () => ({
        data: job,
        status: job ? 200 : 404,
        statusText: job ? "OK" : "Not Found",
        headers: {},
        config,
      });
      return config;
    }

    const params = config.params || {};
    const search = String(params.search || "").trim().toLowerCase();
    const company = String(params.company || "").trim().toLowerCase();
    const location = String(params.location || "").trim().toLowerCase();
    const skill = String(params.skill || "").trim().toLowerCase();
    const seniority = String(params.seniority || "").trim().toLowerCase();
    const category = String(params.category || "").trim().toLowerCase();
    const page = Math.max(1, Number(params.page || 1));
    const perPage = Math.max(1, Math.min(100, Number(params.per_page || 20)));

    const filtered = jobs.filter((j: any) => {
      if (company && !String(j.company || "").toLowerCase().includes(company)) return false;
      if (location && !String(j.location || "").toLowerCase().includes(location)) return false;
      if (seniority && String(j.seniority || "").toLowerCase() !== seniority) return false;
      if (category && String(j.category || "").toLowerCase() !== category) return false;
      if (skill) {
        const skills = ((j.normalized_skills as string[]) || []).map((s) => s.toLowerCase());
        if (!skills.some((s) => s.includes(skill))) return false;
      }
      if (search) {
        const hay = `${j.title || ""} ${j.company || ""} ${j.location || ""} ${((j.normalized_skills as string[]) || []).join(" ")}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const start = (page - 1) * perPage;
    const pageJobs = filtered.slice(start, start + perPage);

    config.adapter = async () => ({
      data: {
        jobs: pageJobs,
        total,
        page,
        per_page: perPage,
        total_pages: totalPages,
      },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    });
    return config;
  }

  if (url.startsWith("/api/insights") && config.method === "get") {
    const insights = await loadInsights();

    if (url.includes("/skill-clustering")) {
      const qs = url.includes("?") ? url.split("?")[1] : "";
      const sp = new URLSearchParams(qs);
      const minFreq = Number(sp.get("min_skill_frequency") || 3);
      const cat = sp.get("category") || undefined;
      const jobs = await loadJobs();
      const responseData = computeSkillClustering(jobs, minFreq, cat);
      config.adapter = async () => ({
        data: responseData,
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      });
      return config;
    }

    if (url.includes("/salary-intelligence")) {
      const qs = url.includes("?") ? url.split("?")[1] : "";
      const sp = new URLSearchParams(qs);
      const cat = (sp.get("category") || (config.params?.category ?? "")).toString().trim().toLowerCase();
      const sen = (sp.get("seniority") || (config.params?.seniority ?? "")).toString().trim().toLowerCase();
      if (!cat && !sen) {
        config.adapter = async () => ({
          data: insights.salary_intelligence,
          status: 200,
          statusText: "OK",
          headers: {},
          config,
        });
        return config;
      }
      const jobs = await loadJobs();
      const filtered = jobs.filter((j: any) => {
        if (cat && String(j.category || "").toLowerCase() !== cat) return false;
        if (sen && String(j.seniority || "").toLowerCase() !== sen) return false;
        return typeof j.salary_estimate === "number" && j.salary_estimate > 0;
      });
      const sals = filtered.map((j: any) => j.salary_estimate as number).sort((a, b) => a - b);
      const pct = (p: number) => (sals.length ? sals[Math.min(sals.length - 1, Math.round((sals.length - 1) * p))] : 0);
      const minS = sals[0] || 0;
      const maxS = sals[sals.length - 1] || 0;
      const step = Math.max(2000, Math.round((maxS - minS) / 7 / 1000) * 1000 || 5000);
      const dist: Array<{ range_start: number; count: number }> = [];
      if (sals.length) {
        for (let b = Math.floor(minS / step) * step; b <= maxS; b += step) {
          const c = sals.filter((v) => v >= b && v < b + step).length;
          if (c > 0) dist.push({ range_start: b, count: c });
        }
      }
      const groups: Record<string, number[]> = {};
      for (const j of filtered) {
        const key = cat ? String(j.seniority || "mid").toLowerCase() : String(j.category || "other").toLowerCase();
        (groups[key] ||= []).push(j.salary_estimate);
      }
      const role_comparisons = Object.entries(groups)
        .map(([k, vals]) => ({
          label: k.toUpperCase() === "AI" || k.toUpperCase() === "QA" ? k.toUpperCase() : k.charAt(0).toUpperCase() + k.slice(1),
          category: k,
          avg_salary: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length),
          count: vals.length,
        }))
        .sort((a, b) => b.avg_salary - a.avg_salary)
        .slice(0, 12);

      config.adapter = async () => ({
        data: {
          percentiles: { p25: pct(0.25), p50: pct(0.5), p75: pct(0.75), p90: pct(0.9) },
          distribution: dist,
          count: sals.length,
          avg: sals.length ? Math.round(sals.reduce((a, b) => a + b, 0) / sals.length) : 0,
          role_comparisons,
          comparison_title: cat ? `${cat.toUpperCase()} Salary by Seniority` : "Average Salary by Category",
          comparison_subtitle: `${sals.length} matching job postings`,
          comparison_mode: cat ? "seniority" : "category",
        },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      });
      return config;
    }

    let responseData = {};
    if (url.includes("/dashboard")) responseData = insights.dashboard;
    else if (url.includes("/skill-graph")) responseData = insights.skill_graph;
    else if (url.includes("/company-hiring-patterns")) responseData = insights.company_patterns;
    else if (url.includes("/company-skill-matrix")) responseData = insights.company_skills;
    else if (url.includes("/category-hiring-trends")) responseData = insights.category_trends;

    config.adapter = async () => ({
      data: responseData,
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    });
    return config;
  }

  if (url.startsWith("/api/chat") && config.method === "post") {
    const body = typeof config.data === "string" ? JSON.parse(config.data) : (config.data || {});
    const message = String(body.message || "").trim();

    // Try live free Google Gemini endpoint (/api/chat) first; fall back seamlessly to dataset study-plan engine
    try {
      const liveRes = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      if (liveRes.ok) {
        const liveData = await liveRes.json();
        if (liveData?.content) {
          config.adapter = async () => ({
            data: { role: "assistant", content: liveData.content },
            status: 200,
            statusText: "OK",
            headers: {},
            config,
          });
          return config;
        }
      }
    } catch {
      // Fall back to local dataset Study Plan engine
    }

    const q = message.toLowerCase();

    const jobs = await loadJobs();
    const insights = await loadInsights();
    const topSkills: string[] = insights?.dashboard?.top_skills?.map((s: any) => s.skill) || [
      "Git", "Python", "SQL", "JavaScript", "React", "Docker",
    ];

    const keywords = q
      .split(/\s+/)
      .filter((w) => w.length > 2 && !["the", "for", "and", "how", "what", "want", "plan", "study", "roadmap", "learn", "job", "jobs"].includes(w));

    const matched = keywords.length
      ? jobs.filter((j) => {
          const hay = `${j.title || ""} ${j.category || ""} ${(j.normalized_skills || []).join(" ")}`.toLowerCase();
          return keywords.some((kw) => hay.includes(kw));
        })
      : jobs;

    const pool = matched.length >= 3 ? matched : jobs;
    const skillCounts: Record<string, number> = {};
    const companyCounts: Record<string, number> = {};
    for (const j of pool) {
      for (const s of j.normalized_skills || []) {
        if (typeof s === "string" && s.trim()) skillCounts[s] = (skillCounts[s] || 0) + 1;
      }
      if (j.company && j.company !== "Unknown") {
        companyCounts[j.company] = (companyCounts[j.company] || 0) + 1;
      }
    }

    const rankedSkills = Object.entries(skillCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([s, c]) => `**${s}** (${c} jobs)`);
    const plainSkills = Object.entries(skillCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([s]) => s);
    const chosenSkills = plainSkills.length >= 4 ? plainSkills : topSkills.slice(0, 6);
    const topCompanies = Object.entries(companyCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([c]) => c);

    const isGreeting = ["hi", "hello", "hey", "salam"].includes(q);
    const reply = isGreeting
      ? [
          `### Hi! I'm your Job Market Study Plan Agent`,
          `I've analyzed **${jobs.length.toLocaleString()} real job postings** in this dataset.`,
          `Ask me about any role (e.g. **"Data Analyst"**, **"Backend Engineer"**, **"AI / ML"**, **"Frontend"**, or **"DevOps"**) and I'll generate a tailored study plan from the actual skills employers are asking for.`,
          ``,
          `**Top in-demand skills overall:** ${rankedSkills.slice(0, 6).join(", ")}`,
        ].join("\n")
      : [
          `### Study Plan: ${message || "Tech Career Roadmap"}`,
          `Based on **${pool.length.toLocaleString()} matching postings** out of ${jobs.length.toLocaleString()} total jobs in the dataset:`,
          ``,
          `**Most Requested Skills:** ${rankedSkills.slice(0, 6).join(", ")}`,
          topCompanies.length ? `**Top Companies Hiring:** ${topCompanies.join(", ")}` : "",
          ``,
          `**4-Week Action Plan**`,
          `- **Week 1 — Core Foundations:** Master **${chosenSkills[0]}** and **${chosenSkills[1]}** with daily hands-on exercises.`,
          `- **Week 2 — Applied Skills:** Practice **${chosenSkills[2]}** and **${chosenSkills[3]}** by building a focused mini-project.`,
          `- **Week 3 — Production Readiness:** Combine **${chosenSkills[4] || chosenSkills[0]}** and **${chosenSkills[5] || chosenSkills[1]}** with real datasets, testing, and documentation.`,
          `- **Week 4 — Portfolio & Applications:** Publish your project on GitHub and filter matching openings in the **Jobs** tab.`,
        ].filter((line) => line !== undefined).join("\n");

    config.adapter = async () => ({
      data: { role: "assistant", content: reply },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    });
    return config;
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const message = error.response?.data?.detail || error.message || "An error occurred";
    console.error("[API Error]", message);
    return Promise.reject(error);
  }
);
