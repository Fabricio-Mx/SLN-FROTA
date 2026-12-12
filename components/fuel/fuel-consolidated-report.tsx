"use client"

import { useMemo, useState, type ReactNode } from "react"
import useSWR from "swr"
import { CalendarDays, CalendarRange, Eye, FileSpreadsheet, Fuel, Loader2, Search, Sun, Users, Wallet, type LucideIcon } from "lucide-react"
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts"
import {
  buildPlateDriverFallback,
  isInactiveCostCenter,
  isMissingDriverName,
  normalizeCostCenterDriverName,
  resolveCostCenterRecord,
  resolveDriverNameWithFallback,
  type CostCenterLookup,
} from "@/lib/cost-center-shared"
import { parseFuelDateTime } from "@/lib/fuel-datetime"
import { buildConsolidatedWorkbook, downloadBlob } from "@/lib/fuel-consolidated-export"
import { useFuelDataContext } from "@/components/fuel/fuel-data-provider"
import { fuelFetcher, FUEL_DATA_SWR_KEY, type FuelRecord, type FuelResponse } from "@/hooks/use-fuel-data"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useFuelCostCenters } from "@/hooks/use-fuel-cost-centers"
import { toast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"

type PeriodPreset = "ultimos-7-dias" | "mes-selecionado" | "personalizado"
type ReportKind = "diario" | "semanal" | "periodo"
type Range = { start: Date; end: Date }
type PeopleFilters = { supervisor: string; coordenador: string; search: string }

type EnrichedFuelRecord = {
  centroCusto: string
  supervisor: string
  coordenador: string
  nomeMotorista: string
  cardPlate: string
  tipoCombustivel: string
  valor: number
  parsedDate: Date
}

type ConsolidatedFuelRow = {
  centroCusto: string
  motorista: string
  placaCartao: string
  valorTransacao: number
  abastecimentos: number
  supervisor: string
  coordenador: string
}

type CostCenterChartRow = {
  centroCusto: string
  shortLabel: string
  total: number
  totalFormatted: string
  abastecimentos: number
}

const chartConfig = {
  total: {
    label: "Valor bruto",
    color: "#6aa553",
  },
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value)
}

function formatDateInputValue(value: Date): string {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, "0")
  const day = String(value.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function formatDateBR(value: Date): string {
  return value.toLocaleDateString("pt-BR")
}

function toDateOnly(value: string): Date | null {
  if (!value) return null

  const [year, month, day] = value.split("-").map(Number)
  if (!year || !month || !day) return null

  return new Date(year, month - 1, day)
}

function startOfDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 0, 0, 0, 0)
}

function endOfDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 23, 59, 59, 999)
}

/** Segunda-feira da semana da data (semanas de segunda a domingo, como no painel). */
function startOfWeek(value: Date): Date {
  const day = value.getDay()
  const diff = day === 0 ? -6 : 1 - day
  return startOfDay(new Date(value.getFullYear(), value.getMonth(), value.getDate() + diff))
}

function normalizeSearchValue(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim()
}

function shortenLabel(value: string): string {
  return value.length > 28 ? `${value.slice(0, 25)}...` : value
}

function formatCompactCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value)
}

function buildExportFileName(kind: ReportKind, start: Date, end: Date): string {
  const startLabel = formatDateInputValue(start)
  const endLabel = formatDateInputValue(end)
  if (kind === "diario") return `combustivel-diario-${startLabel}.xlsx`
  if (kind === "semanal") return `combustivel-semanal-${startLabel}_a_${endLabel}.xlsx`
  return `combustivel-relatorio-${startLabel}_a_${endLabel}.xlsx`
}

// ---------------------------------------------------------------------------------------------------------------
// Regras do consolidado: as mesmas para a prévia na tela e para as três exportações.

function enrichRecords(records: FuelRecord[], lookup: CostCenterLookup): EnrichedFuelRecord[] {
  const plateFallback = buildPlateDriverFallback(records)

  return records
    .map((record) => {
      const parsedDate = parseFuelDateTime(record.dateTime)
      const driverName = resolveDriverNameWithFallback(record, plateFallback)
      const resolved = driverName ? resolveCostCenterRecord(driverName, lookup) : null
      // O fechamento da VELOE lista essas transações sem motorista: o centro de custo segue o dono do cartão,
      // mas o valor não é somado no nome dele para o detalhamento bater com a fatura.
      const displayName = isMissingDriverName(record.nomeMotorista) ? "" : driverName

      return {
        centroCusto: resolved?.centroCusto ?? "Sem centro de custo",
        supervisor: resolved?.supervisor ?? "",
        coordenador: resolved?.coordenador ?? "",
        nomeMotorista: displayName || "Motorista não identificado",
        cardPlate: record.cardPlate.trim() || "-",
        tipoCombustivel: record.tipoCombustivel ?? "",
        valor: record.valor,
        parsedDate,
      }
    })
    .filter((record) => !Number.isNaN(record.parsedDate.getTime()))
}

function filterRecords(records: EnrichedFuelRecord[], range: Range, filters: PeopleFilters): EnrichedFuelRecord[] {
  const searchTerm = normalizeSearchValue(filters.search)
  const startTime = range.start.getTime()
  const endTime = range.end.getTime()

  return records.filter((record) => {
    const recordTime = record.parsedDate.getTime()
    if (recordTime < startTime || recordTime > endTime) return false
    if (filters.supervisor !== "todos" && record.supervisor !== filters.supervisor) return false
    if (filters.coordenador !== "todos" && record.coordenador !== filters.coordenador) return false
    if (!searchTerm) return true

    return [record.centroCusto, record.nomeMotorista, record.cardPlate].some((value) => normalizeSearchValue(value).includes(searchTerm))
  })
}

function consolidate(records: EnrichedFuelRecord[]): ConsolidatedFuelRow[] {
  const groups = new Map<string, ConsolidatedFuelRow>()

  for (const record of records) {
    const driverKey = normalizeCostCenterDriverName(record.nomeMotorista) || record.nomeMotorista.trim().toLowerCase()
    const groupKey = [record.centroCusto, driverKey, record.cardPlate].join("|")
    const current = groups.get(groupKey)

    if (current) {
      current.valorTransacao += record.valor
      current.abastecimentos += 1
      continue
    }

    groups.set(groupKey, {
      centroCusto: record.centroCusto,
      motorista: record.nomeMotorista,
      placaCartao: record.cardPlate,
      valorTransacao: record.valor,
      abastecimentos: 1,
      supervisor: record.supervisor,
      coordenador: record.coordenador,
    })
  }

  return Array.from(groups.values()).sort((left, right) => {
    const centerCompare = left.centroCusto.localeCompare(right.centroCusto, "pt-BR")
    if (centerCompare !== 0) return centerCompare
    if (right.valorTransacao !== left.valorTransacao) return right.valorTransacao - left.valorTransacao
    return left.motorista.localeCompare(right.motorista, "pt-BR")
  })
}

function describeFilters(filters: PeopleFilters): string[] {
  return [
    filters.supervisor !== "todos" ? `Supervisor: ${filters.supervisor}` : null,
    filters.coordenador !== "todos" ? `Coordenação: ${filters.coordenador}` : null,
    filters.search.trim() ? `Busca: "${filters.search.trim()}"` : null,
  ].filter((value): value is string => Boolean(value))
}

// ---------------------------------------------------------------------------------------------------------------

const KIND_STYLE: Record<ReportKind, { accent: string; soft: string; border: string; button: string; icon: LucideIcon; title: string; description: string }> = {
  diario: {
    accent: "#4d7f1f",
    soft: "bg-[linear-gradient(180deg,#f4faee_0%,#ebf5e1_100%)]",
    border: "border-[#cfe4bd]",
    button: "bg-[#6aa553] hover:bg-[#5b9445]",
    icon: Sun,
    title: "Relatório diário",
    description: "Todos os abastecimentos de um dia.",
  },
  semanal: {
    accent: "#1f5fae",
    soft: "bg-[linear-gradient(180deg,#f1f7ff_0%,#e5effd_100%)]",
    border: "border-[#c6daf6]",
    button: "bg-[#2f7ddf] hover:bg-[#256fca]",
    icon: CalendarRange,
    title: "Relatório semanal",
    description: "Semana de segunda a domingo.",
  },
  periodo: {
    accent: "#5b2bb5",
    soft: "bg-[linear-gradient(180deg,#f7f3ff_0%,#eee6ff_100%)]",
    border: "border-[#dccdfa]",
    button: "bg-[#7443d6] hover:bg-[#6436c2]",
    icon: CalendarDays,
    title: "Relatório por período",
    description: "Escolha a data inicial e a final.",
  },
}

function ExportCard({
  kind,
  children,
  rangeLabel,
  busy,
  disabled,
  onExport,
  onPreview,
}: {
  kind: ReportKind
  children: ReactNode
  rangeLabel: string
  busy: boolean
  disabled: boolean
  onExport: () => void
  onPreview: () => void
}) {
  const style = KIND_STYLE[kind]
  const Icon = style.icon

  return (
    <div className={cn("flex flex-col gap-4 rounded-2xl border p-4 shadow-sm", style.soft, style.border)}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm" style={{ color: style.accent }}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-base font-semibold text-slate-900">{style.title}</p>
          <p className="text-xs text-slate-500">{style.description}</p>
        </div>
      </div>

      <div className="flex-1 space-y-2">{children}</div>

      <div className="space-y-2">
        <p className="text-xs font-medium" style={{ color: style.accent }}>
          {rangeLabel}
        </p>
        <div className="flex gap-2">
          <Button type="button" onClick={onExport} disabled={busy || disabled} className={cn("flex-1 gap-2 text-white", style.button)}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
            {busy ? "Gerando…" : "Exportar Excel"}
          </Button>
          <Button type="button" variant="outline" onClick={onPreview} disabled={disabled} className="gap-1.5 bg-white/80" title="Mostrar este período na prévia abaixo">
            <Eye className="h-4 w-4" />
            Ver
          </Button>
        </div>
      </div>
    </div>
  )
}

function StatTile({ icon: Icon, label, value, tone }: { icon: LucideIcon; label: string; value: ReactNode; tone: "green" | "violet" }) {
  return (
    <div className={cn("rounded-xl border p-4", tone === "green" ? "border-[#d9e5d0] bg-[#f6faf3]" : "border-[#ddd8f7] bg-[#f7f5ff]")}>
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        <Icon className={cn("h-4 w-4", tone === "green" ? "text-[#56814e]" : "text-[#7443d6]")} />
        {label}
      </div>
      <div className="mt-2 text-2xl font-semibold text-slate-950">{value}</div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------------------------

export function FuelConsolidatedReport() {
  const { records, availableMonths, selectedMonth } = useFuelDataContext()
  const { lookup } = useFuelCostCenters()
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>("ultimos-7-dias")
  const [selectedSupervisor, setSelectedSupervisor] = useState("todos")
  const [selectedCoordenador, setSelectedCoordenador] = useState("todos")
  const [search, setSearch] = useState("")
  const [exporting, setExporting] = useState<ReportKind | null>(null)

  const latestRecordDate = useMemo(() => {
    const sortedDates = records
      .map((record) => parseFuelDateTime(record.dateTime))
      .filter((date) => !Number.isNaN(date.getTime()))
      .sort((left, right) => right.getTime() - left.getTime())

    return sortedDates[0] ?? new Date()
  }, [records])
  const latestKey = formatDateInputValue(latestRecordDate)

  const selectedMonthOption = useMemo(() => {
    return availableMonths.find((month) => month.month === selectedMonth) ?? null
  }, [availableMonths, selectedMonth])

  const monthBounds = useMemo(() => {
    const baseDate = latestRecordDate
    return {
      start: startOfDay(new Date(baseDate.getFullYear(), baseDate.getMonth(), 1)),
      end: endOfDay(new Date(baseDate.getFullYear(), baseDate.getMonth() + 1, 0)),
    }
  }, [latestRecordDate])

  // Os campos de data começam no último dia importado; depois de mexer, valem os escolhidos.
  const [dayInput, setDayInput] = useState<string | null>(null)
  const [weekInput, setWeekInput] = useState<string | null>(null)
  const [customStartInput, setCustomStartInput] = useState<string | null>(null)
  const [customEndInput, setCustomEndInput] = useState<string | null>(null)

  const weekOptions = useMemo(() => {
    const lastMonday = startOfWeek(latestRecordDate)
    return Array.from({ length: 12 }, (_, index) => {
      const start = new Date(lastMonday.getFullYear(), lastMonday.getMonth(), lastMonday.getDate() - 7 * index)
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)
      const emAndamento = end > latestRecordDate
      return {
        value: formatDateInputValue(start),
        label: `${formatDateBR(start).slice(0, 5)} a ${formatDateBR(end)}${emAndamento ? " · em andamento" : ""}`,
        start,
        end,
      }
    })
  }, [latestRecordDate])

  const day = dayInput ?? latestKey
  const week = weekInput ?? weekOptions[0]?.value ?? latestKey
  const customStart = customStartInput ?? formatDateInputValue(new Date(latestRecordDate.getFullYear(), latestRecordDate.getMonth(), 1))
  const customEnd = customEndInput ?? latestKey

  const dayRange = useMemo<Range | null>(() => {
    const date = toDateOnly(day)
    return date ? { start: startOfDay(date), end: endOfDay(date) } : null
  }, [day])

  const weekRange = useMemo<Range | null>(() => {
    const start = toDateOnly(week)
    if (!start) return null
    return { start: startOfDay(start), end: endOfDay(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)) }
  }, [week])

  const customRange = useMemo<Range | null>(() => {
    const start = toDateOnly(customStart)
    const end = toDateOnly(customEnd)
    if (!start || !end) return null
    return start <= end ? { start: startOfDay(start), end: endOfDay(end) } : { start: startOfDay(end), end: endOfDay(start) }
  }, [customEnd, customStart])

  const effectiveRange = useMemo<Range>(() => {
    if (periodPreset === "mes-selecionado") return monthBounds
    if (periodPreset === "personalizado") return customRange ?? monthBounds

    return {
      start: startOfDay(new Date(latestRecordDate.getFullYear(), latestRecordDate.getMonth(), latestRecordDate.getDate() - 6)),
      end: endOfDay(latestRecordDate),
    }
  }, [customRange, latestRecordDate, monthBounds, periodPreset])

  const customRangeKey = useMemo(() => {
    if (periodPreset === "mes-selecionado") return null

    const params = new URLSearchParams({
      start: formatDateInputValue(effectiveRange.start),
      end: formatDateInputValue(effectiveRange.end),
    })

    return `${FUEL_DATA_SWR_KEY}?${params.toString()}`
  }, [effectiveRange, periodPreset])

  const { data: customRangeData } = useSWR<FuelResponse>(customRangeKey, fuelFetcher, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    dedupingInterval: 30_000,
    keepPreviousData: true,
  })

  const sourceRecords = periodPreset === "mes-selecionado" ? records : (customRangeData?.records ?? records)
  const enrichedRecords = useMemo(() => enrichRecords(sourceRecords, lookup), [lookup, sourceRecords])
  const filters = useMemo<PeopleFilters>(
    () => ({ supervisor: selectedSupervisor, coordenador: selectedCoordenador, search }),
    [search, selectedCoordenador, selectedSupervisor],
  )

  const supervisorOptions = useMemo(() => {
    return Array.from(new Set(enrichedRecords.map((record) => record.supervisor).filter(Boolean))).sort((left, right) =>
      left.localeCompare(right, "pt-BR")
    )
  }, [enrichedRecords])

  const coordenadorOptions = useMemo(() => {
    return Array.from(new Set(enrichedRecords.map((record) => record.coordenador).filter(Boolean))).sort((left, right) =>
      left.localeCompare(right, "pt-BR")
    )
  }, [enrichedRecords])

  const filteredRecords = useMemo(() => filterRecords(enrichedRecords, effectiveRange, filters), [effectiveRange, enrichedRecords, filters])
  const consolidatedRows = useMemo(() => consolidate(filteredRecords), [filteredRecords])

  const totalConsolidatedValue = useMemo(() => {
    return consolidatedRows.reduce((sum, row) => sum + row.valorTransacao, 0)
  }, [consolidatedRows])

  const costCenterChartData = useMemo<CostCenterChartRow[]>(() => {
    const grouped = new Map<string, { centroCusto: string; total: number; abastecimentos: number }>()

    for (const record of filteredRecords) {
      const current = grouped.get(record.centroCusto)

      grouped.set(record.centroCusto, {
        centroCusto: record.centroCusto,
        total: (current?.total ?? 0) + record.valor,
        abastecimentos: (current?.abastecimentos ?? 0) + 1,
      })
    }

    return Array.from(grouped.values())
      .sort((left, right) => right.total - left.total || left.centroCusto.localeCompare(right.centroCusto, "pt-BR"))
      .map((item) => ({
        centroCusto: item.centroCusto,
        shortLabel: shortenLabel(item.centroCusto),
        total: item.total,
        totalFormatted: formatCurrency(item.total),
        abastecimentos: item.abastecimentos,
      }))
  }, [filteredRecords])

  const chartHeight = useMemo(() => {
    return Math.max(320, costCenterChartData.length * 48)
  }, [costCenterChartData.length])

  /** Busca o período no servidor, monta o consolidado com os filtros da tela e baixa a planilha. */
  const exportRange = async (kind: ReportKind, range: Range | null) => {
    if (!range) {
      toast({ title: "Data inválida", description: "Confira as datas escolhidas.", variant: "destructive" })
      return
    }

    setExporting(kind)
    try {
      const params = new URLSearchParams({ start: formatDateInputValue(range.start), end: formatDateInputValue(range.end) })
      const data = await fuelFetcher(`${FUEL_DATA_SWR_KEY}?${params.toString()}`)
      const filtered = filterRecords(enrichRecords(data.records ?? [], lookup), range, filters)

      if (filtered.length === 0) {
        toast({
          title: "Nada para exportar",
          description: `Nenhum abastecimento entre ${formatDateBR(range.start)} e ${formatDateBR(range.end)} com os filtros atuais.`,
          variant: "destructive",
        })
        return
      }

      const appliedFilters = describeFilters(filters)
      const blob = await buildConsolidatedWorkbook({
        rows: consolidate(filtered),
        // Sem filtros de pessoa/busca, o resumo lista todos os centros cadastrados (zerados aparecem como "-"),
        // exceto os centros que não são mais usados.
        extraCostCenters:
          appliedFilters.length > 0 ? [] : lookup.records.map((record) => record.centroCusto).filter((center) => !isInactiveCostCenter(center)),
        start: range.start,
        end: range.end,
        totalAbastecimentos: filtered.length,
        appliedFilters,
        reportKind: kind,
        // O relatório por período vem com a aba de BI (indicadores e gráficos).
        biRecords:
          kind === "periodo"
            ? filtered.map((record) => ({
                date: record.parsedDate,
                valor: record.valor,
                centroCusto: record.centroCusto,
                motorista: record.nomeMotorista,
                placa: record.cardPlate,
                tipoCombustivel: record.tipoCombustivel,
                supervisor: record.supervisor,
              }))
            : undefined,
      })
      downloadBlob(blob, buildExportFileName(kind, range.start, range.end))

      toast({
        title: "Planilha exportada",
        description: `${KIND_STYLE[kind].title}: ${filtered.length} abastecimentos, ${formatCurrency(filtered.reduce((sum, record) => sum + record.valor, 0))}.`,
      })
    } catch (error) {
      toast({
        title: "Erro ao exportar",
        description: error instanceof Error ? error.message : "Não foi possível gerar a planilha.",
        variant: "destructive",
      })
    } finally {
      setExporting(null)
    }
  }

  const showInPreview = (range: Range | null) => {
    if (!range) return
    setCustomStartInput(formatDateInputValue(range.start))
    setCustomEndInput(formatDateInputValue(range.end))
    setPeriodPreset("personalizado")
  }

  const describeRange = (range: Range | null) => {
    if (!range) return "Data inválida"
    const start = formatDateBR(range.start)
    const end = formatDateBR(range.end)
    return start === end ? start : `${start} a ${end}`
  }

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden border-[#d8dfd1] bg-white shadow-sm">
        <CardHeader className="border-b border-[#e5ece0] bg-[linear-gradient(180deg,#fcfdfb_0%,#f6f9f3_100%)] pb-4">
          <CardTitle className="flex items-center gap-2 text-xl text-slate-900">
            <FileSpreadsheet className="h-5 w-5 text-[#56814e]" />
            Exportar relatórios
          </CardTitle>
          <CardDescription>
            Planilha pronta para envio, com o detalhamento por motorista e o resumo por centro de custo. Os filtros de supervisor,
            coordenação e busca da prévia abaixo também valem para as exportações.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 p-5 lg:grid-cols-3">
          <ExportCard
            kind="diario"
            rangeLabel={describeRange(dayRange)}
            busy={exporting === "diario"}
            disabled={exporting !== null}
            onExport={() => exportRange("diario", dayRange)}
            onPreview={() => showInPreview(dayRange)}
          >
            <Label htmlFor="fuel-report-day">Dia</Label>
            <Input id="fuel-report-day" type="date" value={day} max={latestKey} onChange={(event) => setDayInput(event.target.value)} className="bg-white" />
          </ExportCard>

          <ExportCard
            kind="semanal"
            rangeLabel={describeRange(weekRange)}
            busy={exporting === "semanal"}
            disabled={exporting !== null}
            onExport={() => exportRange("semanal", weekRange)}
            onPreview={() => showInPreview(weekRange)}
          >
            <Label>Semana</Label>
            <Select value={week} onValueChange={setWeekInput}>
              <SelectTrigger className="bg-white">
                <SelectValue placeholder="Escolha a semana" />
              </SelectTrigger>
              <SelectContent>
                {weekOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ExportCard>

          <ExportCard
            kind="periodo"
            rangeLabel={describeRange(customRange)}
            busy={exporting === "periodo"}
            disabled={exporting !== null}
            onExport={() => exportRange("periodo", customRange)}
            onPreview={() => showInPreview(customRange)}
          >
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="fuel-report-start">Data inicial</Label>
                <Input id="fuel-report-start" type="date" value={customStart} onChange={(event) => setCustomStartInput(event.target.value)} className="bg-white" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="fuel-report-end">Data final</Label>
                <Input id="fuel-report-end" type="date" value={customEnd} onChange={(event) => setCustomEndInput(event.target.value)} className="bg-white" />
              </div>
            </div>
          </ExportCard>
        </CardContent>
      </Card>

      <Card className="border-[#d8dfd1] bg-white shadow-sm">
        <CardHeader className="border-b border-[#e5ece0] pb-4">
          <CardTitle className="flex items-center gap-2 text-xl text-slate-900">
            <Eye className="h-5 w-5 text-[#56814e]" />
            Prévia do relatório
          </CardTitle>
          <CardDescription>
            Consolida o gasto bruto por centro de custo, motorista e placa do cartão · competência {selectedMonthOption?.label ?? "selecionada"}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 p-5">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <StatTile icon={Users} label="Linhas consolidadas" value={consolidatedRows.length} tone="green" />
            <StatTile icon={Fuel} label="Abastecimentos no recorte" value={filteredRecords.length} tone="green" />
            <StatTile
              icon={CalendarDays}
              label="Período filtrado"
              value={<span className="text-sm">{formatDateBR(effectiveRange.start)} a {formatDateBR(effectiveRange.end)}</span>}
              tone="violet"
            />
            <StatTile icon={Wallet} label="Valor bruto total" value={formatCurrency(totalConsolidatedValue)} tone="violet" />
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-12">
            <div className="space-y-1 xl:col-span-3">
              <Label>Período</Label>
              <Select value={periodPreset} onValueChange={(value) => setPeriodPreset(value as PeriodPreset)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ultimos-7-dias">Últimos 7 dias</SelectItem>
                  <SelectItem value="mes-selecionado">Mês selecionado</SelectItem>
                  <SelectItem value="personalizado">Período personalizado</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1 xl:col-span-3">
              <Label htmlFor="fuel-consolidated-search">Busca</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="fuel-consolidated-search"
                  className="pl-9"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Centro de custo, motorista ou placa"
                />
              </div>
            </div>

            <div className="space-y-1 xl:col-span-2">
              <Label>Supervisor</Label>
              <Select value={selectedSupervisor} onValueChange={setSelectedSupervisor}>
                <SelectTrigger>
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  {supervisorOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1 xl:col-span-2">
              <Label>Coordenação</Label>
              <Select value={selectedCoordenador} onValueChange={setSelectedCoordenador}>
                <SelectTrigger>
                  <SelectValue placeholder="Todas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todas</SelectItem>
                  {coordenadorOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {periodPreset === "personalizado" ? (
              <>
                <div className="space-y-1 xl:col-span-1">
                  <Label htmlFor="fuel-consolidated-start">Início</Label>
                  <Input id="fuel-consolidated-start" type="date" value={customStart} onChange={(event) => setCustomStartInput(event.target.value)} />
                </div>

                <div className="space-y-1 xl:col-span-1">
                  <Label htmlFor="fuel-consolidated-end">Fim</Label>
                  <Input id="fuel-consolidated-end" type="date" value={customEnd} onChange={(event) => setCustomEndInput(event.target.value)} />
                </div>
              </>
            ) : null}
          </div>

          <Card className="overflow-hidden border-[#d8dfd1] bg-[linear-gradient(180deg,#fbfcfa_0%,#f4f7f1_100%)] shadow-sm">
            <CardHeader className="border-b border-[#e7eee2] pb-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <CardTitle className="text-xl text-slate-900">Valor bruto por centro de custo</CardTitle>
                  <p className="mt-1 text-sm text-slate-500">O gráfico usa exatamente os mesmos filtros da prévia, pronto para print e envio.</p>
                </div>

                <div className="text-left lg:text-right">
                  <p className="text-xs uppercase tracking-[0.12em] text-slate-500">Centro com maior gasto</p>
                  <p className="mt-1 text-base font-black tracking-tight text-slate-900">{costCenterChartData[0]?.centroCusto ?? "-"}</p>
                  <p className="mt-1 text-2xl font-black tracking-tight text-[#376b40]">{costCenterChartData[0]?.totalFormatted ?? "-"}</p>
                </div>
              </div>
            </CardHeader>

            {costCenterChartData.length > 0 ? (
              <CardContent className="grid gap-5 p-5 xl:grid-cols-[minmax(0,1fr)_360px] 2xl:grid-cols-[minmax(0,1.08fr)_380px]">
                <div className="rounded-2xl border border-[#dce6d6] bg-white/80 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                  <div className="overflow-x-auto rounded-xl">
                    <div className="min-w-[980px]" style={{ height: `${chartHeight}px` }}>
                      <ChartContainer config={chartConfig} className="h-full w-full">
                        <BarChart data={costCenterChartData} layout="vertical" margin={{ left: 18, right: 110, top: 6, bottom: 6 }}>
                          <CartesianGrid horizontal={false} strokeDasharray="3 3" />
                          <XAxis type="number" hide />
                          <YAxis
                            type="category"
                            dataKey="shortLabel"
                            width={214}
                            tickLine={false}
                            axisLine={false}
                            tick={{ fill: "#334155", fontSize: 12 }}
                          />
                          <ChartTooltip
                            content={
                              <ChartTooltipContent
                                formatter={(value, _name, item) => {
                                  const payload = item.payload as CostCenterChartRow

                                  return (
                                    <div className="min-w-[14rem] space-y-2">
                                      <div className="space-y-1">
                                        <p className="font-semibold text-foreground">{payload.centroCusto}</p>
                                        <p className="text-xs text-muted-foreground">Centro de custo do consolidado</p>
                                      </div>
                                      <div className="space-y-1 text-sm">
                                        <div className="flex items-center justify-between gap-3">
                                          <span className="text-muted-foreground">Valor bruto</span>
                                          <span className="font-mono font-medium tabular-nums text-foreground">{formatCurrency(Number(value))}</span>
                                        </div>
                                        <div className="flex items-center justify-between gap-3">
                                          <span className="text-muted-foreground">Abastecimentos</span>
                                          <span className="font-medium text-foreground">{payload.abastecimentos}</span>
                                        </div>
                                      </div>
                                    </div>
                                  )
                                }}
                              />
                            }
                          />
                          <Bar dataKey="total" fill="var(--color-total)" radius={[0, 8, 8, 0]}>
                            <LabelList
                              dataKey="total"
                              position="right"
                              offset={12}
                              formatter={(value) => formatCompactCurrency(Number(value ?? 0))}
                              className="fill-slate-700 text-[12px] font-semibold"
                            />
                          </Bar>
                        </BarChart>
                      </ChartContainer>
                    </div>
                  </div>
                </div>

                <div className="space-y-4 rounded-2xl border border-[#dce6d6] bg-white/85 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Ranking resumido</div>
                    <div className="mt-1 max-w-[28ch] text-xs leading-relaxed text-slate-500">Leitura dos centros com maior valor bruto dentro do período filtrado.</div>
                  </div>

                  {costCenterChartData.slice(0, 6).map((item, index) => (
                    <div key={item.centroCusto} className="flex flex-col gap-2 border-b border-[#edf2ea] pb-3 last:border-b-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="h-3.5 w-3.5 shrink-0 rounded-full bg-[#6aa553]" />
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-semibold leading-snug text-slate-800">{index + 1}. {item.centroCusto}</p>
                          <p className="text-[11px] uppercase tracking-[0.12em] text-slate-400">{item.abastecimentos} abastecimentos</p>
                        </div>
                      </div>
                      <p className="pl-6 text-left text-lg font-bold text-slate-900 sm:pl-0 sm:text-right">{item.totalFormatted}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            ) : (
              <CardContent className="p-5">
                <div className="flex h-[300px] items-center justify-center rounded-xl border border-dashed border-[#dce6d6] text-sm text-slate-500">
                  Nenhum centro de custo encontrado para montar o gráfico com os filtros atuais.
                </div>
              </CardContent>
            )}
          </Card>

          <div className="overflow-hidden rounded-xl border border-[#dfe7d8] bg-[#fbfcfa]">
            <ScrollArea className="h-[560px]">
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#f6faf3] hover:bg-[#f6faf3]">
                    <TableHead>Centro de custo</TableHead>
                    <TableHead>Nome motorista</TableHead>
                    <TableHead>Placa cartão</TableHead>
                    <TableHead className="text-right">Valor da transação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {consolidatedRows.map((row) => (
                    <TableRow key={`${row.centroCusto}-${row.motorista}-${row.placaCartao}`}>
                      <TableCell className="font-medium text-slate-900">{row.centroCusto}</TableCell>
                      <TableCell>{row.motorista}</TableCell>
                      <TableCell>{row.placaCartao}</TableCell>
                      <TableCell className="text-right font-semibold text-slate-900">{formatCurrency(row.valorTransacao)}</TableCell>
                    </TableRow>
                  ))}
                  {consolidatedRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                        Nenhum dado consolidado encontrado para os filtros atuais.
                      </TableCell>
                    </TableRow>
                  ) : null}
                </TableBody>
              </Table>
            </ScrollArea>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
