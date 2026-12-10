import { NextResponse } from "next/server"
import { createColaborador, listColaboradores } from "@/lib/almox-storage"
import { withAlmoxSession } from "../_shared"

export const runtime = "nodejs"

export async function GET() {
  return withAlmoxSession(false, async () => NextResponse.json({ colaboradores: await listColaboradores() }))
}

export async function POST(req: Request) {
  return withAlmoxSession(true, async () => {
    const id = await createColaborador(await req.json())
    return NextResponse.json({ id, colaboradores: await listColaboradores() })
  })
}
