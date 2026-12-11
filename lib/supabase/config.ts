export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const backendConfigured = Boolean(supabaseUrl && supabaseKey);
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
