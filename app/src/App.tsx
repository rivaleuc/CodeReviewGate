import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Toaster, toast } from 'sonner'
import { GitPullRequest, Wallet, Loader2, Plus, Check, AlertTriangle, ScanLine, RotateCcw, GitMerge } from 'lucide-react'
import { read, write, connectWallet, isWalletConnected, CONTRACT } from './genlayer'
import { Button } from './components/ui'
import { NumberTicker } from './components/magic'

const EXPLORER = `https://explorer-bradbury.genlayer.com/contract/${CONTRACT}`
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`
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
    <div className="flex min-h-screen flex-col bg-background font-sans text-foreground">
      <Toaster theme="dark" position="top-right" richColors />
      <header className="border-b border-border"><div className="mx-auto flex h-16 max-w-6xl items-center gap-2.5 px-5">
        <GitPullRequest className="h-5 w-5 text-primary" /><span className="text-[15px] font-bold tracking-tight">CodeReviewGate</span>
        <div className="ml-4 hidden font-mono text-xs text-muted md:block"><b className="text-foreground"><NumberTicker value={stats.total_changes} /></b> PRs · <b className="text-primary"><NumberTicker value={stats.approved} /></b> approved</div>
        <Button size="sm" className="ml-auto" variant="outline" onClick={() => setOpen(!open)}><Plus className="h-4 w-4" /> New PR</Button>
        <Button size="sm" className="ml-2" variant={wallet ? 'outline' : 'primary'} onClick={connect}><Wallet className="h-4 w-4" />{wallet && wallet !== 'connected' ? short(wallet) : wallet ? 'Connected' : 'Connect'}</Button>
      </div></header>

      <AnimatePresence>{open && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden border-b border-border bg-card/40">
          <div className="mx-auto grid max-w-6xl gap-2 px-5 py-3">
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="PR title" className="rounded-md border border-border bg-background/70 px-3 py-2 text-sm outline-none focus:border-primary/50" />
            <input value={spec} onChange={(e) => setSpec(e.target.value)} placeholder="Spec — what must it do?" className="rounded-md border border-border bg-background/70 px-3 py-2 text-sm outline-none focus:border-primary/50" />
            <textarea value={code} onChange={(e) => setCode(e.target.value)} rows={4} placeholder="Code…" className="resize-none rounded-md border border-border bg-background/70 px-3 py-2 font-mono text-xs outline-none focus:border-primary/50" />
            <Button size="sm" onClick={submit} disabled={creating} className="justify-self-end">{creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitPullRequest className="h-4 w-4" />} Open PR</Button>
          </div>
        </motion.div>
      )}</AnimatePresence>

      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-0 px-5 py-5 md:grid-cols-[230px_1fr]">
        {/* PR list */}
        <aside className="rounded-l-xl border border-border bg-card/40 md:border-r-0">
          <div className="border-b border-border px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted">Pull requests</div>
          <div className="max-h-[64vh] divide-y divide-border/60 overflow-y-auto">
            {changes.length === 0 && <div className="p-6 text-center text-xs text-muted">No PRs.</div>}
            {changes.map((x) => (
              <button key={x.id} onClick={() => setSel(x.id)} className={`flex w-full items-start gap-2 px-3 py-2.5 text-left ${sel === x.id ? 'bg-primary/8' : 'hover:bg-white/[0.02]'}`}>
                {x.decision === 'approved' ? <GitMerge className="mt-0.5 h-4 w-4 shrink-0 text-true" /> : x.decision === 'needs_changes' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-false" /> : <GitPullRequest className="mt-0.5 h-4 w-4 shrink-0 text-muted" />}
                <div className="min-w-0"><div className="truncate text-sm">{x.title}</div><div className="text-[10px] text-muted">#{x.id} · {x.state === 'pending' ? 'open' : x.decision}{x.revisions > 0 ? ` · rev ${x.revisions}` : ''}</div></div>
              </button>
            ))}
          </div>
        </aside>

        {/* PR detail: code | review */}
        <section className="rounded-r-xl border border-border bg-card/20 md:rounded-l-none">
          {!c ? <div className="grid h-full place-items-center p-10 text-sm text-muted">Select a PR.</div> : (
            <div className="p-4">
              <div className="flex items-center gap-2"><span className="font-semibold">{c.title}</span><span className="ml-auto font-mono text-[11px] text-muted">{short(c.author)}</span></div>
              <div className="mt-1 text-xs text-muted"><span className="text-accent">spec:</span> {c.spec}</div>
              <div className="mt-3 grid gap-3 lg:grid-cols-[1.5fr_1fr]">
                {/* code pane */}
                <div className="overflow-hidden rounded-lg border border-border bg-[#0a0d12]">
                  <div className="border-b border-border px-3 py-1.5 font-mono text-[10px] text-muted">change.diff</div>
                  <div className="max-h-80 overflow-auto">
                    {c.code.split('\n').map((ln, i) => (
                      <div key={i} className="flex font-mono text-[11px] leading-relaxed"><span className="w-9 shrink-0 select-none border-r border-border/60 px-2 text-right text-muted/50">{i + 1}</span><span className="whitespace-pre px-3 text-foreground/90">{ln || ' '}</span></div>
                    ))}
                  </div>
                </div>
                {/* review pane */}
                <div className="rounded-lg border border-border bg-background/40 p-3">
                  <div className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider">{c.decision === 'approved' ? <span className="flex items-center gap-1 text-true"><Check className="h-4 w-4" /> approved</span> : c.decision === 'needs_changes' ? <span className="flex items-center gap-1 text-false"><AlertTriangle className="h-4 w-4" /> needs changes</span> : <span className="text-muted">awaiting review</span>}</div>
                  {c.findings.length > 0 && <ul className="mt-3 space-y-1.5">{c.findings.map((f, i) => <li key={i} className="flex items-start gap-1.5 text-xs text-false"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {f}</li>)}</ul>}
                  {c.summary && c.state === 'reviewed' && <p className="mt-2 text-xs text-muted">{c.summary}</p>}
                  {c.state === 'pending' && <Button size="sm" className="mt-3 w-full" disabled={busy === c.id} onClick={() => review(c)}>{busy === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />} Run review</Button>}
                  {c.decision === 'needs_changes' && (
                    <div className="mt-3 space-y-2">
                      <textarea value={rev} onChange={(e) => setRev(e.target.value)} rows={4} placeholder="Revised code…" className="w-full resize-none rounded-md border border-border bg-background/70 px-2 py-1.5 font-mono text-[11px] outline-none focus:border-primary/50" />
                      <Button size="sm" variant="outline" className="w-full" disabled={busy === c.id} onClick={() => revise(c)}><RotateCcw className="h-4 w-4" /> Push revision &amp; re-review</Button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </main>
      <footer className="border-t border-border"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-6 text-xs text-muted"><span>CodeReviewGate · consensus merge gate</span><a href={EXPLORER} target="_blank" rel="noreferrer" className="hover:text-primary">{short(CONTRACT)} ↗</a></div></footer>
    </div>
  )
}
