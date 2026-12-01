const crypto = require("crypto");

exports.handler = async (event) => {
  if (event.httpMethod !== "GET") return { statusCode: 405, headers: { Allow: "GET" }, body: "Method not allowed" };
  const { META_APP_ID, SUPABASE_URL, SUPABASE_ANON_KEY, SITE_URL } = process.env;
  if (!META_APP_ID || !SUPABASE_URL || !SUPABASE_ANON_KEY || !SITE_URL) return { statusCode: 500, body: "Missing environment configuration" };
  const auth = event.headers.authorization || event.headers.Authorization || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return { statusCode: 401, body: "Sign in to your Siddhi Realty account first." };
  const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
  if (!userRes.ok) return { statusCode: 401, body: "Supabase session is invalid." };
  const user = await userRes.json();
  const state = crypto.randomBytes(24).toString("hex");
  const statePayload = Buffer.from(JSON.stringify({ state, userId: user.id })).toString("base64url");
  const cookie = `meta_oauth_state=${statePayload}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600`;
  const redirectUri = `${SITE_URL.replace(/\/$/, "")}/api/meta/callback`;
  const url = new URL("https://www.facebook.com/v24.0/dialog/oauth");
  url.searchParams.set("client_id", META_APP_ID);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", "public_profile");
  return { statusCode: 302, headers: { Location: url.toString(), "Set-Cookie": cookie }, body: "" };
};
