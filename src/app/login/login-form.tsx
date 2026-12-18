"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { emailSignIn, signInWithGoogle, type EmailSignInState } from "./actions";

const initialState: EmailSignInState = { step: "email", email: "", error: null };

const bigButton = "h-12 w-full rounded-xl text-base";
const bigInput = "h-12 rounded-field bg-field px-4 text-base md:text-base dark:bg-field";

export function LoginForm({ next, oauthError }: { next: string | null; oauthError: boolean }) {
  const [state, formAction, pending] = useActionState(emailSignIn, initialState);

  return (
    <div className="flex flex-col gap-6">
      {oauthError ? (
        <p
          role="alert"
          className="rounded-field bg-destructive/15 px-4 py-3 text-sm text-destructive"
        >
          Logowanie przez Google nie powiodło się. Spróbuj ponownie albo użyj kodu z e-maila.
        </p>
      ) : null}

      <form action={signInWithGoogle}>
        <input type="hidden" name="next" value={next ?? ""} />
        <Button type="submit" variant="outline" className={bigButton}>
          <GoogleIcon />
          Kontynuuj z Google
        </Button>
      </form>

      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        albo kodem z e-maila
        <span className="h-px flex-1 bg-border" />
      </div>

      <form action={formAction} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="next" value={next ?? ""} />

        {state.step === "email" ? (
          <>
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="ty@example.com"
                defaultValue={state.email}
                aria-invalid={state.error ? true : undefined}
                aria-describedby={state.error ? "login-error" : undefined}
                className={bigInput}
                required
              />
            </div>
            <Button
              type="submit"
              name="intent"
              value="send"
              className={bigButton}
              disabled={pending}
            >
              {pending ? "Wysyłam…" : "Wyślij kod"}
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Wysłaliśmy 6-cyfrowy kod na <span className="text-foreground">{state.email}</span>.
            </p>
            <div className="flex flex-col gap-2">
              <Label htmlFor="code">Kod z e-maila</Label>
              <Input
                id="code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                placeholder="000000"
                aria-invalid={state.error ? true : undefined}
                aria-describedby={state.error ? "login-error" : undefined}
                className={`${bigInput} text-center font-numeric text-2xl tracking-[0.5em] md:text-2xl`}
                autoFocus
                required
              />
            </div>
            <Button
              type="submit"
              name="intent"
              value="verify"
              className={bigButton}
              disabled={pending}
            >
              {pending ? "Sprawdzam…" : "Zaloguj się"}
            </Button>
            <div className="flex justify-between text-sm">
              <Button
                type="submit"
                name="intent"
                value="change-email"
                variant="link"
                className="px-0"
              >
                Zmień e-mail
              </Button>
              <ResendButton email={state.email} disabled={pending} />
            </div>
          </>
        )}

        {state.error ? (
          <p id="login-error" role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        ) : null}
      </form>
    </div>
  );
}

/** Re-sends the code: submits the same form with the stored email and the "send" intent. */
function ResendButton({ email, disabled }: { email: string; disabled: boolean }) {
  return (
    <>
      <input type="hidden" name="email" value={email} />
      <Button
        type="submit"
        name="intent"
        value="send"
        variant="link"
        className="px-0 text-muted-foreground"
        disabled={disabled}
        formNoValidate
      >
        Wyślij ponownie
      </Button>
    </>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-5">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.57-5.17 3.57-8.82Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.28a12 12 0 0 0 0 10.78l3.99-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.35.61 4.6 1.8l3.44-3.44A11.94 11.94 0 0 0 12 0 12 12 0 0 0 1.28 6.61l3.99 3.1C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  );
}
