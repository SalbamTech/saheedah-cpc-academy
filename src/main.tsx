import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { StaticAcademyApp } from "./components/AcademyApp";
import "../app/globals.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <StaticAcademyApp />
  </StrictMode>,
);
