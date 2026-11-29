import { useEffect, useRef, useState } from "react";

// Pré-visualização de PDF desenhada em canvas com pdfjs (funciona também
// no Chrome do celular, que não mostra PDF dentro de <iframe>).
export default function PreviewPdf({
  bytes,
  titulo,
  nomeArquivo,
  onFechar,
}: {
  bytes: Uint8Array;
  titulo: string;
  nomeArquivo: string;
  onFechar: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let cancelado = false;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        const workerUrl = (await import("pdfjs-dist/build/pdf.worker.mjs?url")).default;
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        // cópia: o pdfjs transfere o buffer para o worker e o original ficaria vazio
        const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
        const el = container.current;
        if (!el) return;
        el.innerHTML = "";
        const largura = Math.min(el.clientWidth || 600, 800);
        for (let n = 1; n <= doc.numPages; n++) {
          const pagina = await doc.getPage(n);
          const base = pagina.getViewport({ scale: 1 });
          const escala = (largura / base.width) * (window.devicePixelRatio || 1);
          const vp = pagina.getViewport({ scale: escala });
          const canvas = document.createElement("canvas");
          canvas.width = vp.width;
          canvas.height = vp.height;
          canvas.style.width = `${largura}px`;
          canvas.style.maxWidth = "100%";
          canvas.style.height = "auto";
          canvas.className = "mx-auto mb-3 rounded border border-slate-200 bg-white shadow-sm";
          await pagina.render({ canvas, viewport: vp }).promise;
          if (cancelado) return;
          el.appendChild(canvas);
        }
        setCarregando(false);
      } catch (e) {
        if (!cancelado) setErro(`Não foi possível mostrar a pré-visualização: ${(e as Error).message}`);
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [bytes]);

  function baixar() {
    const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nomeArquivo;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-black/60 p-2 sm:p-6">
      <div className="mx-auto flex max-h-full w-full max-w-3xl flex-1 flex-col overflow-hidden rounded-xl bg-white">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <h2 className="truncate text-sm font-semibold text-slate-900">{titulo}</h2>
          <div className="flex shrink-0 gap-2">
            <button onClick={onFechar} className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
              Fechar
            </button>
            <button
              onClick={baixar}
              disabled={!!erro}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              Baixar PDF
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto bg-slate-100 p-3">
          {carregando && !erro && <p className="p-4 text-center text-sm text-slate-500">Gerando pré-visualização...</p>}
          {erro && <p className="p-4 text-center text-sm text-red-600">{erro}</p>}
          <div ref={container} />
        </div>
      </div>
    </div>
  );
}
