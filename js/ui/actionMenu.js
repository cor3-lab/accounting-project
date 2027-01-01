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
      width: 32px;
      height: 32px;
      padding: 0;
      border-radius: 8px;
      border: 1px solid rgba(148, 163, 184, 0.25);
      background: rgba(30, 41, 59, 0.65);
      color: #e2e8f0;
      font-size: 1.05rem;
      line-height: 1;
      cursor: pointer;
      transition: background 140ms ease, border-color 140ms ease;
    }
    .btn-kebab:hover,
    .btn-kebab[aria-expanded="true"] {
      background: rgba(51, 65, 85, 0.95);
      border-color: rgba(148, 163, 184, 0.5);
    }
    .row-action-menu {
      position: fixed;
      z-index: 1100;
      min-width: 172px;
      padding: 6px;
      border-radius: 10px;
      background: #0f172a;
      border: 1px solid rgba(148, 163, 184, 0.22);
      box-shadow: 0 12px 28px rgba(2, 6, 23, 0.55);
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .row-action-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      padding: 8px 10px;
      border: 0;
      border-radius: 7px;
      background: transparent;
      color: #e2e8f0;
      font-size: 0.875rem;
      text-align: left;
      cursor: pointer;
      transition: background 120ms ease;
    }
    .row-action-item:hover {
      background: rgba(148, 163, 184, 0.14);
    }
    .row-action-item.is-danger {
      color: #fca5a5;
    }
    .row-action-item.is-danger:hover {
      background: rgba(239, 68, 68, 0.14);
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
  const margin = 8;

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
