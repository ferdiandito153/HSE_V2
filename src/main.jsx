import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import ExternalForm from "./pages/ExternalForm.jsx";
import PwaInstallPrompt from "./components/PwaInstallPrompt.jsx";
import "./styles.css";

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  const registerServiceWorker = () => {
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.error("HSE V2 service worker registration failed:", error);
    });
  };

  if (document.readyState === "complete") {
    registerServiceWorker();
  } else {
    window.addEventListener("load", registerServiceWorker, { once: true });
  }
}

function Root() {
  const [hash, setHash] = React.useState(window.location.hash);
  React.useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <>
      {hash.startsWith("#/form") ? <ExternalForm /> : <App />}
      <PwaInstallPrompt />
    </>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
