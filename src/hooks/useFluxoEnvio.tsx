import { useState } from "react";
import type { Configuracoes, Designacao } from "../lib/database.types";
import EditorMensagem from "../components/EditorMensagem";
import { buscarTelefone } from "../services/envioDesignacao";
import {
  montarAgrupado,
  prepararS89,
  registrarEnvioFluxo,
  temS89,
  textoIndividual,
  textoLembreteSemS89,
} from "../services/fluxoEnvio";

type Editor = {
  titulo: string;
  telefone: string;
  texto: string;
  enviar: (t: string) => Promise<void>;
};

/** Editor de mensagem + as duas ações (envio e lembrete). */
export function useFluxoEnvio(cfg: Configuracoes | null, aoTerminar: () => void) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function abrir(d: Designacao, modo: "envio" | "lembrete") {
    if (ocupado) return;
    setOcupado(true);
    try {
      const telefone = await buscarTelefone(d);
      if (!telefone) return;
      const lembrete = modo === "lembrete";

      if (temS89(d)) {
        // no lembrete só regera o S-89 se ainda não existir
        if (!lembrete || !d.s89_caminho) await prepararS89(d);
        setEditor({
          titulo: `${lembrete ? "Lembrete" : "Enviar S-89"} — ${d.estudante}`,
          telefone,
          texto: textoIndividual(cfg, d, modo),
          enviar: (t) =>
            registrarEnvioFluxo({
              designacoes: [d],
              telefone,
              texto: t,
              tipo: lembrete ? "lembrete_s89" : "designacao",
            }),
        });
      } else if (lembrete) {
        // lembrete: somente a designação do dia selecionado (não o mês todo)
        setEditor({
          titulo: `Lembrete — ${d.estudante}`,
          telefone,
          texto: textoLembreteSemS89(cfg, d),
          enviar: (t) =>
            registrarEnvioFluxo({
              designacoes: [d],
              telefone,
              texto: t,
              tipo: "lembrete",
            }),
        });
      } else {
        const g = await montarAgrupado(cfg, d.estudante, d.estudante_id, d.data_reuniao.slice(0, 7));
        if (!g) {
          alert(`Não há designações sem S-89 de ${d.estudante} neste mês para agrupar.`);
          return;
        }
        setEditor({
          titulo: `${lembrete ? "Lembrete" : "Designações do mês"} — ${d.estudante}`,
          telefone,
          texto: g.texto,
          enviar: (t) =>
            registrarEnvioFluxo({
              designacoes: g.itens,
              telefone,
              texto: t,
              tipo: lembrete ? "lembrete" : "agrupado",
              loteId: g.loteId,
            }),
        });
      }
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const editorNode = editor ? (
    <EditorMensagem
      titulo={editor.titulo}
      telefone={editor.telefone}
      textoInicial={editor.texto}
      onEnviado={editor.enviar}
      onFechar={() => {
        setEditor(null);
        aoTerminar();
      }}
    />
  ) : null;

  return {
    abrirEnvio: (d: Designacao) => abrir(d, "envio"),
    abrirLembrete: (d: Designacao) => abrir(d, "lembrete"),
    ocupado,
    editorNode,
  };
}
