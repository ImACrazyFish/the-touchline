import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

const control =
  "w-full rounded-sm border border-line-strong bg-ink px-3 py-2 text-sm text-chalk placeholder:text-mist transition-colors focus:border-pitch-400 focus:outline-none focus:ring-1 focus:ring-pitch-400";

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-xs font-medium text-fog">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[0.7rem] text-mist">{hint}</span>}
    </label>
  );
}

export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`${control} h-9 ${p.className ?? ""}`} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={`${control} min-h-20 ${p.className ?? ""}`} />;
export const Select = ({ children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...p} className={`${control} h-9 ${p.className ?? ""}`}>{children}</select>
);
