import axios from "axios";

const API_BASE_URL = (import.meta as any).env.VITE_API_URL || "";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: { "Content-Type": "application/json" },
});

// Fallback to local static JSON only when no live backend URL (VITE_API_URL) is configured
apiClient.interceptors.request.use(async (config) => {
  if (API_BASE_URL) {
    return config;
  }

  const url = config.url || "";

  if (url.startsWith("/api/jobs") && config.method === "get") {
    const res = await fetch("/data/jobs.json");
    const jobs = await res.json();

    const match = url.match(/\/api\/jobs\/(.+)/);
    if (match) {
      const jobId = match[1];
      const job = jobs.find((j: any) => j._id === jobId);
      config.adapter = async () => ({
        data: job,
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      });
      return config;
    }

    config.adapter = async () => ({
      data: {
        jobs,
        total: jobs.length,
        page: 1,
        pages: 1,
      },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    });
    return config;
  }

  if (url.startsWith("/api/insights") && config.method === "get") {
    const res = await fetch("/data/insights.json");
    const insights = await res.json();

    let responseData = {};
    if (url.includes("/dashboard")) responseData = insights.dashboard;
    else if (url.includes("/skill-graph")) responseData = insights.skill_graph;
    else if (url.includes("/salary-intelligence")) responseData = insights.salary_intelligence;
    else if (url.includes("/skill-clustering")) responseData = insights.clustering;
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
    const q = message.toLowerCase();

    let jobs: any[] = [];
    let topSkills: string[] = ["Python", "SQL", "Docker", "React", "TypeScript", "AWS"];
    try {
      const [jobsRes, insightsRes] = await Promise.all([
        fetch("/data/jobs.json"),
        fetch("/data/insights.json"),
      ]);
      jobs = await jobsRes.json();
      const insights = await insightsRes.json();
      if (insights?.dashboard?.top_skills?.length) {
        topSkills = insights.dashboard.top_skills.map((s: any) => s.skill);
      }
    } catch {
      // keep defaults
    }

    // Match relevant jobs from the real 863-job dataset based on user query
    const keywords = q.split(/\s+/).filter((w) => w.length > 2 && !["the", "for", "and", "how", "what", "want", "plan", "study", "roadmap", "learn", "job", "jobs"].includes(w));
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
        if (typeof s === "string" && s.trim()) {
          skillCounts[s] = (skillCounts[s] || 0) + 1;
        }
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
