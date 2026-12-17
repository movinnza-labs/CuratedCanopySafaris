// dataLayer events for the SEO team's GTM container (GTM-5HT6WFR9). GTM loads GA4, so the site itself never calls gtag.
// Rules from the SEO team: event names must match exactly, every push carries every field of its event (undefined
// when empty), and no push ever carries a name, phone number or email address.

export const GTM_ID = "GTM-5HT6WFR9";

type Maybe<T> = T | undefined;

type CtaFields = { cta_location: string; cta_text: string };

/** One departure of one package, as shown on a park's schedule. */
export type DepartureFields = {
  destination: string;
  package_id: string;
  package_name: Maybe<string>;
  departure_date: Maybe<string>;
  nights: Maybe<number>;
  price_per_person: number;
  currency: string;
};

/** What is in the basket at checkout. `value` is the total charged, GST included. */
export type CheckoutFields = {
  package_id: Maybe<string>;
  package_name: Maybe<string>;
  departure_date: Maybe<string>;
  guests: Maybe<number>;
  pickup_option: Maybe<string>;
  payment_type: "full_payment" | "custom_amount";
  value: Maybe<number>;
  currency: string;
};

export type CompletedPaymentFields = CheckoutFields & {
  transaction_id: string;
  tax: Maybe<number>;
  payment_status: string;
  payment_gateway: string;
};

export type FormType = "enquiry" | "home_enquiry" | "booking" | "pay_now";

/** Every MV_ event and its fields. A push must supply all of them. */
export type MvEvents = {
  MV_enquiry_form_start: { form_type: FormType; source_path: string };
  MV_enquiry_error: { form_type: FormType; error_field: string };
  MV_generate_lead: { form_type: FormType; cta_location: string; cta_text: string; source_path: string };
  MV_lead_submit_not_counted: { form_type: FormType; reason: "honeypot" | "too_fast" };

  MV_view_destination: { destination: string; departures_open: number };
  MV_view_schedule: { destination: string; departures_open: number };
  MV_select_departure: DepartureFields;
  MV_hold_dates_click: DepartureFields;
  MV_booking_form_start: { form_type: FormType; package_id: Maybe<string>; package_name: Maybe<string>; departure_date: Maybe<string> };
  MV_booking_form_error: { form_type: FormType; error_field: string };
  MV_begin_checkout: CheckoutFields;
  MV_add_payment_info: CheckoutFields;
  MV_pay_now_start: CheckoutFields;
  MV_pay_now_complete: CompletedPaymentFields;
  MV_booking_complete: CompletedPaymentFields;
  MV_payment_failed: { payment_status: string; payment_gateway: string };

  MV_package_click: CtaFields;
  MV_enquire_now_click: CtaFields;
  MV_blog_cta_click: CtaFields & { blog_slug: string };
  MV_chat_open: CtaFields;
  MV_chat_message_sent: CtaFields;
};

export type MvEvent = keyof MvEvents;

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    mvClickTracking?: boolean;
  }
}

/** Pushes one event to the dataLayer (browser only). `extra` is for GTM's own keys such as eventCallback. */
export function track<E extends MvEvent>(event: E, fields: MvEvents[E], extra?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event, ...fields, ...extra });
}

/**
 * Pushes an event, then runs `next` once GTM has handled it (or after `timeout` ms if GTM is blocked or slow),
 * so a page change straight after the push does not cut the tags off.
 */
export function trackThen<E extends MvEvent>(event: E, fields: MvEvents[E], next: () => void, timeout = 1000) {
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    next();
  };
  track(event, fields, { eventCallback: go, eventTimeout: timeout });
  window.setTimeout(go, timeout + 200);
}

/**
 * Data attributes for a link or button in a server component: the click listener in the root layout pushes the event.
 * Empty fields travel as null in the JSON and are pushed as undefined.
 */
export function trackClick<E extends MvEvent>(event: E, fields: MvEvents[E]) {
  return {
    "data-mv-event": event,
    "data-mv-fields": JSON.stringify(fields, (_key, value: unknown) => (value === undefined ? null : value)),
  };
}

/** "3N/4D" → 3. */
export function nightsFrom(duration: string): number | undefined {
  const match = /(\d+)\s*N/i.exec(duration);
  return match ? Number(match[1]) : undefined;
}

/** A form sent sooner than this after it appeared is counted as a bot, not a lead. */
export const TOO_FAST_MS = 3000;

/**
 * Inline scripts for <head>. Order matters: the team-visit cookie is set before GTM loads, the click listener is in
 * place before any click, and GTM loads straight away (well inside the 3-second limit). GTM only loads on the live
 * domain, so staging and previews don't add visits to the real reports.
 */
export const internalCookieScript = `(function () {
  var q = new URLSearchParams(location.search).get('internal');
  if (q === '1') document.cookie = 'mv_internal=1; path=/; max-age=31536000; SameSite=Lax';
  if (q === '0') document.cookie = 'mv_internal=; path=/; max-age=0; SameSite=Lax';
})();`;

export const clickTrackingScript = `(function () {
  window.dataLayer = window.dataLayer || [];
  window.mvClickTracking = true;
  window.addEventListener('click', function (e) {
    var target = e.target;
    if (!target || !target.closest) return;
    var cta = target.closest('[data-mv-event]');
    if (cta) {
      try {
        var fields = JSON.parse(cta.getAttribute('data-mv-fields') || '{}');
        var push = { event: cta.getAttribute('data-mv-event') };
        for (var key in fields) push[key] = fields[key] === null ? undefined : fields[key];
        window.dataLayer.push(push);
      } catch (err) {}
    }
    var link = target.closest('a[href]');
    if (!link) return;
    var href = link.href || '';
    var event = /^https?:\\/\\/(www\\.)?(wa\\.me|api\\.whatsapp\\.com)\\//i.test(href) ? 'MV_whatsapp_click' : /^tel:/i.test(href) ? 'MV_phone_click' : '';
    if (!event) return;
    var label = (link.textContent || '').trim() ? link.textContent : link.getAttribute('aria-label') || link.getAttribute('title') || '';
    label = label.replace(/\\(opens in a new tab\\)/gi, '').replace(/\\s+/g, ' ').trim();
    window.dataLayer.push({ event: event, link_url: href.split('#')[0].split('?')[0], label: label.slice(0, 60) });
  }, true);
})();`;

export const gtmScript = `if (/^(www\\.)?curatedcanopysafaris\\.com$/.test(location.hostname)) {
  (function (w, d, s, l, i) {
    w[l] = w[l] || [];
    w[l].push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
    var f = d.getElementsByTagName(s)[0], j = d.createElement(s), dl = l != 'dataLayer' ? '&l=' + l : '';
    j.async = true;
    j.src = 'https://www.googletagmanager.com/gtm.js?id=' + i + dl;
    f.parentNode.insertBefore(j, f);
  })(window, document, 'script', 'dataLayer', '${GTM_ID}');
}`;
