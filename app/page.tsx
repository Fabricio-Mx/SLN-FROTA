import { redirect } from "next/navigation"
import { verifySession } from "@/lib/auth"
import { SETOR_INFO } from "@/lib/setores"
import { SetorSelection } from "@/components/auth/setor-selection"

export default async function HomePage() {
  const session = await verifySession("any")

  if (session?.setor) {
    redirect(SETOR_INFO[session.setor].home)
  }

  return <SetorSelection />
}
