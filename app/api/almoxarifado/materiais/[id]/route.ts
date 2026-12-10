import { NextResponse } from "next/server"
import { deleteMaterial, listMateriais, updateMaterial } from "@/lib/almox-storage"
import { withAlmoxSession } from "../../_shared"

export const runtime = "nodejs"

type Ctx = { params: Promise<{ id: string }> }

export async function PATCH(req: Request, { params }: Ctx) {
  return withAlmoxSession(true, async () => {
    const { id } = await params
    await updateMaterial(id, await req.json())
    return NextResponse.json({ materiais: await listMateriais() })
  })
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return withAlmoxSession(true, async () => {
    const { id } = await params
    await deleteMaterial(id)
    return NextResponse.json({ materiais: await listMateriais() })
  })
}
