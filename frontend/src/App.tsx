import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import Dashboard from './pages/Dashboard';
import ApplicationsList from './pages/ApplicationsList';
import ApplicationDetail from './pages/ApplicationDetail';
import CreateApplication from './pages/CreateApplication';
import InterviewerWorkspace from './pages/InterviewerWorkspace';
import UserManagement from './pages/UserManagement';
import OrganisationSettings from './pages/OrganisationSettings';
import Webhooks from './pages/Webhooks';
import AuditHistory from './pages/AuditHistory';

function getTokenRole(): string | null {
  try {
    const payload = localStorage.getItem('token')?.split('.')[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64)).role ?? null;
  } catch {
    return null;
  }
}

function AdminAccessRequired() {
  return (
    <section className="mx-auto max-w-xl rounded-2xl border border-kestrel-line bg-white p-8 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-xl text-amber-700">⌁</div>
      <h1 className="mt-4 font-[Manrope] text-xl font-extrabold text-kestrel-ink">Admin access required</h1>
      <p className="mt-2 text-sm leading-6 text-kestrel-muted">This workspace area is available to organisation admins. Sign in with an admin account to manage integrations and settings.</p>
      <NavLink to="/dashboard" className="btn-primary mt-5 inline-flex">Back to overview</NavLink>
    </section>
  );
}

const links = [
  { to: '/dashboard', label: 'Overview', mark: '◫' },
  { to: '/applications', label: 'Applications', mark: '▤' },
  { to: '/interviewer', label: 'Interviews', mark: '◷' },
];

const manageLinks = [
  { to: '/users', label: 'People', mark: '♧' },
  { to: '/organisation', label: 'Settings', mark: '⚙' },
  { to: '/webhooks', label: 'Integrations', mark: '⌁' },
  { to: '/audit', label: 'Activity log', mark: '☷' },
];

function Workspace() {
  const location = useLocation();
  const navigate = useNavigate();
  const isLogin = location.pathname === '/login';
  const isAdmin = getTokenRole() === 'admin';
  const visibleManageLinks = manageLinks.filter((item) => item.to === '/users' || isAdmin);
  const currentLabel = [...links, ...manageLinks].find((item) => item.to === location.pathname)?.label ?? 'Application details';

  if (isLogin) {
    return <Routes><Route path="/login" element={<LoginPage />} /></Routes>;
  }
  if (!localStorage.getItem('token')) {
    return <Navigate to="/login" replace />;
  }

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
      isActive ? 'bg-white/10 text-white shadow-inner' : 'text-white/65 hover:bg-white/[0.07] hover:text-white'
    }`;

  const renderLink = (item: (typeof links)[number]) => (
    <NavLink key={item.to} to={item.to} className={navClass}>
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/[0.08] text-base text-white/80 transition group-hover:bg-white/15">{item.mark}</span>
      {item.label}
    </NavLink>
  );

  return (
    <div className="min-h-screen bg-kestrel-canvas text-kestrel-ink">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-kestrel-ink px-4 pb-4 pt-6 lg:flex">
        <div className="mb-10 flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-kestrel-amber text-lg font-extrabold text-kestrel-ink">K</div>
          <div>
            <div className="font-[Manrope] text-[17px] font-extrabold tracking-tight text-white">Kestrel<span className="text-kestrel-amber">Hire</span></div>
            <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/40">Talent workspace</div>
          </div>
        </div>

        <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-white/35">Workspace</div>
        <nav className="space-y-1">{links.map(renderLink)}</nav>
        <div className="mb-2 mt-9 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-white/35">Manage</div>
        <nav className="space-y-1">{visibleManageLinks.map(renderLink)}</nav>

        <div className="mt-auto rounded-2xl border border-white/10 bg-white/[0.045] p-4">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-white/80"><span className="h-2 w-2 rounded-full bg-emerald-400" />Workspace status</div>
          <p className="text-xs leading-relaxed text-white/45">Your hiring pipeline is ready for the next great candidate.</p>
        </div>
        <div className="mt-4 flex items-center gap-3 border-t border-white/10 px-2 pt-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d4e6d8] text-xs font-bold text-kestrel-forest">KH</div>
          <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-white">Kestrel team</div><div className="text-xs text-white/40">Acme Technologies</div></div>
          <button onClick={() => { localStorage.removeItem('token'); navigate('/login'); }} aria-label="Log out" title="Log out" className="rounded-lg p-2 text-white/45 transition hover:bg-white/10 hover:text-white">↗</button>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-kestrel-line/80 bg-white/90 backdrop-blur-xl">
          <div className="mx-auto flex h-[70px] max-w-[1500px] items-center justify-between px-4 sm:px-7">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-kestrel-ink font-extrabold text-kestrel-amber lg:hidden">K</div>
              <div><div className="text-[11px] font-medium text-kestrel-muted">Workspace <span className="px-1 text-slate-300">/</span> <span className="text-kestrel-ink">{currentLabel}</span></div><div className="mt-0.5 font-[Manrope] text-sm font-bold text-kestrel-ink lg:hidden">Kestrel Hire</div></div>
            </div>
            <div className="flex items-center gap-3">
              <div className="hidden text-right sm:block"><div className="text-xs font-semibold text-kestrel-ink">Acme Technologies</div><div className="text-[11px] text-kestrel-muted">Recruiting team</div></div>
              <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-kestrel-mist text-xs font-bold text-kestrel-forest shadow-sm">KH</div>
              <button onClick={() => { localStorage.removeItem('token'); navigate('/login'); }} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-kestrel-muted transition hover:bg-kestrel-canvas hover:text-kestrel-ink lg:hidden">Sign out</button>
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto border-t border-kestrel-line px-3 py-2 lg:hidden">
            {[...links, ...visibleManageLinks].map((item) => <NavLink key={item.to} to={item.to} className={({ isActive }) => `shrink-0 rounded-lg px-3 py-2 text-xs font-semibold ${isActive ? 'bg-kestrel-mist text-kestrel-forest' : 'text-kestrel-muted hover:bg-kestrel-canvas'}`}>{item.label}</NavLink>)}
          </nav>
        </header>
        <main className="mx-auto max-w-[1500px] px-2 py-3 sm:px-4 sm:py-5">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/applications" element={<ApplicationsList />} />
            <Route path="/applications/create" element={<CreateApplication />} />
            <Route path="/applications/:id" element={<ApplicationDetail />} />
            <Route path="/interviewer" element={<InterviewerWorkspace />} />
            <Route path="/users" element={<UserManagement />} />
            <Route path="/organisation" element={isAdmin ? <OrganisationSettings /> : <AdminAccessRequired />} />
            <Route path="/webhooks" element={isAdmin ? <Webhooks /> : <AdminAccessRequired />} />
            <Route path="/audit" element={isAdmin ? <AuditHistory /> : <AdminAccessRequired />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
          <footer className="px-6 pb-6 pt-2 text-center text-[11px] text-slate-400">Kestrel Hire <span className="px-1">·</span> Hiring, with a little more clarity.</footer>
        </main>
      </div>
    </div>
  );
}

function App() {
  return <BrowserRouter><Workspace /></BrowserRouter>;
}

export default App;
