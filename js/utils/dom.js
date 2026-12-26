import { escapeHTML } from "./format.js";

const ICONS = {
  layout: `<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>`,
  "check-square": `<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m9 12 2 2 4-4"/>`,
  repeat: `<path d="m17 2 4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>`,
  sparkles: `<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>`,
  calendar: `<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>`,
  timer: `<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>`,
  folder: `<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>`,
  target: `<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>`,
  book: `<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>`,
  trophy: `<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22M18 2H6v7a6 6 0 0 0 12 0V2Z"/>`,
  chart: `<path d="M3 3v18h18"/><path d="M7 16v-5M12 16V8M17 16v-8"/>`,
  pen: `<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>`,
  settings: `<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>`,
  plus: `<path d="M12 5v14M5 12h14"/>`,
  trash: `<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>`,
  edit: `<path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>`,
  check: `<path d="m5 12 5 5L20 7"/>`,
  x: `<path d="M18 6 6 18M6 6l12 12"/>`,
  "chevron-left": `<path d="m15 18-6-6 6-6"/>`,
  "chevron-right": `<path d="m9 18 6-6-6-6"/>`,
  lock: `<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>`,
  unlock: `<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>`,
  play: `<polygon points="6 3 20 12 6 21 6 3"/>`,
  pause: `<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>`,
  reset: `<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>`,
  download: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>`,
  upload: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>`,
  search: `<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>`,
  flame: `<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>`,
  cloud: `<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>`,
  bell: `<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"/>`,
  menu: `<path d="M4 6h16M4 12h16M4 18h16"/>`,
  maximize: `<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>`,
  archive: `<rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9M10 13h4"/>`,
  shield: `<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>`,
  info: `<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>`
};

export function icon(name, size = 16, cls = "") {
  const path = ICONS[name] || ICONS.info;
  return `<svg class="icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

export function showToast(message, { type = "info", duration = 3800, actionLabel = "", onAction = null } = {}) {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.setAttribute("role", type === "error" ? "alert" : "status");

  const actionHtml = actionLabel
    ? `<button type="button" class="toast-action">${escapeHTML(actionLabel)}</button>`
    : "";

  toast.innerHTML = `<span class="toast-msg">${escapeHTML(message)}</span>${actionHtml}`;
  container.appendChild(toast);

  const dismiss = () => {
    toast.classList.add("toast-out");
    setTimeout(() => toast.remove(), 220);
  };

  if (actionLabel && typeof onAction === "function") {
    toast.querySelector(".toast-action").addEventListener("click", () => {
      onAction();
      dismiss();
    });
  }

  requestAnimationFrame(() => toast.classList.add("toast-in"));
  setTimeout(dismiss, duration);
}

export function openModal({
  title = "",
  bodyHTML = "",
  confirmText = "Confirm",
  cancelText = "Cancel",
  danger = false,
  hideFooter = false,
  wide = false,
  onConfirm = null,
  onMount = null
}) {
  const root = document.getElementById("modal-root");
  if (!root) return Promise.resolve(false);

  return new Promise((resolve) => {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = `
      <div class="modal-dialog ${wide ? "modal-wide" : ""}" role="dialog" aria-modal="true" aria-label="${escapeHTML(title)}">
        <div class="modal-header">
          <h3>${escapeHTML(title)}</h3>
          <button type="button" class="btn-icon modal-close" aria-label="Close">${icon("x", 16)}</button>
        </div>
        <div class="modal-body">${bodyHTML}</div>
        ${hideFooter ? "" : `
          <div class="modal-footer">
            ${cancelText ? `<button type="button" class="btn btn-ghost modal-cancel">${escapeHTML(cancelText)}</button>` : ""}
            <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"} modal-confirm">${escapeHTML(confirmText)}</button>
          </div>
        `}
      </div>
    `;

    root.appendChild(backdrop);

    const close = (result) => {
      document.removeEventListener("keydown", onKey);
      backdrop.classList.add("closing");
      setTimeout(() => backdrop.remove(), 160);
      resolve(result);
    };

    const onKey = (e) => {
      if (e.key === "Escape") close(false);
    };
    document.addEventListener("keydown", onKey);

    backdrop.querySelector(".modal-close")?.addEventListener("click", () => close(false));
    backdrop.querySelector(".modal-cancel")?.addEventListener("click", () => close(false));
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) close(false);
    });

    const confirmBtn = backdrop.querySelector(".modal-confirm");
    if (confirmBtn) {
      confirmBtn.addEventListener("click", async () => {
        if (typeof onConfirm === "function") {
          const ok = await onConfirm(backdrop, close);
          if (ok === false) return;
        }
        close(true);
      });
    }

    if (typeof onMount === "function") {
      onMount(backdrop, close);
    }

    requestAnimationFrame(() => backdrop.classList.add("open"));
    const firstInput = backdrop.querySelector("input, textarea, select");
    if (firstInput) firstInput.focus();
  });
}

export function confirmDialog({ title, message, confirmText = "Confirm", danger = false }) {
  return openModal({
    title,
    bodyHTML: `<p class="text-muted">${escapeHTML(message)}</p>`,
    confirmText,
    danger
  });
}

export function renderEmptyState({ iconName = "sparkles", title, description, actionLabel = "", actionAttr = "" }) {
  return `
    <div class="empty-state">
      <div class="empty-icon">${icon(iconName, 24)}</div>
      <h4>${escapeHTML(title)}</h4>
      <p>${escapeHTML(description)}</p>
      ${actionLabel ? `<button type="button" class="btn btn-primary btn-sm" ${actionAttr}>${escapeHTML(actionLabel)}</button>` : ""}
    </div>
  `;
}
