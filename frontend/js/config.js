// ==========================================
// CONFIGURATION PUBLIQUE DU FRONTEND
// ==========================================
// Ces valeurs sont PUBLIQUES (elles finissent dans le navigateur) : c'est normal.
// La clé "anon" de Supabase est faite pour ça, la sécurité vient des règles RLS
// de supabase/schema.sql. Ne mets JAMAIS ici la clé "service_role".
// Supabase > Project Settings > API : "Project URL" et "anon public".

window.NUTRI_CONFIG = {
    SUPABASE_URL: "https://votre-projet.supabase.co",
    SUPABASE_ANON_KEY: "votre_cle_anon_publique",
    API_BASE: "https://nutri-ia-campus.onrender.com/api",

    // Version du texte de consentement : à changer si la page confidentialité change,
    // pour redemander l'accord des utilisateurs.
    VERSION_CONSENTEMENT: "2026-12-01",
};
