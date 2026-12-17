"use client";

import { useEffect } from "react";
import { track, type CompletedPaymentFields } from "@/lib/analytics";

export type PaymentResultTracking =
  | { outcome: "complete"; isBooking: boolean; fields: CompletedPaymentFields }
  | { outcome: "failed"; transactionId: string; fields: { payment_status: string; payment_gateway: string } };

/**
 * Pushes the payment outcome once per transaction: MV_pay_now_complete (plus MV_booking_complete for a schedule
 * booking), or MV_payment_failed. The page only renders this for a signed result from the Easebuzz return route.
 * A reload or a revisit of the same result page does not push again.
 */
export function TrackPaymentResult({ data }: { data: PaymentResultTracking }) {
  const json = JSON.stringify(data, (_k, value: unknown) => (value === undefined ? null : value));
  useEffect(() => {
    const parsed = JSON.parse(json) as PaymentResultTracking;
    const fields = Object.fromEntries(Object.entries(parsed.fields).map(([k, v]) => [k, v === null ? undefined : v]));
    const txn = parsed.outcome === "complete" ? parsed.fields.transaction_id : parsed.transactionId;
    const key = `mv_payment_tracked:${txn}:${parsed.fields.payment_status}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {
      // Storage blocked (private mode): push anyway rather than lose the event.
    }
    if (parsed.outcome === "complete") {
      track("MV_pay_now_complete", fields as CompletedPaymentFields);
      if (parsed.isBooking) track("MV_booking_complete", fields as CompletedPaymentFields);
    } else {
      track("MV_payment_failed", fields as { payment_status: string; payment_gateway: string });
    }
  }, [json]);
  return null;
}
