import { NextResponse } from "next/server"
import { createMaterial, listMateriais } from "@/lib/almox-storage"
import { withAlmoxSession } from "../_shared"

export const runtime = "nodejs"

export async function GET() {
  return withAlmoxSession(false, async () => NextResponse.json({ materiais: await listMateriais() }))
}

export async function POST(req: Request) {
  return withAlmoxSession(true, async () => {
    const id = await createMaterial(await req.json())
    return NextResponse.json({ id, materiais: await listMateriais() })
  })
}
