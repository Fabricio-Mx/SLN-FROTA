import React from "react"
import { redirect } from "next/navigation"
import { IdleLogout } from "@/components/idle-logout"
import { SupabaseHealthBanner } from "@/components/supabase-health-banner"
import { verifySession } from "@/lib/auth"

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // Paginas da frota e a gestao de usuarios. Cada pagina da frota confere o setor
  // (getDashboardInitialUser); aqui basta ter uma sessao valida.
  const session = await verifySession("any")

  if (!session) {
    redirect("/")
  }

  return (
    <>
      <SupabaseHealthBanner />
      <IdleLogout />
      {children}
    </>
  )
}
