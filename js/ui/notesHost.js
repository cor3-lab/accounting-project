// js/ui/notesHost.js
import { renderNotesDrawer } from "./notesDrawer.js";

function ensureNotesStyles() {
  if (document.getElementById("notesDrawerStyles")) return;
  const style = document.createElement("style");
  style.id = "notesDrawerStyles";
  style.textContent = `
    .notes-drawer-host {
      position: fixed;
      inset: 0;
      z-index: 900;
      display: flex;
      justify-content: flex-end;
      background: rgba(15, 23, 42, 0.45);
    }
    .notes-drawer-host[hidden] {
      display: none;
    }
    .notes-drawer-panel {
      width: min(460px, 100vw);
      height: 100%;
      background: #ffffff;
      color: #0f172a;
      padding: 1rem;
      overflow-y: auto;
      box-shadow: -8px 0 28px rgba(15, 23, 42, 0.2);
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .notes-drawer-topbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 0.5rem;
    }
    .notes-drawer-close {
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      border-radius: 6px;
      padding: 0.25rem 0.6rem;
      cursor: pointer;
    }
    .notes-drawer form {
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
    }
    .notes-drawer label {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      font-size: 0.9rem;
    }
    .notes-drawer input,
    .notes-drawer select,
    .notes-drawer textarea {
      width: 100%;
      box-sizing: border-box;
      padding: 0.45rem 0.6rem;
    }
    .drawer-tabs {
      display: flex;
      gap: 0.4rem;
      margin-top: 0.4rem;
    }
    .drawer-tabs button.active {
      font-weight: 700;
    }
  `;
  document.head.appendChild(style);
}

export function ensureNotesDrawerHost(container) {
  ensureNotesStyles();
  let host = container.querySelector("#notesDrawerHost");
  if (!host) {
    host = document.createElement("aside");
    host.id = "notesDrawerHost";
    host.className = "notes-drawer-host";
    host.setAttribute("role", "dialog");
    host.setAttribute("aria-modal", "true");
    host.hidden = true;

    host.innerHTML = `
      <div class="notes-drawer-panel">
        <div class="notes-drawer-topbar">
          <span class="muted">Notas contables</span>
          <button type="button" class="notes-drawer-close" data-close-drawer aria-label="Cerrar">✕</button>
        </div>
        <div id="notesDrawerContent"></div>
      </div>
    `;

    host.addEventListener("click", (e) => {
      if (e.target === host || e.target.closest("[data-close-drawer]")) {
        closeNotesDrawer(container);
      }
    });

    container.appendChild(host);
  }
  return host;
}

export function openNotesDrawer({
  container,
  workspace,
  periodo,
  entityRef,
  role = "ADMINISTRADOR",
  periodClosed = false,
  onSaved
}) {
  const host = ensureNotesDrawerHost(container);
  const content = host.querySelector("#notesDrawerContent");
  host.hidden = false;

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      closeNotesDrawer(container);
    }
  };
  document.removeEventListener("keydown", host._notesEscHandler || (() => {}));
  host._notesEscHandler = onKeyDown;
  document.addEventListener("keydown", onKeyDown);

  renderNotesDrawer({
    container: content,
    workspace,
    periodo,
    entityRef,
    role,
    periodClosed,
    onSaved: (saved) => {
      if (typeof onSaved === "function") onSaved(saved);
    }
  });
}

export function closeNotesDrawer(container) {
  const host = container.querySelector("#notesDrawerHost");
  if (!host) return;
  if (host._notesEscHandler) {
    document.removeEventListener("keydown", host._notesEscHandler);
    host._notesEscHandler = null;
  }
  const content = host.querySelector("#notesDrawerContent");
  if (content) content.innerHTML = "";
  host.hidden = true;
}
