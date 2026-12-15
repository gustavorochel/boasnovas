import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type AppRole = 'admin' | 'teacher' | 'guardian' | 'student'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function createSetupCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(20))
  const rawCode = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('')
  const normalizedCode = rawCode.toLowerCase()
  const displayCode = rawCode.match(/.{1,4}/g)?.join('-') ?? rawCode
  return { normalizedCode, displayCode }
}

async function hashCode(code: string) {
  const bytes = new TextEncoder().encode(code)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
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
    const { data: callerProfile, error: callerProfileError } = await adminClient
      .from('profiles')
      .select('role, is_active')
      .eq('id', caller.id)
      .maybeSingle()

    if (callerProfileError) throw callerProfileError
    if (callerProfile?.role !== 'admin' || !callerProfile.is_active) {
      return jsonResponse({ error: 'Acesso restrito à administração ativa.' }, 403)
    }

    const body = await request.json().catch(() => null) as {
      email?: string
      fullName?: string
      role?: AppRole
    } | null
    const email = body?.email?.trim().toLowerCase()
    const fullName = body?.fullName?.trim()
    const role = body?.role

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: 'Informe um e-mail válido.' }, 400)
    }
    if (!fullName || fullName.length > 120) {
      return jsonResponse({ error: 'Informe um nome com até 120 caracteres.' }, 400)
    }
    if (!role || !['admin', 'teacher', 'guardian'].includes(role)) {
      return jsonResponse({ error: 'Perfil inválido.' }, 400)
    }

    let userId: string
    let previousRole: AppRole | null = null
    const { data: existingProfile, error: existingProfileError } = await adminClient
      .from('profiles')
      .select('id, role, must_change_password, is_active')
      .eq('email', email)
      .maybeSingle()

    if (existingProfileError) throw existingProfileError

    if (existingProfile) {
      if (!existingProfile.is_active) {
        return jsonResponse({ error: 'Essa conta está inativa. Reative-a antes de gerar um novo código.' }, 409)
      }
      if (!existingProfile.must_change_password) {
        return jsonResponse({ error: 'Já existe uma conta ativa com esse e-mail.' }, 409)
      }
      userId = existingProfile.id
      previousRole = existingProfile.role as AppRole
      const { error } = await adminClient
        .from('profiles')
        .update({ full_name: fullName, role })
        .eq('id', userId)
      if (error) throw error
    } else {
      const { data, error } = await adminClient.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      })
      if (error || !data.user) {
        return jsonResponse({ error: 'Não foi possível criar a conta. Verifique se esse e-mail já está cadastrado.' }, 409)
      }
      userId = data.user.id

      const { error: profileError } = await adminClient
        .from('profiles')
        .upsert({
          id: userId,
          email,
          full_name: fullName,
          role,
          must_change_password: true,
        }, { onConflict: 'id' })

      if (profileError) {
        await adminClient.auth.admin.deleteUser(userId)
        throw profileError
      }
    }

    if (role === 'student') {
      const { error: studentError } = await adminClient
        .from('students')
        .upsert({ profile_id: userId, full_name: fullName, is_active: true }, { onConflict: 'profile_id' })
      if (studentError) throw studentError
    } else if (previousRole === 'student') {
      const { error: studentError } = await adminClient
        .from('students')
        .delete()
        .eq('profile_id', userId)
      if (studentError) throw studentError
    }

    const { normalizedCode, displayCode } = createSetupCode()
    const codeHash = await hashCode(normalizedCode)
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    const { error: codeError } = await adminClient
      .from('user_setup_codes')
      .upsert({ user_id: userId, email, code_hash: codeHash, expires_at: expiresAt })

    if (codeError) throw codeError

    return jsonResponse({
      email,
      role,
      setupCode: displayCode,
      expiresAt,
    }, 201)
  } catch (error) {
    console.error('admin-create-user failed:', error)
    return jsonResponse({ error: 'Não foi possível concluir a operação. Tente novamente.' }, 500)
  }
})
