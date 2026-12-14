(function () {
  const config = window.ROWAD_SUPABASE_CONFIG;
  if (!config || !window.supabase?.createClient) { window.rowadSupabaseReady = false; return; }
  try {
    window.rowadSupabase = window.supabase.createClient(config.url, config.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    window.rowadSupabaseReady = true;
    window.dispatchEvent(new CustomEvent('rowad-supabase-ready'));
  } catch (error) { window.rowadSupabaseReady = false; console.error('Supabase initialization failed:', error); }
})();
