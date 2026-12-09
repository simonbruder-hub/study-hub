import { reactive } from "vue";

export interface Toast {
  id: number;
  message: string;
  kind: "info" | "success" | "error";
  action?: { label: string; run: () => void };
}

export const toasts = reactive<Toast[]>([]);
let next = 1;

export function toast(message: string, opts: { kind?: Toast["kind"]; action?: Toast["action"]; timeout?: number } = {}) {
  const t: Toast = { id: next++, message, kind: opts.kind ?? "info", action: opts.action };
  toasts.push(t);
  while (toasts.length > 3) toasts.shift();
  const timeout = opts.timeout ?? (opts.action ? 7000 : 4000);
  setTimeout(() => dismiss(t.id), timeout);
  return t.id;
}

export function dismiss(id: number) {
  const i = toasts.findIndex((t) => t.id === id);
  if (i >= 0) toasts.splice(i, 1);
}
