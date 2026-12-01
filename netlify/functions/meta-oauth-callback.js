exports.handler = async (event) => {
  if (event.httpMethod !== "GET") return { statusCode: 405, headers: { Allow: "GET" }, body: "Method not allowed" };
  const { META_APP_ID, META_APP_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SITE_URL } = process.env;
  const q = event.queryStringParameters || {};
  const redirectUri = `${SITE_URL.replace(/\/$/, "")}/api/meta/callback`;
  const cookies = event.headers.cookie || event.headers.Cookie || "";
  const rawCookie = cookies.split(";").map(s => s.trim()).find(s => s.startsWith("meta_oauth_state="));
  const stateCookie = rawCookie ? rawCookie.slice("meta_oauth_state=".length) : "";
  let stateData;
  try { stateData = JSON.parse(Buffer.from(stateCookie, "base64url").toString("utf8")); } catch { stateData = null; }
  const clearCookie = "meta_oauth_state=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0";
  if (q.error || !q.code || !q.state || !stateData || q.state !== stateData.state) return { statusCode: 302, headers: { Location: `${SITE_URL}/?meta_connect=failed`, "Set-Cookie": clearCookie }, body: "" };
  if (!META_APP_ID || !META_APP_SECRET || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return { statusCode: 500, headers: { "Set-Cookie": clearCookie }, body: "Missing server configuration" };
  const tokenUrl = new URL("https://graph.facebook.com/v24.0/oauth/access_token");
  tokenUrl.searchParams.set("client_id", META_APP_ID);
  tokenUrl.searchParams.set("client_secret", META_APP_SECRET);
  tokenUrl.searchParams.set("redirect_uri", redirectUri);
  tokenUrl.searchParams.set("code", q.code);
  const tokenRes = await fetch(tokenUrl);
  if (!tokenRes.ok) return { statusCode: 302, headers: { Location: `${SITE_URL}/?meta_connect=failed`, "Set-Cookie": clearCookie }, body: "" };
  const tokenData = await tokenRes.json();
  if (!tokenData.access_token) return { statusCode: 302, headers: { Location: `${SITE_URL}/?meta_connect=failed`, "Set-Cookie": clearCookie }, body: "" };
  const dbRes = await fetch(`${SUPABASE_URL}/rest/v1/meta_connections`, {
    method: "POST",
    headers: { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ owner_user_id: stateData.userId, access_token: tokenData.access_token, token_type: tokenData.token_type || "bearer", connected_at: new Date().toISOString() })
  });
  if (!dbRes.ok) return { statusCode: 302, headers: { Location: `${SITE_URL}/?meta_connect=failed`, "Set-Cookie": clearCookie }, body: "" };
  return { statusCode: 302, headers: { Location: `${SITE_URL}/?meta_connect=success`, "Set-Cookie": clearCookie }, body: "" };
};
