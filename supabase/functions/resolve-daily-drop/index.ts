// Resolve daily drop: run when reveal time passes. Idempotent.
// Call via cron: POST with Authorization: Bearer SERVICE_ROLE_KEY
// Or: GET/POST with no body to resolve today's drop

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

serve(async (req) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const url = new URL(req.url);
    const dateParam = url.searchParams.get('date');
    const date = dateParam || new Date().toISOString().slice(0, 10);

    const { data, error } = await supabase.rpc('resolve_daily_drop', { p_date: date });
    if (error) {
      return new Response(JSON.stringify({ ok: false, error: error.message }), { status: 400, headers: cors });
    }
    return new Response(JSON.stringify(data ?? { ok: true }), { headers: cors });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: cors });
  }
});
