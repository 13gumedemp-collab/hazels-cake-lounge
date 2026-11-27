// Vite validates both inputs before starting or building the storefront.
// These two values are public browser configuration, never server credentials.
export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
export const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
