import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { ALMOX_SECTIONS } from "@/components/almoxarifado/almox-nav"

// Pagina inicial do Almoxarifado. Os indicadores entram quando os cadastros estiverem prontos.
export function AlmoxPainel() {
  const modulos = ALMOX_SECTIONS.filter((section) => section.id !== "painel")

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#f6dcb5] bg-[linear-gradient(135deg,#fff8ee_0%,#fff2df_100%)] p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#C47212]">Bem-vindo ao Almoxarifado</p>
        <h3 className="mt-1 text-lg font-semibold text-foreground sm:text-xl">Controle de estoque das equipes de campo</h3>
        <p className="mt-1.5 max-w-3xl text-sm text-muted-foreground">
          Aqui vão ficar o saldo de cada material, as entradas por nota fiscal, as saídas para os técnicos com termo de
          responsabilidade, as requisições e o inventário. O painel com indicadores e gráficos aparece assim que os
          primeiros materiais forem cadastrados.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {modulos.map((modulo) => (
          <Link
            key={modulo.id}
            href={modulo.href}
            className="group flex items-start gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#f0c98f] hover:shadow-md"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fff5e8] text-[#C47212]">
              <modulo.icon className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                {modulo.label}
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{modulo.description}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  )
}
