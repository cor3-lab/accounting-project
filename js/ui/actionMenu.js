// js/ui/actionMenu.js
// Menú contextual sobrio de 3 puntos (⋮) posicionado con getBoundingClientRect()

let activeMenuEl = null;
let activeTriggerEl = null;
let cleanupListeners = null;

function ensureActionMenuStyles() {
  if (document.getElementById("rowActionMenuStyles")) return;
  const style = document.createElement("style");
  style.id = "rowActionMenuStyles";
  style.textContent = `
    .btn-kebab {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 34px;
      margin-left: auto;
      padding: 0;
      border-radius: 9px;
      border: 1px solid rgba(148, 163, 184, 0.24);
      background: rgba(30, 41, 59, 0.55);
      color: #e2e8f0;
      font-size: 1.1rem;
      line-height: 1;
      cursor: pointer;
      transition: background 140ms ease, border-color 140ms ease, transform 120ms ease;
    }
    .btn-kebab:hover,
    .btn-kebab[aria-expanded="true"] {
      background: rgba(51, 65, 85, 0.9);
      border-color: rgba(148, 163, 184, 0.48);
    }
    .btn-kebab:focus-visible {
      outline: 2px solid rgba(125, 211, 252, 0.75);
      outline-offset: 2px;
    }
    .btn-kebab:active {
      transform: scale(0.96);
    }
    .row-action-menu {
      position: fixed;
      z-index: 1100;
      min-width: 178px;
      padding: 6px;
      border-radius: 12px;
      background: rgba(15, 23, 42, 0.97);
      backdrop-filter: blur(8px);
      border: 1px solid rgba(148, 163, 184, 0.22);
      box-shadow: 0 14px 32px rgba(2, 6, 23, 0.6);
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .row-action-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      padding: 8px 11px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: #e2e8f0;
      font-size: 0.875rem;
      text-align: left;
      cursor: pointer;
      transition: background 120ms ease;
    }
    .row-action-item:hover,
    .row-action-item:focus-visible {
      background: rgba(148, 163, 184, 0.14);
      outline: none;
    }
    .row-action-item.is-danger {
      color: #fca5a5;
    }
    .row-action-item.is-danger:hover,
    .row-action-item.is-danger:focus-visible {
      background: rgba(239, 68, 68, 0.15);
    }
    .row-action-divider {
      height: 1px;
      margin: 4px 6px;
      background: rgba(148, 163, 184, 0.16);
    }
  `;
  document.head.appendChild(style);
}

export function closeActionMenu() {
  if (cleanupListeners) {
    cleanupListeners();
    cleanupListeners = null;
  }
  if (activeMenuEl && activeMenuEl.parentNode) {
    activeMenuEl.parentNode.removeChild(activeMenuEl);
  }
  if (activeTriggerEl) {
    activeTriggerEl.setAttribute("aria-expanded", "false");
  }
  activeMenuEl = null;
  activeTriggerEl = null;
}

export function openActionMenu({ trigger, items = [], onSelect }) {
  ensureActionMenuStyles();

  if (activeTriggerEl === trigger) {
    closeActionMenu();
    return;
  }
  closeActionMenu();

  const menu = document.createElement("div");
  menu.className = "row-action-menu";
  menu.setAttribute("role", "menu");

  for (const item of items) {
    if (item.divider) {
      const div = document.createElement("div");
      div.className = "row-action-divider";
      menu.appendChild(div);
      continue;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("role", "menuitem");
    btn.className = `row-action-item${item.danger ? " is-danger" : ""}`;
    btn.textContent = item.label;
    btn.disabled = Boolean(item.disabled);
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      closeActionMenu();
      if (typeof onSelect === "function") onSelect(item.action);
    });
    menu.appendChild(btn);
  }

  document.body.appendChild(menu);

  const rect = trigger.getBoundingClientRect();
  const menuRect = menu.getBoundingClientRect();
  const margin = 10;

  let left = rect.right - menuRect.width;
  if (left < margin) left = margin;
  if (left + menuRect.width > window.innerWidth - margin) {
    left = window.innerWidth - menuRect.width - margin;
  }

  let top = rect.bottom + 6;
  if (top + menuRect.height > window.innerHeight - margin) {
    top = Math.max(margin, rect.top - menuRect.height - 6);
  }

  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;

  trigger.setAttribute("aria-expanded", "true");
  activeMenuEl = menu;
  activeTriggerEl = trigger;

  const onDocClick = (ev) => {
    if (!menu.contains(ev.target) && !trigger.contains(ev.target)) {
      closeActionMenu();
    }
  };
  const onKeyDown = (ev) => {
    if (ev.key === "Escape") closeActionMenu();
  };
  const onScrollOrResize = () => closeActionMenu();

  document.addEventListener("click", onDocClick, true);
  document.addEventListener("keydown", onKeyDown);
  window.addEventListener("scroll", onScrollOrResize, true);
  window.addEventListener("resize", onScrollOrResize);

  cleanupListeners = () => {
    document.removeEventListener("click", onDocClick, true);
    document.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("scroll", onScrollOrResize, true);
    window.removeEventListener("resize", onScrollOrResize);
  };
}
