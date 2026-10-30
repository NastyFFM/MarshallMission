export const isOpen = (w, h, s) => Math.min(w, h) / Math.max(w, h) >= s.foldRatio;
