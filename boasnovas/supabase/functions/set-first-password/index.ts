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

async function hashCode(code: string) {
  const normalizedCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').toLowerCase()
  const bytes = new TextEncoder().encode(normalizedCode)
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
    const secretKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY')
    if (!supabaseUrl || !secretKey) return jsonResponse({ error: 'Serviço indisponível.' }, 503)

    const body = await request.json().catch(() => null) as {
      email?: string
      setupCode?: string
      password?: string
    } | null
    const email = body?.email?.trim().toLowerCase()
    const setupCode = body?.setupCode?.trim()
    const password = body?.password

    if (!email || !setupCode || typeof password !== 'string' || password.length < 12) {
      return jsonResponse({ error: 'E-mail, código e uma senha com pelo menos 12 caracteres são necessários.' }, 400)
    }
    if (password.length > 128) {
      return jsonResponse({ error: 'A senha deve ter no máximo 128 caracteres.' }, 400)
    }

    const adminClient = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const codeHash = await hashCode(setupCode)
    const { data: userId, error: consumeError } = await adminClient.rpc('consume_user_setup_code', {
      input_email: email,
      input_code_hash: codeHash,
    })

    if (consumeError) throw consumeError
    if (!userId) return jsonResponse({ error: 'E-mail ou código inválido ou expirado.' }, 400)

    const { error: passwordError } = await adminClient.auth.admin.updateUserById(userId, { password })
    if (passwordError) {
      console.error('set-first-password auth update failed:', passwordError)
      return jsonResponse({ error: 'Não foi possível definir a senha. Peça à administração um novo código.' }, 500)
    }

    const { error: profileError } = await adminClient
      .from('profiles')
      .update({ must_change_password: false })
      .eq('id', userId)

    if (profileError) {
      console.error('set-first-password profile update failed:', profileError)
      return jsonResponse({ error: 'A senha foi atualizada, mas a ativação não terminou. Peça à administração um novo código.' }, 500)
    }

    return jsonResponse({ success: true })
  } catch (error) {
    console.error('set-first-password failed:', error)
    return jsonResponse({ error: 'Não foi possível concluir a ativação. Tente novamente.' }, 500)
  }
})
