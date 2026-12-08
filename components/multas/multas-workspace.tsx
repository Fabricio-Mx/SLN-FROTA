"use client"

import { useMemo, useState } from "react"
import { CarFront, Warehouse } from "lucide-react"
import { MultasImportPanel } from "@/components/multas/multas-import-panel"
import { MultasReportBar } from "@/components/multas/multas-report-bar"
import { useMultasImportadas } from "@/hooks/use-multas-importadas"
import { cn } from "@/lib/utils"
import { getMultasDaFonte, type MultaFonte } from "@/lib/multas-import-shared"

const TAB_ITEMS: Array<{ id: MultaFonte; label: string; description: string; icon: typeof CarFront }> = [
  {
    id: "localiza",
    label: "Carros alugados",
    description: "Localiza · relatório de infrações",
    icon: CarFront,
  },
  {
    id: "proprio",
    label: "Carros próprios",
    description: "Frota própria · notificações do DETRAN",
    icon: Warehouse,
  },
]

export function MultasWorkspace({ canManage }: { canManage: boolean }) {
  const [activeTab, setActiveTab] = useState<MultaFonte>("localiza")
  const { store } = useMultasImportadas()
  const counts = useMemo(
    () => Object.fromEntries(TAB_ITEMS.map((tab) => [tab.id, getMultasDaFonte(store, tab.id).length])) as Record<MultaFonte, number>,
    [store],
  )

  return (
    <div className="space-y-4">
      <MultasReportBar store={store} />

      <div role="tablist" aria-label="Frota" className="grid gap-3 md:grid-cols-2">
        {TAB_ITEMS.map((tab) => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "group flex items-center gap-4 rounded-2xl border-2 px-5 py-4 text-left transition-all",
                isActive
                  ? "border-[#3f7d47] bg-[#4f8f57] text-white shadow-lg shadow-[#4f8f57]/25"
                  : "border-slate-200 bg-white text-slate-700 hover:border-[#9cc59f] hover:bg-[#f4faf2]",
              )}
            >
              <span
                className={cn(
                  "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl",
                  isActive ? "bg-white/20 text-white" : "bg-[#eef6ea] text-[#4f8f57]",
                )}
              >
                <Icon className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-bold leading-tight">{tab.label}</span>
                <span className={cn("block text-sm", isActive ? "text-white/80" : "text-slate-500")}>{tab.description}</span>
              </span>
              <span
                className={cn(
                  "shrink-0 rounded-full px-3 py-1 text-sm font-bold",
                  isActive ? "bg-white text-[#3f7d47]" : "bg-slate-100 text-slate-600",
                )}
                title="Multas cadastradas"
              >
                {counts[tab.id] ?? 0}
              </span>
            </button>
          )
        })}
      </div>

      <MultasImportPanel key={activeTab} fonte={activeTab} canManage={canManage} />
    </div>
  )
}
