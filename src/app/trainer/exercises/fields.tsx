import type { ReactNode } from "react";

/** Shared look of the exercise screens (dark theme from the workout mockup). */
export const fieldClass =
  "h-12 w-full rounded-field border border-input bg-field px-4 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

export const textareaClass =
  "min-h-28 w-full resize-y rounded-field border border-input bg-field px-4 py-3 text-base leading-relaxed outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

export const saveButtonClass =
  "h-13 w-full rounded-xl bg-primary text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60";

export function Section({
  title,
  hint,
  htmlFor,
  children,
}: {
  title: string;
  hint?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  const heading = htmlFor ? (
    <label htmlFor={htmlFor} className="text-base font-semibold">
      {title}
    </label>
  ) : (
    <h2 className="text-base font-semibold">{title}</h2>
  );
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-5">
      <div className="flex flex-col gap-1">
        {heading}
        {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  );
}

export function FormMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-field bg-destructive/15 px-4 py-3 text-sm text-destructive">
      {message}
    </p>
  );
}
