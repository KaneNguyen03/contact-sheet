import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

const container = document.getElementById("root");
if (!container) throw new Error("index.html has no #root element");

createRoot(container).render(
  <StrictMode>
    <main>
      <h1>Contact Sheet</h1>
    </main>
  </StrictMode>,
);
