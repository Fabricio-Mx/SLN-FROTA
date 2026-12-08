"use client"

import Image from "next/image"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { AlertTriangle, Check, Database, HardDrive, ShieldCheck, Truck, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

const DASHBOARD_BOOT_STORAGE_KEY = "dashboard-entry-boot-complete"

function readBootCompletionFlag() {
  if (typeof window === "undefined") return false
  try {
    return window.sessionStorage.getItem(DASHBOARD_BOOT_STORAGE_KEY) === "1"
  } catch {
    return false
  }
}

function writeBootCompletionFlag() {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.setItem(DASHBOARD_BOOT_STORAGE_KEY, "1")
  } catch {
    // Sem sessionStorage o painel abre do mesmo jeito.
  }
}

type BootStatus = "pending" | "loading" | "ok" | "error"

type BootService = {
  key: string
  label: string
  icon: LucideIcon
  endpoint: string
  status: BootStatus
  message: string
  loadingMessage: string
  successMessage: string
  errorFallbackMessage: string
}

const INITIAL_SERVICES: BootService[] = [
  {
    key: "supabase",
    label: "Banco de dados",
    icon: Database,
    endpoint: "/api/health/supabase",
    status: "pending",
    message: "Aguardando",
    loadingMessage: "Conectando à base principal",
    successMessage: "Conectado",
    errorFallbackMessage: "Falha ao conectar ao banco",
  },
  {
    key: "drive",
    label: "Arquivos",
    icon: HardDrive,
    endpoint: "/api/health/drive",
    status: "pending",
    message: "Aguardando",
    loadingMessage: "Sincronizando o Google Drive",
    successMessage: "Drive sincronizado",
    errorFallbackMessage: "Conta do Drive não carregada",
  },
  {
    key: "backup",
    label: "Backup",
    icon: ShieldCheck,
    endpoint: "/api/health/backup",
    status: "pending",
    message: "Aguardando",
    loadingMessage: "Validando a rotina de backup",
    successMessage: "Backup protegido",
    errorFallbackMessage: "Falha ao validar o backup",
  },
  {
    key: "dados",
    label: "Painel da frota",
    icon: Truck,
    endpoint: "/api/health/dashboard-data",
    status: "pending",
    message: "Aguardando",
    loadingMessage: "Carregando veículos e indicadores",
    successMessage: "Dados carregados",
    errorFallbackMessage: "Falha ao carregar os dados",
  },
]

const cloneServices = () => INITIAL_SERVICES.map((service) => ({ ...service }))

// ---------------------------------------------------------------------------------------------------------------
// Progresso contínuo
//
// Cada etapa ocupa 1/N do mostrador. Enquanto a etapa carrega, o alvo avança devagar (curva exponencial) até 90% do
// trecho dela, então o ponteiro nunca para; quando a etapa termina, o alvo salta para o fim do trecho e o ponteiro
// alcança com suavização (amortecimento exponencial) num único loop de animação, sem reiniciar a cada mudança.

function computeTarget(services: BootService[], activeSince: number, now: number, ready: boolean) {
  if (ready) return 1
  const slot = 1 / services.length
  let target = 0
  services.forEach((service, index) => {
    if (service.status === "ok" || service.status === "error") target = Math.max(target, (index + 1) * slot)
    if (service.status === "loading") {
      const elapsed = Math.max(0, now - activeSince) / 1000
      target = Math.max(target, index * slot + slot * 0.9 * (1 - Math.exp(-elapsed / 1.1)))
    }
  })
  return Math.min(1, target)
}

// ---------------------------------------------------------------------------------------------------------------
// Geometria dos mostradores (0° = para cima, sentido horário)

function polar(cx: number, cy: number, r: number, angle: number) {
  const radians = ((angle - 90) * Math.PI) / 180
  // Arredonda: servidor e navegador podem diferir na última casa do seno/cosseno e quebrar a hidratação.
  return { x: Math.round((cx + r * Math.cos(radians)) * 100) / 100, y: Math.round((cy + r * Math.sin(radians)) * 100) / 100 }
}

function arcPath(cx: number, cy: number, r: number, start: number, end: number) {
  const a = polar(cx, cy, r, start)
  const b = polar(cx, cy, r, end)
  const large = Math.abs(end - start) > 180 ? 1 : 0
  const sweep = end > start ? 1 : 0
  return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 ${large} ${sweep} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`
}

const TACH = { cx: 500, cy: 236, r: 178, start: -135, end: 135, maxRpm: 8, redFrom: 6.5 }
/** 100% de carregamento leva o ponteiro até 7 mil rpm, já entrando na faixa vermelha. */
const TACH_RPM_AT_FULL = 7
/** Raio do arco de progresso: por dentro dos números para não encobri-los. */
const PROGRESS_R = 92
const rpmToAngle = (rpm: number) => TACH.start + (rpm / TACH.maxRpm) * (TACH.end - TACH.start)

function Tachometer({ progress, jitter }: { progress: number; jitter: number }) {
  const { cx, cy, r } = TACH
  const needleAngle = rpmToAngle(progress * TACH_RPM_AT_FULL) + jitter
  const percent = Math.round(progress * 100)

  const ticks = []
  for (let step = 0; step <= TACH.maxRpm * 5; step += 1) {
    const rpm = step / 5
    const isMajor = step % 5 === 0
    const angle = rpmToAngle(rpm)
    const outer = polar(cx, cy, r - 14, angle)
    const inner = polar(cx, cy, r - (isMajor ? 40 : 26), angle)
    ticks.push(
      <line
        key={step}
        x1={inner.x}
        y1={inner.y}
        x2={outer.x}
        y2={outer.y}
        stroke={rpm >= TACH.redFrom ? "#ff3b30" : "#f4f6f8"}
        strokeWidth={isMajor ? 5 : 2.2}
        strokeLinecap="round"
        opacity={isMajor ? 1 : 0.75}
      />,
    )
  }

  return (
    <g>
      {/* Aro cromado e mostrador */}
      <circle cx={cx} cy={cy} r={r + 22} fill="url(#chrome)" />
      <circle cx={cx} cy={cy} r={r + 12} fill="#05080a" />
      <circle cx={cx} cy={cy} r={r + 6} fill="url(#face)" stroke="rgba(255,255,255,0.08)" strokeWidth={2} />

      {/* Faixa vermelha */}
      <path d={arcPath(cx, cy, r - 6, rpmToAngle(TACH.redFrom), TACH.end)} stroke="#e11d1d" strokeWidth={16} fill="none" opacity={0.95} />
      {/* Trilho e arco de progresso */}
      <path d={arcPath(cx, cy, PROGRESS_R, TACH.start, TACH.end)} stroke="rgba(255,255,255,0.07)" strokeWidth={8} fill="none" strokeLinecap="round" />
      {progress > 0.002 ? (
        <path
          d={arcPath(cx, cy, PROGRESS_R, TACH.start, rpmToAngle(progress * TACH_RPM_AT_FULL))}
          stroke="#39ff7a"
          strokeWidth={8}
          fill="none"
          strokeLinecap="round"
          filter="url(#glow)"
        />
      ) : null}

      {ticks}
      {Array.from({ length: TACH.maxRpm + 1 }, (_, rpm) => {
        const point = polar(cx, cy, r - 66, rpmToAngle(rpm))
        return (
          <text
            key={rpm}
            x={point.x}
            y={point.y}
            fill={rpm >= 7 ? "#ff3b30" : "#ffffff"}
            fontSize={30}
            fontWeight={700}
            textAnchor="middle"
            dominantBaseline="central"
          >
            {rpm}
          </text>
        )
      })}
      <text x={cx} y={cy - 38} fill="rgba(255,255,255,0.78)" fontSize={14} fontWeight={600} letterSpacing={1.5} textAnchor="middle">
        RPM x1000
      </text>

      {/* Ponteiro */}
      <g transform={`rotate(${needleAngle} ${cx} ${cy})`} filter="url(#glow)">
        <path d={`M ${cx - 5} ${cy + 18} L ${cx - 1.6} ${cy - r + 26} L ${cx + 1.6} ${cy - r + 26} L ${cx + 5} ${cy + 18} Z`} fill="#3dff80" />
      </g>
      <circle cx={cx} cy={cy} r={20} fill="url(#hub)" stroke="#2a3036" strokeWidth={3} />

      <text x={cx} y={cy + 132} fill="#ffffff" fontSize={progress >= 0.995 ? 46 : 52} fontWeight={800} textAnchor="middle" style={{ fontVariantNumeric: "tabular-nums" }}>
        {percent}
        <tspan fontSize={28} dx={3}>
          %
        </tspan>
      </text>
    </g>
  )
}

type SideGauge = {
  cx: number
  cy: number
  r: number
  /** Ângulo do mínimo e do máximo. */
  from: number
  to: number
  /** Trecho de alerta (0..1) e cor. */
  alert: [number, number]
  minLabel: string
  maxLabel: string
  icon: "fuel" | "temp"
}

function SmallGauge({ gauge, value }: { gauge: SideGauge; value: number }) {
  const { cx, cy, r, from, to } = gauge
  const angleAt = (fraction: number) => from + fraction * (to - from)
  const needle = angleAt(value)
  const ticks = Array.from({ length: 9 }, (_, index) => {
    const fraction = index / 8
    const angle = angleAt(fraction)
    const outer = polar(cx, cy, r - 10, angle)
    const inner = polar(cx, cy, r - (index % 2 === 0 ? 30 : 20), angle)
    const inAlert = fraction >= gauge.alert[0] && fraction <= gauge.alert[1]
    return (
      <line
        key={index}
        x1={inner.x}
        y1={inner.y}
        x2={outer.x}
        y2={outer.y}
        stroke={inAlert ? "#ff3b30" : "#f4f6f8"}
        strokeWidth={index % 2 === 0 ? 4.5 : 2.4}
        strokeLinecap="round"
      />
    )
  })
  const minPoint = polar(cx, cy, r - 50, angleAt(0))
  const maxPoint = polar(cx, cy, r - 50, angleAt(1))
  const iconPoint = polar(cx, cy, r * 0.42, angleAt(0.5) + 180)

  return (
    <g>
      <circle cx={cx} cy={cy} r={r + 16} fill="url(#chrome)" />
      <circle cx={cx} cy={cy} r={r + 8} fill="#05080a" />
      <circle cx={cx} cy={cy} r={r + 3} fill="url(#face)" />
      <path
        d={arcPath(cx, cy, r - 6, angleAt(Math.min(gauge.alert[0], gauge.alert[1])), angleAt(Math.max(gauge.alert[0], gauge.alert[1])))}
        stroke="#e11d1d"
        strokeWidth={10}
        fill="none"
      />
      {ticks}
      <text x={minPoint.x} y={minPoint.y} fill="#ffffff" fontSize={24} fontWeight={700} textAnchor="middle" dominantBaseline="central">
        {gauge.minLabel}
      </text>
      <text x={maxPoint.x} y={maxPoint.y} fill="#ffffff" fontSize={24} fontWeight={700} textAnchor="middle" dominantBaseline="central">
        {gauge.maxLabel}
      </text>

      {gauge.icon === "fuel" ? (
        <g transform={`translate(${iconPoint.x - 13} ${iconPoint.y - 15})`} fill="none" stroke="#ffffff" strokeWidth={2.6} strokeLinejoin="round">
          <rect x={0} y={0} width={16} height={28} rx={2} />
          <rect x={3.5} y={4} width={9} height={8} rx={1} fill="#ffffff" />
          <path d="M16 10 h4 a3 3 0 0 1 3 3 v9 a2.5 2.5 0 0 0 5 0 v-12 l-4 -4" />
        </g>
      ) : (
        <g transform={`translate(${iconPoint.x - 14} ${iconPoint.y - 16})`} fill="none" stroke="#ffffff" strokeWidth={2.6} strokeLinecap="round">
          <path d="M14 0 v18" />
          <circle cx={14} cy={21} r={4} fill="#ffffff" />
          <path d="M14 5 h6 M14 10 h6 M14 15 h6" />
          <path d="M0 29 q3.5 -3 7 0 t7 0 t7 0 t7 0" />
        </g>
      )}

      <g transform={`rotate(${needle} ${cx} ${cy})`} filter="url(#glow)">
        <path d={`M ${cx - 3.5} ${cy + 10} L ${cx - 1.2} ${cy - r + 18} L ${cx + 1.2} ${cy - r + 18} L ${cx + 3.5} ${cy + 10} Z`} fill="#3dff80" />
      </g>
      <circle cx={cx} cy={cy} r={12} fill="url(#hub)" stroke="#2a3036" strokeWidth={2} />
    </g>
  )
}

const FUEL: SideGauge = { cx: 190, cy: 262, r: 112, from: -150, to: -30, alert: [0, 0.22], minLabel: "E", maxLabel: "F", icon: "fuel" }
const TEMP: SideGauge = { cx: 810, cy: 262, r: 112, from: 150, to: 30, alert: [0.78, 1], minLabel: "C", maxLabel: "H", icon: "temp" }

function InstrumentCluster({ progress, jitter }: { progress: number; jitter: number }) {
  return (
    <svg viewBox="0 0 1000 470" className="h-full w-full" role="img" aria-label={`Carregando o sistema: ${Math.round(progress * 100)}%`}>
      <defs>
        <radialGradient id="face" cx="50%" cy="38%" r="70%">
          <stop offset="0%" stopColor="#1a2026" />
          <stop offset="60%" stopColor="#0a0e11" />
          <stop offset="100%" stopColor="#030506" />
        </radialGradient>
        <radialGradient id="hub" cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#5b646d" />
          <stop offset="100%" stopColor="#101417" />
        </radialGradient>
        <linearGradient id="chrome" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f4f6f8" />
          <stop offset="30%" stopColor="#6b737b" />
          <stop offset="55%" stopColor="#d7dce1" />
          <stop offset="100%" stopColor="#2d3338" />
        </linearGradient>
        <linearGradient id="bezel" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1b2024" />
          <stop offset="100%" stopColor="#07090b" />
        </linearGradient>
        <filter id="glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="halo" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="18" />
        </filter>
      </defs>

      {/* Moldura do painel com luz verde por trás */}
      <path
        d="M 60 300 C 40 170 150 110 300 120 C 360 40 640 40 700 120 C 850 110 960 170 940 300 C 925 400 850 420 760 400 L 240 400 C 150 420 75 400 60 300 Z"
        fill="none"
        stroke="#22ff6a"
        strokeWidth={10}
        opacity={0.25 + progress * 0.35}
        filter="url(#halo)"
      />
      <path
        d="M 60 300 C 40 170 150 110 300 120 C 360 40 640 40 700 120 C 850 110 960 170 940 300 C 925 400 850 420 760 400 L 240 400 C 150 420 75 400 60 300 Z"
        fill="url(#bezel)"
        stroke="#3a4249"
        strokeWidth={3}
      />

      <SmallGauge gauge={FUEL} value={progress} />
      <SmallGauge gauge={TEMP} value={0.12 + progress * 0.58} />
      <Tachometer progress={progress} jitter={jitter} />
    </svg>
  )
}

// ---------------------------------------------------------------------------------------------------------------

function BootSteps({ services, progress }: { services: BootService[]; progress: number }) {
  const slot = 1 / services.length
  return (
    <ol className="grid w-full max-w-3xl grid-cols-2 gap-x-2 gap-y-4 sm:grid-cols-4">
      {services.map((service, index) => {
        const Icon = service.icon
        const fill = Math.min(1, Math.max(0, (progress - index * slot) / slot))
        const isLast = index === services.length - 1
        return (
          <li key={service.key} className="relative flex flex-col items-center text-center">
            {!isLast ? (
              <span className="absolute left-[calc(50%+1.6rem)] right-[calc(-50%+1.6rem)] top-[1.3rem] hidden h-[3px] overflow-hidden rounded-full bg-white/10 sm:block">
                <span
                  className="block h-full rounded-full bg-[#39ff7a] shadow-[0_0_10px_#39ff7a]"
                  style={{ width: `${service.status === "ok" || service.status === "error" ? 100 : 0}%`, transition: "width 500ms ease-out" }}
                />
              </span>
            ) : null}
            <span
              className={cn(
                "relative flex h-[2.6rem] w-[2.6rem] items-center justify-center rounded-full border-2 transition-all duration-500",
                service.status === "ok" && "border-[#39ff7a] bg-[#0f2a18] text-[#5dff95] shadow-[0_0_18px_rgba(57,255,122,0.55)]",
                service.status === "loading" && "border-[#39ff7a] bg-[#0b160f] text-[#9dffbf] shadow-[0_0_22px_rgba(57,255,122,0.45)]",
                service.status === "pending" && "border-white/20 bg-white/5 text-white/45",
                service.status === "error" && "border-amber-400 bg-amber-950/50 text-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.4)]",
              )}
            >
              {service.status === "loading" ? (
                <svg className="absolute -inset-[5px] h-[calc(100%+10px)] w-[calc(100%+10px)] animate-spin motion-reduce:animate-none" viewBox="0 0 50 50">
                  <circle cx="25" cy="25" r="23" fill="none" stroke="#39ff7a" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${20 + fill * 100} 200`} />
                </svg>
              ) : null}
              {service.status === "ok" ? <Check className="h-5 w-5" strokeWidth={3} /> : service.status === "error" ? <AlertTriangle className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
            </span>
            <span className={cn("mt-2 text-sm font-semibold", service.status === "pending" ? "text-white/45" : "text-white")}>{service.label}</span>
            <span
              className={cn(
                "mt-0.5 line-clamp-2 max-w-[11rem] text-[0.72rem] leading-snug",
                service.status === "error" ? "text-amber-300" : service.status === "loading" ? "text-[#9dffbf]" : "text-white/45",
              )}
              title={service.message}
            >
              {service.message}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function DashboardBootScreen({
  services,
  progress,
  jitter,
  isComplete,
  hasError,
  onContinue,
  onRetry,
}: {
  services: BootService[]
  progress: number
  jitter: number
  isComplete: boolean
  hasError: boolean
  onContinue: () => void
  onRetry: () => void
}) {
  const active = services.find((service) => service.status === "loading")
  const subtitle = hasError
    ? "Algumas integrações responderam com aviso. Veja abaixo."
    : isComplete
      ? "Tudo pronto. Abrindo o painel."
      : active
        ? `${active.loadingMessage}…`
        : "Aguarde, estamos preparando tudo para você."

  return (
    <div className="relative flex h-[100dvh] w-full flex-col items-center justify-center gap-[clamp(0.75rem,3.5dvh,2.5rem)] overflow-hidden bg-[radial-gradient(ellipse_at_50%_35%,#14201a_0%,#070b09_55%,#020403_100%)] px-4 py-[clamp(0.75rem,3dvh,2rem)] text-white">
      {/* Faixas verdes nos cantos */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rotate-45 bg-[linear-gradient(90deg,transparent_0%,#1f8a3c_45%,#39ff7a_50%,#1f8a3c_55%,transparent_100%)] opacity-60 blur-[1px]" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 h-64 w-64 rotate-45 bg-[linear-gradient(90deg,transparent_0%,#1f8a3c_45%,#39ff7a_50%,#1f8a3c_55%,transparent_100%)] opacity-60 blur-[1px]" />
      <div
        className="pointer-events-none absolute left-1/2 top-[30%] h-[40dvh] w-[70vw] -translate-x-1/2 rounded-full bg-[#39ff7a] blur-[120px]"
        style={{ opacity: 0.05 + progress * 0.1 }}
      />

      <div className="relative z-10 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1 shadow-[0_0_24px_rgba(57,255,122,0.25)]">
          <Image src="/images/sln-logo.png" alt="SLN" width={36} height={36} className="h-8 w-8 object-contain" priority />
        </span>
        <span className="text-left leading-tight">
          <span className="block text-sm font-bold tracking-wide">SLN</span>
          <span className="block text-[0.65rem] uppercase tracking-[0.3em] text-white/55">Gestão de frota</span>
        </span>
      </div>

      {/* Mostradores: limitados pela largura e pela altura da janela para caber em monitores pequenos */}
      <div className="relative z-10 aspect-[1000/470] w-[min(94vw,60rem,calc(44dvh*1000/470))]">
        <InstrumentCluster progress={progress} jitter={jitter} />
      </div>

      <div className="relative z-10 flex w-full flex-col items-center gap-[clamp(0.75rem,2.5dvh,1.75rem)]">
        <div className="text-center" aria-live="polite">
          <h1 className="text-[clamp(1.3rem,3.4dvh,2.1rem)] font-extrabold italic tracking-tight">
            {hasError ? (
              <>
                Carregado <span className="text-amber-300">com avisos</span>
              </>
            ) : isComplete ? (
              <>
                Sistema <span className="text-[#39ff7a]">pronto</span>
              </>
            ) : (
              <>
                Carregando o <span className="text-[#39ff7a] drop-shadow-[0_0_12px_rgba(57,255,122,0.6)]">sistema</span>…
              </>
            )}
          </h1>
          <p className="mt-1 text-[clamp(0.8rem,1.9dvh,1rem)] text-white/70">{subtitle}</p>
        </div>

        <BootSteps services={services} progress={progress} />

        {hasError ? (
          <div className="flex flex-wrap justify-center gap-3">
            <Button type="button" onClick={onRetry} className="rounded-xl bg-[#2fbf5a] text-white hover:bg-[#28a74f]">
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

export function DashboardEntryGate({ children }: { children: React.ReactNode }) {
  const startedRef = useRef(false)
  const hasCompletedInSession = useSyncExternalStore(
    () => () => {},
    readBootCompletionFlag,
    () => false,
  )
  const [hasCompletedBoot, setHasCompletedBoot] = useState(false)
  const [hasError, setHasError] = useState(false)
  const [retryToken, setRetryToken] = useState(0)
  const [services, setServices] = useState<BootService[]>(cloneServices)
  const [progress, setProgress] = useState(0)
  const [jitter, setJitter] = useState(0)
  const isReady = hasCompletedInSession || hasCompletedBoot
  const [showBootScreen, setShowBootScreen] = useState(() => !isReady)

  const servicesRef = useRef(services)
  const activeSinceRef = useRef(0)
  const readyRef = useRef(isReady)
  const progressRef = useRef(0)

  useEffect(() => {
    servicesRef.current = services
  }, [services])

  useEffect(() => {
    readyRef.current = isReady || hasError
  }, [isReady, hasError])

  // Fecha a tela depois que o ponteiro chega ao fim.
  useEffect(() => {
    if (!isReady) return
    const timeout = window.setTimeout(() => setShowBootScreen(false), 650)
    return () => window.clearTimeout(timeout)
  }, [isReady])

  // Loop único de animação: o ponteiro persegue o alvo com amortecimento, sem reiniciar a cada etapa.
  useEffect(() => {
    if (!showBootScreen) return
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let frame = 0
    let last = performance.now()

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const target = computeTarget(servicesRef.current, activeSinceRef.current, now, readyRef.current)
      const current = progressRef.current
      const next = reduceMotion ? target : current + (target - current) * (1 - Math.exp(-dt / 0.22))
      progressRef.current = Math.abs(target - next) < 0.0005 ? target : next
      setProgress(progressRef.current)
      if (!reduceMotion) {
        // Vibração leve de motor em marcha lenta (some quando chega a 100%).
        const amplitude = progressRef.current >= 0.999 ? 0 : 0.6
        setJitter(Math.sin(now / 37) * amplitude * 0.6 + Math.sin(now / 91) * amplitude * 0.4)
      }
      frame = window.requestAnimationFrame(tick)
    }

    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [showBootScreen])

  useEffect(() => {
    if (isReady || startedRef.current) return
    startedRef.current = true
    let cancelled = false

    const run = async () => {
      const next = cloneServices()

      for (let index = 0; index < next.length; index += 1) {
        next[index] = { ...next[index], status: "loading", message: next[index].loadingMessage }
        activeSinceRef.current = performance.now()
        if (!cancelled) setServices(next.map((service) => ({ ...service })))

        try {
          const response = await fetch(next[index].endpoint, { cache: "no-store" })
          const payload = await response.json().catch(() => ({}))
          const ok = response.ok && payload?.ok !== false
          next[index] = {
            ...next[index],
            status: ok ? "ok" : "error",
            message: ok ? next[index].successMessage : payload?.hint || payload?.error || next[index].errorFallbackMessage,
          }
        } catch (err) {
          next[index] = {
            ...next[index],
            status: "error",
            message: err instanceof Error ? err.message : next[index].errorFallbackMessage,
          }
        }

        if (cancelled) {
          startedRef.current = false
          return
        }
        setServices(next.map((service) => ({ ...service })))
        // Pequena pausa para o ponteiro alcançar o fim do trecho antes da próxima etapa.
        await new Promise((resolve) => setTimeout(resolve, 220))
      }

      if (cancelled) {
        startedRef.current = false
        return
      }

      const hasAnyError = next.some((service) => service.status === "error")
      setHasError(hasAnyError)

      if (hasAnyError && process.env.NODE_ENV !== "production") {
        // Em desenvolvimento a tela fica parada mostrando o aviso; em produção segue para o painel.
        startedRef.current = false
        return
      }

      await new Promise((resolve) => setTimeout(resolve, hasAnyError ? 900 : 450))
      if (cancelled) {
        startedRef.current = false
        return
      }
      writeBootCompletionFlag()
      setHasCompletedBoot(true)
      startedRef.current = false
    }

    void run()
    return () => {
      cancelled = true
      startedRef.current = false
    }
  }, [isReady, retryToken])

  return (
    <>
      <div
        className={cn(
          "transition-[opacity,transform,filter] duration-700 ease-out will-change-transform",
          isReady ? "translate-y-0 scale-100 opacity-100 blur-0" : "pointer-events-none translate-y-3 scale-[0.985] opacity-0 blur-[2px]",
        )}
      >
        {children}
      </div>

      {showBootScreen ? (
        <div
          className={cn(
            "fixed inset-0 z-50 transition-all duration-500 ease-out",
            isReady ? "pointer-events-none scale-[1.02] opacity-0" : "scale-100 opacity-100",
          )}
        >
          <DashboardBootScreen
            services={services}
            progress={progress}
            jitter={jitter}
            isComplete={!hasError && services.every((service) => service.status === "ok")}
            hasError={hasError}
            onContinue={() => {
              writeBootCompletionFlag()
              setHasCompletedBoot(true)
            }}
            onRetry={() => {
              startedRef.current = false
              setHasError(false)
              setServices(cloneServices())
              progressRef.current = 0
              setProgress(0)
              setShowBootScreen(true)
              setRetryToken((value) => value + 1)
            }}
          />
        </div>
      ) : null}
    </>
  )
}
