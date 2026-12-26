import type { ButtonHTMLAttributes, ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, X } from "lucide-react";
import { useMomentumStore } from "@/store/useMomentumStore";

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}) {
  const v =
    variant === "primary"
      ? "bg-[var(--accent)] text-[var(--accent-ink)] font-semibold hover:bg-[var(--accent-hover)]"
      : variant === "danger"
        ? "bg-transparent border border-[var(--border)] text-[var(--danger)] hover:bg-[rgba(229,115,115,0.12)]"
        : variant === "ghost"
          ? "bg-transparent border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-strong)]"
          : "bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text)] hover:opacity-90";
  const s =
    size === "sm"
      ? "px-2.5 py-1.5 text-[12px]"
      : size === "lg"
        ? "px-5 py-2.5 text-[13.5px]"
        : "px-3.5 py-1.5 text-[12.5px]";
  return (
    <button
      type={props.type ?? "button"}
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] transition active:scale-[0.98] disabled:opacity-45 ${v} ${s} ${className}`}
      {...props}
    />
  );
}

export function Kicker({ num, children }: { num?: string; children: ReactNode }) {
  return (
    <span className="kicker inline-flex items-center gap-2">
      {num && <span className="text-[var(--accent)]">{num}</span>}
      {children}
    </span>
  );
}

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "lime" | "cyan" | "warning" | "danger" | "success";
  children: ReactNode;
}) {
  const map = {
    neutral: "bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border)]",
    lime: "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent-border)]",
    cyan: "bg-[var(--accent-2-soft)] text-[var(--accent-2)] border-[var(--accent-2-border)]",
    warning: "bg-[rgba(229,178,99,0.11)] text-[var(--warning)] border-[rgba(229,178,99,0.28)]",
    danger: "bg-[rgba(229,115,115,0.11)] text-[var(--danger)] border-[rgba(229,115,115,0.28)]",
    success: "bg-[rgba(126,231,160,0.10)] text-[var(--success)] border-[rgba(126,231,160,0.25)]",
  };
  return (
    <span className={`font-mono inline-flex items-center gap-1 whitespace-nowrap rounded-[var(--radius-sm)] border px-1.5 py-0.5 text-[10.5px] font-medium ${map[tone]}`}>
      {children}
    </span>
  );
}

export function ProgressBar({
  pct,
  color = "var(--accent)",
  tall = false,
}: {
  pct: number;
  color?: string;
  tall?: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div className={`w-full overflow-hidden bg-[var(--bg-elevated)] ${tall ? "h-[5px]" : "h-[3px]"}`}>
      <div
        className="h-full transition-all duration-300"
        style={{ width: `${clamped}%`, backgroundColor: color }}
      />
    </div>
  );
}

export function QuestCircle({
  checked,
  onClick,
  label,
}: {
  checked: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border transition active:scale-90 ${
        checked
          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
          : "border-[var(--border-strong)] bg-transparent text-transparent hover:border-[var(--accent)]"
      }`}
    >
      <Check size={11} strokeWidth={2.6} />
    </button>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2.5 px-5 py-10 text-center">
      <div className="grid h-10 w-10 place-items-center rounded-[var(--radius-sm)] border border-[var(--border)] text-[var(--accent)]">
        {icon}
      </div>
      <h4 className="text-[14px] font-semibold">{title}</h4>
      <p className="max-w-[320px] text-[12.5px] text-[var(--text-muted)]">{description}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  wide = false,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className={`surface flex max-h-[90vh] w-full flex-col overflow-hidden ${wide ? "max-w-[700px]" : "max-w-[500px]"}`}
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
              <h3 className="text-[14.5px] font-semibold">{title}</h3>
              <button type="button" onClick={onClose} className="grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text)]">
                <X size={15} />
              </button>
            </div>
            <div className="overflow-y-auto px-5 py-4">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ToastStack() {
  const toasts = useMomentumStore((s) => s.toasts);
  const dismiss = useMomentumStore((s) => s.dismissToast);
  return (
    <div className="fixed bottom-20 end-4 z-[60] flex max-w-[360px] flex-col gap-2 md:bottom-5">
      <AnimatePresence>
        {toasts.map((t) => {
          const stripe =
            t.type === "success"
              ? "border-s-[var(--accent)]"
              : t.type === "warning"
                ? "border-s-[var(--warning)]"
                : t.type === "error"
                  ? "border-s-[var(--danger)]"
                  : "border-s-[var(--accent-2)]";
          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              className={`flex items-center justify-between gap-3 border border-s-2 border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-[12.5px] shadow-xl ${stripe}`}
            >
              <span>{t.message}</span>
              <div className="flex items-center gap-2">
                {t.actionLabel && t.onAction && (
                  <button
                    type="button"
                    onClick={() => {
                      t.onAction?.();
                      dismiss(t.id);
                    }}
                    className="font-mono text-[11px] font-semibold text-[var(--accent)]"
                  >
                    {t.actionLabel}
                  </button>
                )}
                <button type="button" onClick={() => dismiss(t.id)} className="text-[var(--text-muted)] hover:text-[var(--text)]">
                  <X size={13} />
                </button>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
