import React from "react";
import ReactDOM from "react-dom/client";
import { serverOnline } from "./api";
import App from "./App";
import { registerOffline } from "./offline";
import "./theme.css";

serverOnline().then((on) => { if (!on) registerOffline(); });   // public website only

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
