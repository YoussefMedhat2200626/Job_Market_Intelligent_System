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
    let topSkills: string[] = ["Python", "SQL", "Docker", "React", "TypeScript", "AWS"];
    let totalJobs = 863;
    try {
      const res = await fetch("/data/insights.json");
      const insights = await res.json();
      if (insights?.dashboard?.top_skills?.length) {
        topSkills = insights.dashboard.top_skills.slice(0, 6).map((s: any) => s.skill);
      }
      if (insights?.dashboard?.total_jobs) {
        totalJobs = insights.dashboard.total_jobs;
      }
    } catch {
      // keep defaults
    }

    const reply = [
      `### Study Plan Assistant (${totalJobs.toLocaleString()} job postings analyzed)`,
      message ? `I received your message: **"${message}"**` : "",
      `Based on the highest-demand skills across our dataset, here is a focused 4-week roadmap:`,
      `- **Week 1:** Core fundamentals in **${topSkills[0]}** & **${topSkills[1]}**`,
      `- **Week 2:** Build a small API or analytics project using **${topSkills[2]}** & **${topSkills[3]}**`,
      `- **Week 3:** Practice deployment, testing, and workflows with **${topSkills[4]}** & **${topSkills[5]}**`,
      `- **Week 4:** Polish your portfolio project and tailor it to target roles in the **Jobs** tab.`,
      `\n*Tip: Set \`GOOGLE_API_KEY\` or \`VITE_API_URL\` on Vercel to enable live Gemini-powered responses.*`,
    ].filter(Boolean).join("\n");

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
