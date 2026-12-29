import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, browserGallery, browserSearch } from "./app/App";
import "./styles/tokens.css";
import "./styles/app.css";

const container = document.getElementById("root");
if (!container) throw new Error("index.html has no #root element");

createRoot(container).render(
  <StrictMode>
    <App gallery={browserGallery()} search={browserSearch()} />
  </StrictMode>,
);
