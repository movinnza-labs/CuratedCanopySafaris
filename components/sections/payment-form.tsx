"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { startPayment, type PaymentField, type PaymentState } from "@/app/actions/payment";
import { buttonClasses } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { track, trackThen, type CheckoutFields } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import { useFormTracking } from "@/lib/use-form-tracking";

const initialState: PaymentState = { status: "idle" };

const fieldClass =
  "mt-1.5 block w-full rounded-xl border border-sand-300 bg-white px-4 py-3 text-base text-ink-900 transition-colors outline-none placeholder:text-ink-500/60 focus-visible:border-ochre-500 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ochre-500";

export function PaymentForm() {
  const [state, formAction, pending] = useActionState(startPayment, initialState);
  // A "redirect" result has no form values or errors: the browser is on its way to Easebuzz.
  const view = state.status === "redirect" ? initialState : state;
  const formId = useId();

  // Analytics: an agreed amount, not a published package, so the package fields are empty.
  const amountSent = useRef<number | undefined>(undefined);
  const checkout = (value: number | undefined): CheckoutFields => ({
    package_id: undefined,
    package_name: undefined,
    departure_date: undefined,
    guests: undefined,
    pickup_option: undefined,
    payment_type: "custom_amount",
    value,
    currency: "INR",
  });
  const tracking = useFormTracking({
    formType: "pay_now",
    errorEvent: "MV_booking_form_error",
    onStart: () => track("MV_booking_form_start", { form_type: "pay_now", package_id: undefined, package_name: undefined, departure_date: undefined }),
  });

  useEffect(() => {
    track("MV_begin_checkout", checkout(undefined));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the checkout opens
  }, []);

  useEffect(() => {
    if (state.status === "redirect") {
      const fields = checkout(state.amount);
      track("MV_add_payment_info", fields);
      trackThen("MV_pay_now_start", fields, () => window.location.assign(state.url));
      return;
    }
    if (state.fieldErrors) tracking.errors(Object.keys(state.fieldErrors));
    if (state.accepted) track("MV_add_payment_info", checkout(amountSent.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per server response
  }, [state]);

  function Field({
    name,
    label,
    type = "text",
    required,
    autoComplete,
    placeholder,
    inputMode,
    hint,
  }: {
    name: PaymentField;
    label: string;
    type?: string;
    required?: boolean;
    autoComplete?: string;
    placeholder?: string;
    inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
    hint?: string;
  }) {
    const id = `${formId}-${name}`;
    const err = view.fieldErrors?.[name];
    const describedBy = [err && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined;
    return (
      <div>
        <label htmlFor={id} className="text-sm font-semibold text-forest-900">
          {label}
          {required ? <span aria-hidden className="text-ochre-500"> *</span> : <span className="font-normal opacity-70"> (optional)</span>}
        </label>
        <input
          id={id}
          name={name}
          type={type}
          required={required}
          autoComplete={autoComplete}
          placeholder={placeholder}
          inputMode={inputMode}
          defaultValue={view.values?.[name]}
          aria-invalid={err ? true : undefined}
          aria-describedby={describedBy}
          className={cn(fieldClass, err && "border-red-500")}
        />
        {hint ? (
          <p id={`${id}-hint`} className="mt-1.5 text-sm text-ink-500">
            {hint}
          </p>
        ) : null}
        {err ? (
          <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-red-600">
            {err}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form
      action={formAction}
      onInput={tracking.onInput}
      onSubmit={(event) => {
        tracking.onSubmit(event);
        const amount = Number(String(new FormData(event.currentTarget).get("amount") ?? "").replace(/,/g, ""));
        amountSent.current = Number.isFinite(amount) && amount > 0 ? amount : undefined;
      }}
      noValidate
      className="grid gap-5" aria-describedby={view.message ? `${formId}-status` : undefined}>
      <div className="grid gap-5 sm:grid-cols-2">
        {Field({ name: "name", label: "Full name", required: true, autoComplete: "name" })}
        {Field({ name: "phone", label: "Mobile number", type: "tel", required: true, autoComplete: "tel", placeholder: "10-digit mobile" })}
        {Field({ name: "email", label: "Email", type: "email", required: true, autoComplete: "email" })}
        {Field({ name: "amount", label: "Amount (₹)", required: true, inputMode: "decimal", placeholder: "e.g. 15000" })}
      </div>
      {Field({
        name: "reference",
        label: "Booking reference or safari",
        placeholder: "e.g. Kanha, 12–15 March 2027",
        hint: "Helps our team match your payment to your booking.",
      })}

      {view.message ? (
        <div id={`${formId}-status`} role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {view.message}
        </div>
      ) : null}

      <div className="grid gap-3">
        <button type="submit" disabled={pending || state.status === "redirect"} className={buttonClasses({ size: "lg", className: "w-full justify-center disabled:opacity-70" })}>
          <Icon name="card" className="size-4" />
          {pending || state.status === "redirect" ? "Connecting to Easebuzz…" : "Proceed to secure payment"}
        </button>
        <p className="text-center text-sm text-ink-500">You will be taken to Easebuzz to complete the payment.</p>
      </div>
    </form>
  );
}
