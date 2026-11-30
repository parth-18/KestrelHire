import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';

type StageCount = { stage: string; count: number; jobTitle: string };
type DashboardSummary = {
  stageCounts: StageCount[];
  averageStageDuration: { stage: string; averageDays: number; applicationCount: number }[];
  staleCount: number;
  pendingFeedback: { interviewerName: string; count: number; applications: { id: string; candidateName: string; jobTitle: string }[] }[];
};

const stages = [
  { key: 'applied', label: 'Applied', tone: 'bg-sky-500', tint: 'bg-sky-50 text-sky-700' },
  { key: 'screening', label: 'Screening', tone: 'bg-amber-500', tint: 'bg-amber-50 text-amber-700' },
  { key: 'interview', label: 'Interview', tone: 'bg-violet-500', tint: 'bg-violet-50 text-violet-700' },
  { key: 'offer', label: 'Offer', tone: 'bg-emerald-500', tint: 'bg-emerald-50 text-emerald-700' },
  { key: 'hired', label: 'Hired', tone: 'bg-kestrel-forest', tint: 'bg-kestrel-mist text-kestrel-forest' },
  { key: 'rejected', label: 'Rejected', tone: 'bg-rose-400', tint: 'bg-rose-50 text-rose-700' },
  { key: 'withdrawn', label: 'Withdrawn', tone: 'bg-slate-400', tint: 'bg-slate-100 text-slate-600' },
];

export default function Dashboard() {
  const [summary, setSummary] = useState<DashboardSummary>({ stageCounts: [], averageStageDuration: [], staleCount: 0, pendingFeedback: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await axios.get('/api/v1/dashboard/summary', { headers: { Authorization: `Bearer ${token}` } });
        setSummary({ stageCounts: [], averageStageDuration: [], staleCount: 0, pendingFeedback: [], ...response.data });
      } catch {
        setLoadError(true);
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  const totals = useMemo(() => stages.reduce<Record<string, number>>((result, stage) => {
    result[stage.key] = summary.stageCounts.filter((entry) => entry.stage === stage.key).reduce((sum, entry) => sum + entry.count, 0);
    return result;
  }, {}), [summary.stageCounts]);
  const totalApplications = Object.values(totals).reduce((sum, count) => sum + count, 0);
  const activePipeline = (totals.applied ?? 0) + (totals.screening ?? 0) + (totals.interview ?? 0) + (totals.offer ?? 0);
  const pendingCount = summary.pendingFeedback.reduce((sum, group) => sum + group.count, 0);
  const avgDays = summary.averageStageDuration.length
    ? (summary.averageStageDuration.reduce((sum, entry) => sum + entry.averageDays, 0) / summary.averageStageDuration.length).toFixed(1)
    : '—';

  const cards = [
    { label: 'Applications', value: totalApplications, note: 'Across your pipeline', mark: '▤', color: 'bg-sky-50 text-sky-700' },
    { label: 'Active pipeline', value: activePipeline, note: 'Moving through stages', mark: '↗', color: 'bg-amber-50 text-amber-700' },
    { label: 'Needs attention', value: summary.staleCount, note: 'Stale applications', mark: '◷', color: 'bg-rose-50 text-rose-700' },
    { label: 'Feedback due', value: pendingCount, note: 'Waiting on interviewers', mark: '✳', color: 'bg-violet-50 text-violet-700' },
  ];

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <section className="relative mb-7 overflow-hidden rounded-3xl bg-kestrel-ink px-6 py-7 text-white shadow-lift sm:px-9 sm:py-9">
        <div className="pointer-events-none absolute -right-10 -top-24 h-72 w-72 rounded-full border-[1px] border-white/[0.08]" />
        <div className="pointer-events-none absolute -right-2 -top-16 h-56 w-56 rounded-full border-[1px] border-white/[0.08]" />
        <div className="pointer-events-none absolute bottom-[-100px] right-32 h-64 w-64 rounded-full bg-kestrel-forest/40 blur-2xl" />
        <div className="relative z-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/65"><span className="h-1.5 w-1.5 rounded-full bg-kestrel-amber" />Recruiting overview</div>
            <h1 className="font-[Manrope] text-3xl font-extrabold tracking-tight sm:text-[38px]">Good work starts <span className="text-[#b8d3bd]">here.</span></h1>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-white/60">A clear view of your hiring pipeline, the people in it, and what needs a little attention today.</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link to="/applications" className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10">View applications <span aria-hidden="true">→</span></Link>
            <Link to="/applications/create" className="inline-flex items-center gap-2 rounded-xl bg-kestrel-amber px-4 py-2.5 text-sm font-bold text-kestrel-ink shadow-sm transition hover:bg-[#f0ba68]">＋ New application</Link>
          </div>
        </div>
      </section>

      {loadError && <div role="status" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Dashboard data is temporarily unavailable. Check the API and database connection, then refresh.</div>}

      <section className="mb-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="panel group p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
            <div className="flex items-start justify-between"><span className="text-sm font-semibold text-kestrel-muted">{card.label}</span><span className={`flex h-10 w-10 items-center justify-center rounded-xl text-lg ${card.color}`}>{card.mark}</span></div>
            <div className="mt-4 flex items-end justify-between"><span className="font-[Manrope] text-3xl font-extrabold tracking-tight text-kestrel-ink">{loading ? <span className="inline-block h-9 w-12 animate-pulse rounded-lg bg-slate-100" /> : card.value}</span><span className="pb-1 text-[11px] font-medium text-kestrel-muted">{card.note}</span></div>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.55fr_1fr]">
        <section className="panel p-5 sm:p-6">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div><h2 className="font-[Manrope] text-lg font-bold text-kestrel-ink">Pipeline snapshot</h2><p className="mt-1 text-xs text-kestrel-muted">Candidate applications by current stage</p></div>
            <div className="rounded-lg bg-kestrel-canvas px-2.5 py-1.5 text-xs font-semibold text-kestrel-muted">{totalApplications} total</div>
          </div>
          <div className="space-y-4">
            {stages.slice(0, 5).map((stage) => {
              const count = totals[stage.key] ?? 0;
              const width = totalApplications ? Math.max((count / totalApplications) * 100, count ? 4 : 0) : 0;
              return <div key={stage.key} className="grid grid-cols-[90px_1fr_30px] items-center gap-3 sm:grid-cols-[104px_1fr_34px]">
                <div className="text-xs font-semibold text-slate-600">{stage.label}</div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${stage.tone} transition-all duration-700`} style={{ width: `${width}%` }} /></div>
                <div className="text-right text-xs font-bold tabular-nums text-kestrel-ink">{loading ? '·' : count}</div>
              </div>;
            })}
          </div>
          <div className="mt-7 border-t border-kestrel-line pt-4"><Link to="/applications" className="text-xs font-bold text-kestrel-forest transition hover:text-kestrel-ink">Explore all applications <span aria-hidden="true">→</span></Link></div>
        </section>

        <section className="panel p-5 sm:p-6">
          <div className="mb-5"><h2 className="font-[Manrope] text-lg font-bold text-kestrel-ink">Your focus</h2><p className="mt-1 text-xs text-kestrel-muted">A few useful signals for today</p></div>
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-xl border border-rose-100 bg-rose-50/65 p-3.5"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-rose-600">◷</span><div className="min-w-0 flex-1"><div className="text-sm font-bold text-kestrel-ink">Stale applications</div><div className="mt-0.5 text-xs text-kestrel-muted">Have a look at applications waiting too long.</div></div><span className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-rose-700">{loading ? '—' : summary.staleCount}</span></div>
            <div className="flex items-center gap-3 rounded-xl border border-violet-100 bg-violet-50/65 p-3.5"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-violet-600">✳</span><div className="min-w-0 flex-1"><div className="text-sm font-bold text-kestrel-ink">Feedback to collect</div><div className="mt-0.5 text-xs text-kestrel-muted">Keep interviews moving with timely notes.</div></div><span className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-violet-700">{loading ? '—' : pendingCount}</span></div>
            <div className="flex items-center gap-3 rounded-xl border border-kestrel-line bg-kestrel-canvas/70 p-3.5"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-kestrel-forest">↗</span><div className="min-w-0 flex-1"><div className="text-sm font-bold text-kestrel-ink">Average stage time</div><div className="mt-0.5 text-xs text-kestrel-muted">Based on completed stage transitions.</div></div><span className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-kestrel-forest">{loading ? '—' : `${avgDays}${avgDays === '—' ? '' : ' days'}`}</span></div>
          </div>
          <div className="mt-5 rounded-xl bg-kestrel-ink p-4 text-white"><div className="text-xs font-semibold text-white/55">A good next step</div><div className="mt-1 text-sm font-bold">Keep the pipeline moving</div><Link to="/applications/create" className="mt-3 inline-flex text-xs font-bold text-kestrel-amber hover:text-white">Add a candidate <span className="ml-1">→</span></Link></div>
        </section>
      </div>
    </div>
  );
}
