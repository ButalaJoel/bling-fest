import { createHash, randomBytes } from "node:crypto";

// One-time links (vendor shop setup / password reset). The raw token only ever exists in the link;
// the database keeps its SHA-256 hash, so a database leak can't be used to take over accounts.
export const SETUP_LINK_HOURS = 72;
export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
export const looksLikeToken = (t: unknown): t is string => typeof t === "string" && /^[A-Za-z0-9_-]{43}$/.test(t);
