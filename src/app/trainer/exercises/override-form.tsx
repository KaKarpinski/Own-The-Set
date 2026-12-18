"use client";

import { useActionState, useId, useLayoutEffect, useRef, useState } from "react";
import { Card } from "@/components/page-shell";
import { saveOverride, type FormState } from "./actions";
import {
  FieldError,
  FormMessage,
  fieldClass,
  saveButtonClass,
  textareaClass,
} from "@/components/form-fields";

const initialState: FormState = { errors: {}, message: null, saved: false };

/** The trainer's own notes and video for a base exercise (trainer_exercise_overrides). */
export function OverrideForm({
  exerciseId,
  baseCues,
  baseVideoUrl,
  initialCues,
  initialVideoUrl,
}: {
  exerciseId: string;
  baseCues: string | null;
  baseVideoUrl: string | null;
  initialCues: string;
  initialVideoUrl: string;
}) {
  const [state, formAction, pending] = useActionState(saveOverride, initialState);
  // Controlled fields: React resets uncontrolled ones after every action, also on errors.
  const [cues, setCues] = useState(initialCues);
  const [videoUrl, setVideoUrl] = useState(initialVideoUrl);
  const [dismissed, setDismissed] = useState<FormState | null>(null);
  // Next keeps visited pages mounted but hidden (<Activity>), so ids must be unique per instance.
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;

  // Once the page is left, go back to the saved values and hide the last submit's messages.
  const latest = useRef({ state, initialCues, initialVideoUrl });
  useLayoutEffect(() => {
    latest.current = { state, initialCues, initialVideoUrl };
  });
  useLayoutEffect(() => {
    return () => {
      setCues(latest.current.initialCues);
      setVideoUrl(latest.current.initialVideoUrl);
      setDismissed(latest.current.state);
    };
  }, []);
  const visible = state === dismissed ? initialState : state;

  return (
    <Card>
      <form action={formAction} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="id" value={exerciseId} />
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">Twoje wskazówki i wideo</h2>
          <p className="text-sm text-muted-foreground">
            Twoi podopieczni zobaczą je zamiast tych z biblioteki. Puste pole oznacza wartość z
            biblioteki.
          </p>
        </div>
        <FormMessage message={visible.message} />

        <div className="flex flex-col gap-2">
          <label htmlFor={fid("override-cues")} className="text-sm font-medium">
            Wskazówki dla podopiecznego
          </label>
          <textarea
            id={fid("override-cues")}
            name="default_cues"
            value={cues}
            onChange={(event) => setCues(event.target.value)}
            placeholder={baseCues ?? "np. Kolana prowadź nad palcami stóp."}
            maxLength={2000}
            aria-invalid={visible.errors.default_cues ? true : undefined}
            aria-describedby={visible.errors.default_cues ? fid("error-override-cues") : undefined}
            className={textareaClass}
          />
          <FieldError id={fid("error-override-cues")} message={visible.errors.default_cues} />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor={fid("override-video")} className="text-sm font-medium">
            Link do wideo
          </label>
          <input
            id={fid("override-video")}
            name="video_url"
            type="url"
            inputMode="url"
            value={videoUrl}
            onChange={(event) => setVideoUrl(event.target.value)}
            placeholder={baseVideoUrl ?? "https://"}
            aria-invalid={visible.errors.video_url ? true : undefined}
            aria-describedby={visible.errors.video_url ? fid("error-override-video") : undefined}
            className={fieldClass}
          />
          <FieldError id={fid("error-override-video")} message={visible.errors.video_url} />
        </div>

        <button type="submit" disabled={pending} className={saveButtonClass}>
          {pending ? "Zapisuję…" : "Zapisz"}
        </button>
        <p role="status" className="text-center text-sm text-primary empty:hidden">
          {visible.saved && !pending ? "Zapisano." : ""}
        </p>
      </form>
    </Card>
  );
}
