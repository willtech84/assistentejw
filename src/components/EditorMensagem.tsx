import { useState } from "react";
import { urlWhatsApp } from "../services/fluxoEnvio";

export default function EditorMensagem({
  titulo,
  telefone,
  textoInicial,
  onEnviado,
  onFechar,
}: {
  titulo: string;
  telefone: string;
  textoInicial: string;
  onEnviado: (textoFinal: string) => Promise<void>;
  onFechar: () => void;
}) {
  const [texto, setTexto] = useState(textoInicial);
  const semTelefone = !telefone.replace(/\D/g, "");

  function enviar() {
    // window.open síncrono no clique: não é bloqueado e abre direto no contato
    window.open(urlWhatsApp(telefone, texto), "_blank");
    onEnviado(texto)
      .catch(() => {})
      .finally(onFechar);
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div className="w-full max-w-lg space-y-3 rounded-xl bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-900">{titulo}</h2>
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={9}
          className="w-full rounded-lg border border-slate-300 p-2 text-sm text-slate-900"
        />
        {semTelefone && (
          <p className="text-xs text-red-600">Estudante sem telefone cadastrado.</p>
        )}
        <div className="flex justify-end gap-2">
          <button onClick={onFechar} className="rounded-lg px-3 py-1.5 text-sm text-slate-600">
            Cancelar
          </button>
          <button
            onClick={enviar}
            disabled={semTelefone || !texto.trim()}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
          >
            Abrir no WhatsApp
          </button>
        </div>
      </div>
    </div>
  );
}
