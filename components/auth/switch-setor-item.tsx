"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeftRight, Loader2 } from "lucide-react"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { toast } from "@/hooks/use-toast"
import { SETOR_INFO, type Setor } from "@/lib/setores"

// Item do menu do usuario que leva o mestre para o outro setor sem novo login.
export function SwitchSetorItem({ destino }: { destino: Setor }) {
  const router = useRouter()
  const [isSwitching, setIsSwitching] = useState(false)

  const handleSwitch = async (event: Event) => {
    event.preventDefault()
    if (isSwitching) return
    setIsSwitching(true)
    try {
      const { switchSetorAction } = await import("@/app/actions/auth")
      const result = await switchSetorAction(destino)
      if (!result.success) {
        toast({ title: "Não foi possível trocar de setor", description: result.error, variant: "destructive" })
        setIsSwitching(false)
        return
      }
      router.replace(result.redirectTo || SETOR_INFO[destino].home)
      router.refresh()
    } catch {
      toast({ title: "Erro", description: "Não foi possível trocar de setor.", variant: "destructive" })
      setIsSwitching(false)
    }
  }

  return (
    <DropdownMenuItem onSelect={handleSwitch} className="flex cursor-pointer items-center gap-2">
      {isSwitching ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowLeftRight className="h-4 w-4" />}
      Ir para {SETOR_INFO[destino].label}
    </DropdownMenuItem>
  )
}
