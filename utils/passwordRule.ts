/**
 * The one rule for a new password, for every screen that takes one: Create
 * account, Settings and the reset link. The server refuses anything shorter
 * (Supabase Auth, minimum length 8 since 10 Dec), so change both together.
 */
export const MIN_PASSWORD = 8;

/** The rule in words, the same words everywhere. */
export const PASSWORD_RULE = `At least ${MIN_PASSWORD} characters`;
