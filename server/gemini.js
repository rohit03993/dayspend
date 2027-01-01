import db, { getAllSettings } from './db.js';

export async function generateProductivityReport({ userId = 1, periodType, startDate, endDate }) {
  const settings = getAllSettings(userId);
  const apiKey = (settings.gemini_api_key || process.env.GEMINI_API_KEY || '').trim();
  const model = settings.gemini_model || process.env.GEMINI_MODEL || 'gemini-2.5-flash';

  // Gather real stats from SQLite for the period
  const logs = db
    .prepare(
      `SELECT date, hour, block_id, title, category, focus_score, notes, schools_contacted, schools_closed
       FROM hour_logs
       WHERE user_id = ? AND date >= ? AND date <= ?
       ORDER BY date ASC, hour ASC`
    )
    .all(userId, startDate, endDate);

  const crmStats = db
    .prepare(
      `SELECT stage, COUNT(*) as count FROM crm_schools WHERE user_id = ? GROUP BY stage`
    )
    .all(userId);

  const phoneUsageRows = db
    .prepare(
      `SELECT app_name, SUM(minutes) as total_minutes
       FROM phone_usage
       WHERE user_id = ? AND date >= ? AND date <= ?
       GROUP BY app_name
       ORDER BY total_minutes DESC
       LIMIT 12`
    )
    .all(userId, startDate, endDate);

  const totalClosed = crmStats.find((s) => s.stage === 'Closed Won')?.count || 0;
  const totalPipeline = crmStats.reduce((acc, s) => acc + s.count, 0);

  // Aggregate metrics
  const dailyMap = new Map();
  const categoryHours = {};
  let totalFocus = 0;
  let totalSchoolsContacted = 0;
  let totalSchoolsClosedInLogs = 0;

  for (const log of logs) {
    if (!dailyMap.has(log.date)) dailyMap.set(log.date, []);
    dailyMap.get(log.date).push(log);
    categoryHours[log.category] = (categoryHours[log.category] || 0) + 1;
    totalFocus += log.focus_score || 0;
    totalSchoolsContacted += log.schools_contacted || 0;
    totalSchoolsClosedInLogs += log.schools_closed || 0;
  }

  const totalHoursLogged = logs.length;
  const activeDays = dailyMap.size;
  const avgHoursPerActiveDay = activeDays > 0 ? (totalHoursLogged / activeDays).toFixed(1) : '0';
  const avgFocus = totalHoursLogged > 0 ? (totalFocus / totalHoursLogged).toFixed(2) : '0';
  const targetHours = Number(settings.daily_target_hours) || 13;
  const goalSchools = Number(settings.crm_goal_schools) || 200;

  const statsSummary = {
    periodType,
    startDate,
    endDate,
    totalHoursLogged,
    activeDays,
    avgHoursPerActiveDay,
    dailyTargetHours: targetHours,
    avgFocusScore: avgFocus,
    categoryBreakdownHours: categoryHours,
    schoolsContactedInLogs: totalSchoolsContacted,
    schoolsClosedInLogs: totalSchoolsClosedInLogs,
    crmPipelineTotal: totalPipeline,
    crmClosedWonTotal: totalClosed,
    crmGoalSchools: goalSchools,
    androidAppUsageMinutes: phoneUsageRows,
  };

  if (!apiKey) {
    const fallback = buildLocalCoachingReport(statsSummary, logs);
    const saved = db
      .prepare(
        `INSERT INTO ai_reports (user_id, period_type, start_date, end_date, summary, model_used)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(userId, periodType, startDate, endDate, fallback, 'local-analytics-engine');
    return {
      id: saved.lastInsertRowid,
      period_type: periodType,
      start_date: startDate,
      end_date: endDate,
      summary: fallback,
      model_used: 'local-analytics-engine',
      stats: statsSummary,
      needsApiKey: true,
    };
  }

  const condensedLogs = logs.slice(-120).map((l) => ({
    d: l.date,
    h: `${String(l.hour).padStart(2, '0')}:00`,
    t: l.title,
    c: l.category,
    f: l.focus_score,
    sc: l.schools_contacted,
    sw: l.schools_closed,
    n: l.notes ? l.notes.slice(0, 80) : undefined,
  }));

  const prompt = `You are ${settings.user_name || 'Rohit'}'s elite personal productivity & SaaS/CRM sales coach.
Goal: Sell their School CRM to ${goalSchools}+ schools over a ${settings.working_days_goal || 265}-working-day / ${settings.challenge_days || 365}-day consistency challenge, working ${targetHours} hours/day.

Analyze this ${periodType} performance window (${startDate} to ${endDate}):
Summary Metrics:
${JSON.stringify(statsSummary, null, 2)}

Hourly Logs (most recent up to 120 entries):
${JSON.stringify(condensedLogs)}

Write a crisp, high-impact, actionable report in Markdown with these exact sections:
1. **Consistency & Execution Score (0-100)** — brutal honesty on hours vs ${targetHours}h/day target and focus quality.
2. **Where Your Time Actually Went** — analyze the category split (CRM Sales/Outreach vs Product Dev vs low-leverage work).
3. **200-School CRM Velocity Check** — are enough hours going into school outreach, demos, and closing? Give concrete daily targets.
4. **Top 3 Bottlenecks Detected** — specific patterns from the logs (e.g., low-focus hours, missing outreach blocks, burnout risk).
5. **Next-Day / Next-Period Action Plan** — 3 exact clubbed time-blocks to schedule next.`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.5,
        maxOutputTokens: 1400,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = await response.json();
  const aiText =
    data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('\n') ||
    'No response generated by Gemini.';

  const saved = db
    .prepare(
      `INSERT INTO ai_reports (user_id, period_type, start_date, end_date, summary, model_used)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(userId, periodType, startDate, endDate, aiText, model);

  return {
    id: saved.lastInsertRowid,
    period_type: periodType,
    start_date: startDate,
    end_date: endDate,
    summary: aiText,
    model_used: model,
    stats: statsSummary,
    needsApiKey: false,
  };
}

function buildLocalCoachingReport(stats, logs) {
  const topCat = Object.entries(stats.categoryBreakdownHours).sort((a, b) => b[1] - a[1]);
  const topCatLine = topCat.length
    ? topCat.map(([cat, hrs]) => `- **${cat}**: ${hrs}h (${Math.round((hrs / Math.max(1, stats.totalHoursLogged)) * 100)}%)`).join('\n')
    : '- No hours logged in this period yet.';

  const pctTarget = stats.activeDays > 0
    ? Math.round((Number(stats.avgHoursPerActiveDay) / stats.dailyTargetHours) * 100)
    : 0;

  return `### Local Analytics Report (${stats.startDate} → ${stats.endDate})
> **Tip:** Add your Gemini API key in **Settings** to unlock personalized Gemini Pro deep-dive coaching on your exact hourly logs.

#### 1. Consistency & Execution
- **Total Hours Logged:** ${stats.totalHoursLogged}h across **${stats.activeDays}** active day(s)
- **Daily Average:** ${stats.avgHoursPerActiveDay}h / ${stats.dailyTargetHours}h target (**${pctTarget}%** of daily goal)
- **Average Focus Score:** ${stats.avgFocusScore} / 5.0

#### 2. Time Allocation Breakdown
${topCatLine}

#### 3. 200-School CRM Goal Progress
- **Schools Closed Won (CRM Pipeline):** ${stats.crmClosedWonTotal} / ${stats.crmGoalSchools}
- **Total Schools in Pipeline:** ${stats.crmPipelineTotal}
- **Outreach Logged in Period:** ${stats.schoolsContactedInLogs} contacted, ${stats.schoolsClosedInLogs} closed

#### 4. Quick Recommendations
- Club **2–3 hour deep blocks** for **Outreach & Calls** or **School Demos** during your highest-focus morning hours.
- Keep **Product Dev** and **CRM Sales** balanced—if you have ${stats.crmGoalSchools} schools to close, aim for at least **4–5 hours/day** on direct school outreach, demos, and follow-ups.
${logs.length === 0 ? '- Start logging your first hourly block on the **Today** tab to generate rich insights!' : ''}`;
}
