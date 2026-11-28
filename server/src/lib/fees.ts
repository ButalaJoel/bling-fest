import { query } from "./db.js";
import type { Days } from "./constants.js";

// Stall fees come from the current edition in the events table (editable in Admin → Events).
// The server always computes the fee; the browser's number is never trusted.
export type CurrentEvent = { id: string; title: string; starts_on: string; ends_on: string; venue: string | null; city: string; fee_one_day_ugx: number; fee_two_days_ugx: number };

export async function currentEvent(): Promise<CurrentEvent | null> {
  const { rows } = await query<CurrentEvent>(
    `select id, title, to_char(starts_on, 'YYYY-MM-DD') as starts_on, to_char(ends_on, 'YYYY-MM-DD') as ends_on, venue, city,
            fee_one_day_ugx, fee_two_days_ugx
       from events where is_published
      order by (ends_on >= current_date) desc, case when ends_on >= current_date then starts_on end asc, starts_on desc
      limit 1`);
  return rows[0] ?? null;
}

export function feeFor(ev: Pick<CurrentEvent, "fee_one_day_ugx" | "fee_two_days_ugx">, days: Days): number {
  return days === "both" ? ev.fee_two_days_ugx : ev.fee_one_day_ugx;
}
