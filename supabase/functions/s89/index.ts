// Edge Function pública (deploy com --no-verify-jwt): registra a 1ª abertura
// do S-89 e devolve uma URL assinada do PDF.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { pushDono } from "../_shared/push.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "apikey, content-type, authorization, x-client-info",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), {
    status: s,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
const UUID = /^[0-9a-f-]{36}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const token = new URL(req.url).searchParams.get("token") ?? "";
  if (!UUID.test(token)) return json({ error: "link inválido" }, 400);

  const { data: d } = await sb
    .from("designacoes")
    .select("id, user_id, estudante, tipo, s89_caminho")
    .eq("token_s89", token)
    .maybeSingle();
  if (!d || !d.s89_caminho) return json({ error: "designação não encontrada" }, 404);

  // Só a 1ª abertura gera evento e push (update condicional evita corrida)
  const { data: primeira } = await sb
    .from("designacoes")
    .update({ pdf_aberto_em: new Date().toISOString() })
    .eq("id", d.id)
    .is("pdf_aberto_em", null)
    .select("id")
    .maybeSingle();
  if (primeira) {
    await sb.from("eventos_designacao").insert({ user_id: d.user_id, designacao_id: d.id, tipo: "pdf_aberto" });
    await pushDono(sb, d.user_id, "S-89 aberto 📖", `${d.estudante} abriu: ${d.tipo}`).catch(() => {});
  }

  const { data: s } = await sb.storage.from("pdfs").createSignedUrl(d.s89_caminho, 3600);
  return s ? json({ url: s.signedUrl }) : json({ error: "arquivo indisponível" }, 500);
});
