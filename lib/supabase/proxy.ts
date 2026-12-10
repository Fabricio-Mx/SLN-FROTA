import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { MASTER_CREDENTIALS } from '@/lib/auth-shared'
import { SESSION_ACTIVITY_COOKIE, SESSION_IDLE_MS, USER_SESSION_COOKIE } from '@/lib/auth'
import { readSessionUser } from '@/lib/session-token'
import { SETOR_INFO, type Setor } from '@/lib/setores'

const MASTER_DB_EMAIL = process.env.MASTER_DB_EMAIL || 'admin@sln.com'

function getSupabaseAuthCookieNames(request: NextRequest) {
  return request.cookies
    .getAll()
    .map(({ name }) => name)
    .filter((name) => name.startsWith('sb-') && name.includes('-auth-token'))
}

function clearSupabaseAuthCookies(response: NextResponse, cookieNames: string[]) {
  cookieNames.forEach((name) => {
    response.cookies.set(name, '', { path: '/', maxAge: 0 })
  })
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  let hasMasterCookie = false
  let hasValidAppSession = false
  let sessionSetor: Setor = 'frota'
  const appUser = await readSessionUser(request.cookies.get(USER_SESSION_COOKIE)?.value)
  const lastActivityCookie = request.cookies.get(SESSION_ACTIVITY_COOKIE)?.value
  if (appUser) {
    hasMasterCookie = appUser.isMaster === true
    sessionSetor = appUser.setor ?? 'frota'
    const lastActivityAt = Number(lastActivityCookie)
    hasValidAppSession = Number.isFinite(lastActivityAt) && Date.now() - lastActivityAt <= SESSION_IDLE_MS
  }

  const supabaseAuthCookieNames = getSupabaseAuthCookieNames(request)
  const hasSupabaseAuthCookies = supabaseAuthCookieNames.length > 0

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          )
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          )
        },
      },
    },
  )

  let user = null

  if (hasSupabaseAuthCookies) {
    try {
      const {
        data: { user: sessionUser },
      } = await supabase.auth.getUser()

      user = sessionUser
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'refresh_token_not_found'
      ) {
        clearSupabaseAuthCookies(supabaseResponse, supabaseAuthCookieNames)
      } else {
        throw error
      }
    }
  }

  if (!user && hasMasterCookie) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: MASTER_DB_EMAIL,
      password: MASTER_CREDENTIALS.password,
    })

    if (!error) {
      user = data.user
    }
  }

  const pathname = request.nextUrl.pathname
  const redirectTo = (target: string) => {
    const url = request.nextUrl.clone()
    url.pathname = target
    url.search = ''
    return NextResponse.redirect(url)
  }

  // Sem sessao: volta para a escolha de setor (pagina inicial).
  if (!hasValidAppSession && !pathname.startsWith('/auth') && pathname !== '/') {
    const response = redirectTo('/')
    response.cookies.set(USER_SESSION_COOKIE, '', { path: '/', maxAge: 0 })
    response.cookies.set(SESSION_ACTIVITY_COOKIE, '', { path: '/', maxAge: 0 })
    return response
  }

  if (hasValidAppSession) {
    const home = SETOR_INFO[sessionSetor].home

    // Logado na raiz ou no login: vai para a pagina inicial do setor da sessao.
    if (pathname === '/' || pathname.startsWith('/auth')) {
      return redirectTo(home)
    }

    // Cada sessao so enxerga as paginas do proprio setor.
    const isAlmoxRoute = pathname === '/almoxarifado' || pathname.startsWith('/almoxarifado/')
    const isFrotaRoute = pathname.startsWith('/dashboard')
    // Gestao de usuarios: so o mestre, em qualquer setor.
    const isAdminRoute = pathname.startsWith('/admin')
    if (
      (isAlmoxRoute && sessionSetor !== 'almoxarifado') ||
      (isFrotaRoute && sessionSetor !== 'frota') ||
      (isAdminRoute && appUser?.role !== 'mestre')
    ) {
      return redirectTo(home)
    }
  }

  return supabaseResponse
}
