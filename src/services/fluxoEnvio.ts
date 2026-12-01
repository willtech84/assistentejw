// Fluxo novo de envio: editor de mensagem + S-89 por link rastreável +
// mensagem agrupada (1 link para todas as partes sem S-89 do mês).

import { supabase } from "../lib/supabase";
import { formatarDataBR } from "../lib/datas";
import type { Configuracoes, Designacao } from "../lib/database.types";
import { ehParteDeEstudante, gerarS89 } from "./s89";

const APP = () => `${location.origin}${import.meta.env.BASE_URL}`;
export const linkConfirmacaoDesignacao = (t: string) => `${APP()}confirmar/${t}`;
export const linkLote = (t: string) => `${APP()}confirmar/lote/${t}`;
export const linkS89 = (t: string) => `${APP()}s89/${t}`;

/** Usa a mesma regra do resto do app (services/s89.ts). */
export const temS89 = (d: Pick<Designacao, "tipo">) => ehParteDeEstudante(d.tipo);

/** Nome da parte; no Estudo Bíblico inclui o leitor (guardado em `ajudante`). */
export function nomeDesignacao(d: Designacao) {
  const base = d.numero_parte ? `${d.numero_parte}. ${d.tipo}` : d.tipo;
  return ehEstudoBiblico(d) ? `${base} (leitor: ${d.ajudante})` : base;
}
const ehEstudoBiblico = (d: Pick<Designacao, "tipo" | "ajudante">) =>
  /estudo b[ií]blico/i.test(d.tipo) && !!d.ajudante?.trim();

export function preencher(tpl: string, vars: Record<string, string>) {
  return tpl
    .replace(/\{nome_da_designa[çc][ãa]o\}/g, "{designacao}")
    .replace(/\{nome_das_designa[çc][õo]es_e_datas\}/g, "{designacoes}")
    .replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
}

export function urlWhatsApp(telefone: string, texto: string) {
  const d = telefone.replace(/\D/g, "");
  const num = d.length <= 11 ? `55${d}` : d;
  return `https://api.whatsapp.com/send?phone=${num}&text=${encodeURIComponent(texto)}`;
}

/** Gera e sobe o S-89 ANTES de abrir o editor (evita bloqueio de pop-up no clique). */
export async function prepararS89(d: Designacao) {
  const caminho = `${d.user_id}/s89/${d.id}.pdf`;
  const bytes = await gerarS89(d);
  const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
  const { error } = await supabase.storage
    .from("pdfs")
    .upload(caminho, blob, { upsert: true, contentType: "application/pdf" });
  if (error) throw new Error(`Falha ao subir o S-89: ${error.message}`);
  const { error: e2 } = await supabase
    .from("designacoes")
    .update({ s89_caminho: caminho })
    .eq("id", d.id);
  if (e2) throw e2;
  return caminho;
}

export function textoIndividual(
  cfg: Configuracoes | null,
  d: Designacao,
  modo: "envio" | "lembrete"
) {
  const vars = {
    nome: d.estudante,
    designacao: nomeDesignacao(d),
    data: formatarDataBR(d.data_reuniao),
    link_s89: linkS89(d.token_s89),
    link_confirmacao: linkConfirmacaoDesignacao(d.token_confirmacao),
  };
  const tpl =
    modo === "envio"
      ? cfg?.mensagem_s89 ?? PADRAO_S89
      : cfg?.mensagem_lembrete_s89 ?? PADRAO_LEMBRETE;
  return preencher(tpl, vars);
}

const PADRAO_S89 =
  "Olá, {nome}, esta é sua designação {designacao} para {data}, contate seu ajudante para treinar sua parte.\n\nS-89: {link_s89}\nConfirme se fará a parte: {link_confirmacao}";
const PADRAO_LEMBRETE =
  "Olá, {nome}, lembrete: sua parte {designacao} é no dia {data}.\nS-89: {link_s89}\nConfirme ou recuse: {link_confirmacao}";
const PADRAO_LEMBRETE_SEM_S89 =
  "Olá, {nome}, lembrete: sua parte {designacao} é no dia {data}.\nConfirme ou recuse: {link_confirmacao}";
const PADRAO_AGRUPADA =
  "Olá, {nome}, essas são suas designações:\n{designacoes}\n\nConfirme aqui: {link_confirmacao}";

/** Lembrete de UMA designação sem S-89: só a parte/data selecionada, link individual. */
export function textoLembreteSemS89(cfg: Configuracoes | null, d: Designacao) {
  return preencher(cfg?.mensagem_lembrete_sem_s89 || PADRAO_LEMBRETE_SEM_S89, {
    nome: d.estudante,
    designacao: nomeDesignacao(d),
    data: formatarDataBR(d.data_reuniao),
    link_confirmacao: linkConfirmacaoDesignacao(d.token_confirmacao),
  });
}

/** Todas as designações SEM S-89 da pessoa no mês -> 1 mensagem + 1 link. */
export async function montarAgrupado(
  cfg: Configuracoes | null,
  nome: string,
  estudanteId: string | null,
  mes: string // YYYY-MM
) {
  // Primeiro dia do mês seguinte (evita datas inválidas como 2026-11-31)
  const [ano, m] = mes.split("-").map(Number);
  const proximo = m === 12 ? `${ano + 1}-01-01` : `${ano}-${String(m + 1).padStart(2, "0")}-01`;
  let q = supabase
    .from("designacoes")
    .select("*")
    .gte("data_reuniao", `${mes}-01`)
    .lt("data_reuniao", proximo)
    .order("data_reuniao", { ascending: true });
  q = estudanteId ? q.eq("estudante_id", estudanteId) : q.eq("estudante", nome);
  const { data, error: erroBusca } = await q;
  if (erroBusca) throw new Error(`Falha ao buscar as designações do mês: ${erroBusca.message}`);

  const itens = ((data ?? []) as Designacao[]).filter((d) => !temS89(d));
  if (itens.length === 0) return null;

  const { data: lote, error } = await supabase
    .from("lotes_confirmacao")
    .insert({
      user_id: itens[0].user_id,
      estudante_id: estudanteId,
      mes,
      designacao_ids: itens.map((d) => d.id),
    })
    .select("id, token")
    .single();
  if (error) throw error;

  const lista = itens
    .map((d) => `• ${d.tipo}${ehEstudoBiblico(d) ? ` (leitor: ${d.ajudante})` : ""} — ${formatarDataBR(d.data_reuniao)}`)
    .join("\n");
  const texto = preencher(cfg?.mensagem_agrupada ?? PADRAO_AGRUPADA, {
    nome,
    designacoes: lista,
    link_confirmacao: linkLote(lote.token),
  });
  return { texto, itens, loteId: lote.id as string };
}

export async function registrarEnvioFluxo(p: {
  designacoes: Designacao[];
  telefone: string;
  texto: string;
  tipo: "designacao" | "agrupado" | "lembrete" | "lembrete_s89";
  loteId?: string;
}) {
  const agora = new Date().toISOString();
  const ids = p.designacoes.map((d) => d.id);
  if (p.tipo === "designacao" || p.tipo === "agrupado") {
    await supabase
      .from("designacoes")
      .update({ whatsapp_enviado: true, enviado_em: agora, lembrete_leitura_em: null })
      .in("id", ids);
  }
  const d0 = p.designacoes[0];
  await supabase.from("historico_envios").insert({
    user_id: d0.user_id,
    estudante_id: d0.estudante_id,
    estudante: d0.estudante,
    telefone: p.telefone,
    mensagem: p.texto,
    sucesso: true,
    tipo_envio: p.tipo,
    designacao_id: p.designacoes.length === 1 ? d0.id : null,
    lote_id: p.loteId ?? null,
  });
}
