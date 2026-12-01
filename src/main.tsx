import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { reportBoot } from "./bridge/boot";
import { installDevMetaXBridge } from "./bridge/dev-metax-bridge";
import { install } from "./bridge/web-router.snippet";
import { App } from "./App";
import "./styles.css";

const fakeBridge = installDevMetaXBridge();
install();
reportBoot({ fakeBridge });

const root = document.getElementById("root");
if (!root) {
  throw new Error("root 节点不存在");
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
