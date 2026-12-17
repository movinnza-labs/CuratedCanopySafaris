"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { startBookingPayment, type BookingField, type BookingState } from "@/app/actions/payment";
import { buttonClasses } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { track, trackThen, type CheckoutFields } from "@/lib/analytics";
import { cn, formatInr } from "@/lib/utils";
import { useFormTracking } from "@/lib/use-form-tracking";

const initialState: BookingState = { status: "idle" };

const fieldClass =
  "mt-1.5 block w-full rounded-xl border border-sand-300 bg-white px-4 py-3 text-base text-ink-900 transition-colors outline-none placeholder:text-ink-500/60 focus-visible:border-ochre-500 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ochre-500";

const rupees = (amount: number) => `₹${formatInr(Math.round(amount))}`;

type Props = {
  packageId: string;
  /** ISO start date of the departure. */
  date: string;
  perPerson: number;
  gstRate: number;
  maxGuests: number;
  pickupOptions: string[];
  /** Short park name for the pickup label, e.g. "Kanha". */
  parkName: string;
  /** Package name for analytics (no personal data). */
  packageName?: string;
};

/** Book Now for one departure: guest details, then Easebuzz checkout for the full fare (the server recalculates it). */
export function BookingPaymentForm({ packageId, date, perPerson, gstRate, maxGuests, pickupOptions, parkName, packageName }: Props) {
  const [state, formAction, pending] = useActionState(startBookingPayment, initialState);
  // A "redirect" result has no form values or errors: the browser is on its way to Easebuzz.
  const view = state.status === "redirect" ? initialState : state;
  const [guests, setGuests] = useState(Number(view.values?.guests) || 2);

  // Analytics: what is being bought. Guests and pickup are read when the form is sent; `value` is the full charge.
  const submitted = useRef<{ guests: number; pickup: string | undefined }>({ guests, pickup: pickupOptions[0] });
  const checkout = (value: number, sent = submitted.current): CheckoutFields => ({
    package_id: packageId,
    package_name: packageName,
    departure_date: date,
    guests: sent.guests,
    pickup_option: sent.pickup,
    payment_type: "full_payment",
    value,
    currency: "INR",
  });
  const tracking = useFormTracking({
    formType: "booking",
    errorEvent: "MV_booking_form_error",
    onStart: () =>
      track("MV_booking_form_start", { form_type: "booking", package_id: packageId, package_name: packageName, departure_date: date }),
  });

  useEffect(() => {
    const base = perPerson * submitted.current.guests;
    track("MV_begin_checkout", checkout(base + Math.round(base * gstRate * 100) / 100));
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
    if (state.accepted && state.amount !== undefined) track("MV_add_payment_info", checkout(state.amount));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per server response
  }, [state]);
  const formId = useId();
  const id = (name: BookingField) => `${formId}-${name}`;
  const error = (name: BookingField) =>
    view.fieldErrors?.[name] ? (
      <p id={`${id(name)}-error`} className="mt-1.5 text-sm font-medium text-red-600">
        {view.fieldErrors[name]}
      </p>
    ) : null;
  const invalid = (name: BookingField) =>
    view.fieldErrors?.[name] ? { "aria-invalid": true, "aria-describedby": `${id(name)}-error` } : {};

  const base = perPerson * guests;
  const gst = base * gstRate;

  const label = (name: BookingField, text: string) => (
    <label htmlFor={id(name)} className="text-sm font-semibold text-forest-900">
      {text}
      <span aria-hidden className="text-ochre-500"> *</span>
    </label>
  );

  return (
    <form
      action={formAction}
      onInput={tracking.onInput}
      onSubmit={(event) => {
        tracking.onSubmit(event);
        const data = new FormData(event.currentTarget);
        submitted.current = { guests: Number(data.get("guests")) || guests, pickup: String(data.get("pickup") ?? "") || undefined };
      }}
      noValidate
      className="grid gap-5" aria-describedby={view.message ? `${formId}-status` : undefined}>
      <input type="hidden" name="package" value={packageId} />
      <input type="hidden" name="date" value={date} />

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          {label("name", "Full name (lead guest)")}
          <input
            id={id("name")}
            name="name"
            required
            autoComplete="name"
            defaultValue={view.values?.name}
            className={cn(fieldClass, view.fieldErrors?.name && "border-red-500")}
            {...invalid("name")}
          />
          {error("name")}
        </div>
        <div>
          {label("phone", "Mobile number")}
          <input
            id={id("phone")}
            name="phone"
            type="tel"
            required
            autoComplete="tel"
            placeholder="10-digit mobile"
            defaultValue={view.values?.phone}
            className={cn(fieldClass, view.fieldErrors?.phone && "border-red-500")}
            {...invalid("phone")}
          />
          {error("phone")}
        </div>
        <div>
          {label("email", "Email")}
          <input
            id={id("email")}
            name="email"
            type="email"
            required
            autoComplete="email"
            defaultValue={view.values?.email}
            className={cn(fieldClass, view.fieldErrors?.email && "border-red-500")}
            {...invalid("email")}
          />
          {error("email")}
        </div>
        <div>
          {label("guests", "Number of guests")}
          <select
            id={id("guests")}
            name="guests"
            value={guests}
            onChange={(event) => setGuests(Number(event.target.value))}
            className={cn(fieldClass, view.fieldErrors?.guests && "border-red-500")}
            {...invalid("guests")}
          >
            {Array.from({ length: maxGuests }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "guest" : "guests"}
              </option>
            ))}
          </select>
          {error("guests")}
        </div>
        {/* Only ask when the package offers a group transfer; otherwise guests make their own way. */}
        {pickupOptions.length > 1 ? (
          <div>
            {label("pickup", `Getting to ${parkName}`)}
            <select
              id={id("pickup")}
              name="pickup"
              defaultValue={view.values?.pickup ?? pickupOptions[0]}
              className={cn(fieldClass, view.fieldErrors?.pickup && "border-red-500")}
              {...invalid("pickup")}
            >
              {pickupOptions.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
            {error("pickup")}
          </div>
        ) : (
          <input type="hidden" name="pickup" value={pickupOptions[0]} />
        )}
      </div>

      <dl aria-live="polite" className="grid gap-2 rounded-2xl bg-sand-100 p-5 text-sm text-ink-700">
        <div className="flex justify-between gap-4">
          <dt>
            {rupees(perPerson)} × {guests} {guests === 1 ? "guest" : "guests"}
          </dt>
          <dd>{rupees(base)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt>GST ({Math.round(gstRate * 100)}%)</dt>
          <dd>{rupees(gst)}</dd>
        </div>
        <div className="flex justify-between gap-4 border-t border-sand-300 pt-2 text-base font-semibold text-forest-900">
          <dt>Total payable now</dt>
          <dd>{rupees(base + gst)}</dd>
        </div>
      </dl>

      <div>
        <label className="flex items-start gap-3 text-sm text-ink-700">
          <input
            id={id("terms")}
            name="terms"
            type="checkbox"
            required
            defaultChecked={view.values?.terms === "on"}
            className="mt-0.5 size-4 shrink-0 accent-ochre-600"
            {...invalid("terms")}
          />
          <span>
            I accept the inclusions, payment and cancellation terms for this safari and the{" "}
            <Link href="/refund-cancellation-policy" className="font-semibold text-ochre-700 underline-offset-4 hover:underline">
              Refund and Cancellation Policy
            </Link>
            .
          </span>
        </label>
        {error("terms")}
      </div>

      {view.message ? (
        <div id={`${formId}-status`} role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {view.message}
        </div>
      ) : null}

      <div className="grid gap-3">
        <button type="submit" disabled={pending || state.status === "redirect"} className={buttonClasses({ size: "lg", className: "w-full justify-center disabled:opacity-70" })}>
          <Icon name="card" className="size-4" />
          {pending || state.status === "redirect" ? "Connecting to Easebuzz…" : `Pay ${rupees(base + gst)} securely`}
        </button>
        <p className="text-center text-sm text-ink-500">You will be taken to Easebuzz to pay by UPI, card, net banking or wallet.</p>
      </div>
    </form>
  );
}
