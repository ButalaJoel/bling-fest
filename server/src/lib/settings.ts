import { query } from "./db.js";
import { SETTING_KEYS, type SettingKey } from "./constants.js";

export async function getSettings(): Promise<Record<SettingKey, string>> {
  const { rows } = await query<{ key: SettingKey; value: string }>("select key, value from site_settings where key = any($1)", [SETTING_KEYS as unknown as string[]]);
  const out = Object.fromEntries(SETTING_KEYS.map((k) => [k, ""])) as Record<SettingKey, string>;
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export async function setSetting(key: SettingKey, value: string, by: string) {
  await query(
    `insert into site_settings (key, value, updated_by) values ($1, $2, $3)
     on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`, [key, value, by]);
}
