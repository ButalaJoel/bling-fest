// Mirrors src/config/site.ts in the frontend. Server is the authority.
export const PARTICIPATION = ["art_exhibition", "fashion_runway", "creative_market", "jewellery_accessories", "beauty_makeup", "other_sme"] as const;
export const STATUSES = ["pending", "under_review", "approved", "rejected"] as const;
export const ROLES = ["owner", "admin", "reviewer"] as const;
export type Role = (typeof ROLES)[number];
export const BUSINESS_CATEGORIES = [
  "Painting & Visual Art", "Photography", "Illustration & Portraits", "Fashion & Apparel", "Streetwear",
  "Jewellery & Accessories", "Makeup & Beauty", "Perfume & Fragrance", "Skincare & Cosmetics", "Wigs & Hair",
  "Art & Craft / Handmade", "Food & Beverage", "Gifts", "Online Shop", "Other",
] as const;
export const PHOTO = { maxFiles: 6, maxBytes: 5 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/webp"] as const };
export const DAYS = ["day1", "day2", "both"] as const;
export type Days = (typeof DAYS)[number];
export const PRODUCT = { maxPerVendor: 60, maxPhotos: 4 };
// Settings the team can edit in the dashboard. Keys are fixed here so nothing else can be written.
export const SETTING_KEYS = ["momo_mtn_number", "momo_mtn_name", "momo_airtel_number", "momo_airtel_name", "momo_account_name", "payment_note"] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];
