import { FormEvent, useEffect, useState } from 'react';
import axios from 'axios';

type Settings = { id: string; name: string; timezone: string; staleThresholdDays: number };
const zones = ['UTC', 'Asia/Kolkata', 'America/Los_Angeles', 'America/New_York', 'Europe/London', 'Europe/Paris', 'Asia/Singapore', 'Australia/Sydney'];

export default function OrganisationSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [timezone, setTimezone] = useState('UTC');
  const [days, setDays] = useState(14);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const headers = { Authorization: `Bearer ${localStorage.getItem('token')}` };
  useEffect(() => { axios.get('/api/v1/organisation/settings', { headers }).then(({ data }) => { setSettings(data); setTimezone(data.timezone); setDays(data.staleThresholdDays); }).catch((err) => setError(err.response?.data?.error || 'Could not load organisation settings.')).finally(() => setLoading(false)); }, []);

  async function save(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try { const { data } = await axios.patch('/api/v1/organisation/settings', { timezone, staleThresholdDays: days }, { headers }); setSettings(data.settings); setNotice('Organisation settings saved.'); }
    catch (err: any) { setError(err.response?.data?.error || 'Could not save settings.'); }
    finally { setSaving(false); }
  }

  return <div className="mx-auto max-w-5xl p-6"><div className="mb-6"><p className="text-xs font-bold uppercase tracking-[.16em] text-kestrel-forest">Workspace configuration</p><h1 className="mt-1 font-[Manrope] text-3xl font-extrabold text-kestrel-ink">Organisation settings</h1><p className="mt-2 text-sm text-kestrel-muted">Set the timezone used for hiring activity and when applications are considered stale.</p></div>
    {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}{notice && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    {loading ? <div className="rounded-2xl border border-kestrel-line bg-white p-8 text-sm text-kestrel-muted">Loading settings…</div> : settings && <><div className="mb-5 rounded-2xl border border-kestrel-line bg-white p-5 shadow-sm"><p className="text-xs font-bold uppercase tracking-wide text-kestrel-muted">Organisation</p><h2 className="mt-1 text-xl font-bold text-kestrel-ink">{settings.name}</h2></div><form onSubmit={save} className="rounded-2xl border border-kestrel-line bg-white p-5 shadow-sm"><h2 className="font-bold text-kestrel-ink">Hiring preferences</h2><div className="mt-5 grid gap-5 sm:grid-cols-2"><label className="text-sm font-semibold text-kestrel-ink">Workspace timezone<select required value={timezone} onChange={e => setTimezone(e.target.value)} className="mt-1.5 w-full rounded-xl border border-kestrel-line bg-white px-3 py-2.5 font-normal">{[...new Set([...zones, settings.timezone])].map(zone => <option key={zone} value={zone}>{zone.replace(/_/g, ' ')}</option>)}</select><span className="mt-1 block text-xs font-normal text-kestrel-muted">Used to display application and interview dates.</span></label><label className="text-sm font-semibold text-kestrel-ink">Stale application threshold<input required type="number" min={1} max={365} value={days} onChange={e => setDays(Number(e.target.value))} className="mt-1.5 w-full rounded-xl border border-kestrel-line px-3 py-2.5 font-normal"/><span className="mt-1 block text-xs font-normal text-kestrel-muted">Applications with no activity after this many days are flagged.</span></label></div><div className="mt-6 flex justify-end"><button disabled={saving} className="btn-primary disabled:opacity-60">{saving ? 'Saving…' : 'Save settings'}</button></div></form></>}
  </div>;
}
