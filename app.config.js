const appJson = require('./app.json');

// For production/store builds, set EAS Secrets (eas secret:create) or use .env (gitignored).
module.exports = {
  expo: {
    ...appJson.expo,
    plugins: [...(appJson.expo.plugins || []), 'expo-asset'].filter((p, i, a) => a.indexOf(p) === i),
    extra: {
      SPOTIFY_CLIENT_ID: process.env.SPOTIFY_CLIENT_ID || 'd3208cafd5c645ed9fd4eb9ec057ffef',
      SPOTIFY_CLIENT_SECRET: process.env.SPOTIFY_CLIENT_SECRET || 'f82c803e37504044b2d1a25aa8f17f7a',
      EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://jrgjdsolvoqcedzllwkg.supabase.co',
      EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_7GVzdX4tVD2HL7Zzyz33ew_5jHYPQC2',
    },
  },
};
