// Chamada pelo pg_cron (ver migration 0012). Exige a service role key.
//   {"modo":"leitura"} -> S-89 enviado há +24h e ainda não aberto (1 aviso por designação)
//   {"modo":"semanal"} -> confirmações pendentes dos próximos 7 dias
import { createClient } from "jsr:@supabase/supabase-js@2";
import { pushDono, hojeBR } from "../_shared/push.ts";

const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sb = createClient(Deno.env.get("SUPABASE_URL")!, KEY);

function agrupar<T extends { user_id: string }>(xs: T[]) {
  const m = new Map<string, T[]>();
  for (const x of xs) m.set(x.user_id, [...(m.get(x.user_id) ?? []), x]);
  return m;
}

Deno.serve(async (req) => {
  if (req.headers.get("Authorization") !== `Bearer ${KEY}`) {
    return new Response("unauthorized", { status: 401 });
  }
  const { modo } = await req.json().catch(() => ({}));

  if (modo === "leitura") {
    const limite = new Date(Date.now() - 24 * 3600e3).toISOString();
    const { data, error } = await sb
      .from("designacoes")
      .select("id, user_id, estudante, tipo")
      .neq("s89_caminho", "")
      .lt("enviado_em", limite)
      .is("pdf_aberto_em", null)
      .is("lembrete_leitura_em", null)
      .gte("data_reuniao", hojeBR());
    if (error) return new Response(error.message, { status: 500 });

    const grupos = agrupar(data ?? []);
    for (const [uid, ds] of grupos) {
      await sb.from("designacoes").update({ lembrete_leitura_em: new Date().toISOString() }).in("id", ds.map((d) => d.id));
      await sb.from("eventos_designacao").insert(ds.map((d) => ({ user_id: uid, designacao_id: d.id, tipo: "lembrete_leitura" })));
      const corpo =
        ds.length === 1
          ? `${ds[0].estudante} não abriu o S-89 (${ds[0].tipo}) em 24h. Toque para reenviar.`
          : `${ds.length} S-89 não foram abertos em 24h. Toque para reenviar.`;
      await pushDono(sb, uid, "S-89 não aberto ⚠️", corpo, "designacoes?filtro=nao-abertos");
    }
    return Response.json({ usuarios: grupos.size });
  }

  if (modo === "semanal") {
    const hoje = hojeBR();
    const fim = new Date(`${hoje}T12:00:00Z`);
    fim.setUTCDate(fim.getUTCDate() + 7);
    const { data, error } = await sb
      .from("designacoes")
      .select("id, user_id")
      .eq("confirmacao_status", "pendente")
      .gte("data_reuniao", hoje)
      .lte("data_reuniao", fim.toISOString().slice(0, 10));
    if (error) return new Response(error.message, { status: 500 });

    const grupos = agrupar(data ?? []);
    for (const [uid, ds] of grupos) {
      const { data: cfg } = await sb.from("configuracoes").select("notificacoes").eq("user_id", uid).maybeSingle();
      if (cfg?.notificacoes === false) continue;
      await sb.from("eventos_designacao").insert(ds.map((d) => ({ user_id: uid, designacao_id: d.id, tipo: "lembrete_semanal" })));
      await pushDono(sb, uid, "Confirmações da semana 📋", `${ds.length} parte(s) desta semana ainda sem confirmação.`, "designacoes?filtro=pendentes");
    }
    return Response.json({ usuarios: grupos.size });
  }

  return new Response("modo inválido", { status: 400 });
});
