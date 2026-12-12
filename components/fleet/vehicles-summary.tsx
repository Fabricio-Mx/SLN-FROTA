"use client"

import { useMemo, useState } from "react"
import { AlertTriangle, CarFront, CheckCircle2, Download, Loader2, Wallet, Wrench, Users, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { toast } from "@/hooks/use-toast"
import { isVehicleDueForReview } from "@/lib/fleet-maintenance"
import { isContractExpired, isContractExpiring } from "@/lib/fleet-vehicle-display"
import { buildFleetVehiclesFileName, buildFleetVehiclesWorkbook } from "@/lib/fleet-vehicles-export"
import { downloadBlob } from "@/lib/fuel-consolidated-export"
import { cn } from "@/lib/utils"
import type { Colaborador, Vehicle, VehicleFilters } from "@/lib/types"

const moeda = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(v)

const TONES = {
  green: { icon: "bg-emerald-50 text-emerald-700 ring-emerald-100", bar: "bg-emerald-500" },
  blue: { icon: "bg-sky-50 text-sky-700 ring-sky-100", bar: "bg-sky-500" },
  teal: { icon: "bg-teal-50 text-teal-700 ring-teal-100", bar: "bg-teal-500" },
  violet: { icon: "bg-violet-50 text-violet-700 ring-violet-100", bar: "bg-violet-500" },
  red: { icon: "bg-rose-50 text-rose-700 ring-rose-100", bar: "bg-rose-500" },
  orange: { icon: "bg-orange-50 text-orange-700 ring-orange-100", bar: "bg-orange-500" },
} as const

type Tile = {
  label: string
  value: string
  caption: string
  icon: LucideIcon
  tone: keyof typeof TONES
  /** Ao clicar, aplica o filtro correspondente na lista. */
  apply?: Partial<VehicleFilters>
  active?: boolean
}

/** Indicadores da frota inteira (não mudam com a busca), com atalho para filtrar a lista. */
export function VehiclesSummary({
  frota,
  filters,
  onFiltersChange,
}: {
  frota: Vehicle[]
  filters: VehicleFilters
  onFiltersChange: (filters: VehicleFilters) => void
}) {
  const tiles = useMemo<Tile[]>(() => {
    const proprios = frota.filter((v) => v.tipoPropriedade === "proprio").length
    const emUso = frota.filter((v) => v.colaboradorId).length
    const disponiveis = frota.length - emUso
    const vencidos = frota.filter((v) => v.dataVencimentoContrato && isContractExpired(v.dataVencimentoContrato)).length
    const vencendo = frota.filter((v) => v.dataVencimentoContrato && isContractExpiring(v.dataVencimentoContrato)).length - vencidos
    const oficina = frota.filter((v) => v.naOficina).length
    const revisao = frota.filter((v) => isVehicleDueForReview(v)).length
    const alugados = frota.filter((v) => v.tipoPropriedade === "alugado")
    const mensalidades = frota.reduce((a, v) => a + (v.mensalidade > 0 ? v.mensalidade : 0), 0)

    return [
      { label: "Veículos na frota", value: String(frota.length), caption: `${proprios} próprios · ${alugados.length} alugados`, icon: CarFront, tone: "green" },
      {
        label: "Com colaborador",
        value: String(emUso),
        caption: frota.length ? `${Math.round((emUso / frota.length) * 100)}% da frota em uso` : "nenhum veículo",
        icon: Users,
        tone: "blue",
        apply: { atribuicao: "atribuido" },
        active: filters.atribuicao === "atribuido",
      },
      {
        label: "Disponíveis",
        value: String(disponiveis),
        caption: "sem colaborador vinculado",
        icon: CheckCircle2,
        tone: "teal",
        apply: { atribuicao: "disponivel" },
        active: filters.atribuicao === "disponivel",
      },
      { label: "Mensalidades", value: moeda(mensalidades), caption: "por mês · aluguel e financiamento", icon: Wallet, tone: "violet" },
      {
        label: "Contratos a vencer",
        value: String(Math.max(vencendo, 0)),
        caption: vencidos ? `${vencidos} já vencido${vencidos > 1 ? "s" : ""}` : "nos próximos 30 dias",
        icon: AlertTriangle,
        tone: "red",
        apply: { situacao: "contrato_vencendo" },
        active: filters.situacao === "contrato_vencendo",
      },
      {
        label: "Oficina e revisão",
        value: String(oficina + revisao),
        caption: `${oficina} na oficina · ${revisao} para revisão`,
        icon: Wrench,
        tone: "orange",
        apply: { situacao: revisao > 0 && oficina === 0 ? "para_revisao" : "na_oficina" },
        active: filters.situacao === "na_oficina" || filters.situacao === "para_revisao",
      },
    ]
  }, [frota, filters.atribuicao, filters.situacao])

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 2xl:grid-cols-6">
      {tiles.map((tile) => {
        const tone = TONES[tile.tone]
        const Icon = tile.icon
        const clickable = Boolean(tile.apply)
        const content = (
          <>
            <span className={cn("absolute inset-x-0 top-0 h-1 rounded-t-2xl", tone.bar, tile.active ? "opacity-100" : "opacity-70")} />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[0.66rem] font-semibold uppercase tracking-[0.06em] text-muted-foreground sm:text-[0.72rem]">{tile.label}</p>
                <p className="mt-1 truncate text-xl font-bold tabular-nums text-foreground sm:text-2xl">{tile.value}</p>
              </div>
              <span className={cn("hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 sm:flex", tone.icon)}>
                <Icon className="h-5 w-5" />
              </span>
            </div>
            <p className="mt-1 truncate text-xs text-muted-foreground">{tile.caption}</p>
          </>
        )
        const className = cn(
          "relative min-w-0 overflow-hidden rounded-2xl border bg-card p-3 text-left shadow-sm transition sm:p-4",
          tile.active ? "border-foreground/20 ring-2 ring-primary/30" : "border-border",
          clickable && "hover:-translate-y-0.5 hover:shadow-md",
        )
        return clickable ? (
          <button
            key={tile.label}
            type="button"
            className={className}
            title={tile.active ? "Clique para remover o filtro" : "Clique para filtrar a lista"}
            onClick={() => {
              if (tile.active) onFiltersChange({ ...filters, ...(tile.apply?.atribuicao ? { atribuicao: "todos" } : { situacao: "todos" }) })
              else onFiltersChange({ ...filters, ...tile.apply })
            }}
          >
            {content}
          </button>
        ) : (
          <div key={tile.label} className={className}>
            {content}
          </div>
        )
      })}
    </div>
  )
}

const SCOPE_LABEL: Record<VehicleFilters["searchScope"], string> = {
  todos: "",
  placa_veiculo: "placa do veículo",
  placa_cartao: "placa do cartão",
  colaborador: "colaborador",
}
const SITUACAO_LABEL: Record<string, string> = {
  contrato_vencendo: "Contratos vencendo",
  na_oficina: "Na oficina",
  para_revisao: "Para revisão",
  sem_parar: "Sem Parar",
}

export function describeVehicleFilters(filters: VehicleFilters): string[] {
  const list: string[] = []
  if (filters.search.trim()) list.push(`Busca${SCOPE_LABEL[filters.searchScope] ? ` (${SCOPE_LABEL[filters.searchScope]})` : ""}: "${filters.search.trim()}"`)
  if (filters.tipoPropriedade !== "todos") list.push(filters.tipoPropriedade === "proprio" ? "Próprios" : "Alugados")
  if (filters.cartaoCombustivel !== "todos")
    list.push(`Cartão: ${filters.cartaoCombustivel === "veloe" ? "Veloe" : filters.cartaoCombustivel === "ticket" ? "Ticket" : "Veloe/Ticket"}`)
  if (filters.atribuicao !== "todos") list.push(filters.atribuicao === "atribuido" ? "Com colaborador" : "Sem colaborador")
  if (filters.statusVeiculo !== "todos")
    list.push(`Status: ${filters.statusVeiculo === "frota" ? "Frota" : filters.statusVeiculo === "disponivel" ? "Disponíveis" : "Ocupados"}`)
  if (filters.situacao !== "todos") list.push(SITUACAO_LABEL[filters.situacao] ?? filters.situacao)
  return list
}

/** Exporta em Excel exatamente a lista da tela (com os filtros aplicados). */
export function VehiclesExportButton({
  vehicles,
  colaboradores,
  cardPlates,
  filters,
  totalFrota,
  geradoPor,
}: {
  vehicles: Vehicle[]
  colaboradores: Colaborador[]
  cardPlates?: Map<string, { cardPlate: string }>
  filters: VehicleFilters
  totalFrota: number
  geradoPor?: string | null
}) {
  const [exporting, setExporting] = useState(false)

  const handleExport = async () => {
    if (vehicles.length === 0) {
      toast({ title: "Nada para exportar", description: "Nenhum veículo na lista com os filtros atuais.", variant: "destructive" })
      return
    }
    setExporting(true)
    try {
      const appliedFilters = describeVehicleFilters(filters)
      const blob = await buildFleetVehiclesWorkbook({ vehicles, colaboradores, cardPlates, appliedFilters, totalFrota, geradoPor })
      downloadBlob(blob, buildFleetVehiclesFileName())
      toast({
        title: "Relatório exportado",
        description: `${vehicles.length} veículo${vehicles.length === 1 ? "" : "s"}${appliedFilters.length ? " (com os filtros da tela)" : ""}.`,
      })
    } catch (error) {
      toast({
        title: "Erro ao exportar",
        description: error instanceof Error ? error.message : "Não foi possível gerar o relatório.",
        variant: "destructive",
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={handleExport}
      disabled={exporting}
      className="gap-2 border-[#cfe3c4] bg-white font-semibold text-[#2f6b25] hover:bg-[#f1f8ec] hover:text-[#2f6b25]"
    >
      {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
      {exporting ? "Gerando..." : "Exportar relatório"}
    </Button>
  )
}
