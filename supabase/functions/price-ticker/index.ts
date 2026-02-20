// Price ticker: snapshot all assets every 60 seconds
// Call via cron every minute
// Requires Supabase service role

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

    const { data: assets } = await supabase.from('assets').select('id');
    if (!assets?.length) {
      return new Response(JSON.stringify({ ok: true, snapped: 0 }), { headers: cors });
    }

    for (const a of assets) {
      await supabase.rpc('insert_price_snapshot', { p_asset_id: a.id });
    }

    return new Response(JSON.stringify({ ok: true, snapped: assets.length }), { headers: cors });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: cors });
  }
});
