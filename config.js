// Home Base settings.
// Leave supabaseUrl and supabaseAnonKey empty to run in demo mode
// (data is kept only in this browser). Fill them in to go live.
export const CONFIG = {
  appName: 'Home Base',
  siteUrl: 'https://vinny7054.github.io/home-base/',
  supabaseUrl: 'https://svbktrpelxwczaoudimr.supabase.co',      // e.g. 'https://abcdefgh.supabase.co'
  // Google Cloud OAuth Client ID, for "Connect Google Calendar" (public; the secret stays in Supabase).
  googleClientId: '891697146502-i63epk2s0mj5lje2o75ub0p7v1mqbhc3.apps.googleusercontent.com',
  // Public key for push notifications (the private half is a Supabase secret).
  vapidPublicKey: 'BFQU4ux4OR1KURLWkpd2Pl6fr2betD2UIiZnm1VjvbtQpyyy4sFGno_FZUcetPSXfr9QOCJ_1fpru2AOIxhfl4A',
  supabaseAnonKey: 'sb_publishable_aj-7AiZPM_up0bLiuNsvZQ_k3SvieCW',  // Supabase → Project Settings → API keys → anon / publishable key
};
