import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

const FN = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/s89`;
const CHAVE = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export default function AbrirS89() {
  const { token } = useParams();
  const [erro, setErro] = useState("");

  useEffect(() => {
    // O registro só acontece aqui (JS no navegador). A pré-visualização do
    // WhatsApp baixa o HTML, mas não roda JS, então não conta como abertura.
    fetch(`${FN}?token=${token}`, {
      headers: { apikey: CHAVE, Authorization: `Bearer ${CHAVE}` },
    })
      .then((r) => r.json())
      .then((j) => (j.url ? window.location.replace(j.url) : setErro(j.error ?? "Erro")))
      .catch(() => setErro("Falha de conexão"));
  }, [token]);

  return (
    <p className="p-6 text-center text-sm text-slate-500">
      {erro || "Abrindo sua designação..."}
    </p>
  );
}
