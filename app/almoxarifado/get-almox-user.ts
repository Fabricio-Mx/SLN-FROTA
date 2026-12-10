import { redirect } from "next/navigation"
import { verifySession } from "@/lib/auth"
import type { AppUser } from "@/lib/types"

export async function getAlmoxUser(): Promise<AppUser> {
  const user = await verifySession("almoxarifado")
  if (!user) redirect("/")
  return user
}
