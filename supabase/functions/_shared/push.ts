import webpush from "npm:web-push@3";
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

const PUB = Deno.env.get("VAPID_PUBLIC_KEY");
const PRIV = Deno.env.get("VAPID_PRIVATE_KEY");
if (PUB && PRIV) {
  webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") ?? "mailto:contato@example.com", PUB, PRIV);
}

// url SEM a base: o sw.ts prefixa SCOPE_PATH
export async function pushDono(
  sb: SupabaseClient,
  userId: string,
  title: string,
  body: string,
  url = "designacoes"
) {
  if (!PUB || !PRIV) return;
  const { data: subs } = await sb
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId);
  for (const s of subs ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title, body, url })
      );
    } catch (e) {
      const st = (e as { statusCode?: number }).statusCode;
      if (st === 404 || st === 410) await sb.from("push_subscriptions").delete().eq("id", s.id);
    }
  }
}

export const hojeBR = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
