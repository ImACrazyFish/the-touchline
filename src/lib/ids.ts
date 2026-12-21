export const uid = (prefix = "") =>
  `${prefix}${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2)}`;
export const nowIso = () => new Date().toISOString();
