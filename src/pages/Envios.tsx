import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { Designacao, Configuracoes } from "../lib/database.types";
import PageHeader from "../components/PageHeader";
import {
  enviarDesignacaoEstudante,
  lerModoS89,
  type ModoS89,
} from "../services/envioDesignacao";
import ModoS89Select from "../components/ModoS89";
import { formatarDataBR } from "../lib/datas";
import { ehParteDeEstudante } from "../services/s89";
import { useFluxoEnvio } from "../hooks/useFluxoEnvio";

export default function Envios() {
  const [pendentes, setPendentes] = useState<Designacao[]>([]);
  const [config, setConfig] = useState<Configuracoes | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [modoS89, setModoS89] = useState<ModoS89>(lerModoS89());

  async function carregar() {
    setCarregando(true);
    const [{ data: designacoes }, { data: cfg }] = await Promise.all([
      supabase
        .from("designacoes")
        .select("*")
        .eq("whatsapp_enviado", false)
        .order("data_reuniao", { ascending: true }),
      supabase.from("configuracoes").select("*").maybeSingle(),
    ]);
    setPendentes(designacoes ?? []);
    setConfig(cfg ?? null);
    setCarregando(false);
  }

  useEffect(() => {
    carregar();
  }, []);

  const fluxo = useFluxoEnvio(config, carregar);

  async function excluir(d: Designacao) {
    if (!confirm(`Excluir a designação de "${d.estudante || d.tipo}" (${formatarDataBR(d.data_reuniao)})?`)) return;
    const { error } = await supabase.from("designacoes").delete().eq("id", d.id);
    if (error) {
      alert(`Não foi possível excluir: ${error.message}`);
      return;
    }
    setPendentes((xs) => xs.filter((x) => x.id !== d.id));
  }

  async function enviarUm(d: Designacao) {
    const estudante = ehParteDeEstudante(d.tipo);
    // Modo "link" (padrão) e partes sem S-89: editor de mensagem novo.
    // "Anexar PDF" / "Sem S-89" seguem o fluxo antigo (sem rastreio).
    if (modoS89 === "link" || !estudante) {
      await fluxo.abrirEnvio(d);
      return;
    }
    await enviarDesignacaoEstudante(d, config, modoS89);
    carregar();
  }

  return (
    <div>
      <PageHeader title="Fila de Envios" />
      <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2 md:px-6">
        <ModoS89Select value={modoS89} onChange={setModoS89} />
      </div>
      <div className="p-4 md:p-6">
        <p className="mb-4 text-sm text-slate-500">
          Cada envio abre o WhatsApp com a mensagem pronta — confirme e clique
          em enviar por lá. Não há automação em segundo plano (isso exigiria
          a API oficial do WhatsApp Business).
        </p>

        {carregando ? (
          <p className="text-sm text-slate-500">Carregando...</p>
        ) : pendentes.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum envio pendente. 🎉</p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {pendentes.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between border-b border-slate-100 px-4 py-3 last:border-0"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {d.estudante} — {d.tipo}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatarDataBR(d.data_reuniao)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                <button
                  onClick={() => excluir(d)}
                  className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                >
                  Excluir
                </button>
                <button
                  onClick={() => enviarUm(d)}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                >
                  {fluxo.ocupado ? "..." : "Enviar"}
                </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {fluxo.editorNode}
    </div>
  );
}
