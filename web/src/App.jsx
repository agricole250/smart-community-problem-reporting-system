import { useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  API_BASE_URL,
  DOCUMENTATION_URL,
  downloadReportImage,
  GITHUB_URL,
  getToken,
  setToken,
} from './api.js';

const statusNames = {
  submitted: 'Submitted',
  under_review: 'Under review',
  in_progress: 'In progress',
  resolved: 'Resolved',
  rejected: 'Rejected',
  reopened: 'Reopened',
};

const transitions = {
  submitted: ['under_review', 'rejected'],
  under_review: ['in_progress', 'rejected'],
  in_progress: ['resolved', 'rejected'],
  reopened: ['under_review', 'in_progress', 'rejected'],
};

const roleNames = {
  administrator: 'Administrator',
  citizen: 'Citizen',
  department_manager: 'Department manager',
  department_staff: 'Department staff',
};

const navByRole = {
  citizen: [
    ['overview', 'Overview'],
    ['reports', 'My reports'],
    ['new-report', 'Submit a report'],
    ['notifications', 'Notifications'],
    ['profile', 'My profile'],
  ],
  department_manager: [
    ['overview', 'Overview'],
    ['reports', 'Department reports'],
    ['notifications', 'Notifications'],
    ['profile', 'My profile'],
  ],
  department_staff: [
    ['overview', 'Overview'],
    ['reports', 'Department reports'],
    ['notifications', 'Notifications'],
    ['profile', 'My profile'],
  ],
  administrator: [
    ['overview', 'Overview'],
    ['reports', 'All reports'],
    ['admin', 'Manage system'],
    ['notifications', 'Notifications'],
    ['profile', 'My profile'],
  ],
};

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'U';
}

function humanize(value = '') {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}

function fieldValue(event) {
  return event.currentTarget.value;
}

function Button({ children, variant = 'primary', className = '', ...props }) {
  const styles = variant === 'secondary'
    ? 'border border-[#dce4da] bg-white text-[#24352a] hover:bg-[#f4f7f2]'
    : variant === 'danger'
      ? 'bg-[#fff0ee] text-[#a23e35] hover:bg-[#ffe3df]'
      : variant === 'quiet'
        ? 'text-[#536357] hover:bg-[#eef3ec]'
        : 'bg-[#246b45] text-white shadow-sm hover:bg-[#1d5b39]';
  return (
    <button className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`} {...props}>
      {children}
    </button>
  );
}

function TextInput({ label, className = '', ...props }) {
  return (
    <label className={`grid gap-1.5 text-sm font-medium text-[#36463a] ${className}`}>
      {label}
      <input className="min-h-11 w-full rounded-xl border border-[#dce4da] bg-white px-3.5 text-[#17231b] placeholder:text-[#9aa69c] focus:border-[#4e9569] focus:outline-none" {...props} />
    </label>
  );
}

function TextArea({ label, className = '', ...props }) {
  return (
    <label className={`grid gap-1.5 text-sm font-medium text-[#36463a] ${className}`}>
      {label}
      <textarea className="min-h-28 w-full resize-y rounded-xl border border-[#dce4da] bg-white px-3.5 py-3 text-[#17231b] placeholder:text-[#9aa69c] focus:border-[#4e9569] focus:outline-none" {...props} />
    </label>
  );
}

function SelectInput({ label, children, className = '', ...props }) {
  return (
    <label className={`grid gap-1.5 text-sm font-medium text-[#36463a] ${className}`}>
      {label}
      <select className="min-h-11 w-full rounded-xl border border-[#dce4da] bg-white px-3.5 text-[#17231b] focus:border-[#4e9569] focus:outline-none" {...props}>
        {children}
      </select>
    </label>
  );
}

function Notice({ children, tone = 'error' }) {
  if (!children) return null;
  const style = tone === 'success'
    ? 'border-[#c9e6d0] bg-[#f0f8f1] text-[#276641]'
    : 'border-[#f2d0cb] bg-[#fff4f2] text-[#a23e35]';
  return <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${style}`}>{children}</div>;
}

function StatusBadge({ status }) {
  const color = {
    submitted: 'bg-[#edf1f7] text-[#52637b]',
    under_review: 'bg-[#fff3d9] text-[#966913]',
    in_progress: 'bg-[#eaf2ff] text-[#3d69a5]',
    resolved: 'bg-[#e8f5eb] text-[#287043]',
    rejected: 'bg-[#fff0ee] text-[#a23e35]',
    reopened: 'bg-[#f3eefe] text-[#7650a1]',
  }[status] || 'bg-[#edf1f7] text-[#52637b]';
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}>{statusNames[status] || humanize(status)}</span>;
}

function PageTitle({ eyebrow, title, description, action }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-[#6d8d73]">{eyebrow}</p>}
        <h1 className="text-2xl font-bold tracking-tight text-[#17231b] sm:text-3xl">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm leading-6 text-[#68766b]">{description}</p>}
      </div>
      {action}
    </div>
  );
}

function EmptyState({ title, description, action }) {
  return (
    <div className="rounded-2xl border border-dashed border-[#d5dfd3] bg-white px-6 py-12 text-center">
      <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-[#edf5ed] text-xl text-[#397c51]">+</div>
      <h3 className="font-semibold text-[#26372b]">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-[#748076]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

function LoadingPanel({ label = 'Loading...' }) {
  return <div className="rounded-2xl border border-[#e4e9e2] bg-white p-8 text-sm text-[#69776c]" role="status">{label}</div>;
}

function LinkCards() {
  const links = [
    {
      label: 'System Link',
      description: 'Open the community reporting system.',
      href: window.location.origin,
      icon: '01',
    },
    {
      label: 'API / GitHub',
      description: 'Browse the API source code and project repository.',
      href: GITHUB_URL,
      icon: '02',
    },
    {
      label: 'Documentation',
      description: 'Read the API contract and project documentation.',
      href: DOCUMENTATION_URL,
      icon: '03',
    },
  ];

  return (
    <section id="project-links" className="grid gap-3 md:grid-cols-3">
      {links.map((link) => (
        <a
          key={link.label}
          className="group rounded-2xl border border-[#e0e8de] bg-white p-5 transition hover:-translate-y-0.5 hover:border-[#9fc4a5] hover:shadow-lg hover:shadow-[#254b3210]"
          href={link.href}
          target="_blank"
          rel="noreferrer"
        >
          <div className="mb-5 flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#edf5ed] text-xs font-bold text-[#3a7950]">{link.icon}</span>
            <span aria-hidden="true" className="text-lg text-[#9ba99c] transition group-hover:translate-x-1 group-hover:text-[#397c51]">↗</span>
          </div>
          <h3 className="font-semibold text-[#203026]">{link.label}</h3>
          <p className="mt-1 text-sm leading-5 text-[#758177]">{link.description}</p>
        </a>
      ))}
    </section>
  );
}

function LandingPage({ onLogin, onRegister, notice }) {
  return (
    <main id="system" className="min-h-screen">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <a href="/" className="flex items-center gap-3 font-bold text-[#1f3928]" aria-label="SCRS home">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#246b45] text-sm font-black text-white">SC</span>
          <span>Community reports<span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#819083]">SCRS platform</span></span>
        </a>
        <div className="flex items-center gap-2">
          <a className="hidden rounded-xl px-4 py-2.5 text-sm font-semibold text-[#526357] hover:bg-white sm:inline-flex" href={DOCUMENTATION_URL} target="_blank" rel="noreferrer">Documentation</a>
          <Button variant="secondary" onClick={onLogin}>Sign in</Button>
          <Button onClick={onRegister}>Create account</Button>
        </div>
      </header>

      <section className="page-pattern relative overflow-hidden border-y border-[#e3e9e0] bg-[#eef4eb]">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.08fr_0.92fr] lg:py-24">
          <div className="relative z-10">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#d2e3d2] bg-white/80 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-[#477653]">
              <span className="h-2 w-2 rounded-full bg-[#55a56d]" /> A better way to improve your community
            </p>
            <Notice>{notice}</Notice>
            <h1 className="max-w-3xl text-4xl font-bold leading-[1.08] tracking-tight text-[#183322] sm:text-6xl">
              Notice a problem? <span className="text-[#398156]">Help get it solved.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-[#627168] sm:text-lg">
              Report local issues, share where they are happening, and follow every update from your community team.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button className="min-h-12 px-5" onClick={onRegister}>Submit a community report <span aria-hidden="true">→</span></Button>
              <Button variant="secondary" className="min-h-12 px-5" onClick={onLogin}>Track an existing report</Button>
            </div>
            <p className="mt-4 text-xs leading-5 text-[#7b887e]">For emergencies, contact your local emergency services directly.</p>
          </div>
          <div className="relative mx-auto w-full max-w-[470px]">
            <div className="absolute -inset-6 rounded-[2rem] bg-[#dbe9d8]/60 blur-2xl" />
            <div className="relative rounded-[1.75rem] border border-white/80 bg-white p-5 shadow-[0_30px_90px_-40px_rgba(27,59,37,0.42)] sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#719076]">Community snapshot</p>
                  <h2 className="mt-2 text-xl font-bold text-[#21372a]">From report to resolution</h2>
                </div>
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#eef6ee] text-lg text-[#32744b]">✓</span>
              </div>
              <div className="mt-6 grid grid-cols-3 gap-2">
                {[
                  ['01', 'Report'],
                  ['02', 'Review'],
                  ['03', 'Resolve'],
                ].map(([number, text], index) => (
                  <div key={number} className="relative rounded-xl bg-[#f5f8f4] p-3">
                    <span className={`text-xs font-bold ${index === 2 ? 'text-[#43885a]' : 'text-[#93a397]'}`}>{number}</span>
                    <p className="mt-3 text-xs font-semibold text-[#3c4d40]">{text}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 rounded-2xl bg-[#f6f8f5] p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-[#34473a]">Streetlight outage</p>
                  <StatusBadge status="in_progress" />
                </div>
                <p className="mt-1 text-xs text-[#818d83]">Central district · Updated recently</p>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#e1e9df]">
                  <div className="h-full w-2/3 rounded-full bg-[#58a66e]" />
                </div>
              </div>
              <p className="mt-4 text-center text-xs text-[#829084]">Clear updates. Accountable follow-through.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <div className="mb-6 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#6d8d73]">Project resources</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#223328]">Everything in one place</h2>
          </div>
          <p className="max-w-lg text-sm leading-6 text-[#718074]">Visit the live system, inspect the source, or explore the project documentation.</p>
        </div>
        <LinkCards />
      </section>
      <footer className="border-t border-[#e4e9e2] bg-white/70">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-5 text-xs text-[#839086] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>Smart Community Problem Reporting System</span>
          <span>Demonstration platform — not an emergency service.</span>
        </div>
      </footer>
    </main>
  );
}

function AuthPage({ mode, onModeChange, onSuccess, onBack, notice }) {
  const [values, setValues] = useState({ full_name: '', email: '', phone: '', password: '', password_confirmation: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isRegister = mode === 'register';

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { data } = await apiRequest(isRegister ? '/auth/register' : '/auth/login', {
        method: 'POST',
        body: isRegister
          ? {
            full_name: values.full_name,
            email: values.email,
            phone: values.phone || null,
            password: values.password,
            password_confirmation: values.password_confirmation,
          }
          : { email: values.email, password: values.password },
      });
      setToken(data.token);
      onSuccess(data.user);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page-pattern flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-[460px] rounded-3xl border border-[#e0e8de] bg-white p-6 shadow-[0_24px_70px_-45px_rgba(27,59,37,0.4)] sm:p-9">
        <button className="mb-7 text-sm font-semibold text-[#528061] hover:text-[#246b45]" onClick={onBack}>← Back to home</button>
        <div className="mb-7">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#246b45] text-sm font-black text-white">SC</span>
          <p className="mt-5 text-xs font-bold uppercase tracking-[0.16em] text-[#6d8d73]">Community reports</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#1d3023]">{isRegister ? 'Create your account' : 'Welcome back'}</h1>
          <p className="mt-2 text-sm leading-6 text-[#718074]">
            {isRegister ? 'Join your community and help make local issues visible.' : 'Sign in to manage your reports and updates.'}
          </p>
          <div className="mt-4"><Notice>{notice}</Notice></div>
        </div>
        <form className="grid gap-4" onSubmit={submit}>
          {isRegister && <TextInput label="Full name" autoComplete="name" maxLength={150} required value={values.full_name} onChange={(event) => setValues({ ...values, full_name: fieldValue(event) })} />}
          <TextInput label="Email address" type="email" autoComplete="email" maxLength={255} required value={values.email} onChange={(event) => setValues({ ...values, email: fieldValue(event) })} />
          {isRegister && <TextInput label="Phone number (optional)" type="tel" autoComplete="tel" maxLength={30} value={values.phone} onChange={(event) => setValues({ ...values, phone: fieldValue(event) })} />}
          <TextInput label="Password" type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} required minLength={isRegister ? 10 : 1} value={values.password} onChange={(event) => setValues({ ...values, password: fieldValue(event) })} />
          {isRegister && <TextInput label="Confirm password" type="password" autoComplete="new-password" required value={values.password_confirmation} onChange={(event) => setValues({ ...values, password_confirmation: fieldValue(event) })} />}
          {isRegister && <p className="-mt-2 text-xs leading-5 text-[#7b887e]">Use at least 10 characters with an uppercase letter, a lowercase letter, and a number.</p>}
          <Notice>{error}</Notice>
          <Button className="mt-1 w-full" type="submit" disabled={busy}>{busy ? 'Please wait...' : isRegister ? 'Create account' : 'Sign in'}</Button>
        </form>
        <p className="mt-6 text-center text-sm text-[#718074]">
          {isRegister ? 'Already have an account?' : 'New to the system?'}{' '}
          <button className="font-semibold text-[#32744b] hover:underline" onClick={() => onModeChange(isRegister ? 'login' : 'register')}>
            {isRegister ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </div>
    </main>
  );
}

function Overview({ user, onNavigate, onOpenReport }) {
  const [reports, setReports] = useState([]);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const role = user.role?.slug;

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const path = role === 'citizen'
          ? '/my-reports?page=1&per_page=5'
          : role === 'administrator'
            ? '/reports?page=1&per_page=5'
            : '/department/reports?page=1&per_page=5';
        const [reportResponse, summaryResponse] = await Promise.all([
          apiRequest(path),
          role === 'administrator' ? apiRequest('/dashboard/summary') : Promise.resolve(null),
        ]);
        if (active) {
          setReports(reportResponse.data || []);
          setSummary(summaryResponse?.data || null);
        }
      } catch (loadError) {
        if (active) setError(loadError.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [role]);

  const reportCounts = useMemo(() => reports.reduce((counts, report) => {
    counts[report.status] = (counts[report.status] || 0) + 1;
    return counts;
  }, {}), [reports]);

  return (
    <>
      <PageTitle
        eyebrow={roleNames[role] || 'SCRS'}
        title={`Good day, ${user.full_name?.split(' ')[0] || 'there'}`}
        description={role === 'citizen'
          ? 'Here is the latest activity on your community reports.'
          : role === 'administrator'
            ? 'A quick view of system activity and report progress.'
            : `Reports assigned to ${user.department?.name || 'your department'}.`}
        action={role === 'citizen' ? <Button onClick={() => onNavigate('new-report')}>+ New report</Button> : null}
      />
      {!API_BASE_URL && <Notice>The API is not connected yet. Set VITE_API_BASE_URL to the deployed API base URL.</Notice>}
      {error && <Notice>{error}</Notice>}
      {loading ? <LoadingPanel label="Loading your dashboard..." /> : (
        <>
          <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {role === 'administrator' ? [
              ['Total reports', summary?.total_reports ?? 0, 'Across the system'],
              ['New today', summary?.new_today ?? 0, 'Submitted since midnight'],
              ['Resolved', summary?.resolved_reports ?? 0, 'Successfully completed'],
              ['Resolution rate', `${summary?.resolution_rate_percent ?? 0}%`, 'Of all reported issues'],
            ].map(([label, value, note]) => <MetricCard key={label} label={label} value={value} note={note} />) : [
              ['Your reports', reports.length, role === 'citizen' ? 'Reports submitted by you' : 'Recently assigned'],
              ['In progress', reportCounts.in_progress || 0, 'Being addressed'],
              ['Under review', reportCounts.under_review || 0, 'Currently being reviewed'],
              ['Resolved', reportCounts.resolved || 0, 'Marked as resolved'],
            ].map(([label, value, note]) => <MetricCard key={label} label={label} value={value} note={note} />)}
          </section>
          <section className="rounded-2xl border border-[#e1e8df] bg-white">
            <div className="flex items-center justify-between gap-4 border-b border-[#edf0eb] px-5 py-4">
              <div>
                <h2 className="font-semibold text-[#24352a]">Recent reports</h2>
                <p className="mt-0.5 text-xs text-[#849087]">The latest activity available to your account</p>
              </div>
              <Button variant="quiet" onClick={() => onNavigate('reports')}>View all <span aria-hidden="true">→</span></Button>
            </div>
            {reports.length ? <ReportTable reports={reports} onOpen={onOpenReport} /> : (
              <div className="p-5">
                <EmptyState
                  title="No reports yet"
                  description={role === 'citizen' ? 'When you submit a community issue, its status and updates will appear here.' : 'There are no reports to display for your account yet.'}
                  action={role === 'citizen' ? <Button onClick={() => onNavigate('new-report')}>Submit your first report</Button> : null}
                />
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}

function MetricCard({ label, value, note }) {
  return (
    <div className="rounded-2xl border border-[#e1e8df] bg-white p-5">
      <p className="text-sm font-medium text-[#6f7d71]">{label}</p>
      <p className="mt-3 text-3xl font-bold tracking-tight text-[#23372a]">{value}</p>
      <p className="mt-1 text-xs text-[#8a968c]">{note}</p>
    </div>
  );
}

function ReportTable({ reports, onOpen }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-[#f8faf7] text-xs uppercase tracking-wide text-[#849087]">
          <tr>
            <th className="px-5 py-3 font-semibold">Report</th>
            <th className="px-5 py-3 font-semibold">Category</th>
            <th className="px-5 py-3 font-semibold">Status</th>
            <th className="px-5 py-3 font-semibold">Submitted</th>
            <th className="px-5 py-3"><span className="sr-only">Open report</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#edf0eb]">
          {reports.map((report) => (
            <tr key={report.id} className="hover:bg-[#fbfcfa]">
              <td className="px-5 py-4">
                <button className="text-left font-semibold text-[#283c2e] hover:text-[#32744b]" onClick={() => onOpen(report.id)}>
                  {report.title}
                  <span className="mt-1 block text-xs font-normal text-[#8a968c]">{report.report_code}</span>
                </button>
              </td>
              <td className="px-5 py-4 text-[#617065]">{report.category?.name || '—'}</td>
              <td className="px-5 py-4"><StatusBadge status={report.status} /></td>
              <td className="px-5 py-4 text-[#778379]">{formatDate(report.created_at)}</td>
              <td className="px-5 py-4 text-right"><Button variant="quiet" className="min-h-8 px-2" onClick={() => onOpen(report.id)}>Details →</Button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReportsPage({ user, onOpenReport, onNavigate }) {
  const role = user.role?.slug;
  const [reports, setReports] = useState([]);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const path = role === 'citizen' ? '/my-reports' : role === 'administrator' ? '/reports' : '/department/reports';
        const params = new URLSearchParams({ page: '1', per_page: '100' });
        if (status) params.set('status', status);
        if (query) params.set('search', query);
        const { data, meta } = await apiRequest(`${path}?${params.toString()}`);
        if (active) {
          setReports(data || []);
          setTotal(meta?.total || data?.length || 0);
        }
      } catch (loadError) {
        if (active) setError(loadError.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [role, status, query]);

  return (
    <>
      <PageTitle
        eyebrow={role === 'citizen' ? 'Your activity' : 'Case management'}
        title={role === 'citizen' ? 'My reports' : role === 'administrator' ? 'All reports' : 'Department reports'}
        description="Review report details, current status, and recent progress."
        action={role === 'citizen' ? <Button onClick={() => onNavigate('new-report')}>+ New report</Button> : null}
      />
      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-[#e1e8df] bg-white p-4 sm:flex-row">
        <form className="flex flex-1 gap-2" onSubmit={(event) => { event.preventDefault(); setQuery(search.trim()); }}>
          <TextInput className="min-w-0 flex-1" label="Search reports" placeholder="Search title or report code" value={search} onChange={(event) => setSearch(fieldValue(event))} />
          <div className="self-end"><Button variant="secondary" type="submit">Search</Button></div>
        </form>
        <SelectInput className="sm:w-52" label="Filter by status" value={status} onChange={(event) => setStatus(fieldValue(event))}>
          <option value="">All statuses</option>
          {Object.entries(statusNames).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </SelectInput>
      </div>
      <Notice>{error}</Notice>
      {loading ? <LoadingPanel label="Loading reports..." /> : reports.length ? (
        <div className="overflow-hidden rounded-2xl border border-[#e1e8df] bg-white">
          <div className="border-b border-[#edf0eb] px-5 py-3 text-xs text-[#849087]">{total} report{total === 1 ? '' : 's'} found</div>
          <ReportTable reports={reports} onOpen={onOpenReport} />
        </div>
      ) : (
        <EmptyState
          title={query || status ? 'No matching reports' : 'No reports to show'}
          description="Try changing your search or status filter."
          action={role === 'citizen' && !query && !status ? <Button onClick={() => onNavigate('new-report')}>Submit a report</Button> : null}
        />
      )}
    </>
  );
}

function NewReportPage({ onCreated, onCancel }) {
  const [categories, setCategories] = useState([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    category_id: '', title: '', description: '', location: '',
    district: '', sector: '', cell: '', village: '', latitude: '', longitude: '',
  });

  useEffect(() => {
    let active = true;
    apiRequest('/categories?per_page=100')
      .then(({ data }) => { if (active) setCategories(data || []); })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoadingCategories(false); });
    return () => { active = false; };
  }, []);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const payload = {
      category_id: Number(form.category_id),
      title: form.title.trim(),
      description: form.description.trim(),
      location: form.location.trim(),
    };
    for (const key of ['district', 'sector', 'cell', 'village']) {
      if (form[key].trim()) payload[key] = form[key].trim();
    }
    for (const key of ['latitude', 'longitude']) {
      if (form[key] !== '') payload[key] = Number(form[key]);
    }
    try {
      const image = event.currentTarget.elements.image.files[0];
      let response;
      if (image) {
        const data = new FormData();
        Object.entries(payload).forEach(([key, value]) => data.set(key, String(value)));
        data.set('image', image);
        response = await apiRequest('/reports', { method: 'POST', file: data });
      } else {
        response = await apiRequest('/reports', { method: 'POST', body: payload });
      }
      onCreated(response.data);
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageTitle eyebrow="Citizen services" title="Submit a report" description="Share a clear description and location so the right department can respond." />
      <form className="grid gap-5 rounded-2xl border border-[#e1e8df] bg-white p-5 sm:p-7" onSubmit={submit}>
        <Notice>{error}</Notice>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput label="Issue category" required value={form.category_id} onChange={(event) => setForm({ ...form, category_id: fieldValue(event) })}>
            <option value="">{loadingCategories ? 'Loading categories...' : 'Choose a category'}</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name} — {category.department?.name}</option>)}
          </SelectInput>
          <TextInput label="Report title" required maxLength={180} placeholder="e.g. Broken streetlight near the market" value={form.title} onChange={(event) => setForm({ ...form, title: fieldValue(event) })} />
        </div>
        <TextArea label="What is happening?" required minLength={20} maxLength={10000} placeholder="Describe the issue, when it happens, and how it affects the community." value={form.description} onChange={(event) => setForm({ ...form, description: fieldValue(event) })} />
        <TextInput label="Street address or recognizable landmark" required maxLength={255} placeholder="Help the response team find the issue" value={form.location} onChange={(event) => setForm({ ...form, location: fieldValue(event) })} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {['district', 'sector', 'cell', 'village'].map((key) => <TextInput key={key} label={humanize(key)} maxLength={100} value={form[key]} onChange={(event) => setForm({ ...form, [key]: fieldValue(event) })} />)}
        </div>
        <details className="rounded-xl border border-[#e8ede6] p-4">
          <summary className="cursor-pointer text-sm font-semibold text-[#536357]">Add map coordinates (optional)</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <TextInput label="Latitude" type="number" step="any" min="-90" max="90" value={form.latitude} onChange={(event) => setForm({ ...form, latitude: fieldValue(event) })} />
            <TextInput label="Longitude" type="number" step="any" min="-180" max="180" value={form.longitude} onChange={(event) => setForm({ ...form, longitude: fieldValue(event) })} />
          </div>
        </details>
        <label className="grid gap-1.5 text-sm font-medium text-[#36463a]">
          Photo evidence (optional)
          <input className="rounded-xl border border-[#dce4da] bg-white p-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-[#edf5ed] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#32744b]" type="file" name="image" accept="image/jpeg,image/png,image/webp" />
          <span className="text-xs font-normal text-[#829084]">JPEG, PNG, or WebP up to 4 MB.</span>
        </label>
        <div className="flex flex-col-reverse gap-2 border-t border-[#edf0eb] pt-5 sm:flex-row sm:justify-end">
          <Button variant="secondary" type="button" onClick={onCancel}>Cancel</Button>
          <Button type="submit" disabled={busy || loadingCategories || categories.length === 0}>{busy ? 'Submitting...' : 'Submit report'}</Button>
        </div>
      </form>
    </>
  );
}

function ReportDetail({ reportId, user, onClose, onChanged, notify }) {
  const [report, setReport] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [priority, setPriority] = useState('normal');
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [categories, setCategories] = useState([]);
  const [editError, setEditError] = useState('');
  const role = user.role?.slug;
  const canUpdateStatus = role === 'administrator' || role === 'department_manager' || role === 'department_staff';
  const canAssign = role === 'administrator' || role === 'department_manager';

  async function loadReport() {
    setLoading(true);
    setError('');
    try {
      const { data } = await apiRequest(`/reports/${reportId}`);
      setReport(data);
      setDepartmentId(data.active_assignment?.department?.id?.toString() || user.department?.id?.toString() || '');
      setPriority(data.priority || 'normal');
      setEditForm({
        title: data.title || '',
        description: data.description || '',
        location: data.location?.address || '',
        district: data.location?.district || '',
        sector: data.location?.sector || '',
        cell: data.location?.cell || '',
        village: data.location?.village || '',
        category_id: data.category?.id?.toString() || '',
      });
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();
    if (role === 'administrator') {
      apiRequest('/departments?per_page=100')
        .then(({ data }) => setDepartments(data || []))
        .catch((loadError) => setError(loadError.message));
    }
  }, [reportId, role]);

  async function runAction(action, successMessage) {
    setBusy(true);
    setError('');
    try {
      await action();
      notify(successMessage, 'success');
      await loadReport();
      onChanged();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateStatus(status) {
    await runAction(
      () => apiRequest(`/reports/${reportId}/status`, { method: 'PATCH', body: { status, remarks: remarks.trim() || undefined } }),
      `Report marked ${statusNames[status].toLowerCase()}.`,
    );
    setRemarks('');
  }

  async function reopenReport() {
    if (remarks.trim().length < 5) {
      setError('Please add at least 5 characters explaining why this report should be reopened.');
      return;
    }
    await runAction(
      () => apiRequest(`/reports/${reportId}/reopen`, { method: 'POST', body: { remarks: remarks.trim() } }),
      'Report reopened.',
    );
    setRemarks('');
  }

  async function assignReport() {
    if (!departmentId) {
      setError('Choose an active department before assigning this report.');
      return;
    }
    await runAction(
      () => apiRequest(`/reports/${reportId}/assign`, { method: 'POST', body: { department_id: Number(departmentId) } }),
      'Report assignment updated.',
    );
  }

  async function updatePriority() {
    await runAction(
      () => apiRequest(`/reports/${reportId}`, { method: 'PATCH', body: { priority } }),
      'Report priority updated.',
    );
  }

  async function beginEdit() {
    setEditError('');
    if (role === 'administrator' && categories.length === 0) {
      try {
        const { data } = await apiRequest('/categories?per_page=100');
        setCategories(data || []);
      } catch (loadError) {
        setEditError(loadError.message);
        return;
      }
    }
    setEditing(true);
  }

  async function saveReport(event) {
    event.preventDefault();
    setBusy(true);
    setEditError('');
    const body = {
      title: editForm.title.trim(),
      description: editForm.description.trim(),
      location: editForm.location.trim(),
      district: editForm.district.trim() || null,
      sector: editForm.sector.trim() || null,
      cell: editForm.cell.trim() || null,
      village: editForm.village.trim() || null,
    };
    if (role === 'administrator') {
      body.category_id = Number(editForm.category_id);
      body.priority = priority;
    }
    try {
      await apiRequest(`/reports/${reportId}`, { method: 'PATCH', body });
      notify('Report details updated.', 'success');
      setEditing(false);
      await loadReport();
      onChanged();
    } catch (saveError) {
      setEditError(saveError.message);
    } finally {
      setBusy(false);
    }
  }

  async function downloadImage(image) {
    try {
      const blob = await downloadReportImage(reportId, image.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = image.original_name;
      link.click();
      URL.revokeObjectURL(url);
    } catch (downloadError) {
      setError(downloadError.message);
    }
  }

  async function uploadImage(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const image = form.elements.image.files[0];
    if (!image) return;
    const data = new FormData();
    data.set('image', image);
    await runAction(
      () => apiRequest(`/reports/${reportId}/images`, { method: 'POST', file: data }),
      'Photo uploaded.',
    );
    form.reset();
  }

  async function archiveReport() {
    if (!window.confirm('Archive this report? It will no longer appear in your active reports.')) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/reports/${reportId}`, { method: 'DELETE' });
      notify('Report archived.', 'success');
      onChanged();
      onClose();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#13241b80] p-0 backdrop-blur-[2px] sm:items-center sm:p-5" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl bg-[#f8faf7] shadow-2xl sm:rounded-3xl" role="dialog" aria-modal="true" aria-labelledby="report-detail-title">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#e8ede6] bg-white/95 px-5 py-4 backdrop-blur sm:px-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#829084]">Report details</p>
            <p className="mt-1 text-sm font-semibold text-[#536357]">{report?.report_code || `#${reportId}`}</p>
          </div>
          <Button variant="quiet" aria-label="Close report details" onClick={onClose}>Close <span aria-hidden="true">×</span></Button>
        </div>
        <div className="grid gap-4 p-5 sm:p-7">
          <Notice>{error}</Notice>
          {loading ? <LoadingPanel label="Loading report details..." /> : report && (
            <>
              <div className="rounded-2xl border border-[#e1e8df] bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 id="report-detail-title" className="text-xl font-bold text-[#24372a] sm:text-2xl">{report.title}</h2>
                    <p className="mt-1 text-sm text-[#7d897f]">{report.category?.name} · Submitted {formatDate(report.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {(role === 'administrator' || (role === 'citizen' && report.status === 'submitted')) && <Button variant="secondary" className="min-h-8 px-3" onClick={beginEdit}>Edit details</Button>}
                    <StatusBadge status={report.status} />
                  </div>
                </div>
                <Notice>{editError}</Notice>
                {editing ? (
                  <form className="mt-5 grid gap-4 border-t border-[#edf0eb] pt-4" onSubmit={saveReport}>
                    <TextInput label="Report title" required maxLength={180} value={editForm.title} onChange={(event) => setEditForm({ ...editForm, title: fieldValue(event) })} />
                    <TextArea label="Description" required minLength={20} maxLength={10000} value={editForm.description} onChange={(event) => setEditForm({ ...editForm, description: fieldValue(event) })} />
                    <TextInput label="Location" required maxLength={255} value={editForm.location} onChange={(event) => setEditForm({ ...editForm, location: fieldValue(event) })} />
                    <div className="grid gap-3 sm:grid-cols-2">
                      {['district', 'sector', 'cell', 'village'].map((key) => <TextInput key={key} label={humanize(key)} maxLength={100} value={editForm[key]} onChange={(event) => setEditForm({ ...editForm, [key]: fieldValue(event) })} />)}
                    </div>
                    {role === 'administrator' && <>
                      <SelectInput label="Category" required value={editForm.category_id} onChange={(event) => setEditForm({ ...editForm, category_id: fieldValue(event) })}>
                        <option value="">Choose category</option>
                        {categories.filter((category) => category.is_active).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                      </SelectInput>
                      <SelectInput label="Priority" value={priority} onChange={(event) => setPriority(fieldValue(event))}>
                        {['low', 'normal', 'high', 'urgent'].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}
                      </SelectInput>
                    </>}
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
                      <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save details'}</Button>
                    </div>
                  </form>
                ) : (
                  <>
                    <p className="mt-5 whitespace-pre-wrap text-sm leading-7 text-[#536257]">{report.description}</p>
                    <div className="mt-5 grid gap-3 border-t border-[#edf0eb] pt-4 sm:grid-cols-2">
                      <DetailItem label="Location" value={report.location?.address} />
                      <DetailItem label="District" value={report.location?.district} />
                      <DetailItem label="Category" value={report.category?.name} />
                      <DetailItem label="Current department" value={report.active_assignment?.department?.name || 'Not assigned'} />
                      {report.citizen?.full_name && <DetailItem label="Submitted by" value={report.citizen.full_name} />}
                    </div>
                  </>
                )}
              </div>

              {canAssign && (
                <div className="rounded-2xl border border-[#e1e8df] bg-white p-5">
                  <h3 className="font-semibold text-[#293b2e]">Department assignment</h3>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
                    {role === 'administrator' ? (
                      <SelectInput className="flex-1" label="Active department" value={departmentId} onChange={(event) => setDepartmentId(fieldValue(event))}>
                        <option value="">Choose department</option>
                        {departments.filter((department) => department.is_active).map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                      </SelectInput>
                    ) : <p className="flex-1 text-sm text-[#6b796e]">Assign within {user.department?.name || 'your department'}.</p>}
                    <Button disabled={busy} onClick={assignReport}>Update assignment</Button>
                  </div>
                </div>
              )}

              {role === 'administrator' && (
                <div className="rounded-2xl border border-[#e1e8df] bg-white p-5">
                  <h3 className="font-semibold text-[#293b2e]">Report priority</h3>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
                    <SelectInput className="flex-1" label="Priority" value={priority} onChange={(event) => setPriority(fieldValue(event))}>
                      {['low', 'normal', 'high', 'urgent'].map((value) => <option key={value} value={value}>{humanize(value)}</option>)}
                    </SelectInput>
                    <Button disabled={busy || priority === report.priority} onClick={updatePriority}>Save priority</Button>
                  </div>
                </div>
              )}

              {canUpdateStatus && transitions[report.status]?.length > 0 && (
                <div className="rounded-2xl border border-[#e1e8df] bg-white p-5">
                  <h3 className="font-semibold text-[#293b2e]">Update status</h3>
                  <p className="mt-1 text-sm text-[#778379]">Choose the next valid step in the report workflow.</p>
                  <TextArea className="mt-4" label="Update or resolution remarks" maxLength={2000} placeholder="Share an update for the person who submitted this report." value={remarks} onChange={(event) => setRemarks(fieldValue(event))} />
                  <div className="mt-3 flex flex-wrap gap-2">
                    {transitions[report.status].map((status) => <Button key={status} disabled={busy || (['resolved', 'rejected'].includes(status) && !remarks.trim())} onClick={() => updateStatus(status)}>{statusNames[status]}</Button>)}
                  </div>
                  {['resolved', 'rejected'].some((status) => transitions[report.status].includes(status)) && <p className="mt-2 text-xs text-[#879289]">Remarks are required to resolve or reject a report.</p>}
                </div>
              )}

              {['resolved', 'rejected'].includes(report.status) && (
                <div className="rounded-2xl border border-[#e1e8df] bg-white p-5">
                  <h3 className="font-semibold text-[#293b2e]">Still needs attention?</h3>
                  <TextArea className="mt-3" label="Why are you reopening this report?" minLength={5} maxLength={2000} value={remarks} onChange={(event) => setRemarks(fieldValue(event))} />
                  <Button className="mt-3" disabled={busy} onClick={reopenReport}>Reopen report</Button>
                </div>
              )}

              <div className="rounded-2xl border border-[#e1e8df] bg-white p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-[#293b2e]">Photo evidence</h3>
                  <span className="text-xs text-[#829084]">{report.images?.length || 0} file(s)</span>
                </div>
                {report.images?.length ? (
                  <ul className="mt-3 grid gap-2">
                    {report.images.map((image) => (
                      <li key={image.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#f7f9f6] px-3 py-2.5">
                        <span className="min-w-0 truncate text-sm text-[#536357]">{image.original_name}</span>
                        <Button variant="quiet" className="shrink-0" onClick={() => downloadImage(image)}>Download</Button>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 text-sm text-[#829084]">No photos attached.</p>}
                {role !== 'citizen' || report.status === 'submitted' ? (
                  <form className="mt-4 flex flex-col gap-2 border-t border-[#edf0eb] pt-4 sm:flex-row sm:items-end" onSubmit={uploadImage}>
                    <label className="grid flex-1 gap-1 text-xs font-semibold text-[#536357]">Add a photo
                      <input className="rounded-lg border border-[#dce4da] p-2 text-sm font-normal file:mr-2 file:border-0 file:bg-transparent file:text-xs" type="file" name="image" accept="image/jpeg,image/png,image/webp" required />
                    </label>
                    <Button type="submit" disabled={busy}>Upload</Button>
                  </form>
                ) : null}
              </div>

                      {report.status_history?.length > 0 && (
                <div className="rounded-2xl border border-[#e1e8df] bg-white p-5">
                  <h3 className="font-semibold text-[#293b2e]">Progress history</h3>
                  <ol className="mt-4 grid gap-4">
                    {report.status_history.slice().reverse().map((entry, index) => (
                      <li key={`${entry.new_status}-${entry.changed_at}-${index}`} className="flex gap-3">
                        <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#5b9c6c]" />
                        <div>
                          <div className="flex flex-wrap items-center gap-2"><StatusBadge status={entry.new_status} /><span className="text-xs text-[#89948b]">{formatDate(entry.changed_at)}</span></div>
                          {entry.remarks && <p className="mt-1 text-sm text-[#647167]">{entry.remarks}</p>}
                          {entry.changed_by && <p className="mt-1 text-xs text-[#89948b]">Updated by {entry.changed_by}</p>}
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {role === 'citizen' && report.status === 'submitted' && (
                <div className="flex justify-end"><Button variant="danger" disabled={busy} onClick={archiveReport}>Archive report</Button></div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function DetailItem({ label, value }) {
  return <div><p className="text-xs font-semibold uppercase tracking-wide text-[#8a968c]">{label}</p><p className="mt-1 text-sm text-[#405145]">{value || '—'}</p></div>;
}

function NotificationsPage({ notify }) {
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    apiRequest('/notifications?page=1&per_page=50')
      .then(({ data }) => { if (active) setNotifications(data || []); })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  async function markRead(id) {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
      setRefresh(refresh + 1);
      notify('Notification marked as read.', 'success');
    } catch (actionError) {
      setError(actionError.message);
    }
  }

  async function markAllRead() {
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH' });
      setRefresh(refresh + 1);
      notify('All notifications marked as read.', 'success');
    } catch (actionError) {
      setError(actionError.message);
    }
  }

  return (
    <>
      <PageTitle eyebrow="Updates" title="Notifications" description="Follow messages and status changes related to your reports." action={notifications.some((item) => !item.read_at) ? <Button variant="secondary" onClick={markAllRead}>Mark all as read</Button> : null} />
      <Notice>{error}</Notice>
      {loading ? <LoadingPanel /> : notifications.length ? (
        <div className="grid gap-2">
          {notifications.map((item) => (
            <article key={item.id} className={`flex items-start justify-between gap-4 rounded-2xl border bg-white p-4 ${item.read_at ? 'border-[#e7ece5]' : 'border-[#bcd8c2]'}`}>
              <div className="flex gap-3">
                <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${item.read_at ? 'bg-[#d6ded5]' : 'bg-[#4b9661]'}`} />
                <div><p className="text-sm leading-6 text-[#35463a]">{item.message}</p><p className="mt-1 text-xs text-[#8a968c]">{formatDate(item.created_at)} · {humanize(item.type)}</p></div>
              </div>
              {!item.read_at && <Button variant="quiet" className="shrink-0" onClick={() => markRead(item.id)}>Mark read</Button>}
            </article>
          ))}
        </div>
      ) : <EmptyState title="You're all caught up" description="New report updates and messages will show up here." />}
    </>
  );
}

function ProfilePage({ user, onUserUpdated, notify }) {
  const [profile, setProfile] = useState({ full_name: user.full_name || '', email: user.email || '', phone: user.phone || '' });
  const [password, setPassword] = useState({ current_password: '', password: '', password_confirmation: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function updateProfile(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await apiRequest('/auth/profile', { method: 'PATCH', body: { full_name: profile.full_name, email: profile.email, phone: profile.phone || null } });
      onUserUpdated(data);
      notify('Profile updated.', 'success');
    } catch (updateError) {
      setError(updateError.message);
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiRequest('/auth/change-password', { method: 'POST', body: password });
      setToken(null);
      onUserUpdated(null);
      notify('Password updated. Sign in again with your new password.', 'success');
    } catch (updateError) {
      setError(updateError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageTitle eyebrow="Account settings" title="My profile" description="Update your contact details and account password." />
      <Notice>{error}</Notice>
      <form className="mb-4 grid gap-4 rounded-2xl border border-[#e1e8df] bg-white p-5 sm:grid-cols-2 sm:p-6" onSubmit={updateProfile}>
        <h2 className="sm:col-span-2 font-semibold text-[#293b2e]">Contact details</h2>
        <TextInput label="Full name" maxLength={150} required value={profile.full_name} onChange={(event) => setProfile({ ...profile, full_name: fieldValue(event) })} />
        <TextInput label="Email address" type="email" required value={profile.email} onChange={(event) => setProfile({ ...profile, email: fieldValue(event) })} />
        <TextInput label="Phone number" type="tel" maxLength={30} value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: fieldValue(event) })} />
        <div className="flex items-end"><Button disabled={busy} type="submit">Save changes</Button></div>
      </form>
      <form className="grid gap-4 rounded-2xl border border-[#e1e8df] bg-white p-5 sm:grid-cols-2 sm:p-6" onSubmit={changePassword}>
        <h2 className="sm:col-span-2 font-semibold text-[#293b2e]">Change password</h2>
        <TextInput label="Current password" type="password" required value={password.current_password} onChange={(event) => setPassword({ ...password, current_password: fieldValue(event) })} />
        <div />
        <TextInput label="New password" type="password" minLength={10} required value={password.password} onChange={(event) => setPassword({ ...password, password: fieldValue(event) })} />
        <TextInput label="Confirm new password" type="password" required value={password.password_confirmation} onChange={(event) => setPassword({ ...password, password_confirmation: fieldValue(event) })} />
        <p className="text-xs leading-5 text-[#829084] sm:col-span-2">At least 10 characters, including an uppercase letter, a lowercase letter, and a number. Changing your password signs you out on all devices.</p>
        <div className="sm:col-span-2"><Button disabled={busy} type="submit">Update password</Button></div>
      </form>
    </>
  );
}

function AdminPage({ notify }) {
  const [tab, setTab] = useState('users');
  const tabs = [['users', 'Users'], ['departments', 'Departments'], ['categories', 'Categories']];
  return (
    <>
      <PageTitle eyebrow="Administration" title="Manage system" description="Manage users, departments, and issue categories." />
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-xl bg-[#eaf0e8] p-1">
        {tabs.map(([key, label]) => <button key={key} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === key ? 'bg-white text-[#276641] shadow-sm' : 'text-[#6f7d71] hover:text-[#314639]'}`} onClick={() => setTab(key)}>{label}</button>)}
      </div>
      <AdminResource key={tab} type={tab} notify={notify} />
    </>
  );
}

function AdminResource({ type, notify }) {
  const [rows, setRows] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const endpoint = type === 'users'
          ? `/users?per_page=100${search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ''}`
          : type === 'departments'
            ? '/departments?include_inactive=true&per_page=100'
            : '/categories?include_inactive=true&per_page=100';
        const [{ data }, departmentResponse, roleResponse] = await Promise.all([
          apiRequest(endpoint),
          type === 'users' || type === 'categories' ? apiRequest('/departments?include_inactive=true&per_page=100') : Promise.resolve(null),
          type === 'users' ? apiRequest('/roles') : Promise.resolve(null),
        ]);
        if (active) {
          setRows(data || []);
          setDepartments(departmentResponse?.data || []);
          setRoles(roleResponse?.data || []);
        }
      } catch (loadError) {
        if (active) setError(loadError.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [type, search, refresh]);

  async function create(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    let endpoint;
    let body;
    if (type === 'users') {
      endpoint = editingId ? `/users/${editingId}` : '/users';
      body = {
        full_name: form.full_name,
        email: form.email,
        phone: form.phone || null,
        role_id: Number(form.role_id),
        department_id: form.department_id ? Number(form.department_id) : null,
      };
      if (form.password) {
        body.password = form.password;
        body.password_confirmation = form.password_confirmation;
      }
    } else if (type === 'departments') {
      endpoint = editingId ? `/departments/${editingId}` : '/departments';
      body = { name: form.name, description: form.description || null, email: form.email || null, phone: form.phone || null };
    } else {
      endpoint = editingId ? `/categories/${editingId}` : '/categories';
      body = { name: form.name, description: form.description || null, department_id: Number(form.department_id) };
    }

    try {
      await apiRequest(endpoint, { method: editingId ? 'PATCH' : 'POST', body });
      setForm({});
      setEditingId(null);
      setRefresh(refresh + 1);
      notify(`${resourceName} ${editingId ? 'updated' : 'created'}.`, 'success');
    } catch (createError) {
      setError(createError.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(row) {
    const resource = type === 'users' ? 'users' : type;
    const nextActive = !row.is_active;
    const endpoint = `/${resource}/${row.id}`;
    try {
      if (!nextActive && type === 'users') {
        await apiRequest(endpoint, { method: 'DELETE' });
      } else {
        await apiRequest(endpoint, { method: 'PATCH', body: { is_active: nextActive } });
      }
      setRefresh(refresh + 1);
      notify(`${humanize(type.slice(0, -1))} ${nextActive ? 'activated' : 'deactivated'}.`, 'success');
    } catch (actionError) {
      setError(actionError.message);
    }
  }

  const resourceName = { users: 'user', departments: 'department', categories: 'category' }[type];

  function editRow(row) {
    setEditingId(row.id);
    if (type === 'users') {
      setForm({
        full_name: row.full_name || '',
        email: row.email || '',
        phone: row.phone || '',
        role_id: String(row.role?.id || ''),
        department_id: row.department?.id ? String(row.department.id) : '',
      });
    } else if (type === 'departments') {
      setForm({ name: row.name || '', description: row.description || '', email: row.email || '', phone: row.phone || '' });
    } else {
      setForm({
        name: row.name || '',
        description: row.description || '',
        department_id: String(row.department?.id || ''),
      });
    }
  }

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)]">
      <section className="overflow-hidden rounded-2xl border border-[#e1e8df] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#edf0eb] px-4 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-5">
          <div><h2 className="font-semibold text-[#293b2e]">{humanize(type)}</h2><p className="mt-1 text-xs text-[#829084]">Create and activate records.</p></div>
          {type === 'users' && <form className="flex gap-2" onSubmit={(event) => event.preventDefault()}><input className="min-h-10 min-w-0 rounded-lg border border-[#dce4da] px-3 text-sm" placeholder="Search users" value={search} onChange={(event) => setSearch(fieldValue(event))} /><Button variant="secondary" type="button" onClick={() => setRefresh(refresh + 1)}>Search</Button></form>}
        </div>
        <Notice>{error}</Notice>
        {loading ? <div className="p-4"><LoadingPanel /></div> : rows.length ? (
          <div className="divide-y divide-[#edf0eb]">
            {rows.map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#35463a]">{row.full_name || row.name}</p>
                  <p className="mt-1 truncate text-xs text-[#829084]">
                    {type === 'users' ? `${row.email} · ${row.role?.name || '—'}${row.department?.name ? ` · ${row.department.name}` : ''}` : type === 'categories' ? `${row.department?.name || 'No department'}${row.description ? ` · ${row.description}` : ''}` : row.email || row.description || 'Department'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.is_active ? 'bg-[#e8f5eb] text-[#287043]' : 'bg-[#f0f1ef] text-[#747d75]'}`}>{row.is_active ? 'Active' : 'Inactive'}</span>
                  <Button variant="quiet" className="min-h-8 px-3" onClick={() => editRow(row)}>Edit</Button>
                  <Button variant={row.is_active ? 'danger' : 'secondary'} className="min-h-8 px-3" onClick={() => toggleActive(row)}>{row.is_active ? 'Deactivate' : 'Activate'}</Button>
                </div>
              </div>
            ))}
          </div>
        ) : <div className="p-4"><EmptyState title={`No ${type} found`} description={type === 'users' ? 'Create the first managed account using the form.' : 'Add a record using the form.'} /></div>}
      </section>
      <form className="grid gap-4 rounded-2xl border border-[#e1e8df] bg-white p-5" onSubmit={create}>
        <div><h2 className="font-semibold text-[#293b2e]">{editingId ? `Edit ${resourceName}` : `Add ${resourceName}`}</h2><p className="mt-1 text-xs text-[#829084]">{editingId ? 'Update this record.' : 'New records are active by default.'}</p></div>
        {type === 'users' ? (
          <>
            <TextInput label="Full name" required maxLength={150} value={form.full_name || ''} onChange={(event) => setForm({ ...form, full_name: fieldValue(event) })} />
            <TextInput label="Email" type="email" required maxLength={255} value={form.email || ''} onChange={(event) => setForm({ ...form, email: fieldValue(event) })} />
            <TextInput label="Phone (optional)" maxLength={30} value={form.phone || ''} onChange={(event) => setForm({ ...form, phone: fieldValue(event) })} />
            <SelectInput label="Role" required value={form.role_id || ''} onChange={(event) => setForm({ ...form, role_id: fieldValue(event), department_id: '' })}>
              <option value="">Choose role</option>
              {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
            </SelectInput>
            {['department_manager', 'department_staff'].includes(roles.find((role) => String(role.id) === form.role_id)?.slug) && (
              <SelectInput label="Department" required value={form.department_id || ''} onChange={(event) => setForm({ ...form, department_id: fieldValue(event) })}>
                <option value="">Choose department</option>
                {departments.filter((department) => department.is_active).map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
              </SelectInput>
            )}
            <TextInput label={editingId ? 'New password (optional)' : 'Temporary password'} type="password" minLength={10} required={!editingId} value={form.password || ''} onChange={(event) => setForm({ ...form, password: fieldValue(event) })} />
            <TextInput label="Confirm password" type="password" required={!editingId || Boolean(form.password)} value={form.password_confirmation || ''} onChange={(event) => setForm({ ...form, password_confirmation: fieldValue(event) })} />
          </>
        ) : (
          <>
            <TextInput label="Name" required maxLength={120} value={form.name || ''} onChange={(event) => setForm({ ...form, name: fieldValue(event) })} />
            <TextArea label="Description (optional)" maxLength={2000} value={form.description || ''} onChange={(event) => setForm({ ...form, description: fieldValue(event) })} />
            {type === 'departments' && <>
              <TextInput label="Contact email (optional)" type="email" value={form.email || ''} onChange={(event) => setForm({ ...form, email: fieldValue(event) })} />
              <TextInput label="Phone (optional)" maxLength={30} value={form.phone || ''} onChange={(event) => setForm({ ...form, phone: fieldValue(event) })} />
            </>}
            {type === 'categories' && (
              <SelectInput label="Department" required value={form.department_id || ''} onChange={(event) => setForm({ ...form, department_id: fieldValue(event) })}>
                <option value="">Choose department</option>
                {departments.filter((department) => department.is_active).map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
              </SelectInput>
            )}
          </>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>{busy ? 'Saving...' : `${editingId ? 'Save' : 'Create'} ${resourceName}`}</Button>
          {editingId && <Button variant="secondary" type="button" onClick={() => { setEditingId(null); setForm({}); }}>Cancel</Button>}
        </div>
      </form>
    </div>
  );
}

function DashboardShell({ user, page, onNavigate, onLogout, children }) {
  const nav = navByRole[user.role?.slug] || navByRole.citizen;
  return (
    <div className="min-h-screen bg-[#f5f7f3] lg:grid lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="border-b border-[#e3e9e0] bg-white lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 px-5 py-4 lg:block lg:px-5 lg:py-7">
          <a href="/" className="flex items-center gap-3 font-bold text-[#203629]">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#246b45] text-xs font-black text-white">SC</span>
            <span className="text-sm">Community reports<span className="mt-0.5 block text-[9px] uppercase tracking-[0.17em] text-[#829084]">SCRS platform</span></span>
          </a>
          <div className="hidden rounded-2xl bg-[#f4f7f2] p-3 lg:mt-8 lg:block">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#dceede] text-sm font-bold text-[#32744b]">{initials(user.full_name)}</span>
            <p className="mt-3 truncate text-sm font-semibold text-[#35463a]">{user.full_name}</p>
            <p className="mt-0.5 truncate text-xs text-[#849087]">{roleNames[user.role?.slug]}</p>
          </div>
        </div>
        <nav className="scrollbar-hidden flex gap-1 overflow-x-auto px-3 pb-3 lg:grid lg:gap-1 lg:overflow-visible lg:px-3">
          {nav.map(([key, label], index) => (
            <button key={key} className={`flex shrink-0 items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition lg:w-full ${page === key ? 'bg-[#eaf4ea] text-[#286743]' : 'text-[#68766b] hover:bg-[#f5f8f4] hover:text-[#34493a]'}`} onClick={() => onNavigate(key)}>
              <span aria-hidden="true" className="grid h-5 w-5 place-items-center text-xs font-bold">{['overview', 'reports', 'new-report', 'notifications', 'profile', 'admin'].indexOf(key) + 1 || index + 1}</span>{label}
            </button>
          ))}
        </nav>
        <div className="hidden border-t border-[#edf0eb] p-4 lg:absolute lg:bottom-0 lg:left-0 lg:right-0 lg:block">
          <button className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-[#68766b] hover:bg-[#f5f8f4]" onClick={onLogout}>Sign out <span className="float-right">↗</span></button>
          <div className="mt-3 flex gap-3 text-xs">
            <a className="text-[#849087] hover:text-[#32744b]" href={GITHUB_URL} target="_blank" rel="noreferrer">API / GitHub</a>
            <a className="text-[#849087] hover:text-[#32744b]" href={DOCUMENTATION_URL} target="_blank" rel="noreferrer">Docs</a>
          </div>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#e3e9e0] bg-[#f8faf7]/90 px-5 backdrop-blur sm:px-8">
          <p className="text-sm font-medium text-[#78857a]">{user.department?.name || 'Community services'}</p>
          <div className="flex items-center gap-2">
            <a className="hidden rounded-lg px-3 py-2 text-xs font-semibold text-[#68766b] hover:bg-white sm:inline-flex" href={DOCUMENTATION_URL} target="_blank" rel="noreferrer">Help & docs ↗</a>
            <button className="grid h-9 w-9 place-items-center rounded-xl bg-[#e3efe2] text-xs font-bold text-[#32744b] lg:hidden" aria-label="Sign out" onClick={onLogout}>{initials(user.full_name)}</button>
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-8 sm:py-8">
          {children}
          <footer className="mt-10 flex flex-col gap-2 border-t border-[#e3e9e0] pt-4 text-xs text-[#89948b] sm:flex-row sm:justify-between">
            <span>SCRS · Community reporting and follow-up</span>
            <span>Demonstration platform — not an emergency service.</span>
          </footer>
        </main>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(getToken()));
  const [view, setView] = useState('home');
  const [page, setPage] = useState('overview');
  const [authMode, setAuthMode] = useState('login');
  const [startupNotice, setStartupNotice] = useState('');
  const [selectedReport, setSelectedReport] = useState(null);
  const [toast, setToast] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const token = getToken();
    if (!token) return undefined;
    let active = true;
    apiRequest('/auth/profile')
      .then(({ data }) => { if (active) { setUser(data); setView('app'); } })
      .catch((error) => {
        if (active) {
          setToken(null);
          if (error.status !== 401) setStartupNotice(error.message);
        }
      })
      .finally(() => { if (active) setAuthLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    function onUnauthorized() {
      setUser(null);
      setView('login');
      setAuthMode('login');
      setStartupNotice('Your session expired. Please sign in again.');
    }
    window.addEventListener('scrs:unauthorized', onUnauthorized);
    return () => window.removeEventListener('scrs:unauthorized', onUnauthorized);
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function showToast(message, tone = 'error') {
    setToast({ message, tone, id: Date.now() });
  }

  function openAuth(mode) {
    setAuthMode(mode);
    setView(mode);
  }

  function onAuthSuccess(nextUser) {
    setUser(nextUser);
    setView('app');
    setPage('overview');
    setStartupNotice('');
    showToast(`Welcome, ${nextUser.full_name.split(' ')[0]}.`, 'success');
  }

  async function logout() {
    try {
      if (getToken()) await apiRequest('/auth/logout', { method: 'POST' });
    } catch (error) {
      showToast(error.message);
    } finally {
      setToken(null);
      setUser(null);
      setView('home');
      setSelectedReport(null);
    }
  }

  if (authLoading) return <div className="grid min-h-screen place-items-center text-sm text-[#68766b]">Restoring your session...</div>;
  if (!user && view === 'home') return <LandingPage notice={startupNotice} onLogin={() => openAuth('login')} onRegister={() => openAuth('register')} />;
  if (!user) return <AuthPage mode={authMode} notice={startupNotice} onModeChange={openAuth} onSuccess={onAuthSuccess} onBack={() => setView('home')} />;

  let content;
  if (page === 'overview') {
    content = <Overview key={reloadKey} user={user} onNavigate={setPage} onOpenReport={setSelectedReport} />;
  } else if (page === 'reports') {
    content = <ReportsPage key={reloadKey} user={user} onOpenReport={setSelectedReport} onNavigate={setPage} />;
  } else if (page === 'new-report' && user.role?.slug === 'citizen') {
    content = <NewReportPage onCreated={(report) => { showToast(`Report ${report.report_code} submitted.`, 'success'); setPage('reports'); setReloadKey(reloadKey + 1); }} onCancel={() => setPage('reports')} />;
  } else if (page === 'notifications') {
    content = <NotificationsPage notify={showToast} />;
  } else if (page === 'profile') {
    content = <ProfilePage user={user} onUserUpdated={(nextUser) => { if (nextUser) setUser(nextUser); else { setUser(null); setView('login'); } }} notify={showToast} />;
  } else if (page === 'admin' && user.role?.slug === 'administrator') {
    content = <AdminPage notify={showToast} />;
  } else {
    content = <Overview user={user} onNavigate={setPage} onOpenReport={setSelectedReport} />;
  }

  return (
    <>
      <DashboardShell user={user} page={page} onNavigate={setPage} onLogout={logout}>{content}</DashboardShell>
      {selectedReport && <ReportDetail key={selectedReport} reportId={selectedReport} user={user} onClose={() => setSelectedReport(null)} onChanged={() => setReloadKey((current) => current + 1)} notify={showToast} />}
      {toast && <div className={`fixed bottom-4 right-4 z-[60] max-w-[calc(100vw-2rem)] rounded-xl border px-4 py-3 text-sm font-medium shadow-xl ${toast.tone === 'success' ? 'border-[#c9e6d0] bg-white text-[#276641]' : 'border-[#f2d0cb] bg-white text-[#a23e35]'}`} role="status">{toast.message}</div>}
    </>
  );
}
