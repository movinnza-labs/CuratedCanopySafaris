"use client";

import { useEffect } from "react";
import { track, type MvEvent, type MvEvents } from "@/lib/analytics";

/** Pushes one dataLayer event when the page opens (for server-rendered pages). Renders nothing. */
export function TrackView<E extends MvEvent>({ event, fields }: { event: E; fields: MvEvents[E] }) {
  // Keyed on the field values, so it fires again when the same component is reused for another park or departure.
  // Empty fields go through the JSON as null and come back as undefined, so every key is still pushed.
  const key = JSON.stringify(fields, (_k, value: unknown) => (value === undefined ? null : value));
  useEffect(() => {
    const parsed = JSON.parse(key) as Record<string, unknown>;
    for (const name of Object.keys(parsed)) if (parsed[name] === null) parsed[name] = undefined;
    track(event, parsed as MvEvents[E]);
  }, [event, key]);
  return null;
}
