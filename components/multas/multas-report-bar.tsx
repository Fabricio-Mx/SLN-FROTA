"use client"

import { useMemo, useState } from "react"
import { FileBarChart, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "@/hooks/use-toast"
import { downloadMultasReport } from "@/lib/multas-import-export"
import { getMultasDaFonte, parseMultaLocalDate, type MultasImportStore } from "@/lib/multas-import-shared"

type Preset = "todo" | "ano-atual" | "ultimos-12" | "mes-atual" | "mes-anterior" | "personalizado"

const PRESET_LABELS: Record<Preset, string> = {
  todo: "Todo o período",
  "ano-atual": "Ano atual",
  "ultimos-12": "Últimos 12 meses",
  "mes-atual": "Mês atual",
  "mes-anterior": "Mês anterior",
  personalizado: "Personalizado",
}

function fromInput(value: string): Date | null {
  const [year, month, day] = value.split("-").map(Number)
  return year && month && day ? new Date(year, month - 1, day) : null
}

function formatBr(date: Date): string {
  return date.toLocaleDateString("pt-BR")
}

function resolveRange(preset: Preset, start: string, end: string): { start: Date; end: Date } | null {
  const today = new Date()
  const endOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999)
  switch (preset) {
    case "todo":
      return null
    case "ano-atual":
      return { start: new Date(today.getFullYear(), 0, 1), end: endOfDay(new Date(today.getFullYear(), 11, 31)) }
    case "ultimos-12":
      return { start: new Date(today.getFullYear(), today.getMonth() - 11, 1), end: endOfDay(today) }
    case "mes-atual":
      return { start: new Date(today.getFullYear(), today.getMonth(), 1), end: endOfDay(new Date(today.getFullYear(), today.getMonth() + 1, 0)) }
    case "mes-anterior":
      return { start: new Date(today.getFullYear(), today.getMonth() - 1, 1), end: endOfDay(new Date(today.getFullYear(), today.getMonth(), 0)) }
    case "personalizado": {
      const from = fromInput(start) ?? new Date(1990, 0, 1)
      const to = fromInput(end) ?? new Date(2100, 11, 31)
      return from <= to ? { start: from, end: endOfDay(to) } : { start: to, end: endOfDay(from) }
    }
  }
}

/** Barra no topo da aba Multas: exporta o relatório consolidado (Painel BI + Localiza + Próprios). */
export function MultasReportBar({ store }: { store: MultasImportStore | null }) {
  const [preset, setPreset] = useState<Preset>("todo")
  const [start, setStart] = useState("")
  const [end, setEnd] = useState("")
  const [exporting, setExporting] = useState(false)

  const range = useMemo(() => resolveRange(preset, start, end), [preset, start, end])
  const periodLabel = range
    ? preset === "personalizado" && !start && !end
      ? "Período: todo o período"
      : `Período: ${formatBr(range.start)} a ${formatBr(range.end)}`
    : "Período: todo o período"

  const { localiza, proprios } = useMemo(() => {
    const inRange = (date: string | null) => {
      if (!range) return true
      const parsed = parseMultaLocalDate(date)
      return !!parsed && parsed >= range.start && parsed <= range.end
    }
    return {
      localiza: getMultasDaFonte(store, "localiza").filter((record) => inRange(record.dataInfracao)),
      proprios: getMultasDaFonte(store, "proprio").filter((record) => inRange(record.dataInfracao)),
    }
  }, [store, range])

  const handleExport = async () => {
    setExporting(true)
    try {
      await downloadMultasReport({ periodLabel, localiza, proprios })
      toast({ title: "Relatório gerado", description: `${localiza.length} multa(s) Localiza · ${proprios.length} multa(s) de carros próprios.` })
    } catch (err) {
      toast({ title: "Falha ao gerar o relatório", description: err instanceof Error ? err.message : "Erro desconhecido", variant: "destructive" })
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#d8dfd1] bg-white px-4 py-3 shadow-sm">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1f3b2a] text-white">
          <FileBarChart className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">Relatório de multas</p>
          <p className="truncate text-xs text-slate-500">
            Excel com painel de indicadores e gráficos + abas Localiza e Próprios · {localiza.length + proprios.length} multa(s) no período
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={preset} onValueChange={(value) => setPreset(value as Preset)}>
          <SelectTrigger className="h-9 w-[170px] bg-white text-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(PRESET_LABELS) as Preset[]).map((key) => (
              <SelectItem key={key} value={key}>
                {PRESET_LABELS[key]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {preset === "personalizado" ? (
          <>
            <Input type="date" aria-label="De" className="h-9 w-[145px] text-sm" value={start} onChange={(event) => setStart(event.target.value)} />
            <Input type="date" aria-label="Até" className="h-9 w-[145px] text-sm" value={end} onChange={(event) => setEnd(event.target.value)} />
          </>
        ) : null}
        <Button
          type="button"
          className="gap-2 bg-[#1f3b2a] hover:bg-[#2b5139]"
          disabled={exporting || !store || localiza.length + proprios.length === 0}
          onClick={handleExport}
        >
          {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileBarChart className="h-4 w-4" />}
          Exportar relatório (Excel)
        </Button>
      </div>
    </div>
  )
}
