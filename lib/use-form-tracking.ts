"use client";

import { useEffect, useRef } from "react";
import { TOO_FAST_MS, track, type FormType } from "@/lib/analytics";

type Options = {
  formType: FormType;
  /** Pushed once, the first time the visitor types in a field. */
  onStart: () => void;
  /** Pushed once per field the form rejected. */
  errorEvent: "MV_enquiry_error" | "MV_booking_form_error";
};

/**
 * Start, error and spam checks shared by the site's forms. Wire `onInput` and `onSubmit` to the <form>,
 * call `errors()` with the rejected field names, and `leadSaved()` once the server has saved an enquiry.
 */
export function useFormTracking({ formType, onStart, errorEvent }: Options) {
  const shownAt = useRef(0);
  const started = useRef(false);
  const lastSubmit = useRef<{ elapsed: number; honeypot: boolean } | null>(null);

  useEffect(() => {
    shownAt.current = Date.now();
  }, []);

  return {
    onInput(event: React.FormEvent<HTMLFormElement>) {
      const field = event.target as HTMLInputElement | HTMLTextAreaElement;
      if (started.current || !/^(INPUT|TEXTAREA)$/.test(field.tagName) || field.name === "company" || field.type === "checkbox") return;
      started.current = true;
      onStart();
    },
    onSubmit(event: React.FormEvent<HTMLFormElement>) {
      const honeypot = event.currentTarget.elements.namedItem("company");
      lastSubmit.current = {
        elapsed: Date.now() - shownAt.current,
        honeypot: honeypot instanceof HTMLInputElement && honeypot.value.trim() !== "",
      };
    },
    errors(fields: string[]) {
      for (const field of fields) track(errorEvent, { form_type: formType, error_field: field });
    },
    /** MV_generate_lead, or MV_lead_submit_not_counted when the honeypot was filled or the form was sent too fast. */
    leadSaved(cta: { location: string; text: string }) {
      const submit = lastSubmit.current;
      lastSubmit.current = null;
      if (submit?.honeypot || (submit && submit.elapsed < TOO_FAST_MS)) {
        track("MV_lead_submit_not_counted", { form_type: formType, reason: submit.honeypot ? "honeypot" : "too_fast" });
        return;
      }
      track("MV_generate_lead", { form_type: formType, cta_location: cta.location, cta_text: cta.text, source_path: location.pathname });
    },
  };
}
