import { FormEvent, useCallback, useEffect, useState } from 'react';
import axios from 'axios';

type TeamUser = { id: string; fullName: string; email: string; role: string; timezone: string; isActive: boolean; createdAt?: string };

function sessionUser() {
  try { const part = localStorage.getItem('token')?.split('.')[1]; return part ? JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) : {}; }
  catch { return {}; }
}

export default function UserManagement() {
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', role: 'recruiter', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', password: '' });
  const currentUser = sessionUser();
  const canManage = currentUser.role === 'admin';
  const token = () => localStorage.getItem('token');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await axios.get('/api/v1/users', { headers: { Authorization: `Bearer ${token()}` } });
      setUsers(response.data.users ?? []);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not load team members. Please try again.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadUsers(); }, [loadUsers]);

  async function createUser(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setError(''); setNotice('');
    try {
      await axios.post('/api/v1/users', form, { headers: { Authorization: `Bearer ${token()}` } });
      setNotice(`${form.fullName} was added to the team.`);
      setForm({ fullName: '', email: '', role: 'recruiter', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', password: '' });
      setShowForm(false);
      await loadUsers();
    } catch (err: any) { setError(err.response?.data?.error || 'Could not create this team member.'); }
    finally { setSaving(false); }
  }

  async function toggleStatus(user: TeamUser) {
    setError(''); setNotice('');
    try {
      await axios.patch(`/api/v1/users/${user.id}/status`, { isActive: !user.isActive }, { headers: { Authorization: `Bearer ${token()}` } });
      setNotice(`${user.fullName} is now ${user.isActive ? 'inactive' : 'active'}.`);
      await loadUsers();
    } catch (err: any) { setError(err.response?.data?.error || 'Could not update this member.'); }
  }

  return <div className="mx-auto max-w-7xl p-6">
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-kestrel-forest">Your hiring team</p><h1 className="mt-1 font-[Manrope] text-3xl font-extrabold text-kestrel-ink">People</h1><p className="mt-2 text-sm text-kestrel-muted">Manage workspace access for recruiters and interviewers.</p></div>{canManage && <button onClick={() => setShowForm(!showForm)} className="btn-primary">{showForm ? 'Close form' : 'Add team member'}</button>}</div>
    {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}{notice && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    {showForm && canManage && <form onSubmit={createUser} className="mb-6 grid gap-4 rounded-2xl border border-kestrel-line bg-white p-5 shadow-sm sm:grid-cols-2"><label className="text-sm font-semibold">Full name<input required className="mt-1 w-full rounded-lg border border-kestrel-line px-3 py-2 font-normal" value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} /></label><label className="text-sm font-semibold">Email<input required type="email" className="mt-1 w-full rounded-lg border border-kestrel-line px-3 py-2 font-normal" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label><label className="text-sm font-semibold">Role<select className="mt-1 w-full rounded-lg border border-kestrel-line px-3 py-2 font-normal" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}><option value="recruiter">Recruiter</option><option value="interviewer">Interviewer</option><option value="admin">Admin</option></select></label><label className="text-sm font-semibold">Timezone<input required className="mt-1 w-full rounded-lg border border-kestrel-line px-3 py-2 font-normal" value={form.timezone} onChange={e => setForm({ ...form, timezone: e.target.value })} /></label><label className="text-sm font-semibold sm:col-span-2">Temporary password <span className="font-normal text-kestrel-muted">(leave blank to use the workspace default)</span><input type="password" minLength={8} autoComplete="new-password" className="mt-1 w-full rounded-lg border border-kestrel-line px-3 py-2 font-normal" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></label><div className="flex justify-end sm:col-span-2"><button disabled={saving} className="btn-primary disabled:opacity-60">{saving ? 'Adding…' : 'Add person'}</button></div></form>}
    <div className="overflow-hidden rounded-2xl border border-kestrel-line bg-white shadow-sm"><div className="flex items-center justify-between border-b border-kestrel-line px-5 py-4"><div><h2 className="font-bold text-kestrel-ink">Workspace members</h2><p className="mt-1 text-xs text-kestrel-muted">{users.length} people</p></div><button onClick={() => void loadUsers()} className="text-sm font-semibold text-kestrel-forest hover:underline">Refresh</button></div>{loading ? <div className="p-8 text-center text-sm text-kestrel-muted">Loading team members…</div> : users.length === 0 ? <div className="p-10 text-center"><p className="font-semibold text-kestrel-ink">No team members found</p><p className="mt-1 text-sm text-kestrel-muted">Add a recruiter or interviewer to get started.</p></div> : <div className="overflow-x-auto"><table className="w-full text-left"><thead className="bg-kestrel-canvas text-xs uppercase tracking-wide text-kestrel-muted"><tr><th className="px-5 py-3">Person</th><th className="px-5 py-3">Role</th><th className="px-5 py-3">Timezone</th><th className="px-5 py-3">Status</th>{canManage && <th className="px-5 py-3">Action</th>}</tr></thead><tbody className="divide-y divide-kestrel-line">{users.map(user => <tr key={user.id}><td className="px-5 py-4"><div className="font-semibold text-kestrel-ink">{user.fullName}</div><div className="text-xs text-kestrel-muted">{user.email}</div></td><td className="px-5 py-4 text-sm capitalize">{user.role}</td><td className="px-5 py-4 text-sm text-kestrel-muted">{user.timezone || '—'}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${user.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{user.isActive ? 'Active' : 'Inactive'}</span></td>{canManage && <td className="px-5 py-4"><button disabled={user.id === currentUser.userId} title={user.id === currentUser.userId ? 'You cannot deactivate your own account here' : undefined} onClick={() => void toggleStatus(user)} className="text-xs font-semibold text-kestrel-forest hover:underline disabled:cursor-not-allowed disabled:opacity-40">{user.isActive ? 'Deactivate' : 'Reactivate'}</button></td>}</tr>)}</tbody></table></div>}</div>
  </div>;
}
