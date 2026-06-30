import { useEffect, useState } from 'react'
import { Toaster, toast } from 'sonner'
import {
  GitPullRequest, GitMerge, GitBranch, AlertTriangle, Check, CheckCheck,
  Wallet, Loader2, Plus, ScanLine, RotateCcw, Files, FolderOpen,
  ChevronDown, ExternalLink, CircleDot, FileCode2, Terminal,
} from 'lucide-react'
import { read, write, connectWallet, isWalletConnected, CONTRACT } from './genlayer'
import { Button } from './components/ui'

const EXPLORER = `https://explorer-bradbury.genlayer.com/contract/${CONTRACT}`
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`
const MONO = { fontFamily: 'JetBrains Mono, ui-monospace, monospace' }
const fileName = (t: string) =>
  t.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'change'
type Change = { id: string; author: string; title: string; spec: string; code: string; state: string; decision: string; findings: string[]; summary: string; revisions: number }

export default function App() {
  const [wallet, setWallet] = useState<string | null>(null)
  const [stats, setStats] = useState({ total_changes: 0, approved: 0 })
  const [changes, setChanges] = useState<Change[]>([]); const [sel, setSel] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState(''); const [spec, setSpec] = useState(''); const [code, setCode] = useState('')
  const [rev, setRev] = useState(''); const [creating, setCreating] = useState(false); const [busy, setBusy] = useState<string | null>(null)

  async function load() {
    try {
      const s = (await read('stats')) as any
      setStats({ total_changes: Number(s?.total_changes ?? 0), approved: Number(s?.approved ?? 0) })
      const total = Number(s?.total_changes ?? 0); const out: Change[] = []
      for (let i = total - 1; i >= 0 && i >= total - 24; i--) { try { const c = (await read('get_change', [String(i)])) as any; if (c?.exists) out.push({ ...c, id: String(i), findings: c.findings ?? [] }) } catch {} }
      setChanges(out); if (!sel && out.length) setSel(out[0].id)
    } catch (e) { console.warn(e) }
  }
  useEffect(() => { load(); setWallet(isWalletConnected() ? 'connected' : null) /* eslint-disable-next-line */ }, [])

  async function connect() { try { const a = await connectWallet(); setWallet(a); toast.success(`Connected · ${short(a)}`) } catch (e: any) { toast.error(e?.message ?? 'Failed') } }
  async function submit() { if (!title.trim() || !spec.trim() || !code.trim()) return toast.error('Title, spec, code.'); setCreating(true); const t = toast.loading('Opening PR…'); try { const id = (await write('submit_change', [title.trim(), spec.trim(), code.trim()])) as any; toast.success('PR opened.', { id: t }); setTitle(''); setSpec(''); setCode(''); setOpen(false); await load(); if (typeof id === 'string') setSel(id) } catch (e: any) { toast.error(`Failed: ${e?.shortMessage ?? e?.message ?? e}`, { id: t }) } finally { setCreating(false) } }
  async function review(c: Change) { setBusy(c.id); const t = toast.loading('Reviewing… (30–60s)'); try { await write('review', [c.id]); const x = (await read('get_change', [c.id])) as any; toast.success(x?.decision === 'approved' ? 'Approved ✓' : 'Needs changes', { id: t }); await load() } catch (e: any) { toast.error(`Failed: ${e?.shortMessage ?? e?.message ?? e}`, { id: t }) } finally { setBusy(null) } }
  async function revise(c: Change) { if (!rev.trim()) return toast.error('Revised code.'); setBusy(c.id); const t = toast.loading('Re-opening…'); try { await write('revise', [c.id, rev.trim()]); setRev(''); toast.success('Re-opened.', { id: t }); await load() } catch (e: any) { toast.error(`Failed: ${e?.shortMessage ?? e?.message ?? e}`, { id: t }) } finally { setBusy(null) } }

  const c = changes.find((x) => x.id === sel) || null

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-background text-foreground" style={MONO}>
      <Toaster theme="dark" position="top-right" richColors />

      {/* ════ workbench: activity bar · explorer · editor ════ */}
      <div className="flex min-h-0 flex-1">

        {/* activity bar */}
        <nav className="flex w-12 shrink-0 flex-col items-center gap-6 border-r border-border bg-[#0c0f15] py-4">
          <Terminal className="h-5 w-5 text-primary" />
          <div className="relative flex w-full justify-center">
            <span className="absolute left-0 top-1/2 h-6 -translate-y-1/2 border-l-2 border-primary" />
            <Files className="h-5 w-5 text-foreground" />
          </div>
          <GitBranch className="h-5 w-5 text-muted" />
          <GitMerge className="mt-auto h-5 w-5 text-muted" />
        </nav>

        {/* explorer sidebar */}
        <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-surface">
          <div className="flex items-center justify-between px-3 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
            <span>Explorer</span>
            <button onClick={() => setOpen(!open)} title="New change" className="rounded p-1 text-muted transition-colors hover:bg-white/[0.06] hover:text-foreground">
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1 px-2 py-1 text-xs font-semibold text-foreground/90">
            <ChevronDown className="h-3.5 w-3.5 text-muted" />
            <FolderOpen className="h-4 w-4 text-accent" />
            <span className="tracking-tight">CODEREVIEWGATE</span>
            <span className="ml-auto rounded bg-white/[0.05] px-1.5 text-[10px] text-muted">{changes.length}</span>
          </div>

          {/* file tree */}
          <div className="min-h-0 flex-1 overflow-y-auto pb-2">
            {changes.length === 0 && (
              <div className="px-6 py-8 text-center text-[11px] leading-relaxed text-muted">
                No changes tracked.<br />Hit <span className="text-foreground">＋</span> to open one.
              </div>
            )}
            {changes.map((x) => {
              const active = sel === x.id && !open
              const approved = x.decision === 'approved'
              const needs = x.decision === 'needs_changes'
              const Icon = approved ? GitMerge : needs ? AlertTriangle : CircleDot
              const tone = approved ? 'text-true' : needs ? 'text-false' : 'text-accent'
              return (
                <button
                  key={x.id}
                  onClick={() => { setSel(x.id); setOpen(false) }}
                  className={`relative flex w-full items-center gap-2 py-[5px] pl-7 pr-2 text-left text-[13px] transition-colors ${active ? 'bg-primary/10 text-foreground' : 'text-foreground/75 hover:bg-white/[0.04]'}`}
                >
                  {active && <span className="absolute left-0 top-0 h-full w-0.5 bg-primary" />}
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${tone}`} />
                  <span className="truncate">{fileName(x.title)}.diff</span>
                  <span className="ml-auto shrink-0 text-[10px] text-muted/70">#{x.id}{x.revisions > 0 ? `·r${x.revisions}` : ''}</span>
                </button>
              )
            })}
          </div>

          {/* sidebar footer: wallet + contract link */}
          <div className="space-y-2 border-t border-border p-3">
            <Button size="sm" variant={wallet ? 'outline' : 'primary'} className="w-full" onClick={connect}>
              <Wallet className="h-4 w-4" />
              {wallet && wallet !== 'connected' ? short(wallet) : wallet ? 'Connected' : 'Connect Wallet'}
            </Button>
            <a
              href={EXPLORER}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded-md border border-border bg-background/60 px-2.5 py-1.5 text-[11px] text-muted transition-colors hover:border-accent/40 hover:text-accent"
            >
              <span className="flex items-center gap-1.5"><FileCode2 className="h-3.5 w-3.5" /> CONTRACT</span>
              <span className="flex items-center gap-1">{short(CONTRACT)} <ExternalLink className="h-3 w-3" /></span>
            </a>
          </div>
        </aside>

        {/* editor area */}
        <main className="flex min-w-0 flex-1 flex-col bg-background">
          {/* editor tab strip */}
          <div className="flex items-stretch border-b border-border bg-surface">
            {open ? (
              <div className="flex items-center gap-2 border-r border-t-2 border-border border-t-accent bg-background px-3 py-2 text-xs">
                <CircleDot className="h-3.5 w-3.5 text-accent" />
                <span className="text-foreground">untitled-change.diff</span>
                <button onClick={() => setOpen(false)} className="ml-1 text-muted hover:text-foreground">×</button>
              </div>
            ) : c ? (
              <div className="flex items-center gap-2 border-r border-t-2 border-border border-t-primary bg-background px-3 py-2 text-xs">
                {c.decision === 'approved' ? <GitMerge className="h-3.5 w-3.5 text-true" /> : c.decision === 'needs_changes' ? <AlertTriangle className="h-3.5 w-3.5 text-false" /> : <CircleDot className="h-3.5 w-3.5 text-accent" />}
                <span className="text-foreground">{fileName(c.title)}.diff</span>
                <span className="text-muted">#{c.id}</span>
              </div>
            ) : (
              <div className="px-3 py-2 text-xs text-muted">No file open</div>
            )}
            <div className="ml-auto flex items-center gap-3 px-4 text-[11px] text-muted">
              <span className="flex items-center gap-1"><GitPullRequest className="h-3.5 w-3.5" /> {stats.total_changes} open</span>
              <span className="flex items-center gap-1 text-true"><GitMerge className="h-3.5 w-3.5" /> {stats.approved} merged</span>
            </div>
          </div>

          {/* editor body */}
          <div className="min-h-0 flex-1 overflow-hidden">
            {open ? (
              /* ── composer: a new untitled change ── */
              <div className="mx-auto flex h-full w-full max-w-3xl flex-col gap-3 p-6">
                <div className="flex items-center gap-2 text-sm font-bold text-foreground"><Plus className="h-4 w-4 text-primary" /> New change request</div>
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="title — short summary of the change" style={MONO} className="rounded-md border border-border bg-[#0c0f15] px-3 py-2 text-sm text-foreground outline-none focus:border-accent/50" />
                <input value={spec} onChange={(e) => setSpec(e.target.value)} placeholder="spec — what must this code do?" style={MONO} className="rounded-md border border-border bg-[#0c0f15] px-3 py-2 text-sm text-foreground outline-none focus:border-accent/50" />
                <textarea value={code} onChange={(e) => setCode(e.target.value)} placeholder="// paste the code to review…" style={MONO} className="min-h-0 flex-1 resize-none rounded-md border border-border bg-[#0a0d12] px-3 py-2.5 text-[12.5px] leading-6 text-foreground/90 outline-none focus:border-accent/50" />
                <div className="flex items-center justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                  <Button size="sm" onClick={submit} disabled={creating}>{creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitPullRequest className="h-4 w-4" />} Open change</Button>
                </div>
              </div>
            ) : !c ? (
              <div className="grid h-full place-items-center text-sm text-muted">
                <div className="text-center">
                  <FolderOpen className="mx-auto h-10 w-10 text-border" />
                  <p className="mt-3">Select a change from the Explorer</p>
                </div>
              </div>
            ) : (
              /* ── split: line-numbered code pane │ review + findings ── */
              <div className="grid h-full grid-cols-1 lg:grid-cols-[1.6fr_minmax(320px,1fr)]">
                {/* code pane */}
                <div className="flex min-h-0 flex-col border-b border-border lg:border-b-0 lg:border-r">
                  <div className="flex items-center gap-2 border-b border-border bg-surface px-3 py-1.5 text-[11px] text-muted">
                    <FileCode2 className="h-3.5 w-3.5 text-accent" /> {fileName(c.title)}.diff
                    <span className="ml-auto">{c.code.split('\n').length} lines</span>
                  </div>
                  <div className="min-h-0 flex-1 overflow-auto bg-[#0a0d12]">
                    {c.code.split('\n').map((ln, i) => (
                      <div key={i} className="flex text-[12.5px] leading-6">
                        <span className="sticky left-0 w-12 shrink-0 select-none border-r border-border/60 bg-[#0a0d12] px-2 text-right text-muted/45">{i + 1}</span>
                        <span className="whitespace-pre px-4 text-foreground/90">{ln || ' '}</span>
                      </div>
                    ))}
                  </div>
                  <div className="border-t border-border bg-surface px-3 py-2 text-[11px] text-muted">
                    <span className="text-accent">spec › </span>{c.spec}
                    <span className="ml-2 text-muted/70">· {short(c.author)}</span>
                  </div>
                </div>

                {/* review / findings pane */}
                <div className="flex min-h-0 flex-col overflow-y-auto bg-surface/40">
                  <div className="border-b border-border px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">Review · Findings</div>
                  <div className="flex-1 space-y-4 p-4">
                    {c.decision === 'approved' ? (
                      <div className="flex items-center gap-2 rounded-lg border border-true/30 bg-true/10 px-3 py-2 text-sm font-bold text-true"><CheckCheck className="h-4 w-4" /> Approved — ready to merge</div>
                    ) : c.decision === 'needs_changes' ? (
                      <div className="flex items-center gap-2 rounded-lg border border-false/30 bg-false/10 px-3 py-2 text-sm font-bold text-false"><AlertTriangle className="h-4 w-4" /> Changes requested</div>
                    ) : (
                      <div className="flex items-center gap-2 rounded-lg border border-border bg-white/[0.02] px-3 py-2 text-sm text-muted"><ScanLine className="h-4 w-4" /> Awaiting review</div>
                    )}

                    {c.findings.length > 0 ? (
                      <ul className="space-y-1.5">
                        {c.findings.map((f, i) => (
                          <li key={i} className="flex items-start gap-2 rounded-md border border-border/70 bg-background/50 px-2.5 py-1.5 text-xs text-foreground/85">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-false" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    ) : c.state === 'reviewed' ? (
                      <div className="flex items-center gap-2 text-xs text-true"><Check className="h-3.5 w-3.5" /> No blocking findings.</div>
                    ) : null}

                    {c.summary && c.state === 'reviewed' && (
                      <p className="rounded-md border border-border/60 bg-background/40 p-2.5 text-xs leading-relaxed text-muted">{c.summary}</p>
                    )}

                    {c.state === 'pending' && (
                      <Button size="sm" className="w-full" disabled={busy === c.id} onClick={() => review(c)}>
                        {busy === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />} Run consensus review
                      </Button>
                    )}

                    {c.decision === 'needs_changes' && (
                      <div className="space-y-2">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-muted">Push revision</div>
                        <textarea value={rev} onChange={(e) => setRev(e.target.value)} rows={6} placeholder="// revised code…" style={MONO} className="w-full resize-none rounded-md border border-border bg-[#0a0d12] px-2.5 py-2 text-[12px] leading-5 text-foreground/90 outline-none focus:border-accent/50" />
                        <Button size="sm" variant="outline" className="w-full" disabled={busy === c.id} onClick={() => revise(c)}>
                          {busy === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />} Push revision &amp; re-review
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* ════ status bar (bottom — not a header) ════ */}
      <footer className="flex items-center gap-4 border-t border-border bg-primary/90 px-3 py-1 text-[11px] font-medium text-primary-foreground">
        <span className="flex items-center gap-1"><GitBranch className="h-3.5 w-3.5" /> bradbury · 4221</span>
        <span className="flex items-center gap-1"><GitPullRequest className="h-3.5 w-3.5" /> {stats.total_changes}</span>
        <span className="flex items-center gap-1"><GitMerge className="h-3.5 w-3.5" /> {stats.approved} merged</span>
        <a href={EXPLORER} target="_blank" rel="noreferrer" className="ml-auto flex items-center gap-1 hover:underline">{short(CONTRACT)} <ExternalLink className="h-3 w-3" /></a>
        <span className="flex items-center gap-1">{wallet ? <><Wallet className="h-3.5 w-3.5" /> {wallet === 'connected' ? 'connected' : short(wallet)}</> : 'not connected'}</span>
      </footer>
    </div>
  )
}
