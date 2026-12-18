import { create } from 'zustand';

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  message?: string;
  duration?: number;
}

interface ToastState {
  items: ToastItem[];
  push: (toast: Omit<ToastItem, 'id'>) => number;
  remove: (id: number) => void;
  success: (title: string, message?: string) => number;
  error: (title: string, message?: string) => number;
  info: (title: string, message?: string) => number;
}

let nextId = 1;

export const useToastStore = create<ToastState>((set, get) => ({
  items: [],
  push: (toast) => {
    const id = nextId++;
    const item: ToastItem = { ...toast, id, duration: toast.duration ?? 4500 };
    set({ items: [...get().items, item] });
    if (item.duration && item.duration > 0) {
      window.setTimeout(() => get().remove(id), item.duration);
    }
    return id;
  },
  remove: (id) => set({ items: get().items.filter((item) => item.id !== id) }),
  success: (title, message) => get().push({ kind: 'success', title, message }),
  error: (title, message) => get().push({ kind: 'error', title, message, duration: 6500 }),
  info: (title, message) => get().push({ kind: 'info', title, message }),
}));
