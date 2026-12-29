import { useEffect, useState } from "react";
import { Download, Share2, Smartphone, X } from "lucide-react";

function isIosDevice() {
  const userAgent = navigator.userAgent.toLowerCase();
  return /iphone|ipad|ipod/.test(userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isAppInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    navigator.standalone === true;
}

export default function PwaInstallPrompt() {
  const [installEvent, setInstallEvent] = useState(null);
  const [isIos, setIsIos] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setInstalled(isAppInstalled());
    setIsIos(isIosDevice());

    function captureInstallPrompt(event) {
      event.preventDefault();
      setInstallEvent(event);
    }

    function handleInstalled() {
      setInstalled(true);
      setInstallEvent(null);
    }

    window.addEventListener("beforeinstallprompt", captureInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", captureInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function installApp() {
    if (!installEvent) return;
    setError("");
    try {
      await installEvent.prompt();
      const result = await installEvent.userChoice;
      if (result.outcome === "accepted") setInstalled(true);
      setInstallEvent(null);
    } catch (installError) {
      setError(installError.message || "HSE V2 belum dapat dipasang. Coba lagi dari menu browser.");
    }
  }

  if (installed || dismissed || (!installEvent && !isIos)) return null;

  return (
    <aside className="pwa-install-banner" aria-label="Pasang aplikasi HSE V2">
      <span className="pwa-install-icon"><Smartphone size={20} /></span>
      <div className="pwa-install-copy">
        <b>Pasang HSE V2</b>
        {isIos && !installEvent ? (
          <small><Share2 size={12} /> Buka Bagikan di Safari, lalu pilih “Tambahkan ke Layar Utama”.</small>
        ) : (
          <small>Tambahkan ke layar utama untuk membuka seperti aplikasi.</small>
        )}
        {error && <small className="pwa-install-error" role="alert">{error}</small>}
      </div>
      {installEvent && (
        <button className="pwa-install-action" type="button" onClick={installApp}>
          <Download size={14} /> Pasang
        </button>
      )}
      <button
        className="pwa-install-close"
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Tutup petunjuk pemasangan"
      >
        <X size={16} />
      </button>
    </aside>
  );
}
