import { NextResponse } from "next/server"
import { deleteColaborador, listColaboradores, updateColaborador } from "@/lib/almox-storage"
import { withAlmoxSession } from "../../_shared"

export const runtime = "nodejs"

type Ctx = { params: Promise<{ id: string }> }

export async function PATCH(req: Request, { params }: Ctx) {
  return withAlmoxSession(true, async () => {
    const { id } = await params
    await updateColaborador(id, await req.json())
    return NextResponse.json({ colaboradores: await listColaboradores() })
  })
}

export async function DELETE(_req: Request, { params }: Ctx) {
  return withAlmoxSession(true, async () => {
    const { id } = await params
    await deleteColaborador(id)
    return NextResponse.json({ colaboradores: await listColaboradores() })
  })
}
