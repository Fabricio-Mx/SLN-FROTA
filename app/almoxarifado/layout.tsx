import type { ReactNode } from "react"
import { redirect } from "next/navigation"
import { IdleLogout } from "@/components/idle-logout"
import { AlmoxEntryGate } from "@/components/almoxarifado/almox-entry-gate"
import { verifySession } from "@/lib/auth"

// Area do Almoxarifado: so abre com sessao iniciada no setor Almoxarifado.
export default async function AlmoxarifadoLayout({ children }: { children: ReactNode }) {
  const session = await verifySession("almoxarifado")

  if (!session) {
    redirect("/")
  }

  return (
    <>
      <IdleLogout />
      <AlmoxEntryGate>{children}</AlmoxEntryGate>
    </>
  )
}
