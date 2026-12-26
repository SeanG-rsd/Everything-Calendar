// Run every 10 minutes by pg_cron (see supabase/migrations). Works out whether
// each phone is due a nudge — plan.ts decides — and sends it through Expo.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { nextGapMinutes, planNudge, type DaySummary, type NudgeSettings } from './plan.ts';

const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  (secretKeys && JSON.parse(secretKeys).default) || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  { auth: { persistSession: false } },
);

interface Device {
  user_id: string;
  push_token: string;
  timezone: string;
  settings: NudgeSettings;
  summary: DaySummary;
}

async function nudge(device: Device, now: Date, force: boolean): Promise<string> {
  const { data: history, error: historyError } = await supabase
    .from('sent_nudges')
    .select('category, template, sent_at')
    .eq('user_id', device.user_id)
    .gte('sent_at', new Date(now.getTime() - 32 * 86_400_000).toISOString());
  if (historyError) throw historyError;

  const planned = planNudge({
    settings: device.settings,
    summary: device.summary,
    sent: history.map((row) => ({ category: row.category, template: row.template, sentAt: new Date(row.sent_at) })),
    now,
    timeZone: device.timezone,
    force,
  });
  if (!planned) return 'nothing due';

  // Recorded before sending: if the send then fails, one nudge is lost, where
  // the other way round a failure here would repeat it every ten minutes.
  const { error: insertError } = await supabase
    .from('sent_nudges')
    .insert({ user_id: device.user_id, category: planned.category, template: planned.template });
  if (insertError) throw insertError;
  const { error: updateError } = await supabase
    .from('devices')
    .update({ next_nudge_at: new Date(now.getTime() + nextGapMinutes(device.settings, Math.random) * 60_000).toISOString() })
    .eq('user_id', device.user_id);
  if (updateError) throw updateError;

  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      to: device.push_token,
      title: planned.title,
      body: planned.body,
      sound: 'default',
      channelId: 'default',
      // Stale by the time the next one is due, so don't deliver it hours late.
      ttl: 3600,
      data: { url: planned.url },
    }),
  });
  const result = await response.json();
  const ticket = Array.isArray(result.data) ? result.data[0] : result.data;
  if (!response.ok || ticket?.status !== 'ok') {
    if (ticket?.details?.error === 'DeviceNotRegistered') {
      // Uninstalled, or notifications switched off. The app puts a token back when it can.
      await supabase.from('devices').update({ push_token: null }).eq('user_id', device.user_id);
    }
    throw new Error(`Expo refused the push: ${JSON.stringify(result)}`);
  }
  return `sent ${planned.template}`;
}

Deno.serve(async (request) => {
  const { data: allowed, error: secretError } = await supabase.rpc('is_cron_secret', {
    candidate: request.headers.get('x-cron-secret') ?? '',
  });
  if (secretError || allowed !== true) return new Response('Unauthorized', { status: 401 });

  const { force = false } = await request.json().catch(() => ({}));
  const now = new Date();
  let query = supabase
    .from('devices')
    .select('user_id, push_token, timezone, settings, summary')
    .not('push_token', 'is', null);
  if (!force) query = query.or(`next_nudge_at.is.null,next_nudge_at.lte.${now.toISOString()}`);
  const { data: devices, error } = await query;
  if (error) {
    console.error(error);
    return Response.json({ error: 'Could not read devices' }, { status: 500 });
  }

  const outcomes: string[] = [];
  for (const device of devices as Device[]) {
    try {
      outcomes.push(await nudge(device, now, force));
    } catch (err) {
      // One phone's trouble shouldn't cost the others theirs.
      console.error(err);
      outcomes.push('failed');
    }
  }
  return Response.json({ outcomes });
});
