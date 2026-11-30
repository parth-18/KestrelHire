import { useEffect, useState } from 'react';
import axios from 'axios';

type Log = { id: string; candidateName?: string; actorName?: string; actorEmail?: string; actorRole?: string; action: string; createdAt: string; newValue?: unknown };
const label = (value: string) => value.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());

export default function AuditHistory() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [actions, setActions] = useState<string[]>([]);
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const headers = { Authorization: `Bearer ${localStorage.getItem('token')}` };
  useEffect(() => { axios.get('/api/v1/audit/actions', { headers }).then(({ data }) => setActions(data)).catch(() => {}); }, []);
  useEffect(() => { setLoading(true); setError(''); const params = new URLSearchParams({ page: String(page), limit: '25' }); if (action) params.set('action', action); axios.get(`/api/v1/audit?${params}`, { headers }).then(({ data }) => { setLogs(data.logs ?? []); setTotal(data.pagination?.total ?? 0); }).catch((err) => setError(err.response?.data?.error || 'Could not load activity history.')).finally(() => setLoading(false)); }, [page, action]);
  return <div className="mx-auto max-w-7xl p-6"><div className="mb-6"><p className="text-xs font-bold uppercase tracking-[.16em] text-kestrel-forest">Workspace history</p><h1 className="mt-1 font-[Manrope] text-3xl font-extrabold text-kestrel-ink">Activity log</h1><p className="mt-2 text-sm text-kestrel-muted">A record of changes made across your organisation.</p></div>{error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-kestrel-line bg-white p-4"><div><div className="font-semibold text-kestrel-ink">Recent activity</div><div className="mt-1 text-xs text-kestrel-muted">{total} recorded events</div></div><label className="text-sm font-semibold">Filter by action<select value={action} onChange={e => { setAction(e.target.value); setPage(1); }} className="ml-2 rounded-lg border border-kestrel-line bg-white px-3 py-2 font-normal"><option value="">All activity</option>{actions.map(item => <option key={item} value={item}>{label(item)}</option>)}</select></label></div>
    <div className="overflow-hidden rounded-2xl border border-kestrel-line bg-white shadow-sm">{loading ? <div className="p-8 text-center text-sm text-kestrel-muted">Loading activity…</div> : logs.length === 0 ? <div className="p-10 text-center"><p className="font-semibold text-kestrel-ink">No activity found</p><p className="mt-1 text-sm text-kestrel-muted">Changes will appear here as your team uses the workspace.</p></div> : <div className="divide-y divide-kestrel-line">{logs.map(log => <article key={log.id} className="flex gap-4 p-5"><div className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-kestrel-mist text-sm font-bold text-kestrel-forest">{(log.actorName || 'K').split(/\s+/).map(x => x[0]).slice(0, 2).join('')}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-kestrel-ink">{label(log.action)}</h2><time className="text-xs text-kestrel-muted">{new Date(log.createdAt).toLocaleString()}</time></div><p className="mt-1 text-sm text-kestrel-muted">{log.actorName || log.actorEmail || 'Workspace member'}{log.actorRole ? ` · ${label(log.actorRole)}` : ''}{log.candidateName ? ` · ${log.candidateName}` : ''}</p></div></article>)}</div>}{!loading && total > 25 && <div className="flex items-center justify-between border-t border-kestrel-line px-5 py-3 text-sm"><span className="text-kestrel-muted">Page {page} of {Math.ceil(total / 25)}</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-kestrel-line px-3 py-1.5 disabled:opacity-40">Previous</button><button disabled={page >= Math.ceil(total / 25)} onClick={() => setPage(page + 1)} className="rounded-lg border border-kestrel-line px-3 py-1.5 disabled:opacity-40">Next</button></div></div>}</div>
  </div>;
}
