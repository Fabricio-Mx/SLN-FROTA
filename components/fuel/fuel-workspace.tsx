"use client"

import { useState } from "react"
import dynamic from "next/dynamic"
import { ArrowUpFromLine, ChartNoAxesCombined, FileSpreadsheet, Table2, Target } from "lucide-react"
import { cn } from "@/lib/utils"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

type FuelWorkspaceTab = "painel" | "transacoes" | "orcamento" | "relatorios" | "importacoes"

type FuelWorkspaceProps = {
  isMaster?: boolean
}

const FuelDashboardOverview = dynamic(
  () => import("@/components/fuel/fuel-dashboard-overview").then((module) => module.FuelDashboardOverview),
  { loading: () => <FuelWorkspaceLoading /> },
)

const FuelImportPanel = dynamic(
  () => import("@/components/fuel/fuel-import-panel").then((module) => module.FuelImportPanel),
  { loading: () => <FuelWorkspaceLoading /> },
)

const FuelTransactionsTable = dynamic(
  () => import("@/components/fuel/fuel-transactions-table").then((module) => module.FuelTransactionsTable),
  { loading: () => <FuelWorkspaceLoading /> },
)

const FuelConsolidatedReport = dynamic(
  () => import("@/components/fuel/fuel-consolidated-report").then((module) => module.FuelConsolidatedReport),
  { loading: () => <FuelWorkspaceLoading /> },
)

const FuelBudgetPanel = dynamic(
  () => import("@/components/fuel/fuel-budget-panel").then((module) => module.FuelBudgetPanel),
  { loading: () => <FuelWorkspaceLoading /> },
)

type TabTone = { icon: string; chip: string; active: string; bar: string }

// Cada aba tem a sua cor; Importações fica em roxo para lembrar a Veloe GO, de onde vêm os relatórios.
const TAB_ITEMS: Array<{
  id: FuelWorkspaceTab
  label: string
  description: string
  icon: typeof ChartNoAxesCombined
  tone: TabTone
}> = [
  {
    id: "painel",
    label: "Painel",
    description: "Resumo analítico e ciclo atual.",
    icon: ChartNoAxesCombined,
    tone: {
      icon: "text-[#4d7f1f]",
      chip: "bg-[#eaf5df] border-[#cfe4bd]",
      active: "data-[state=active]:border-[#9fca7c] data-[state=active]:bg-[linear-gradient(180deg,#f6fbf1_0%,#ecf6e2_100%)] data-[state=active]:shadow-[0_10px_24px_rgba(106,165,83,0.18)]",
      bar: "bg-[#6aa553]",
    },
  },
  {
    id: "transacoes",
    label: "Transações",
    description: "Consulta detalhada dos lançamentos.",
    icon: Table2,
    tone: {
      icon: "text-[#1f5fae]",
      chip: "bg-[#e6f0fd] border-[#c6daf6]",
      active: "data-[state=active]:border-[#8fb7ee] data-[state=active]:bg-[linear-gradient(180deg,#f3f8ff_0%,#e6f0fd_100%)] data-[state=active]:shadow-[0_10px_24px_rgba(47,125,223,0.18)]",
      bar: "bg-[#2f7ddf]",
    },
  },
  {
    id: "orcamento",
    label: "Orçamento",
    description: "Orçado x Gasto por centro de custo.",
    icon: Target,
    tone: {
      icon: "text-[#b45f06]",
      chip: "bg-[#fff0dc] border-[#f6d39b]",
      active: "data-[state=active]:border-[#efbd73] data-[state=active]:bg-[linear-gradient(180deg,#fff8ee_0%,#fdeed8_100%)] data-[state=active]:shadow-[0_10px_24px_rgba(224,134,26,0.18)]",
      bar: "bg-[#E0861A]",
    },
  },
  {
    id: "relatorios",
    label: "Relatórios",
    description: "Exportação diária, semanal ou por período.",
    icon: FileSpreadsheet,
    tone: {
      icon: "text-[#0a6e64]",
      chip: "bg-[#dff5f0] border-[#added6]",
      active: "data-[state=active]:border-[#7fcfc2] data-[state=active]:bg-[linear-gradient(180deg,#f0fbf8_0%,#e0f4ef_100%)] data-[state=active]:shadow-[0_10px_24px_rgba(21,154,140,0.18)]",
      bar: "bg-[#159a8c]",
    },
  },
  {
    id: "importacoes",
    label: "Importações",
    description: "Relatórios da Veloe GO e centro de custo.",
    icon: ArrowUpFromLine,
    tone: {
      icon: "text-[#6d28d9]",
      chip: "bg-[#efe7ff] border-[#d7c4fb]",
      active: "data-[state=active]:border-[#b494f5] data-[state=active]:bg-[linear-gradient(180deg,#f8f4ff_0%,#ede3ff_100%)] data-[state=active]:shadow-[0_10px_24px_rgba(109,40,217,0.2)]",
      bar: "bg-[#7c3aed]",
    },
  },
]

function FuelWorkspaceLoading() {
  return <div className="h-24 animate-pulse rounded-2xl border border-border bg-muted/40" />
}

export function FuelWorkspace({ isMaster = false }: FuelWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<FuelWorkspaceTab>("painel")

  return (
    <div className="space-y-4">
      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as FuelWorkspaceTab)} className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-1 gap-2.5 bg-transparent p-0 sm:grid-cols-2 xl:grid-cols-5">
          {TAB_ITEMS.map((tab) => {
            const Icon = tab.icon

            return (
              <TabsTrigger
                key={tab.id}
                value={tab.id}
                className={cn(
                  "group relative h-auto items-center justify-start gap-3 overflow-hidden rounded-2xl border border-border bg-white px-4 py-3.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md data-[state=active]:-translate-y-0.5",
                  tab.tone.active,
                )}
              >
                <span className={cn("absolute inset-x-0 top-0 h-1 opacity-0 transition-opacity group-data-[state=active]:opacity-100", tab.tone.bar)} />
                <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border", tab.tone.chip)}>
                  <Icon className={cn("h-5 w-5", tab.tone.icon)} />
                </span>
                <span className="min-w-0 space-y-0.5">
                  <span className="block text-[0.95rem] font-semibold text-slate-900">{tab.label}</span>
                  <span className="block whitespace-normal text-xs leading-snug text-slate-500">{tab.description}</span>
                </span>
              </TabsTrigger>
            )
          })}
        </TabsList>
      </Tabs>

      {activeTab === "painel" ? <FuelDashboardOverview isMaster={isMaster} onManageBudget={() => setActiveTab("orcamento")} /> : null}
      {activeTab === "transacoes" ? <FuelTransactionsTable /> : null}
      {activeTab === "orcamento" ? <FuelBudgetPanel isMaster={isMaster} /> : null}
      {activeTab === "relatorios" ? <FuelConsolidatedReport /> : null}
      {activeTab === "importacoes" ? <FuelImportPanel isMaster={isMaster} /> : null}
    </div>
  )
}
