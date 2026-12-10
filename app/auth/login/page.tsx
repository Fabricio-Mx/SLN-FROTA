import { redirect } from "next/navigation"
import { isSetor } from "@/lib/setores"
import { LoginView } from "@/components/auth/login-view"

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ setor?: string }> }) {
  const { setor } = await searchParams

  // Sem setor escolhido, volta para a tela de escolha.
  if (!isSetor(setor)) {
    redirect("/")
  }

  return <LoginView setor={setor} />
}
