import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import type { Designacao, Configuracoes } from "../lib/database.types";
import PageHeader from "../components/PageHeader";
import {
  enviarDesignacaoEstudante,
  lerModoS89,
  type ModoS89,
} from "../services/envioDesignacao";
import ModoS89Select from "../components/ModoS89";
import { formatarDataBR, diaDaSemana } from "../lib/datas";
import { ehParteDeEstudante } from "../services/s89";
import { useFluxoEnvio } from "../hooks/useFluxoEnvio";
import PreviewPdf from "../components/PreviewPdf";
import { gerarResumoSemanal, nomeArquivoResumo } from "../services/resumoSemanal";
import {
  carregarEstudantesDoUsuario,
  type EstudanteBasico,
} from "../services/estudanteMatch";
import { TIPOS_DESIGNACAO } from "../lib/constants";

export default function Designacoes() {
  const [lista, setLista] = useState<Designacao[]>([]);
  const [config, setConfig] = useState<Configuracoes | null>(null);
  const [estudantes, setEstudantes] = useState<EstudanteBasico[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [editando, setEditando] = useState<Partial<Designacao> | null>(null);
  const [modoS89, setModoS89] = useState<ModoS89>(lerModoS89());
  const [filtroData, setFiltroData] = useState("");
  // ?filtro=nao-abertos | pendentes (vem das notificações push)
  const [params, setParams] = useSearchParams();
  const filtroEspecial = params.get("filtro") ?? "";
  const [previa, setPrevia] = useState<null | { bytes: Uint8Array; titulo: string; arquivo: string }>(null);
  const iniciouSemana = useRef(false);

  async function carregar() {
    setCarregando(true);
    const hoje = new Date();
    hoje.setDate(hoje.getDate() - 7); // mostra também a última semana

    const [{ data: designacoes }, { data: cfg }, listaEstudantes] =
      await Promise.all([
        supabase
          .from("designacoes")
          .select("*")
          .gte("data_reuniao", hoje.toISOString().slice(0, 10))
          .order("data_reuniao", { ascending: true }),
        supabase.from("configuracoes").select("*").maybeSingle(),
        carregarEstudantesDoUsuario(),
      ]);

    setLista(designacoes ?? []);
    setConfig(cfg ?? null);
    setEstudantes(listaEstudantes);
    setCarregando(false);
  }

  useEffect(() => {
    carregar();
  }, []);

  // Toda vez que a tela abre, mostra a semana atual (segunda a domingo).
  // Sem reunião nesta semana, mostra a próxima; se não houver, a última.
  // Vindo de uma notificação (?filtro=...), mostra todas as datas.
  useEffect(() => {
    if (iniciouSemana.current || carregando || lista.length === 0) return;
    iniciouSemana.current = true;
    if (filtroEspecial) return;
    const iso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const hoje = new Date();
    const dia = (hoje.getDay() + 6) % 7; // segunda = 0
    const ini = new Date(hoje);
    ini.setDate(hoje.getDate() - dia);
    const fim = new Date(ini);
    fim.setDate(ini.getDate() + 6);
    const datas = Array.from(new Set(lista.map((d) => d.data_reuniao))).sort();
    const daSemana = datas.find((d) => d >= iso(ini) && d <= iso(fim));
    const proxima = datas.find((d) => d >= iso(hoje));
    setFiltroData(daSemana ?? proxima ?? datas[datas.length - 1] ?? "");
  }, [carregando, lista, filtroEspecial]);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!editando?.data_reuniao) return;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const estudanteSelecionado = estudantes.find(
      (e) => e.id === editando.estudante_id
    );
    const payload = {
      ...editando,
      estudante: estudanteSelecionado?.nome ?? editando.estudante ?? "",
      user_id: user.id,
    };

    if (editando.id) {
      await supabase.from("designacoes").update(payload).eq("id", editando.id);
    } else {
      await supabase.from("designacoes").insert(payload);
    }

    setEditando(null);
    carregar();
  }

  const fluxo = useFluxoEnvio(config, carregar);

  async function enviar(d: Designacao) {
    if (!d.estudante) return;
    // Modo "link" (padrão): editor de mensagem + S-89 rastreável.
    // "Anexar PDF" / "Sem S-89" seguem o fluxo antigo (sem rastreio).
    if (modoS89 === "link" || !ehParteDeEstudante(d.tipo)) {
      await fluxo.abrirEnvio(d);
      return;
    }
    await enviarDesignacaoEstudante(d, config, modoS89);
    carregar();
  }

  async function lembrete(d: Designacao) {
    if (!d.estudante) return;
    await fluxo.abrirLembrete(d);
  }

  async function excluir(d: Designacao) {
    if (!confirm(`Excluir a designação de "${d.estudante || d.tipo}"?`)) return;
    await supabase.from("designacoes").delete().eq("id", d.id);
    carregar();
  }

  async function limparTudo() {
    if (
      !confirm(
        `Excluir TODAS as ${lista.length} designações cadastradas? Essa ação não pode ser desfeita.`
      )
    )
      return;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from("designacoes").delete().eq("user_id", user.id);
    carregar();
  }

  async function verResumoSemana(semana: string, itens: Designacao[]) {
    try {
      const bytes = await gerarResumoSemanal(itens, semana || "sem nome");
      setPrevia({
        bytes,
        titulo: `Resumo de confirmações — ${semana}`,
        arquivo: nomeArquivoResumo(semana || "semana"),
      });
    } catch (err) {
      alert(`Não foi possível gerar o resumo: ${(err as Error).message}`);
    }
  }

  const datasDisponiveis = Array.from(new Set(lista.map((d) => d.data_reuniao)))
    .sort()
    .map((data) => ({ data }));

  const listaFiltrada = lista
    .filter((d) => !filtroData || d.data_reuniao === filtroData)
    .filter((d) =>
      filtroEspecial === "nao-abertos"
        ? !!d.lembrete_leitura_em && !d.pdf_aberto_em
        : filtroEspecial === "pendentes"
          ? d.confirmacao_status === "pendente"
          : true
    );

  const porSemana = agrupar(listaFiltrada);

  return (
    <div>
      <PageHeader
        title="Designações"
        action={
          <div className="flex items-center gap-2">
            {lista.length > 0 && (
              <button
                onClick={limparTudo}
                className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                Limpar tudo
              </button>
            )}
            <button
              onClick={() => setEditando({ sala: "Principal" })}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              + Nova
            </button>
          </div>
        }
      />

      <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2 md:px-6">
        <ModoS89Select value={modoS89} onChange={setModoS89} />
        <select
          value={filtroData}
          onChange={(e) => setFiltroData(e.target.value)}
          className="ml-auto rounded-lg border border-slate-300 px-2 py-1 text-xs text-slate-700"
        >
          <option value="">Todas as datas</option>
          {datasDisponiveis.map(({ data }) => (
            <option key={data} value={data}>
              {formatarDataBR(data)}
            </option>
          ))}
        </select>
      </div>
      {filtroEspecial && (
        <div className="flex items-center gap-2 border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-800 md:px-6">
          Filtro: {filtroEspecial === "nao-abertos" ? "S-89 não abertos" : "confirmações pendentes"}
          <button onClick={() => setParams({})} className="ml-auto text-indigo-600 hover:underline">
            Limpar filtro
          </button>
        </div>
      )}

      <div className="space-y-6 p-4 md:p-6">
        {carregando ? (
          <p className="text-sm text-slate-500">Carregando...</p>
        ) : lista.length === 0 ? (
          <p className="text-sm text-slate-500">
            Nenhuma designação cadastrada. Crie uma manualmente ou importe uma
            planilha Excel em "PDFs".
          </p>
        ) : (
          Object.entries(porSemana).map(([data, itens]) => (
            <div key={data}>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-500">
                  {formatarDataBR(itens[0].data_reuniao)} ({diaDaSemana(itens[0].data_reuniao)})
                </h2>
                <button
                  onClick={() => verResumoSemana(formatarDataBR(data), itens)}
                  className="text-xs text-indigo-600 hover:underline"
                >
                  Resumo de confirmações (ver / baixar)
                </button>
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                {itens.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between border-b border-slate-100 px-4 py-3 last:border-0"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {d.tipo || "(sem tipo)"}
                      </p>
                      <p className="text-sm text-slate-500">
                        {d.estudante || "—"}
                        {d.ajudante ? ` + ${d.ajudante}` : ""}
                        {d.estudante && !d.estudante_id && (
                          <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700">
                            sem vínculo
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {d.pdf_aberto_em && (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs text-sky-700">
                          📖 Aberto em {formatarDataHora(d.pdf_aberto_em)}
                        </span>
                      )}
                      {!d.pdf_aberto_em && d.lembrete_leitura_em && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700">
                          ⚠️ Não aberto (24h)
                        </span>
                      )}
                      {d.whatsapp_enviado && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs ${
                            d.confirmacao_status === "confirmado"
                              ? "bg-emerald-100 text-emerald-700"
                              : d.confirmacao_status === "recusado"
                                ? "bg-red-100 text-red-700"
                                : "bg-amber-100 text-amber-700"
                          }`}
                          title={
                            d.confirmacao_status === "recusado" && d.substituto_sugerido
                              ? `Substituto sugerido: ${d.substituto_sugerido}`
                              : undefined
                          }
                        >
                          {d.confirmacao_status === "confirmado"
                            ? "✅ Confirmado"
                            : d.confirmacao_status === "recusado"
                              ? "❌ Não vai poder"
                              : "⏳ Aguardando"}
                        </span>
                      )}
                      <button
                        onClick={() => enviar(d)}
                        disabled={fluxo.ocupado}
                        className={
                          d.whatsapp_enviado
                            ? "rounded-lg border border-emerald-200 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                            : "rounded-lg bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                        }
                      >
                        {d.whatsapp_enviado ? "Reenviar" : "Enviar WhatsApp"}
                      </button>
                      <button
                        onClick={() => lembrete(d)}
                        disabled={fluxo.ocupado}
                        className="rounded-lg border border-indigo-200 px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                      >
                        Lembrete
                      </button>
                      <button
                        onClick={() => setEditando(d)}
                        className="text-xs text-indigo-600 hover:underline"
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => excluir(d)}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {fluxo.editorNode}

      {previa && (
        <PreviewPdf
          bytes={previa.bytes}
          titulo={previa.titulo}
          nomeArquivo={previa.arquivo}
          onFechar={() => setPrevia(null)}
        />
      )}

      {editando && (
        <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/30 sm:items-center sm:p-4">
          <form
            onSubmit={salvar}
            className="w-full max-w-md space-y-4 rounded-t-2xl bg-white p-6 sm:rounded-2xl"
          >
            <h2 className="text-lg font-semibold text-slate-900">
              {editando.id ? "Editar designação" : "Nova designação"}
            </h2>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Data da reunião
              </label>
              <input
                type="date"
                required
                value={editando.data_reuniao ?? ""}
                onChange={(e) =>
                  setEditando({ ...editando, data_reuniao: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Tipo de designação
              </label>
              <select
                required
                value={editando.tipo ?? ""}
                onChange={(e) =>
                  setEditando({ ...editando, tipo: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="" disabled>
                  Selecione...
                </option>
                {TIPOS_DESIGNACAO.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Estudante
              </label>
              <select
                required
                value={editando.estudante_id ?? ""}
                onChange={(e) =>
                  setEditando({ ...editando, estudante_id: e.target.value || null })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="" disabled>
                  Selecione...
                </option>
                {estudantes.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nome}
                  </option>
                ))}
              </select>
              {estudantes.length === 0 && (
                <p className="mt-1 text-xs text-amber-600">
                  Nenhum estudante cadastrado ainda — cadastre em
                  "Estudantes" primeiro.
                </p>
              )}
            </div>
            <Campo
              label="Ajudante (opcional)"
              value={editando.ajudante ?? ""}
              onChange={(v) => setEditando({ ...editando, ajudante: v })}
            />
            <Campo
              label="Número da parte (para o S-89)"
              value={editando.numero_parte ?? ""}
              onChange={(v) => setEditando({ ...editando, numero_parte: v })}
            />
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Local
              </label>
              <select
                value={editando.sala ?? "Principal"}
                onChange={(e) =>
                  setEditando({ ...editando, sala: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="Principal">Salão principal</option>
                <option value="B">Sala B</option>
                <option value="C">Sala C</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditando(null)}
                className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Salvar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function agrupar(lista: Designacao[]): Record<string, Designacao[]> {
  return lista.reduce<Record<string, Designacao[]>>((acc, d) => {
    const chave = d.data_reuniao;
    acc[chave] = acc[chave] ? [...acc[chave], d] : [d];
    return acc;
  }, {});
}

function Campo({
  label,
  value,
  onChange,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
}) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        value={value}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
      />
    </div>
  );
}

function formatarDataHora(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${mi}`;
}
