"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

type ShareSessionProps = {
  sessionId: string;
  title: string;
};

export function ShareSession({ sessionId, title }: ShareSessionProps): JSX.Element {
  const path = `/session/${encodeURIComponent(sessionId)}`;
  const [url, setUrl] = useState(path);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [canShare, setCanShare] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sessionUrl = `${window.location.origin}${path}`;
    let cancelled = false;

    setUrl(sessionUrl);
    setCanShare(typeof navigator.share === "function");
    void QRCode.toDataURL(sessionUrl, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#18181b", light: "#ffffff" },
    }).then((dataUrl) => {
      if (!cancelled) setQrCode(dataUrl);
    }).catch(() => {
      if (!cancelled) setError("No se pudo generar el código QR.");
    });

    return () => {
      cancelled = true;
    };
  }, [path]);

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setError(null);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("No se pudo copiar el enlace. Selecciónalo y cópialo manualmente.");
    }
  }

  async function shareUrl() {
    if (typeof navigator.share !== "function") return;

    try {
      await navigator.share({ title, url });
      setError(null);
    } catch (shareError) {
      if (shareError instanceof DOMException && shareError.name === "AbortError") return;
      setError("No se pudo compartir el enlace.");
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5 text-zinc-100 sm:p-6" aria-labelledby="share-session-title">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <div className="flex size-60 shrink-0 items-center justify-center self-center rounded-xl bg-white p-2 sm:self-auto" aria-live="polite">
          {qrCode ? (
            // The data URL is generated from the same session URL shown below.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qrCode} alt={`Código QR para abrir la sesión ${title}`} width={240} height={240} className="size-56" />
          ) : (
            <span className="px-4 text-center text-sm text-zinc-600">Generando código QR…</span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h2 id="share-session-title" className="text-lg font-semibold">Comparte tu sesión</h2>
          <p className="mt-1 text-sm text-zinc-400">Escanea el código o comparte el enlace para que te escuchen.</p>

          <a href={url} className="mt-4 block min-h-11 break-all rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-3 text-sm text-amber-300 underline decoration-amber-300/40 underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400" aria-label="Enlace de la sesión">
            {url}
          </a>

          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" onClick={copyUrl} className="min-h-11 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300">
              {copied ? "¡Copiado!" : "Copiar enlace"}
            </button>
            {canShare && (
              <button type="button" onClick={shareUrl} className="min-h-11 rounded-lg border border-zinc-700 px-4 py-2 text-sm font-semibold text-zinc-100 transition hover:bg-zinc-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300">
                Compartir
              </button>
            )}
          </div>

          {error && <p role="status" className="mt-3 text-sm text-red-400">{error}</p>}
        </div>
      </div>
    </section>
  );
}
