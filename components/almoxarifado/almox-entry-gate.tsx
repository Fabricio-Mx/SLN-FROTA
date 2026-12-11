"use client"

import Image from "next/image"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { AlertTriangle, Boxes, Check, Database, HardDrive, Repeat, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

// Tela de carregamento do Almoxarifado: bobina de cabo -> rack -> prateleiras, com o fluxo de dados
// passando pelos cabos. Aparece uma vez por sessão do navegador, como o contagiro da frota.

const BOOT_KEY = "almox-entry-boot-complete"
const LIME = "#8bbe2f"
const ORANGE = "#E0861A"

function readBootFlag() {
  if (typeof window === "undefined") return false
  try {
    return window.sessionStorage.getItem(BOOT_KEY) === "1"
  } catch {
    return false
  }
}

function writeBootFlag() {
  try {
    window.sessionStorage.setItem(BOOT_KEY, "1")
  } catch {
    // Sem sessionStorage a tela abre do mesmo jeito.
  }
}

type Status = "pending" | "loading" | "ok" | "error"

type Step = {
  key: string
  label: string
  icon: LucideIcon
  endpoint: string
  status: Status
  message: string
  loadingMessage: string
  success: (payload: Record<string, number>) => string
  errorMessage: string
}

const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`

const INITIAL_STEPS: Step[] = [
  {
    key: "banco",
    label: "Banco de dados",
    icon: Database,
    endpoint: "/api/health/supabase",
    status: "pending",
    message: "Aguardando",
    loadingMessage: "Conectando à base principal",
    success: () => "Conectado",
    errorMessage: "Falha ao conectar ao banco",
  },
  {
    key: "arquivos",
    label: "Notas e arquivos",
    icon: HardDrive,
    endpoint: "/api/health/drive",
    status: "pending",
    message: "Aguardando",
    loadingMessage: "Sincronizando o Google Drive",
    success: () => "Drive sincronizado",
    errorMessage: "Conta do Drive não carregada",
  },
  {
    key: "estoque",
    label: "Estoque",
    icon: Boxes,
    endpoint: "/api/almoxarifado/status?etapa=estoque",
    status: "pending",
    message: "Aguardando",
    loadingMessage: "Conferindo materiais e técnicos",
    success: (p) => `${plural(p.materiais ?? 0, "material", "materiais")} · ${plural(p.colaboradores ?? 0, "técnico", "técnicos")}`,
    errorMessage: "Falha ao ler o estoque",
  },
  {
    key: "movimentos",
    label: "Entradas e saídas",
    icon: Repeat,
    endpoint: "/api/almoxarifado/status?etapa=movimentos",
    status: "pending",
    message: "Aguardando",
    loadingMessage: "Calculando saldos das movimentações",
    success: (p) => plural(p.lancamentos ?? 0, "lançamento", "lançamentos"),
    errorMessage: "Falha ao ler as movimentações",
  },
]

const cloneSteps = () => INITIAL_STEPS.map((s) => ({ ...s }))

/** Alvo do progresso: cada etapa ocupa 1/N; a etapa em andamento avança devagar até 90% do seu trecho. */
function computeTarget(steps: Step[], activeSince: number, now: number, ready: boolean) {
  if (ready) return 1
  const slot = 1 / steps.length
  let target = 0
  steps.forEach((s, i) => {
    if (s.status === "ok" || s.status === "error") target = Math.max(target, (i + 1) * slot)
    if (s.status === "loading") {
      const elapsed = Math.max(0, now - activeSince) / 1000
      target = Math.max(target, i * slot + slot * 0.9 * (1 - Math.exp(-elapsed / 1.1)))
    }
  })
  return Math.min(1, target)
}

/** Mistura verde-limão -> laranja (t de 0 a 1). */
function mix(t: number) {
  const a = [0x8b, 0xbe, 0x2f]
  const b = [0xe0, 0x86, 0x1a]
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * Math.min(1, Math.max(0, t))))
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`
}

// ---------------------------------------------------------------------------------------------------------------
// Cena: bobina, rack e prateleiras ligados por cabos

const BOXES = [
  // [x, y] dentro das prateleiras, de baixo para cima, para "encher" o estoque.
  [744, 291], [790, 291], [836, 291],
  [744, 219], [790, 219], [836, 219],
  [744, 147], [790, 147], [836, 147],
] as const

function Scene({ progress, animate }: { progress: number; animate: boolean }) {
  const rackUnits = 7
  const reelTurn = progress * 540

  return (
    <svg viewBox="0 0 1000 400" className="h-full w-full overflow-visible" role="img" aria-label="Carregando o estoque">
      <defs>
        <linearGradient id="ax-flow" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor={LIME} />
          <stop offset="100%" stopColor={ORANGE} />
        </linearGradient>
        <linearGradient id="ax-box" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#f0a53c" />
          <stop offset="100%" stopColor="#b9650f" />
        </linearGradient>
        <linearGradient id="ax-rack" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#2c231b" />
          <stop offset="100%" stopColor="#15100c" />
        </linearGradient>
        <filter id="ax-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <path id="ax-cable-1" d="M 268 248 C 330 248 340 205 430 205" />
        <path id="ax-cable-2" d="M 570 205 C 650 205 650 250 724 250" />
        <path id="ax-cable-3" d="M 570 150 C 640 150 660 118 724 118" />
      </defs>

      {/* Sombra no chão */}
      <ellipse cx="500" cy="360" rx="420" ry="14" fill="#000" opacity="0.35" />

      {/* Cabos: trilho apagado + fluxo aceso conforme o progresso */}
      {["ax-cable-1", "ax-cable-2", "ax-cable-3"].map((id, i) => {
        const lit = Math.min(1, Math.max(0, progress * 3 - i * 0.6))
        return (
          <g key={id}>
            <use href={`#${id}`} fill="none" stroke="#3a2e24" strokeWidth={6} strokeLinecap="round" />
            <use
              href={`#${id}`}
              fill="none"
              stroke="url(#ax-flow)"
              strokeWidth={3}
              strokeLinecap="round"
              strokeDasharray="10 12"
              opacity={0.25 + lit * 0.75}
              filter="url(#ax-glow)"
              className={animate ? "ax-dash" : undefined}
            />
            {animate && lit > 0.2
              ? [0, 0.9].map((delay) => (
                  <circle key={delay} r={4.5} fill={i === 0 ? LIME : ORANGE} filter="url(#ax-glow)">
                    <animateMotion dur="1.8s" begin={`${delay}s`} repeatCount="indefinite">
                      <mpath href={`#${id}`} />
                    </animateMotion>
                  </circle>
                ))
              : null}
          </g>
        )
      })}

      {/* Bobina de cabo */}
      <g>
        <rect x="150" y="318" width="80" height="10" rx="3" fill="#2a2018" />
        <circle cx="190" cy="230" r="96" fill="#1f1812" stroke={ORANGE} strokeWidth={5} opacity={0.95} />
        <g transform={`rotate(${reelTurn} 190 230)`}>
          {[84, 76, 68, 60, 52, 44].map((r, i) => (
            <circle key={r} cx="190" cy="230" r={r} fill="none" stroke={mix(i / 6)} strokeWidth={6} opacity={0.35 + (progress > i / 8 ? 0.55 : 0)} />
          ))}
          <circle cx="190" cy="230" r="30" fill="#2b2118" stroke="#5a4634" strokeWidth={3} />
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <line key={a} x1="190" y1="230" x2={190 + 26 * Math.cos((a * Math.PI) / 180)} y2={230 + 26 * Math.sin((a * Math.PI) / 180)} stroke="#6b5541" strokeWidth={3} />
          ))}
          <circle cx="190" cy="230" r="8" fill={LIME} filter="url(#ax-glow)" />
        </g>
        <circle cx="268" cy="248" r="6" fill={LIME} filter="url(#ax-glow)" />
      </g>

      {/* Rack */}
      <g>
        <rect x="430" y="70" width="140" height="262" rx="10" fill="url(#ax-rack)" stroke="#5a4634" strokeWidth={3} />
        <rect x="440" y="80" width="120" height="8" rx="2" fill="#3a2e24" />
        {Array.from({ length: rackUnits }, (_, i) => {
          const on = progress >= (i + 0.5) / (rackUnits + 0.5)
          const y = 98 + i * 32
          return (
            <g key={i}>
              <rect x="442" y={y} width="116" height="24" rx="3" fill={on ? "#2c2219" : "#1b1510"} stroke={on ? "#7a5c3d" : "#33281f"} strokeWidth={1.5} />
              {[0, 1, 2, 3, 4].map((v) => (
                <line key={v} x1={454 + v * 9} y1={y + 6} x2={454 + v * 9} y2={y + 18} stroke="#3e3126" strokeWidth={2} />
              ))}
              {[0, 1, 2].map((l) => (
                <circle
                  key={l}
                  cx={520 + l * 12}
                  cy={y + 12}
                  r={3.2}
                  fill={on ? (l === 2 ? ORANGE : LIME) : "#3a2e24"}
                  filter={on ? "url(#ax-glow)" : undefined}
                  className={on && animate ? "ax-blink" : undefined}
                  style={on && animate ? { animationDelay: `${(i * 3 + l) * 0.17}s` } : undefined}
                />
              ))}
            </g>
          )
        })}
        <circle cx="430" cy="205" r="6" fill={LIME} filter="url(#ax-glow)" />
        <circle cx="570" cy="205" r="6" fill={ORANGE} filter="url(#ax-glow)" />
        <circle cx="570" cy="150" r="6" fill={ORANGE} filter="url(#ax-glow)" />
      </g>

      {/* Prateleiras com caixas */}
      <g>
        {[724, 884].map((x) => (
          <rect key={x} x={x} y="92" width="8" height="244" rx="2" fill="#5a4634" />
        ))}
        {[118, 190, 262, 334].map((y) => (
          <rect key={y} x="720" y={y} width="172" height="7" rx="2" fill="#6b5541" />
        ))}
        {BOXES.map(([x, y], i) => {
          const t = Math.min(1, Math.max(0, (progress - (i + 0.6) / (BOXES.length + 1)) * 8))
          return (
            <g key={i} opacity={t} transform={`translate(0 ${(1 - t) * -26})`}>
              <rect x={x} y={y} width="40" height="38" rx="3" fill="url(#ax-box)" stroke="#8a4c0c" strokeWidth={1.5} />
              <rect x={x + 16} y={y} width="8" height="38" fill="#f6c987" opacity="0.55" />
              <rect x={x + 6} y={y + 24} width="12" height="6" rx="1" fill="#fff" opacity="0.75" />
            </g>
          )
        })}
        <circle cx="724" cy="250" r="6" fill={ORANGE} filter="url(#ax-glow)" />
        <circle cx="724" cy="118" r="6" fill={ORANGE} filter="url(#ax-glow)" />
      </g>
    </svg>
  )
}

function SegmentBar({ progress }: { progress: number }) {
  const total = 32
  const filled = Math.round(progress * total)
  return (
    <div className="flex w-full gap-[3px] rounded-lg border border-white/10 bg-black/40 p-1.5">
      {Array.from({ length: total }, (_, i) => {
        const on = i < filled
        const color = mix(i / (total - 1))
        return (
          <span
            key={i}
            className="h-3 flex-1 rounded-[2px] transition-[background-color,box-shadow] duration-300"
            style={on ? { backgroundColor: color, boxShadow: `0 0 8px ${color}` } : { backgroundColor: "rgba(255,255,255,0.07)" }}
          />
        )
      })}
    </div>
  )
}

function StepChips({ steps }: { steps: Step[] }) {
  return (
    <ol className="grid w-full max-w-3xl grid-cols-2 gap-2 sm:grid-cols-4">
      {steps.map((s) => {
        const Icon = s.icon
        return (
          <li
            key={s.key}
            className={cn(
              "flex items-center gap-2.5 rounded-xl border px-3 py-2 transition-colors duration-500",
              s.status === "ok" && "border-[#8bbe2f]/50 bg-[#8bbe2f]/10",
              s.status === "loading" && "border-[#E0861A]/60 bg-[#E0861A]/10",
              s.status === "pending" && "border-white/10 bg-white/[0.03]",
              s.status === "error" && "border-amber-400/60 bg-amber-950/40",
            )}
          >
            <span
              className={cn(
                "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                s.status === "ok" && "bg-[#8bbe2f]/20 text-[#b6e06a]",
                s.status === "loading" && "bg-[#E0861A]/20 text-[#ffc477]",
                s.status === "pending" && "bg-white/5 text-white/40",
                s.status === "error" && "bg-amber-400/20 text-amber-300",
              )}
            >
              {s.status === "loading" ? (
                <span className="absolute -inset-[3px] animate-spin rounded-full border-2 border-[#E0861A]/15 border-t-[#E0861A] motion-reduce:animate-none" />
              ) : null}
              {s.status === "ok" ? <Check className="h-4 w-4" strokeWidth={3} /> : s.status === "error" ? <AlertTriangle className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
            </span>
            <span className="min-w-0 text-left">
              <span className={cn("block truncate text-[0.8rem] font-semibold", s.status === "pending" ? "text-white/45" : "text-white")}>{s.label}</span>
              <span
                className={cn("block truncate text-[0.68rem]", s.status === "error" ? "text-amber-300" : s.status === "loading" ? "text-[#ffc477]" : "text-white/55")}
                title={s.message}
              >
                {s.message}
              </span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function BootScreen({
  steps,
  progress,
  itens,
  animate,
  hasError,
  isComplete,
  onRetry,
  onContinue,
}: {
  steps: Step[]
  progress: number
  itens: number
  animate: boolean
  hasError: boolean
  isComplete: boolean
  onRetry: () => void
  onContinue: () => void
}) {
  const active = steps.find((s) => s.status === "loading")
  const percent = Math.round(progress * 100)
  const status = hasError
    ? "Algumas etapas responderam com aviso"
    : isComplete
      ? "Estoque sincronizado. Abrindo o almoxarifado"
      : active
        ? `${active.loadingMessage}`
        : "Preparando o almoxarifado"

  return (
    <div
      className="relative flex h-[100dvh] w-full flex-col items-center justify-center gap-[clamp(0.6rem,2.6dvh,1.8rem)] overflow-hidden px-4 py-[clamp(0.75rem,3dvh,2rem)] text-white"
      style={{
        backgroundColor: "#0d0a07",
        backgroundImage: [
          "radial-gradient(ellipse at 50% 38%, rgba(224,134,26,0.16) 0%, rgba(13,10,7,0) 60%)",
          "linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px)",
          "linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)",
          "linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px)",
          "linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)",
        ].join(","),
        backgroundSize: "100% 100%, 120px 120px, 120px 120px, 24px 24px, 24px 24px",
      }}
    >
      <style>{`
        @keyframes ax-dash { to { stroke-dashoffset: -44; } }
        .ax-dash { animation: ax-dash 0.9s linear infinite; }
        @keyframes ax-blink { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
        .ax-blink { animation: ax-blink 1.4s ease-in-out infinite; }
      `}</style>

      {/* Barra superior e marcas de prancheta técnica */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#8bbe2f] via-[#c9a125] to-[#E0861A]" />
      {[
        "left-5 top-5 border-l-2 border-t-2",
        "right-5 top-5 border-r-2 border-t-2",
        "bottom-5 left-5 border-b-2 border-l-2",
        "bottom-5 right-5 border-b-2 border-r-2",
      ].map((c) => (
        <span key={c} className={cn("pointer-events-none absolute h-8 w-8 border-[#E0861A]/50", c)} />
      ))}
      <span className="pointer-events-none absolute right-8 top-8 hidden rounded-md border border-white/15 bg-black/30 px-2.5 py-1 font-mono text-[0.7rem] tracking-wider text-white/60 sm:block">
        #ESTOQUE · {String(percent).padStart(3, "0")}%
      </span>

      <div className="relative z-10 flex items-center gap-3">
        <Image src="/images/sln-logo-dark.png" alt="SLN" width={96} height={67} className="h-9 w-auto object-contain" priority />
        <span className="h-8 w-px bg-white/15" />
        <span className="text-left leading-tight">
          <span className="block text-[0.65rem] uppercase tracking-[0.3em] text-[#f3b766]">Almoxarifado</span>
          <span className="block text-[0.65rem] uppercase tracking-[0.3em] text-white/55">& Estoque</span>
        </span>
      </div>

      <div className="relative z-10 aspect-[1000/400] w-[min(94vw,56rem,calc(40dvh*1000/400))]">
        <Scene progress={progress} animate={animate} />
      </div>

      <div className="relative z-10 flex w-full max-w-xl flex-col items-center gap-2 text-center" aria-live="polite">
        <h1 className="whitespace-nowrap text-[clamp(0.95rem,5vw,1.7rem)] font-extrabold uppercase tracking-[0.06em] sm:text-[clamp(1.05rem,3dvh,1.7rem)] sm:tracking-[0.12em]">
          Almoxarifado <span className="text-[#E0861A]">&</span> Estoque
        </h1>
        <p className="-mt-1 text-[0.68rem] uppercase tracking-[0.35em] text-[#f3b766]/80">Redes e engenharia</p>
        <div className="flex w-full items-center justify-between text-[clamp(0.75rem,1.8dvh,0.9rem)]">
          <span className={cn("truncate", hasError ? "text-amber-300" : "text-white/75")}>
            {status}
            {!isComplete && !hasError ? "…" : ""}
          </span>
          <span className="ml-3 font-mono font-bold tabular-nums text-[#ffc477]">{percent}%</span>
        </div>
        <SegmentBar progress={progress} />
        <p className="text-[clamp(0.75rem,1.8dvh,0.9rem)] font-medium text-[#b6e06a]">
          <span className="font-mono tabular-nums">{itens.toLocaleString("pt-BR")}</span> itens validados
        </p>
      </div>

      <div className="relative z-10 flex w-full flex-col items-center gap-3">
        <StepChips steps={steps} />
        {hasError ? (
          <div className="flex flex-wrap justify-center gap-3">
            <Button type="button" onClick={onRetry} className="rounded-xl bg-[#E0861A] text-white hover:bg-[#C47212]">
              Tentar novamente
            </Button>
            <Button type="button" variant="outline" onClick={onContinue} className="rounded-xl border-white/20 bg-white/5 text-white hover:bg-white/10 hover:text-white">
              Continuar mesmo assim
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function AlmoxEntryGate({ children }: { children: React.ReactNode }) {
  const doneInSession = useSyncExternalStore(
    () => () => {},
    readBootFlag,
    () => false,
  )
  const [doneNow, setDoneNow] = useState(false)
  const isReady = doneInSession || doneNow
  const [showScreen, setShowScreen] = useState(() => !isReady)
  const [steps, setSteps] = useState<Step[]>(cloneSteps)
  const [progress, setProgress] = useState(0)
  const [totalItens, setTotalItens] = useState(0)
  const [hasError, setHasError] = useState(false)
  const [retryToken, setRetryToken] = useState(0)
  // Respeita quem pediu menos animação no sistema.
  const animate = useSyncExternalStore(
    () => () => {},
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => true,
  )

  const stepsRef = useRef(steps)
  const activeSinceRef = useRef(0)
  const readyRef = useRef(isReady)
  const progressRef = useRef(0)
  const startedRef = useRef(false)

  useEffect(() => {
    stepsRef.current = steps
  }, [steps])

  useEffect(() => {
    readyRef.current = isReady || hasError
  }, [isReady, hasError])

  // Fecha a tela depois que a barra chega ao fim.
  useEffect(() => {
    if (!isReady) return
    const t = window.setTimeout(() => setShowScreen(false), 650)
    return () => window.clearTimeout(t)
  }, [isReady])

  // Um único loop de animação: o progresso persegue o alvo com suavização.
  useEffect(() => {
    if (!showScreen) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const target = computeTarget(stepsRef.current, activeSinceRef.current, now, readyRef.current)
      const cur = progressRef.current
      const next = reduce ? target : cur + (target - cur) * (1 - Math.exp(-dt / 0.22))
      progressRef.current = Math.abs(target - next) < 0.0005 ? target : next
      setProgress(progressRef.current)
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [showScreen])

  // Executa as etapas em sequência.
  useEffect(() => {
    if (isReady || startedRef.current) return
    startedRef.current = true
    let cancelled = false

    const run = async () => {
      const next = cloneSteps()
      let itens = 0
      for (let i = 0; i < next.length; i++) {
        next[i] = { ...next[i], status: "loading", message: next[i].loadingMessage }
        activeSinceRef.current = performance.now()
        if (!cancelled) setSteps(next.map((s) => ({ ...s })))
        try {
          const res = await fetch(next[i].endpoint, { cache: "no-store" })
          if (res.status === 401 && next[i].endpoint.startsWith("/api/almoxarifado")) {
            window.location.href = "/"
            return
          }
          const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>
          const ok = res.ok && payload?.ok !== false
          if (ok && typeof payload.total === "number") itens += payload.total
          next[i] = {
            ...next[i],
            status: ok ? "ok" : "error",
            message: ok
              ? next[i].success(payload as Record<string, number>)
              : String(payload?.hint || payload?.error || next[i].errorMessage),
          }
        } catch (err) {
          next[i] = { ...next[i], status: "error", message: err instanceof Error ? err.message : next[i].errorMessage }
        }
        if (cancelled) {
          startedRef.current = false
          return
        }
        setTotalItens(itens)
        setSteps(next.map((s) => ({ ...s })))
        await new Promise((r) => setTimeout(r, 220))
      }
      if (cancelled) {
        startedRef.current = false
        return
      }
      const anyError = next.some((s) => s.status === "error")
      setHasError(anyError)
      if (anyError && process.env.NODE_ENV !== "production") {
        // Em desenvolvimento a tela fica parada mostrando o aviso; em produção segue em frente.
        startedRef.current = false
        return
      }
      await new Promise((r) => setTimeout(r, anyError ? 900 : 500))
      if (cancelled) {
        startedRef.current = false
        return
      }
      writeBootFlag()
      setDoneNow(true)
      startedRef.current = false
    }

    void run()
    return () => {
      cancelled = true
      startedRef.current = false
    }
  }, [isReady, retryToken])

  // O contador sobe junto com a barra até o total real de registros.
  const itensMostrados = Math.round(totalItens * Math.min(1, progress / 0.999))

  return (
    <>
      <div
        className={cn(
          "transition-[opacity,transform,filter] duration-700 ease-out",
          isReady ? "translate-y-0 scale-100 opacity-100 blur-0" : "pointer-events-none translate-y-3 scale-[0.985] opacity-0 blur-[2px]",
        )}
      >
        {children}
      </div>

      {showScreen ? (
        <div className={cn("fixed inset-0 z-50 transition-all duration-500 ease-out", isReady ? "pointer-events-none scale-[1.02] opacity-0" : "scale-100 opacity-100")}>
          <BootScreen
            steps={steps}
            progress={progress}
            itens={itensMostrados}
            animate={animate}
            hasError={hasError}
            isComplete={!hasError && steps.every((s) => s.status === "ok")}
            onContinue={() => {
              writeBootFlag()
              setDoneNow(true)
            }}
            onRetry={() => {
              startedRef.current = false
              setHasError(false)
              setSteps(cloneSteps())
              progressRef.current = 0
              setProgress(0)
              setTotalItens(0)
              setRetryToken((v) => v + 1)
            }}
          />
        </div>
      ) : null}
    </>
  )
}
