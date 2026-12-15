import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (request.method !== 'POST') return jsonResponse({ error: 'Método não permitido.' }, 405)

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const publicKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY')
    const secretKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY')
    const authorization = request.headers.get('Authorization')

    if (!supabaseUrl || !publicKey || !secretKey || !authorization) {
      return jsonResponse({ error: 'Configuração ou sessão inválida.' }, 401)
    }

    const authClient = createClient(supabaseUrl, publicKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    })
    const { data: { user: caller }, error: authError } = await authClient.auth.getUser()
    if (authError || !caller) return jsonResponse({ error: 'Sessão inválida.' }, 401)

    const adminClient = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const { data: callerProfile, error: callerError } = await adminClient
      .from('profiles')
      .select('role, is_active')
      .eq('id', caller.id)
      .maybeSingle()

    if (callerError) throw callerError
    if (callerProfile?.role !== 'admin' || !callerProfile.is_active) {
      return jsonResponse({ error: 'Acesso restrito à administração ativa.' }, 403)
    }

    const body = await request.json().catch(() => null) as {
      userId?: string
      isActive?: boolean
    } | null
    const userId = body?.userId
    const isActive = body?.isActive

    if (!userId || typeof isActive !== 'boolean') {
      return jsonResponse({ error: 'Informe o usuário e o estado desejado.' }, 400)
    }
    if (!isActive && userId === caller.id) {
      return jsonResponse({ error: 'Você não pode inativar sua própria conta.' }, 400)
    }

    const { data: target, error: targetError } = await adminClient
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', userId)
      .maybeSingle()

    if (targetError) throw targetError
    if (!target) return jsonResponse({ error: 'Usuário não encontrado.' }, 404)
    if (target.is_active === isActive) return jsonResponse({ success: true, isActive })

    if (!isActive && target.role === 'admin' && target.is_active) {
      const { data: activeAdmins, error: adminsError } = await adminClient
        .from('profiles')
        .select('id')
        .eq('role', 'admin')
        .eq('is_active', true)

      if (adminsError) throw adminsError
      if ((activeAdmins?.length ?? 0) <= 1) {
        return jsonResponse({ error: 'Não é possível inativar o último administrador ativo.' }, 400)
      }
    }

    if (isActive) {
      const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(userId, {
        ban_duration: 'none',
      })
      if (authUpdateError) throw authUpdateError

      const { error: profileUpdateError } = await adminClient
        .from('profiles')
        .update({ is_active: true })
        .eq('id', userId)
      if (profileUpdateError) {
        await adminClient.auth.admin.updateUserById(userId, { ban_duration: '876000h' })
        throw profileUpdateError
      }
    } else {
      const { error: profileUpdateError } = await adminClient
        .from('profiles')
        .update({ is_active: false })
        .eq('id', userId)
      if (profileUpdateError) throw profileUpdateError

      const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(userId, {
        ban_duration: '876000h',
      })
      if (authUpdateError) {
        await adminClient.from('profiles').update({ is_active: true }).eq('id', userId)
        throw authUpdateError
      }
    }

    return jsonResponse({ success: true, isActive })
  } catch (error) {
    console.error('admin-set-user-active failed:', error)
    return jsonResponse({ error: 'Não foi possível atualizar o usuário. Tente novamente.' }, 500)
  }
})
