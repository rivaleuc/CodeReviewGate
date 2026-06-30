import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Toaster, toast } from 'sonner'
import {
  GitPullRequest, Wallet, Loader2, Plus, Check, AlertTriangle, ScanLine, RotateCcw, ChevronDown,
} from 'lucide-react'
import { read, write, connectWallet, isWalletConnected, CONTRACT } from './genlayer'
import { Button } from './components/ui'
import { NumberTicker } from './components/magic'

const EXPLORER = `https://explorer-bradbury.genlayer.com/contract/${CONTRACT}`
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`

type Change = { id: string; author: string; title: string; spec: string; code: string; state: string; decision: string; findings: string[]; summary: string; revisions: number }

export default function App() {
  const [wallet, setWallet] = useState<string | null>(null)
  const [stats, setStats] = useState({ total_changes: 0, approved: 0, reviews: 0 })
  const [changes, setChanges] = useState<Change[]>([])
  const [open, setOpen] = useState(false); const [exp, setExp] = useState<string | null>(null)
  const [title, setTitle] = useState(''); const [spec, setSpec] = useState(''); const [code, setCode] = useState('')
  const [rev, setRev] = useState<Record<string, string>>({})
  const [creating, setCreating] = useState(false); const [busy, setBusy] = useState<string | null>(null)

  async function load() {
    try {
      const s = (await read('stats')) as any
      setStats({ total_changes: Number(s?.total_changes ?? 0), approved: Number(s?.approved ?? 0), reviews: Number(s?.reviews ?? 0) })
      const total = Number(s?.total_changes ?? 0); const out: Change[] = []
      for (let i = total - 1; i >= 0 && i >= total - 12; i--) { try { const c = (await read('get_change', [String(i)])) as any; if (c?.exists) out.push({ ...c, id: String(i), findings: c.findings ?? [] }) } catch {} }
      setChanges(out)
    } catch (e) { console.warn(e) }
  }
  useEffect(() => { load(); setWallet(isWalletConnected() ? 'connected' : null) /* eslint-disable-next-line */ }, [])

  async function connect() { try { const a = await connectWallet(); setWallet(a); toast.success(`Connected · ${short(a)}`) } catch (e: any) { toast.error(e?.message ?? 'Failed') } }
  async function submit() { if (!title.trim() || !spec.trim() || !code.trim()) return toast.error('Title, spec, code.'); setCreating(true); const t = toast.loading('Opening change…'); try { await write('submit_change', [title.trim(), spec.trim(), code.trim()]); toast.success('Change opened.', { id: t }); setTitle(''); setSpec(''); setCode(''); setOpen(false); await load() } catch (e: any) { toast.error(`Failed: ${e?.shortMessage ?? e?.message ?? e}`, { id: t }) } finally { setCreating(false) } }
  async function review(c: Change) { setBusy(c.id); const t = toast.loading('Validators reviewing the diff… (30–60s)'); try { await write('review', [c.id]); const x = (await read('get_change', [c.id])) as any; toast.success(x?.decision === 'approved' ? 'Approved ✓' : 'Needs changes', { id: t }); await load() } catch (e: any) { toast.error(`Failed: ${e?.shortMessage ?? e?.message ?? e}`, { id: t }) } finally { setBusy(null) } }
  async function revise(c: Change) { const code = rev[c.id]; if (!code?.trim()) return toast.error('Paste the revised code.'); setBusy(c.id); const t = toast.loading('Submitting revision…'); try { await write('revise', [c.id, code.trim()]); setRev({ ...rev, [c.id]: '' }); toast.success('Re-opened for review.', { id: t }); await load() } catch (e: any) { toast.error(`Failed: ${e?.shortMessage ?? e?.message ?? e}`, { id: t }) } finally { setBusy(null) } }

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <Toaster theme="dark" position="top-right" richColors />
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(720px_circle_at_50%_-5%,#58a6ff14,transparent_60%)]" />

      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-4xl items-center gap-2.5 px-5">
          <GitPullRequest className="h-5 w-5 text-primary" /><span className="text-[15px] font-bold tracking-tight">CodeReviewGate</span>
          <div className="ml-4 hidden font-mono text-xs text-muted md:block"><b className="text-foreground"><NumberTicker value={stats.total_changes} /></b> changes · <b className="text-primary"><NumberTicker value={stats.approved} /></b> approved</div>
          <Button size="sm" className="ml-auto" variant={wallet ? 'outline' : 'primary'} onClick={connect}><Wallet className="h-4 w-4" />{wallet && wallet !== 'connected' ? short(wallet) : wallet ? 'Connected' : 'Connect'}</Button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-8">
        <h1 className="text-2xl font-black tracking-tight md:text-3xl">A merge gate reviewed by consensus</h1>
        <p className="mt-1 text-sm text-muted">Open a change, validators review the code against the spec. It only passes when they agree it's correct — gate defaults closed.</p>

        <div className="mt-5"><Button onClick={() => setOpen(!open)} variant={open ? 'ghost' : 'primary'}><Plus className="h-4 w-4" />{open ? 'Cancel' : 'Open a change'}</Button></div>
        {open && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="overflow-hidden">
            <div className="mt-3 grid gap-2 rounded-xl border border-border bg-card/60 p-3">
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Change title" className="rounded-md border border-border bg-background/70 px-3 py-2.5 text-sm outline-none focus:border-primary/50" />
              <textarea value={spec} onChange={(e) => setSpec(e.target.value)} rows={2} placeholder="Spec — what must this do?" className="resize-none rounded-md border border-border bg-background/70 px-3 py-2.5 text-sm outline-none focus:border-primary/50" />
              <textarea value={code} onChange={(e) => setCode(e.target.value)} rows={5} placeholder="Code…" className="resize-none rounded-md border border-border bg-background/70 px-3 py-2.5 font-mono text-xs outline-none focus:border-primary/50" />
              <Button size="sm" onClick={submit} disabled={creating} className="justify-self-end">{creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitPullRequest className="h-4 w-4" />} Open change</Button>
            </div>
          </motion.div>
        )}

        <div className="mt-6 space-y-2">
          {changes.length === 0 && <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted">No changes yet.</div>}
          {changes.map((c) => {
            const approved = c.decision === 'approved', needs = c.decision === 'needs_changes'
            return (
              <div key={c.id} className={`rounded-xl border ${approved ? 'border-true/30 bg-true/[0.03]' : needs ? 'border-false/30 bg-false/[0.03]' : 'border-border bg-card/50'}`}>
                <button onClick={() => setExp(exp === c.id ? null : c.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  {approved ? <Check className="h-4 w-4 shrink-0 text-true" /> : needs ? <AlertTriangle className="h-4 w-4 shrink-0 text-false" /> : <GitPullRequest className="h-4 w-4 shrink-0 text-muted" />}
                  <span className="flex-1 truncate text-sm font-medium">{c.title}</span>
                  {c.revisions > 0 && <span className="font-mono text-[10px] text-muted">rev {c.revisions}</span>}
                  <span className={`text-xs font-semibold ${approved ? 'text-true' : needs ? 'text-false' : 'text-muted'}`}>{c.state === 'pending' ? 'pending' : c.decision}</span>
                  <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-muted transition-transform ${exp === c.id ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence>
                  {exp === c.id && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden border-t border-border/60">
                      <div className="space-y-3 p-4">
                        <div><div className="text-[10px] uppercase tracking-wider text-accent">spec</div><p className="text-xs text-foreground/80">{c.spec}</p></div>
                        <pre className="max-h-48 overflow-auto rounded-lg border border-border bg-background/60 p-3 font-mono text-[11px] leading-relaxed">{c.code}</pre>
                        {c.findings.length > 0 && <ul className="space-y-1">{c.findings.map((f, i) => <li key={i} className="flex items-start gap-1.5 text-xs text-false"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {f}</li>)}</ul>}
                        {c.summary && c.state === 'reviewed' && <p className="text-xs text-muted">{c.summary}</p>}
                        {c.state === 'pending' && <Button size="sm" disabled={busy === c.id} onClick={() => review(c)}>{busy === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanLine className="h-4 w-4" />} Run review</Button>}
                        {needs && (
                          <div className="space-y-2">
                            <textarea value={rev[c.id] ?? ''} onChange={(e) => setRev({ ...rev, [c.id]: e.target.value })} rows={4} placeholder="Revised code addressing the findings…" className="w-full resize-none rounded-md border border-border bg-background/70 px-3 py-2 font-mono text-xs outline-none focus:border-primary/50" />
                            <Button size="sm" variant="outline" disabled={busy === c.id} onClick={() => revise(c)}><RotateCcw className="h-4 w-4" /> Submit revision &amp; re-review</Button>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}
        </div>
      </main>

      <footer className="border-t border-border"><div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-6 text-xs text-muted"><span>CodeReviewGate · consensus merge gate on GenLayer</span><a href={EXPLORER} target="_blank" rel="noreferrer" className="hover:text-primary">{short(CONTRACT)} ↗</a></div></footer>
    </div>
  )
}
