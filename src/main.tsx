import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import { Buffer } from "buffer";
import App from "./App.tsx";
import "./index.css";

(globalThis as any).Buffer = (globalThis as any).Buffer ?? Buffer;
(globalThis as any).process = (globalThis as any).process ?? {
  browser: true,
  env: {},
  version: "v18.0.0",
  nextTick: (fn: (...args: any[]) => void, ...args: any[]) => queueMicrotask(() => fn(...args)),
  stdout: null,
  stderr: null,
};

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <App />
  </HelmetProvider>
);
