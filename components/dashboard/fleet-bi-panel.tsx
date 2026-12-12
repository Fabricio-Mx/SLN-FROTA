"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import {
  Area,
  AreaChart,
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
  CalendarClock,
  Car,
  Droplets,
  Fuel,
  Gauge,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react"
import { BiCard, BiEmpty, BiRanking, BiSeeAll, moedaCurta } from "@/components/dashboard/bi-blocks"
import type { UseFuelDataResult } from "@/hooks/use-fuel-data"
import { parseFuelDateTime } from "@/lib/fuel-datetime"
import { isVehicleDueForReview } from "@/lib/fleet-maintenance"
import { getParcelasEmAlerta } from "@/lib/fornecedores"
import {
  MULTA_TRATATIVA_COLORS,
  MULTA_TRATATIVA_LABELS,
  MULTA_TRATATIVA_ORDER,
  MULTAS_PAINEL_JANELA_DIAS,
  filterRecentMultas,
  normalizeMultaSearchText,
  parseMultaLocalDate,
  type MultaImportada,
} from "@/lib/multas-import-shared"
import type { Colaborador, OrdemServico, Vehicle } from "@/lib/types"
import { cn } from "@/lib/utils"

type Props = {
  vehicles: Vehicle[]
  colaboradores: Colaborador[]
  multas: MultaImportada[]
  ordens: OrdemServico[]
  fuelData: UseFuelDataResult | null
}

const C_GREEN = "#7CB342"
const C_BLUE = "#2f7ddf"
const C_TEAL = "#159a8c"
const C_AMBER = "#e0aa22"
const C_VIOLET = "#7c3aed"
const C_RED = "#d64545"
const C_ORANGE = "#E0861A"
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]

const MOEDA = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const moeda = (v: number) => MOEDA.format(v)
const inteiro = (v: number) => Math.round(v).toLocaleString("pt-BR")

function mesLabel(key: string) {
  return `${MESES[Number(key.slice(5, 7)) - 1]}/${key.slice(2, 4)}`
}

/** Últimos n meses até o atual (inclusive os sem dados, para a linha do tempo não pular meses). */
function ultimosMeses(n: number, base = new Date()) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(base.getFullYear(), base.getMonth() - (n - 1 - i), 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
  })
}

function inicioDoDia(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

/** Datas "YYYY-MM-DD" (com ou sem hora) no fuso local, sem o deslocamento de UTC. */
function dataLocal(value: string | null | undefined): Date | null {
  if (!value) return null
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m && value.length <= 10) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

const diasAte = (d: Date, hoje: Date) => Math.round((inicioDoDia(d).getTime() - hoje.getTime()) / 86_400_000)

function tipoCombustivel(tipo: string) {
  const t = normalizeMultaSearchText(tipo)
  if (t.includes("diesel")) return "Diesel"
  if (t.includes("etanol") || t.includes("alcool")) return "Etanol"
  if (t.includes("gasolina")) return "Gasolina"
  if (t.includes("gnv")) return "GNV"
  if (t.includes("arla")) return "Arla 32"
  return tipo.trim() ? "Outros" : "Não informado"
}

const COR_COMBUSTIVEL: Record<string, string> = {
  Gasolina: C_GREEN,
  Etanol: C_TEAL,
  Diesel: C_BLUE,
  GNV: C_VIOLET,
  "Arla 32": C_AMBER,
  Outros: "#94a3b8",
  "Não informado": "#cbd5e1",
}

type AgendaItem = { id: string; data: Date; dias: number; tipo: string; cor: string; icon: LucideIcon; titulo: string; detalhe: string; href: string }

// ---------------------------------------------------------------------------------------------------------------

function Delta({ atual, anterior, invert = true }: { atual: number; anterior: number | null; invert?: boolean }) {
  if (anterior === null || anterior <= 0) return null
  const pct = ((atual - anterior) / anterior) * 100
  const subiu = pct >= 0
  // Para custos, subir é ruim (vermelho) e cair é bom (verde).
  const bom = invert ? !subiu : subiu
  const Icon = subiu ? TrendingUp : TrendingDown
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.72rem] font-semibold",
        bom ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {subiu ? "+" : ""}
      {pct.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% vs mês anterior
    </span>
  )
}

function Mini({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-slate-50/70 px-3 py-2">
      <p className="text-[0.7rem] font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-0.5 text-[0.95rem] font-bold tabular-nums text-slate-900">{value}</p>
      {hint ? <p className="text-[0.7rem] text-slate-500">{hint}</p> : null}
    </div>
  )
}

function Donut({ data, centro, legenda, formatar = inteiro }: { data: { name: string; value: number; color: string }[]; centro: string; legenda: string; formatar?: (v: number) => string }) {
  const total = data.reduce((a, d) => a + d.value, 0)
  const visiveis = data.filter((d) => d.value > 0)
  return (
    <div className="space-y-3">
      <div className="relative h-[170px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={visiveis} dataKey="value" nameKey="name" innerRadius={52} outerRadius={76} paddingAngle={2} stroke="none">
              {visiveis.map((d) => (
                <Cell key={d.name} fill={d.color} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => formatar(Number(v))} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className={cn("font-extrabold text-slate-900", centro.length > 6 ? "text-sm" : "text-xl")}>{centro}</span>
          <span className="text-[0.7rem] text-slate-500">{legenda}</span>
        </div>
      </div>
      <ul className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
        {data.map((d) => (
          <li key={d.name} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[0.76rem]">
            <span className="flex min-w-0 items-center gap-1.5 text-slate-600">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: d.color }} />
              <span className="truncate">{d.name}</span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-slate-900">
              {formatar(d.value)}
              {total > 0 ? <span className="ml-1 font-normal text-slate-400">{Math.round((d.value / total) * 100)}%</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------

export function FleetBiPanel({ vehicles, colaboradores, multas, ordens, fuelData }: Props) {
  const [visaoCombustivel, setVisaoCombustivel] = useState<"mes" | "dia">("mes")

  const combustivel = useMemo(() => {
    const meses = [...(fuelData?.availableMonths ?? [])].filter((m) => m.recordCount > 0).sort((a, b) => a.month.localeCompare(b.month))
    const serieMensal = meses.slice(-12).map((m) => ({ mes: mesLabel(m.month), total: m.total, abastecimentos: m.recordCount }))
    const mesSelecionado = fuelData?.selectedMonth ?? meses[meses.length - 1]?.month ?? null
    const idx = meses.findIndex((m) => m.month === mesSelecionado)
    const anterior = idx > 0 ? meses[idx - 1].total : null
    const media12 = serieMensal.length ? serieMensal.reduce((a, m) => a + m.total, 0) / serieMensal.length : 0

    const records = fuelData?.records ?? []
    const total = records.reduce((a, r) => a + r.valor, 0)

    const porDia = new Map<string, number>()
    const porTipo = new Map<string, number>()
    const porPlaca = new Map<string, { valor: number; qtd: number; motoristas: Map<string, number> }>()
    for (const r of records) {
      const d = parseFuelDateTime(r.dateTime)
      if (!Number.isNaN(d.getTime())) {
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
        porDia.set(k, (porDia.get(k) ?? 0) + r.valor)
      }
      const t = tipoCombustivel(r.tipoCombustivel ?? "")
      porTipo.set(t, (porTipo.get(t) ?? 0) + r.valor)
      const placa = (r.cardPlate || "Sem placa").toUpperCase()
      const cur = porPlaca.get(placa) ?? { valor: 0, qtd: 0, motoristas: new Map<string, number>() }
      cur.valor += r.valor
      cur.qtd += 1
      if (r.nomeMotorista) cur.motoristas.set(r.nomeMotorista, (cur.motoristas.get(r.nomeMotorista) ?? 0) + 1)
      porPlaca.set(placa, cur)
    }

    const serieDiaria = [...porDia]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([k, v]) => ({ dia: `${k.slice(8, 10)}/${k.slice(5, 7)}`, total: v }))

    const tipos = [...porTipo].sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value, color: COR_COMBUSTIVEL[name] ?? "#94a3b8" }))

    const topPlacas = [...porPlaca]
      .sort((a, b) => b[1].valor - a[1].valor)
      .slice(0, 7)
      .map(([placa, v]) => {
        const motorista = [...v.motoristas].sort((a, b) => b[1] - a[1])[0]?.[0]
        return { nome: placa, valor: v.valor, extra: `${v.qtd} abastecimentos${motorista ? ` · ${motorista}` : ""}` }
      })

    const mesLabelSel = mesSelecionado ? mesLabel(mesSelecionado) : "—"
    const hoje = new Date()
    const emAndamento = mesSelecionado === `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`
    return {
      serieMensal,
      serieDiaria,
      total,
      anterior,
      media12,
      qtd: records.length,
      ticket: records.length ? total / records.length : 0,
      tipos,
      topPlacas,
      mesLabelSel,
      dias: serieDiaria.length,
      emAndamento,
    }
  }, [fuelData])

  const frota = useMemo(() => {
    const doFrota = vehicles.filter((v) => v.frota)
    const naOficina = doFrota.filter((v) => v.naOficina).length
    const paraRevisao = doFrota.filter((v) => !v.naOficina && isVehicleDueForReview(v)).length
    const emUso = doFrota.filter((v) => !v.naOficina && !isVehicleDueForReview(v) && v.colaboradorId).length
    const disponiveis = doFrota.length - naOficina - paraRevisao - emUso
    const proprios = doFrota.filter((v) => v.tipoPropriedade === "proprio").length
    const mensalidades = doFrota.filter((v) => v.tipoPropriedade === "alugado").reduce((a, v) => a + (v.mensalidade || 0), 0)
    return {
      total: doFrota.length,
      disponibilidade: doFrota.length ? ((emUso + disponiveis) / doFrota.length) * 100 : 0,
      proprios,
      alugados: doFrota.length - proprios,
      mensalidades,
      data: [
        { name: "Em uso", value: emUso, color: C_BLUE },
        { name: "Disponível", value: disponiveis, color: C_GREEN },
        { name: "Na oficina", value: naOficina, color: C_AMBER },
        { name: "Para revisão", value: paraRevisao, color: C_VIOLET },
      ],
    }
  }, [vehicles])

  const equipe = useMemo(() => {
    const hoje = inicioDoDia(new Date())
    let emDia = 0
    let vencendo = 0
    let vencida = 0
    let semData = 0
    for (const c of colaboradores) {
      const d = dataLocal(c.dataVencimentoCNH)
      if (!d) {
        semData += 1
        continue
      }
      const dias = diasAte(d, hoje)
      if (dias < 0) vencida += 1
      else if (dias <= 30) vencendo += 1
      else emDia += 1
    }
    const comVeiculo = new Set(vehicles.map((v) => v.colaboradorId).filter(Boolean)).size
    return {
      total: colaboradores.length,
      comVeiculo,
      data: [
        { name: "CNH em dia", value: emDia, color: C_TEAL },
        { name: "Vence em 30 dias", value: vencendo, color: C_AMBER },
        { name: "CNH vencida", value: vencida, color: C_RED },
        { name: "Sem data", value: semData, color: "#cbd5e1" },
      ],
    }
  }, [colaboradores, vehicles])

  const infracoes = useMemo(() => {
    const meses = ultimosMeses(6)
    const porMes = meses.map((key) => {
      const row: Record<string, string | number> = { mes: mesLabel(key) }
      for (const t of MULTA_TRATATIVA_ORDER) row[MULTA_TRATATIVA_LABELS[t]] = 0
      return row
    })
    for (const m of multas) {
      const d = parseMultaLocalDate(m.dataInfracao)
      if (!d) continue
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
      const i = meses.indexOf(key)
      if (i < 0) continue
      const label = MULTA_TRATATIVA_LABELS[m.tratativa]
      porMes[i][label] = Number(porMes[i][label]) + m.valorFaturado
    }
    const recentes = filterRecentMultas(multas, MULTAS_PAINEL_JANELA_DIAS)
    const total = recentes.reduce((a, m) => a + m.valorFaturado, 0)
    const tratadas = recentes.filter((m) => m.tratativa === "tratada").reduce((a, m) => a + m.valorFaturado, 0)
    const porPlaca = new Map<string, { valor: number; qtd: number; modelo: string }>()
    for (const m of recentes) {
      const k = (m.placa || "Sem placa").toUpperCase()
      const cur = porPlaca.get(k) ?? { valor: 0, qtd: 0, modelo: m.modelo }
      porPlaca.set(k, { valor: cur.valor + m.valorFaturado, qtd: cur.qtd + 1, modelo: cur.modelo || m.modelo })
    }
    const topPlacas = [...porPlaca]
      .sort((a, b) => b[1].valor - a[1].valor)
      .slice(0, 5)
      .map(([placa, v]) => ({ nome: placa, valor: v.valor, extra: `${v.qtd} ${v.qtd === 1 ? "multa" : "multas"}${v.modelo ? ` · ${v.modelo}` : ""}` }))
    return { porMes, total, qtd: recentes.length, pctTratado: total > 0 ? (tratadas / total) * 100 : 0, topPlacas }
  }, [multas])

  const manutencao = useMemo(() => {
    const meses = ultimosMeses(6)
    const aprovadas = ordens.filter((o) => o.status === "aprovado" || o.status === "concluido")
    const porMes = meses.map((key) => ({
      mes: mesLabel(key),
      valor: aprovadas.filter((o) => o.dataAbertura?.startsWith(key)).reduce((a, o) => a + o.valorTotal, 0),
      ordens: aprovadas.filter((o) => o.dataAbertura?.startsWith(key)).length,
    }))
    const pecas = aprovadas.reduce((a, o) => a + (o.valorPecas || 0), 0)
    const maoObra = aprovadas.reduce((a, o) => a + (o.valorMaoObra || 0), 0)
    const pendentes = ordens.filter((o) => o.status === "aguardando")
    return {
      porMes,
      total6m: porMes.reduce((a, m) => a + m.valor, 0),
      pecas,
      maoObra,
      pendentes: pendentes.length,
      valorPendente: pendentes.reduce((a, o) => a + o.valorTotal, 0),
      emAndamento: ordens.filter((o) => o.status === "aprovado").length,
    }
  }, [ordens])

  const agenda = useMemo(() => {
    const hoje = inicioDoDia(new Date())
    const itens: AgendaItem[] = []
    const dentro = (d: Date | null) => {
      if (!d) return null
      const dias = diasAte(d, hoje)
      return dias <= 30 ? dias : null
    }

    for (const v of vehicles) {
      if (!v.frota) continue
      const dc = dataLocal(v.dataVencimentoContrato)
      const dias = dentro(dc)
      if (dc && dias !== null && dias >= -30) {
        itens.push({ id: `ct-${v.id}`, data: dc, dias, tipo: "Contrato", cor: C_BLUE, icon: Car, titulo: `${v.placa} · fim do contrato`, detalhe: v.modelo, href: "/dashboard/veiculos-frota" })
      }
      const rv = dataLocal(v.revisaoAgendadaEm)
      const diasRv = dentro(rv)
      if (rv && diasRv !== null && diasRv >= 0) {
        itens.push({ id: `rv-${v.id}`, data: rv, dias: diasRv, tipo: "Revisão", cor: C_VIOLET, icon: Wrench, titulo: `${v.placa} · revisão agendada`, detalhe: v.modelo, href: "/dashboard/veiculos-frota" })
      }
    }
    for (const c of colaboradores) {
      const d = dataLocal(c.dataVencimentoCNH)
      const dias = dentro(d)
      if (d && dias !== null && dias >= -30) {
        itens.push({ id: `cnh-${c.id}`, data: d, dias, tipo: "CNH", cor: C_TEAL, icon: Users, titulo: `CNH de ${c.nome}`, detalhe: c.cnhCategoria ? `Categoria ${c.cnhCategoria}` : "Vencimento da CNH", href: "/dashboard/colaboradores" })
      }
    }
    for (const m of multas) {
      if (!normalizeMultaSearchText(m.situacaoIndicacao).startsWith("pendente")) continue
      const d = parseMultaLocalDate(m.dataLimiteEnvio)
      const dias = dentro(d)
      if (d && dias !== null && dias >= 0) {
        itens.push({ id: `mt-${m.id}`, data: d, dias, tipo: "Multa", cor: C_RED, icon: ShieldAlert, titulo: `${m.placa} · prazo de indicação`, detalhe: m.descricaoInfracao || "Indicar condutor", href: "/dashboard/multas" })
      }
    }
    for (const { ordem, parcela, dias } of getParcelasEmAlerta(ordens, 30)) {
      const d = dataLocal(parcela.vencimento)
      if (!d) continue
      itens.push({
        id: `bl-${ordem.id}-${parcela.id}`,
        data: d,
        dias,
        tipo: "Boleto",
        cor: C_ORANGE,
        icon: CalendarClock,
        titulo: `${ordem.placa} · boleto ${parcela.numero}/${ordem.boletoParcelas.length}`,
        detalhe: `${moeda(parcela.valor ?? 0)} · ${ordem.descricao}`,
        href: "/dashboard/fornecedores",
      })
    }
    return itens.sort((a, b) => a.dias - b.dias)
  }, [vehicles, colaboradores, multas, ordens])

  const fuelVazio = combustivel.serieMensal.length === 0 && combustivel.qtd === 0

  return (
    <div className="w-full space-y-4">
      {/* Combustível + situação da frota */}
      <div className="grid gap-4 xl:grid-cols-3">
        <BiCard
          className="xl:col-span-2"
          icon={Fuel}
          iconColor={C_GREEN}
          title="Combustível"
          description={visaoCombustivel === "mes" ? "Gasto por mês importado (VELOE)." : `Gasto por dia em ${combustivel.mesLabelSel}.`}
          action={
            <div className="flex shrink-0 rounded-lg border border-border bg-slate-50 p-0.5 text-xs font-semibold">
              {(["mes", "dia"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVisaoCombustivel(v)}
                  className={cn("rounded-md px-2.5 py-1 transition-colors", visaoCombustivel === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")}
                >
                  {v === "mes" ? "Por mês" : "Por dia"}
                </button>
              ))}
            </div>
          }
        >
          {fuelVazio ? (
            <BiEmpty>Nenhum abastecimento importado ainda.</BiEmpty>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Abastecido em {combustivel.mesLabelSel} (mês civil)</p>
                  <p className="text-2xl font-extrabold tracking-tight text-slate-900">{moeda(combustivel.total)}</p>
                </div>
                {combustivel.emAndamento ? (
                  <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[0.72rem] font-semibold text-sky-700">Mês em andamento · parcial</span>
                ) : (
                  <Delta atual={combustivel.total} anterior={combustivel.anterior} />
                )}
              </div>
              <div className="h-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={visaoCombustivel === "mes" ? combustivel.serieMensal : combustivel.serieDiaria}
                    margin={{ left: 4, right: 8, top: 8, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="fuelFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={C_GREEN} stopOpacity={0.35} />
                        <stop offset="100%" stopColor={C_GREEN} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#eef1f4" />
                    <XAxis dataKey={visaoCombustivel === "mes" ? "mes" : "dia"} tickLine={false} axisLine={false} fontSize={11} minTickGap={12} />
                    <YAxis tickLine={false} axisLine={false} fontSize={11} width={78} tickFormatter={(v) => moedaCurta(Number(v))} />
                    <Tooltip formatter={(v) => [moeda(Number(v)), "Combustível"]} />
                    <Area
                      type="monotone"
                      dataKey="total"
                      stroke={C_GREEN}
                      strokeWidth={2.5}
                      fill="url(#fuelFill)"
                      dot={visaoCombustivel === "mes" ? { r: 3, fill: C_GREEN } : false}
                      activeDot={{ r: 5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Mini label="Abastecimentos" value={inteiro(combustivel.qtd)} hint={`em ${combustivel.mesLabelSel}`} />
                <Mini label="Valor médio" value={moeda(combustivel.ticket)} hint="por abastecimento" />
                <Mini label="Média por dia" value={moeda(combustivel.dias ? combustivel.total / combustivel.dias : 0)} hint={`${combustivel.dias} dias com abastecimento`} />
                <Mini label="Média mensal" value={moeda(combustivel.media12)} hint={`últimos ${combustivel.serieMensal.length} meses`} />
              </div>
            </div>
          )}
        </BiCard>

        <BiCard
          icon={Car}
          iconColor={C_BLUE}
          title="Situação da frota"
          description={`${frota.total} veículos · ${inteiro(frota.disponibilidade)}% rodando ou disponíveis`}
          action={<BiSeeAll href="/dashboard/veiculos-frota" color={C_BLUE} />}
        >
          {frota.total === 0 ? (
            <BiEmpty>Nenhum veículo na frota.</BiEmpty>
          ) : (
            <div className="space-y-4">
              <Donut data={frota.data} centro={String(frota.total)} legenda="veículos" />
              <div className="space-y-1.5">
                <div className="flex justify-between text-[0.76rem] font-medium text-slate-600">
                  <span>Próprios {frota.proprios}</span>
                  <span>Alugados {frota.alugados}</span>
                </div>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div style={{ width: `${(frota.proprios / frota.total) * 100}%`, backgroundColor: C_GREEN }} />
                  <div style={{ width: `${(frota.alugados / frota.total) * 100}%`, backgroundColor: C_BLUE }} />
                </div>
                <p className="text-[0.72rem] text-slate-500">Locação mensal dos alugados: {moeda(frota.mensalidades)}</p>
              </div>
            </div>
          )}
        </BiCard>
      </div>

      {/* Combustível por tipo, placas que mais abastecem, equipe */}
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <BiCard icon={Droplets} iconColor={C_TEAL} title="Combustível por tipo" description={`Valor abastecido em ${combustivel.mesLabelSel}.`}>
          {combustivel.tipos.length === 0 ? (
            <BiEmpty>Sem abastecimentos no mês.</BiEmpty>
          ) : (
            <Donut data={combustivel.tipos} centro={moedaCurta(combustivel.total)} legenda="no mês" formatar={moedaCurta} />
          )}
        </BiCard>

        <BiCard
          icon={Gauge}
          iconColor={C_GREEN}
          title="Placas que mais abasteceram"
          description={`Ranking de ${combustivel.mesLabelSel} pelo valor no cartão.`}
          action={<BiSeeAll href="/dashboard/combustivel" color={C_BLUE} />}
        >
          {combustivel.topPlacas.length === 0 ? <BiEmpty>Sem abastecimentos no mês.</BiEmpty> : <BiRanking itens={combustivel.topPlacas} cor={C_GREEN} formatar={moedaCurta} />}
        </BiCard>

        <BiCard
          className="lg:col-span-2 xl:col-span-1"
          icon={Users}
          iconColor={C_TEAL}
          title="Colaboradores e CNH"
          description={`${equipe.total} colaboradores · ${equipe.comVeiculo} com veículo`}
          action={<BiSeeAll href="/dashboard/colaboradores" color={C_BLUE} />}
        >
          {equipe.total === 0 ? <BiEmpty>Nenhum colaborador cadastrado.</BiEmpty> : <Donut data={equipe.data} centro={String(equipe.total)} legenda="colaboradores" />}
        </BiCard>
      </div>

      {/* Multas e manutenção */}
      <div className="grid gap-4 xl:grid-cols-2">
        <BiCard
          icon={ShieldAlert}
          iconColor={C_RED}
          title="Multas por mês"
          description={`Valor faturado por tratativa · ${MULTAS_PAINEL_JANELA_DIAS} dias: ${moeda(infracoes.total)} em ${infracoes.qtd} multas (${inteiro(infracoes.pctTratado)}% tratado)`}
          action={<BiSeeAll href="/dashboard/multas" color={C_BLUE} />}
        >
          {multas.length === 0 ? (
            <BiEmpty>Nenhuma multa importada.</BiEmpty>
          ) : (
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={infracoes.porMes} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#eef1f4" />
                  <XAxis dataKey="mes" tickLine={false} axisLine={false} fontSize={11} />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} width={72} tickFormatter={(v) => moedaCurta(Number(v))} />
                  <Tooltip formatter={(v) => moeda(Number(v))} cursor={{ fill: "rgba(15,23,42,0.04)" }} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                  {MULTA_TRATATIVA_ORDER.map((t, i) => (
                    <Bar
                      key={t}
                      dataKey={MULTA_TRATATIVA_LABELS[t]}
                      stackId="multas"
                      fill={MULTA_TRATATIVA_COLORS[t].solid}
                      maxBarSize={42}
                      radius={i === MULTA_TRATATIVA_ORDER.length - 1 ? [6, 6, 0, 0] : undefined}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </BiCard>

        <BiCard
          icon={Wrench}
          iconColor={C_ORANGE}
          title="Manutenção"
          description={`Orçamentos aprovados por mês · ${moeda(manutencao.total6m)} nos últimos 6 meses`}
          action={<BiSeeAll href="/dashboard/fornecedores" color={C_BLUE} />}
        >
          {ordens.length === 0 ? (
            <BiEmpty>Nenhuma ordem de serviço registrada.</BiEmpty>
          ) : (
            <div className="space-y-3">
              <div className="h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={manutencao.porMes} margin={{ left: 4, right: 8, top: 18, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#eef1f4" />
                    <XAxis dataKey="mes" tickLine={false} axisLine={false} fontSize={11} />
                    <YAxis hide />
                    <Tooltip
                      formatter={(v) => [moeda(Number(v)), "Aprovado"]}
                      labelFormatter={(l, p) => `${l} · ${p?.[0]?.payload?.ordens ?? 0} ordens`}
                      cursor={{ fill: "rgba(224,134,26,0.06)" }}
                    />
                    <Bar dataKey="valor" fill={C_ORANGE} radius={[6, 6, 0, 0]} maxBarSize={42}>
                      <LabelList
                        dataKey="valor"
                        content={({ x, y, width, value }) =>
                          Number(value) > 0 ? (
                            <text x={Number(x) + Number(width) / 2} y={Number(y) - 6} textAnchor="middle" fontSize={11} fontWeight={600} fill="#475569">
                              {moedaCurta(Number(value))}
                            </text>
                          ) : null
                        }
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Mini label="Peças" value={moedaCurta(manutencao.pecas)} hint="aprovadas" />
                <Mini label="Mão de obra" value={moedaCurta(manutencao.maoObra)} hint="aprovadas" />
                <Mini label="Em andamento" value={String(manutencao.emAndamento)} hint="ordens aprovadas" />
                <Mini label="Aguardando" value={String(manutencao.pendentes)} hint={moedaCurta(manutencao.valorPendente)} />
              </div>
            </div>
          )}
        </BiCard>
      </div>

      {/* Agenda e placas com mais multas */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <BiCard
          icon={CalendarClock}
          iconColor={C_VIOLET}
          title="Agenda dos próximos 30 dias"
          description="Contratos, CNHs, revisões, prazos de multas e boletos que pedem atenção."
        >
          {agenda.length === 0 ? (
            <BiEmpty className="h-[160px]">Nada vencendo nos próximos 30 dias.</BiEmpty>
          ) : (
            <ul className="max-h-[330px] divide-y divide-border overflow-auto pr-1">
              {agenda.map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className="flex items-center gap-3 py-2.5 transition-colors hover:bg-slate-50/70">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${item.cor}1a`, color: item.cor }}>
                      <item.icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.84rem] font-semibold text-slate-800">{item.titulo}</p>
                      <p className="truncate text-[0.74rem] text-slate-500">
                        {item.tipo} · {item.data.toLocaleDateString("pt-BR")} · {item.detalhe}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[0.7rem] font-semibold",
                        item.dias < 0 ? "bg-rose-100 text-rose-700" : item.dias <= 7 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"
                      )}
                    >
                      {item.dias < 0 ? `venceu há ${-item.dias}d` : item.dias === 0 ? "hoje" : `em ${item.dias}d`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </BiCard>

        <BiCard
          icon={ShieldAlert}
          iconColor={C_RED}
          title="Placas com mais multas"
          description={`Valor faturado nos últimos ${MULTAS_PAINEL_JANELA_DIAS} dias.`}
          action={<BiSeeAll href="/dashboard/multas" color={C_BLUE} />}
        >
          {infracoes.topPlacas.length === 0 ? (
            <BiEmpty className="h-[160px]">Nenhuma multa no período.</BiEmpty>
          ) : (
            <BiRanking itens={infracoes.topPlacas} cor={C_RED} formatar={moedaCurta} />
          )}
        </BiCard>
      </div>
    </div>
  )
}
