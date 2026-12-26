import { create } from 'zustand';

let seq = 0;

/** One message at a time. `action` is `{ label, run }`, normally an Undo. */
const useToastStore = create((set, get) => ({
  toast: null,
  show(message, action = null) {
    const id = ++seq;
    set({ toast: { id, message, action } });
    setTimeout(() => get().dismiss(id), action ? 7000 : 3000);
  },
  dismiss(id) {
    if (get().toast?.id === id) set({ toast: null });
  },
}));

export const showToast = (message, action) => useToastStore.getState().show(message, action);
export default useToastStore;
