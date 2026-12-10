// Cookie de sessao assinado (HMAC-SHA256). Sem a assinatura, qualquer pessoa poderia editar
// o cookie no navegador e trocar o proprio perfil ou setor. Usa Web Crypto: roda no proxy e no servidor.
import type { AppUser } from "@/lib/types"
import { isSetor } from "@/lib/setores"

const encoder = new TextEncoder()
let cachedKey: { secret: string; key: CryptoKey } | null = null

function getSecret(): string {
  const secret = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret) throw new Error("SESSION_SECRET nao configurado.")
  return secret
}

async function getKey(): Promise<CryptoKey> {
  const secret = getSecret()
  if (cachedKey?.secret === secret) return cachedKey.key
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(`sln-session:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  )
  cachedKey = { secret, key }
  return key
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/")
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export async function signSessionUser(user: AppUser): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify(user)))
  const signature = await crypto.subtle.sign("HMAC", await getKey(), encoder.encode(payload))
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`
}

export async function readSessionUser(token: string | undefined | null): Promise<AppUser | null> {
  if (!token) return null
  try {
    const decoded = decodeURIComponent(token)
    const dot = decoded.indexOf(".")
    if (dot <= 0) return null
    const payload = decoded.slice(0, dot)
    const signature = fromBase64Url(decoded.slice(dot + 1))
    const valid = await crypto.subtle.verify("HMAC", await getKey(), signature, encoder.encode(payload))
    if (!valid) return null
    const user = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as AppUser
    if (!user || typeof user.id !== "string" || !isSetor(user.setor)) return null
    return user
  } catch {
    return null
  }
}
