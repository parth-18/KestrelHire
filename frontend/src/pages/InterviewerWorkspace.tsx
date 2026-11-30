import { FormEvent, useCallback, useEffect, useState } from 'react';
import axios from 'axios';

type Assignment = { id: string; applicationId: string; application: { id: string; currentStage: string; createdAt: string; candidate: { fullName: string; email: string }; job: { title: string } } };

export default function InterviewerWorkspace() {
  const [items, setItems] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState<{ applicationId: string; score: number; notes: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const token = () => localStorage.getItem('token');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await axios.get('/api/v1/applications/pending-feedback', { headers: { Authorization: `Bearer ${token()}` } });
      setItems(result.data ?? []);
    } catch (err: any) { setError(err.response?.data?.error || 'Could not load assigned interviews. Please try again.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await axios.post(`/api/v1/applications/${draft.applicationId}/feedback`, { score: draft.score, notes: draft.notes }, { headers: { Authorization: `Bearer ${token()}` } });
      setNotice('Your interview feedback was submitted.'); setDraft(null); await load();
    } catch (err: any) { setError(err.response?.data?.error || 'Could not submit feedback. Please try again.'); }
    finally { setSaving(false); }
  }

  return <div className="mx-auto max-w-7xl p-6"><div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-kestrel-forest">Interview workflow</p><h1 className="mt-1 font-[Manrope] text-3xl font-extrabold text-kestrel-ink">Interviews</h1><p className="mt-2 text-sm text-kestrel-muted">Review your assigned candidates and submit structured feedback.</p></div><button onClick={() => void load()} className="rounded-xl border border-kestrel-line bg-white px-4 py-2 text-sm font-semibold text-kestrel-ink hover:bg-kestrel-canvas">Refresh assignments</button></div>
    {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}{notice && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    {draft && <form onSubmit={submit} className="mb-6 rounded-2xl border border-kestrel-line bg-white p-5 shadow-sm"><div className="mb-4"><p className="text-xs font-bold uppercase tracking-wide text-kestrel-forest">Candidate feedback</p><h2 className="mt-1 text-lg font-bold text-kestrel-ink">{items.find(x => x.applicationId === draft.applicationId)?.application.candidate.fullName}</h2></div><div className="grid gap-4 sm:grid-cols-[180px_1fr]"><label className="text-sm font-semibold">Overall score<select required value={draft.score} onChange={e => setDraft({ ...draft, score: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-kestrel-line px-3 py-2"><option value={1}>1 · Not recommended</option><option value={2}>2 · Below expectations</option><option value={3}>3 · Meets expectations</option><option value={4}>4 · Strong</option><option value={5}>5 · Exceptional</option></select></label><label className="text-sm font-semibold">Interview notes<textarea required minLength={2} rows={4} value={draft.notes} onChange={e => setDraft({ ...draft, notes: e.target.value })} placeholder="Share evidence from the interview and your recommendation…" className="mt-1 w-full resize-y rounded-lg border border-kestrel-line px-3 py-2 font-normal" /></label></div><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setDraft(null)} className="rounded-xl px-4 py-2 text-sm font-semibold text-kestrel-muted hover:bg-kestrel-canvas">Cancel</button><button disabled={saving} className="btn-primary disabled:opacity-60">{saving ? 'Submitting…' : 'Submit feedback'}</button></div></form>}
    <div className="mb-5 grid gap-4 sm:grid-cols-3"><div className="rounded-2xl border border-kestrel-line bg-white p-5"><div className="text-sm text-kestrel-muted">Pending feedback</div><div className="mt-2 font-[Manrope] text-3xl font-extrabold text-kestrel-ink">{loading ? '—' : items.length}</div></div><div className="rounded-2xl border border-kestrel-line bg-white p-5 sm:col-span-2"><div className="text-sm font-semibold text-kestrel-ink">A useful review includes</div><p className="mt-2 text-sm leading-6 text-kestrel-muted">A clear score and specific notes tied to the candidate’s interview. Feedback is saved to the application history for your hiring team.</p></div></div>
    <div className="overflow-hidden rounded-2xl border border-kestrel-line bg-white shadow-sm"><div className="border-b border-kestrel-line px-5 py-4"><h2 className="font-bold text-kestrel-ink">Candidates awaiting feedback</h2></div>{loading ? <div className="p-8 text-center text-sm text-kestrel-muted">Loading assigned interviews…</div> : items.length === 0 ? <div className="p-10 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-kestrel-mist text-xl text-kestrel-forest">✓</div><p className="mt-3 font-semibold text-kestrel-ink">You’re all caught up</p><p className="mt-1 text-sm text-kestrel-muted">New assigned interviews will appear here when they need feedback.</p></div> : <div className="divide-y divide-kestrel-line">{items.map(item => <article key={item.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"><div className="min-w-0"><h3 className="font-semibold text-kestrel-ink">{item.application.candidate.fullName}</h3><p className="mt-1 text-sm text-kestrel-muted">{item.application.job.title} <span className="px-1">·</span> {item.application.candidate.email}</p><p className="mt-1 text-xs capitalize text-kestrel-muted">Stage: {item.application.currentStage}</p></div><button onClick={() => { setError(''); setDraft({ applicationId: item.applicationId, score: 3, notes: '' }); }} className="btn-primary">Write feedback</button></article>)}</div>}</div>
  </div>;
}
