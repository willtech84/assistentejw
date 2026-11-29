import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { formatarDataBR } from "../lib/datas";

const FN = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/confirmar`;
const CHAVE = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
const H = {
  apikey: CHAVE,
  Authorization: `Bearer ${CHAVE}`,
  "Content-Type": "application/json",
};
type Item = {
  token_confirmacao: string;
  tipo: string;
  data_reuniao: string;
  confirmacao_status: string;
};

export default function ConfirmarLote() {
  const { token } = useParams();
  const [itens, setItens] = useState<Item[]>([]);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");

  useEffect(() => {
    fetch(`${FN}?lote=${token}`, { headers: H })
      .then((r) => r.json())
      .then((j) => {
        if (j.itens) {
          setItens(j.itens);
          setNome(j.estudante);
        } else setErro(j.error ?? "Erro");
      })
      .catch(() => setErro("Falha de conexão"));
  }, [token]);

  async function responder(t: string, status: "confirmado" | "recusado") {
    const r = await fetch(FN, {
      method: "POST",
      headers: H,
      body: JSON.stringify({ token: t, status }),
    });
    if (r.ok)
      setItens((xs) =>
        xs.map((x) => (x.token_confirmacao === t ? { ...x, confirmacao_status: status } : x))
      );
  }

  if (erro) return <p className="p-6 text-center text-sm text-red-600">{erro}</p>;
  return (
    <div className="mx-auto max-w-md space-y-3 p-4">
      <h1 className="text-lg font-semibold text-slate-900">Olá, {nome}</h1>
      {itens.map((i) => (
        <div key={i.token_confirmacao} className="rounded-xl border border-slate-200 bg-white p-3">
          <p className="text-sm font-medium text-slate-900">{i.tipo}</p>
          <p className="mb-2 text-xs text-slate-500">{formatarDataBR(i.data_reuniao)}</p>
          {i.confirmacao_status === "pendente" ? (
            <div className="flex gap-2">
              <button
                onClick={() => responder(i.token_confirmacao, "confirmado")}
                className="flex-1 rounded-lg bg-emerald-600 py-1.5 text-sm text-white"
              >
                Vou fazer
              </button>
              <button
                onClick={() => responder(i.token_confirmacao, "recusado")}
                className="flex-1 rounded-lg border border-red-300 py-1.5 text-sm text-red-600"
              >
                Não poderei
              </button>
            </div>
          ) : (
            <p className="text-sm text-slate-900">
              {i.confirmacao_status === "confirmado" ? "✅ Confirmado" : "❌ Recusado"}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}
