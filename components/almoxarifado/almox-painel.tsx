"use client"

import Link from "next/link"
import { useMemo, type ReactNode } from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  BarChart3,
  Boxes,
  HardHat,
  History,
  MapPin,
  PackageCheck,
  PackageX,
  Sparkles,
  Trophy,
  Wallet,
  type LucideIcon,
} from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ALMOX_SECTIONS } from "@/components/almoxarifado/almox-nav"
import {
  formatDataBR,
  formatMoeda,
  formatQtd,
  hojeISO,
  valorTotalItem,
  type AlmoxColaborador,
  type AlmoxMaterial,
  type AlmoxMovimento,
} from "@/lib/almox-shared"
import { cn } from "@/lib/utils"

type Props = {
  materiais: AlmoxMaterial[]
  entradas: AlmoxMovimento[]
  saidas: AlmoxMovimento[]
  colaboradores: AlmoxColaborador[]
  loadError?: string | null
}

const C_ENTRADA = "#7CB342"
const C_SAIDA = "#E0861A"
const C_DARK = "#2B2118"
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]

type Situacao = "OK" | "Abaixo do mínimo" | "Sem saldo" | "Negativo"
const SITUACAO_COR: Record<Situacao, string> = {
  OK: "#7CB342",
  "Abaixo do mínimo": "#F2B035",
  "Sem saldo": "#9C8B7A",
  Negativo: "#D64545",
}

function situacao(m: AlmoxMaterial): Situacao {
  if (m.saldo < 0) return "Negativo"
  if (m.saldo === 0) return "Sem saldo"
  if (m.estoqueMinimo > 0 && m.saldo <= m.estoqueMinimo) return "Abaixo do mínimo"
  return "OK"
}

const valorEstoque = (m: AlmoxMaterial) => (m.valorUnitario ?? 0) * Math.max(m.saldo, 0)
const valorMov = (m: AlmoxMovimento) => m.itens.reduce((a, i) => a + valorTotalItem(i), 0)
const qtdMov = (m: AlmoxMovimento) => m.itens.reduce((a, i) => a + i.quantidade, 0)

function moedaCurta(v: number) {
  if (Math.abs(v) >= 1_000_000) return `R$ ${(v / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`
  if (Math.abs(v) >= 1_000) return `R$ ${(v / 1_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`
  return `R$ ${Math.round(v).toLocaleString("pt-BR")}`
}

function encurtar(texto: string, max = 34) {
  return texto.length > max ? `${texto.slice(0, max - 1)}…` : texto
}

/** Os últimos 6 meses até o mês atual, mesmo os sem movimento, para a linha do tempo não pular meses. */
function ultimosMeses(hoje: string, n = 6) {
  const ano = Number(hoje.slice(0, 4))
  const mes = Number(hoje.slice(5, 7)) - 1
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(ano, mes - (n - 1 - i), 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
    return { key, label: `${MESES[d.getMonth()]}/${String(d.getFullYear()).slice(2)}` }
  })
}

// ---------------------------------------------------------------------------------------------------------------

const KPI_VARIANTS = {
  dark: {
    card: "border-[#e3d6c8] bg-[linear-gradient(180deg,#fbf6f0_0%,#f3eadf_100%)] shadow-[0_10px_24px_rgba(43,33,24,0.08)]",
    icon: "border-[#e0cdb8] bg-[#f6ebdd] text-[#2B2118]",
    glow: "bg-[#d8bfa3]/30",
  },
  green: {
    card: "border-[#d3e8bf] bg-[linear-gradient(180deg,#f2f9ea_0%,#e6f3d7_100%)] shadow-[0_10px_24px_rgba(124,179,66,0.12)]",
    icon: "border-[#bfdda0] bg-[#e6f4d5] text-[#4d7f1f]",
    glow: "bg-[#a9d47c]/30",
  },
  orange: {
    card: "border-[#f3d8b8] bg-[linear-gradient(180deg,#fff5e9_0%,#fdead3_100%)] shadow-[0_10px_24px_rgba(224,134,26,0.12)]",
    icon: "border-[#f1c792] bg-[#ffe9cf] text-[#C46A0B]",
    glow: "bg-[#f3b46c]/30",
  },
  red: {
    card: "border-[#f2c9c9] bg-[linear-gradient(180deg,#fff0f0_0%,#fde2e2_100%)] shadow-[0_10px_24px_rgba(200,60,60,0.10)]",
    icon: "border-[#f3b0b0] bg-[#ffe4e4] text-[#c0262d]",
    glow: "bg-[#f19c9c]/24",
  },
  amber: {
    card: "border-[#f2e0b0] bg-[linear-gradient(180deg,#fffaeb_0%,#fdf1d0_100%)] shadow-[0_10px_24px_rgba(224,170,34,0.10)]",
    icon: "border-[#efd48a] bg-[#fff2c8] text-[#9a6b00]",
    glow: "bg-[#f1d27c]/26",
  },
  teal: {
    card: "border-[#c8e9e4] bg-[linear-gradient(180deg,#eefaf7_0%,#e2f4ef_100%)] shadow-[0_10px_24px_rgba(21,154,140,0.10)]",
    icon: "border-[#added6] bg-[#dff5f0] text-[#0a6e64]",
    glow: "bg-[#98d9cf]/22",
  },
} as const

type Kpi = { label: string; value: string; helper: string; helper2?: string; icon: LucideIcon; variant: keyof typeof KPI_VARIANTS; href: string }

function KpiCard({ kpi }: { kpi: Kpi }) {
  const v = KPI_VARIANTS[kpi.variant]
  return (
    <Link href={kpi.href} className="block h-full">
      <Card className={cn("relative h-full overflow-hidden rounded-[1.35rem] border transition-transform hover:-translate-y-0.5", v.card)}>
        <div className={cn("absolute -right-3 -top-3 h-12 w-12 rounded-full blur-2xl", v.glow)} />
        <div className="absolute inset-x-0 top-0 h-1 bg-[linear-gradient(90deg,rgba(255,255,255,0.7),rgba(255,255,255,0),rgba(255,255,255,0.55))]" />
        <CardContent className="relative flex min-h-[98px] items-start gap-3 p-4">
          <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-[0.95rem] border shadow-sm", v.icon)}>
            <kpi.icon className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="truncate text-[1.55rem] font-extrabold leading-none tracking-[-0.03em] text-slate-900">{kpi.value}</p>
            <p className="mt-1.5 text-[0.88rem] font-semibold leading-tight text-slate-700">{kpi.label}</p>
            <p className="mt-1 text-[0.76rem] leading-tight text-slate-500">{kpi.helper}</p>
            {kpi.helper2 ? <p className="mt-0.5 text-[0.76rem] leading-tight text-slate-500">{kpi.helper2}</p> : null}
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}

function Painel({
  icon: Icon,
  iconColor,
  title,
  description,
  action,
  className,
  children,
}: {
  icon: LucideIcon
  iconColor: string
  title: string
  description: string
  action?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <Card className={cn("overflow-hidden rounded-[1.6rem] border-border shadow-sm", className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-3">
        <div className="min-w-0 space-y-1">
          <CardTitle className="flex items-center gap-2 text-base text-slate-900">
            <Icon className="h-4.5 w-4.5" style={{ color: iconColor }} />
            {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function Vazio({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex h-[220px] items-center justify-center rounded-xl border border-dashed border-border px-4 text-center text-sm text-muted-foreground", className)}>
      {children}
    </div>
  )
}

function VerTudo({ href }: { href: string }) {
  return (
    <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#C46A0B] hover:underline">
      Ver tudo <ArrowRight className="h-3.5 w-3.5" />
    </Link>
  )
}

/** Barra horizontal simples (lista ranqueada), mais legível que gráfico quando os nomes são longos. */
function Ranking({ itens, cor, formatar }: { itens: { nome: string; valor: number; extra?: string }[]; cor: string; formatar: (v: number) => string }) {
  const max = Math.max(...itens.map((i) => i.valor), 1)
  return (
    <ol className="space-y-2.5">
      {itens.map((item, idx) => (
        <li key={item.nome} className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-[0.8rem]">
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="w-4 shrink-0 text-right text-[0.7rem] font-bold text-slate-400">{idx + 1}</span>
              <span className="truncate font-medium text-slate-700" title={item.nome}>
                {item.nome}
              </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-slate-900">{formatar(item.valor)}</span>
          </div>
          <div className="ml-6 h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full" style={{ width: `${Math.max((item.valor / max) * 100, 2)}%`, backgroundColor: cor }} />
          </div>
          {item.extra ? <p className="ml-6 text-[0.7rem] text-slate-500">{item.extra}</p> : null}
        </li>
      ))}
    </ol>
  )
}

// ---------------------------------------------------------------------------------------------------------------

export function AlmoxPainel({ materiais, entradas, saidas, colaboradores, loadError }: Props) {
  const hoje = hojeISO()
  const mesAtual = hoje.slice(0, 7)

  const dados = useMemo(() => {
    const ativos = materiais.filter((m) => m.ativo)
    const valorTotal = ativos.reduce((a, m) => a + valorEstoque(m), 0)
    const unidades = ativos.reduce((a, m) => a + Math.max(m.saldo, 0), 0)
    const comSaldo = ativos.filter((m) => m.saldo > 0).length
    const semPreco = ativos.filter((m) => m.valorUnitario == null).length

    const porSituacao = (s: Situacao) => ativos.filter((m) => situacao(m) === s)
    const situacoes = (Object.keys(SITUACAO_COR) as Situacao[]).map((s) => ({ name: s, value: porSituacao(s).length, color: SITUACAO_COR[s] }))
    const alertas = ativos
      .filter((m) => situacao(m) !== "OK")
      .sort((a, b) => a.saldo - b.saldo || (b.valorUnitario ?? 0) - (a.valorUnitario ?? 0))

    const doMes = (list: AlmoxMovimento[]) => list.filter((m) => m.data.startsWith(mesAtual))
    const entradasMes = doMes(entradas)
    const saidasMes = doMes(saidas)

    const meses = ultimosMeses(hoje).map(({ key, label }) => ({
      mes: label,
      Entradas: entradas.filter((m) => m.data.startsWith(key)).reduce((a, m) => a + valorMov(m), 0),
      Saídas: saidas.filter((m) => m.data.startsWith(key)).reduce((a, m) => a + valorMov(m), 0),
    }))

    const topValor = [...ativos]
      .filter((m) => valorEstoque(m) > 0)
      .sort((a, b) => valorEstoque(b) - valorEstoque(a))
      .slice(0, 7)
      .map((m) => ({ nome: m.descricao, valor: valorEstoque(m), extra: `${formatQtd(m.saldo)} ${m.unidade} × ${formatMoeda(m.valorUnitario)}` }))

    const destinoMap = new Map<string, { valor: number; qtd: number }>()
    for (const s of saidas) {
      const k = s.destino?.trim() || "Não informado"
      const cur = destinoMap.get(k) ?? { valor: 0, qtd: 0 }
      destinoMap.set(k, { valor: cur.valor + valorMov(s), qtd: cur.qtd + 1 })
    }
    const destinos = [...destinoMap]
      .sort((a, b) => b[1].valor - a[1].valor)
      .slice(0, 6)
      .map(([nome, v]) => ({ nome: encurtar(nome, 22), valor: v.valor, saidas: v.qtd }))

    const retiradosMap = new Map<string, number>()
    for (const s of saidas) for (const i of s.itens) retiradosMap.set(i.descricao, (retiradosMap.get(i.descricao) ?? 0) + i.quantidade)
    const maisRetirados = [...retiradosMap].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([nome, valor]) => ({ nome, valor }))

    const ativosColab = colaboradores.filter((c) => c.ativo)
    const tecnicos = ativosColab.filter((c) => c.tipo === "tecnico").length
    const topColab = [...colaboradores]
      .filter((c) => c.totalSaidas > 0)
      .sort((a, b) => b.valorRetirado - a.valorRetirado)
      .slice(0, 5)
      .map((c) => ({
        nome: c.nome,
        valor: c.valorRetirado,
        extra: `${c.totalSaidas} ${c.totalSaidas === 1 ? "retirada" : "retiradas"}${c.ultimaRetirada ? ` · última em ${formatDataBR(c.ultimaRetirada)}` : ""}`,
      }))

    const ultimas = [...entradas, ...saidas]
      .sort((a, b) => b.data.localeCompare(a.data) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 7)

    return {
      ativos,
      valorTotal,
      unidades,
      comSaldo,
      semPreco,
      situacoes,
      alertas,
      entradasMes,
      saidasMes,
      meses,
      topValor,
      destinos,
      maisRetirados,
      ativosColab,
      tecnicos,
      topColab,
      ultimas,
      semSaldo: porSituacao("Sem saldo").length + porSituacao("Negativo").length,
      abaixoMin: porSituacao("Abaixo do mínimo").length,
    }
  }, [materiais, entradas, saidas, colaboradores, hoje, mesAtual])

  const nomeMes = `${MESES[Number(mesAtual.slice(5, 7)) - 1]}/${mesAtual.slice(0, 4)}`
  const kpis: Kpi[] = [
    {
      label: "Valor em estoque",
      value: formatMoeda(dados.valorTotal),
      helper: `${formatQtd(dados.unidades)} unidades em ${dados.comSaldo} materiais`,
      helper2: dados.semPreco ? `${dados.semPreco} materiais sem valor unitário` : undefined,
      icon: Wallet,
      variant: "dark",
      href: "/almoxarifado/materiais",
    },
    {
      label: "Materiais cadastrados",
      value: String(dados.ativos.length),
      helper: `${dados.comSaldo} com saldo disponível`,
      icon: Boxes,
      variant: "teal",
      href: "/almoxarifado/materiais",
    },
    {
      label: `Entradas em ${nomeMes}`,
      value: formatMoeda(dados.entradasMes.reduce((a, m) => a + valorMov(m), 0)),
      helper: `${dados.entradasMes.length} ${dados.entradasMes.length === 1 ? "nota recebida" : "notas recebidas"} · ${formatQtd(dados.entradasMes.reduce((a, m) => a + qtdMov(m), 0))} un.`,
      helper2: `${entradas.length} entradas no total`,
      icon: ArrowDownToLine,
      variant: "green",
      href: "/almoxarifado/entradas",
    },
    {
      label: `Saídas em ${nomeMes}`,
      value: formatMoeda(dados.saidasMes.reduce((a, m) => a + valorMov(m), 0)),
      helper: `${dados.saidasMes.length} ${dados.saidasMes.length === 1 ? "saída" : "saídas"} · ${formatQtd(dados.saidasMes.reduce((a, m) => a + qtdMov(m), 0))} un. entregues`,
      helper2: `${saidas.length} saídas no total`,
      icon: ArrowUpFromLine,
      variant: "orange",
      href: "/almoxarifado/saidas",
    },
    {
      label: "Precisam de reposição",
      value: String(dados.semSaldo + dados.abaixoMin),
      helper: `${dados.semSaldo} sem saldo · ${dados.abaixoMin} abaixo do mínimo`,
      icon: AlertTriangle,
      variant: dados.semSaldo + dados.abaixoMin > 0 ? "red" : "green",
      href: "/almoxarifado/materiais",
    },
    {
      label: "Técnicos e auxiliares",
      value: String(dados.ativosColab.length),
      helper: `${dados.tecnicos} técnicos · ${dados.ativosColab.length - dados.tecnicos} auxiliares`,
      icon: HardHat,
      variant: "amber",
      href: "/almoxarifado/colaboradores",
    },
  ]

  if (loadError) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        <p className="font-semibold">Não foi possível carregar o painel.</p>
        <p className="mt-1">{loadError}</p>
      </div>
    )
  }

  const totalSituacao = dados.situacoes.reduce((a, s) => a + s.value, 0)

  return (
    <div className="w-full space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {kpis.map((k) => (
          <KpiCard key={k.label} kpi={k} />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Painel
          className="xl:col-span-2"
          icon={BarChart3}
          iconColor={C_ENTRADA}
          title="Movimentação dos últimos 6 meses"
          description="Valor recebido (entradas) e entregue às equipes (saídas) por mês."
        >
          {entradas.length + saidas.length === 0 ? (
            <Vazio>Nenhuma entrada ou saída registrada ainda.</Vazio>
          ) : (
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dados.meses} margin={{ left: 4, right: 8, top: 8, bottom: 0 }} barGap={4}>
                  <CartesianGrid vertical={false} stroke="#eef1f4" />
                  <XAxis dataKey="mes" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} width={86} tickFormatter={(v) => moedaCurta(Number(v))} />
                  <Tooltip formatter={(v) => formatMoeda(Number(v))} cursor={{ fill: "rgba(43,33,24,0.04)" }} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Entradas" fill={C_ENTRADA} radius={[6, 6, 0, 0]} maxBarSize={38} />
                  <Bar dataKey="Saídas" fill={C_SAIDA} radius={[6, 6, 0, 0]} maxBarSize={38} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Painel>

        <Painel icon={PackageCheck} iconColor={C_DARK} title="Situação do estoque" description="Como estão os materiais ativos hoje.">
          {totalSituacao === 0 ? (
            <Vazio>Nenhum material cadastrado.</Vazio>
          ) : (
            <div className="space-y-3">
              <div className="relative h-[180px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={dados.situacoes.filter((s) => s.value > 0)} dataKey="value" nameKey="name" innerRadius={56} outerRadius={82} paddingAngle={2} stroke="none">
                      {dados.situacoes
                        .filter((s) => s.value > 0)
                        .map((s) => (
                          <Cell key={s.name} fill={s.color} />
                        ))}
                    </Pie>
                    <Tooltip formatter={(v) => `${v} materiais`} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-extrabold text-slate-900">{totalSituacao}</span>
                  <span className="text-[0.7rem] text-slate-500">materiais</span>
                </div>
              </div>
              <ul className="grid grid-cols-2 gap-2">
                {dados.situacoes.map((s) => (
                  <li key={s.name} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[0.78rem]">
                    <span className="flex min-w-0 items-center gap-1.5 text-slate-600">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                      <span className="truncate">{s.name}</span>
                    </span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {s.value}
                      <span className="ml-1 font-normal text-slate-400">{Math.round((s.value / totalSituacao) * 100)}%</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Painel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Painel
          icon={Wallet}
          iconColor={C_DARK}
          title="Onde está o valor do estoque"
          description={`Materiais com mais valor parado · total ${formatMoeda(dados.valorTotal)}`}
          action={<VerTudo href="/almoxarifado/materiais" />}
        >
          {dados.topValor.length === 0 ? <Vazio>Sem materiais com saldo e valor.</Vazio> : <Ranking itens={dados.topValor} cor={C_DARK} formatar={moedaCurta} />}
        </Painel>

        <Painel
          icon={MapPin}
          iconColor={C_SAIDA}
          title="Saídas por destino"
          description="Valor de material entregue por base ou motivo."
          action={<VerTudo href="/almoxarifado/saidas" />}
        >
          {dados.destinos.length === 0 ? (
            <Vazio>Nenhuma saída registrada.</Vazio>
          ) : (
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dados.destinos} layout="vertical" margin={{ left: 0, right: 64, top: 0, bottom: 0 }}>
                  <CartesianGrid horizontal={false} stroke="#eef1f4" />
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="nome" tickLine={false} axisLine={false} fontSize={11} width={110} />
                  <Tooltip
                    formatter={(v) => formatMoeda(Number(v))}
                    labelFormatter={(l, p) => `${l} · ${p?.[0]?.payload?.saidas ?? 0} saídas`}
                    cursor={{ fill: "rgba(224,134,26,0.06)" }}
                  />
                  <Bar dataKey="valor" name="Valor entregue" fill={C_SAIDA} radius={[0, 6, 6, 0]} maxBarSize={26}>
                    <LabelList dataKey="valor" position="right" fontSize={11} fontWeight={600} fill="#334155" formatter={(v) => moedaCurta(Number(v))} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Painel>

        <Painel
          className="lg:col-span-2 xl:col-span-1"
          icon={Sparkles}
          iconColor={C_ENTRADA}
          title="Materiais mais retirados"
          description="Quantidade entregue às equipes desde o início."
          action={<VerTudo href="/almoxarifado/saidas" />}
        >
          {dados.maisRetirados.length === 0 ? (
            <Vazio>Nenhuma saída registrada.</Vazio>
          ) : (
            <Ranking itens={dados.maisRetirados} cor={C_ENTRADA} formatar={(v) => `${formatQtd(v)} un.`} />
          )}
        </Painel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Painel
          icon={PackageX}
          iconColor="#D64545"
          title={`Alertas de reposição · ${dados.alertas.length}`}
          description="Materiais sem saldo, negativos ou abaixo do estoque mínimo."
          action={<VerTudo href="/almoxarifado/materiais" />}
        >
          {dados.alertas.length === 0 ? (
            <Vazio className="h-[160px]">Nenhum alerta. Estoque em dia.</Vazio>
          ) : (
            <div className="max-h-[340px] overflow-auto rounded-xl border border-border">
              <table className="w-full text-[0.8rem]">
                <thead className="sticky top-0 bg-[#2B2118] text-left text-[0.72rem] uppercase tracking-wide text-white">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Material</th>
                    <th className="px-3 py-2 text-right font-semibold">Saldo</th>
                    <th className="hidden px-3 py-2 text-right font-semibold sm:table-cell">Mínimo</th>
                    <th className="px-3 py-2 text-center font-semibold">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {dados.alertas.map((m, i) => {
                    const s = situacao(m)
                    return (
                      <tr key={m.id} className={cn("border-t border-border", i % 2 ? "bg-slate-50/60" : "bg-white")}>
                        <td className="px-3 py-1.5">
                          <p className="font-medium text-slate-800">{m.descricao}</p>
                          <p className="text-[0.7rem] text-slate-500">{m.codigo}</p>
                        </td>
                        <td className="px-3 py-1.5 text-right font-semibold tabular-nums" style={{ color: s === "Negativo" ? "#c0262d" : undefined }}>
                          {formatQtd(m.saldo)}
                        </td>
                        <td className="hidden px-3 py-1.5 text-right tabular-nums text-slate-500 sm:table-cell">{m.estoqueMinimo ? formatQtd(m.estoqueMinimo) : "—"}</td>
                        <td className="px-3 py-1.5 text-center">
                          <span
                            className="inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[0.7rem] font-semibold"
                            style={{ backgroundColor: `${SITUACAO_COR[s]}22`, color: s === "Sem saldo" ? "#5f5044" : s === "Abaixo do mínimo" ? "#8a5d00" : SITUACAO_COR[s] }}
                          >
                            {s}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Painel>

        <Painel icon={History} iconColor={C_DARK} title="Últimas movimentações" description="Entradas e saídas mais recentes.">
          {dados.ultimas.length === 0 ? (
            <Vazio className="h-[140px]">Nenhuma movimentação registrada.</Vazio>
          ) : (
            <ul className="divide-y divide-border">
              {dados.ultimas.map((m) => {
                const entrada = m.tipo === "entrada"
                const quem = entrada ? (m.nfNumero ? `NF ${m.nfNumero}` : "Entrada sem nota") : [m.destino, m.colaboradorNome ?? m.responsavel].filter(Boolean).join(" · ") || "Saída"
                return (
                  <li key={m.id} className="flex items-center gap-3 py-2.5">
                    <span
                      className={cn(
                        "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                        entrada ? "bg-[#7CB342]/15 text-[#4d7f1f]" : "bg-[#E0861A]/15 text-[#C46A0B]"
                      )}
                    >
                      {entrada ? <ArrowDownToLine className="h-4 w-4" /> : <ArrowUpFromLine className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.84rem] font-semibold text-slate-800">{quem}</p>
                      <p className="truncate text-[0.74rem] text-slate-500">
                        {formatDataBR(m.data)} · {m.itens.length} {m.itens.length === 1 ? "item" : "itens"} · {formatQtd(qtdMov(m))} un.
                      </p>
                    </div>
                    <span className={cn("shrink-0 text-[0.84rem] font-bold tabular-nums", entrada ? "text-[#4d7f1f]" : "text-[#C46A0B]")}>
                      {entrada ? "+" : "−"} {formatMoeda(valorMov(m))}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </Painel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Painel
          icon={Trophy}
          iconColor="#9a6b00"
          title="Quem mais retirou material"
          description="Técnicos e auxiliares por valor retirado."
          action={<VerTudo href="/almoxarifado/colaboradores" />}
        >
          {dados.topColab.length === 0 ? (
            <Vazio className="h-[120px]">As saídas com colaborador cadastrado aparecem aqui.</Vazio>
          ) : (
            <Ranking itens={dados.topColab} cor="#E0AA22" formatar={moedaCurta} />
          )}
        </Painel>

        <Painel icon={ArrowRight} iconColor={C_SAIDA} title="Acessos rápidos" description="Entradas diretas para as áreas do almoxarifado.">
          <div className="grid gap-2 sm:grid-cols-2">
            {ALMOX_SECTIONS.filter((s) => s.id !== "painel").map((s) => (
              <Link
                key={s.id}
                href={s.href}
                className="group flex items-center gap-2.5 rounded-xl border border-border bg-white px-3 py-2.5 transition-all hover:-translate-y-0.5 hover:border-[#f0c98f] hover:shadow-sm"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#fff5e8] text-[#C47212]">
                  <s.icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1 truncate text-[0.84rem] font-semibold text-slate-800">{s.label}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </Link>
            ))}
          </div>
        </Painel>
      </div>
    </div>
  )
}
