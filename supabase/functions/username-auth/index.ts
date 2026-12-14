import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const pepper = Deno.env.get("USERNAME_AUTH_PEPPER");
  if (!url || !anonKey || !serviceKey || !pepper) return json({ error: "إعدادات الخادم غير مكتملة." }, 503);

  let body: { action?: string; username?: string; passcode?: string; signupCode?: string };
  try { body = await req.json(); } catch { return json({ error: "طلب غير صالح." }, 400); }

  const username = String(body.username || "").trim().normalize("NFKC").toLocaleLowerCase();
  const passcode = String(body.passcode || "");
  if (!/^[\p{L}\p{N}_.-]{3,30}$/u.test(username) || passcode.length < 10 || passcode.length > 128) {
    return json({ error: "تحققي من اسم المستخدم (3–30 حرفًا) ورمز الدخول (10 أحرف على الأقل)." }, 400);
  }
  if (body.action !== "login" && body.action !== "register") return json({ error: "عملية غير معروفة." }, 400);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const lookupHash = await sha256(username + ":" + pepper);
  const { count } = await admin.from("username_auth_attempts")
    .select("*", { count: "exact", head: true })
    .eq("lookup_hash", lookupHash)
    .gte("created_at", new Date(Date.now() - 15 * 60 * 1000).toISOString());
  if ((count || 0) >= 8) return json({ error: "محاولات كثيرة. انتظري قليلًا ثم حاولي مجددًا." }, 429);
  await admin.from("username_auth_attempts").insert({ lookup_hash: lookupHash });

  const email = "u_" + lookupHash.slice(0, 40) + "@rowad.invalid";
  const publicClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });

  if (body.action === "register") {
    const expectedCode = Deno.env.get("ROWAD_SIGNUP_CODE");
    if (!expectedCode || !body.signupCode || body.signupCode !== expectedCode) {
      return json({ error: "رمز إنشاء الحساب غير صحيح أو لم يُضبط بعد." }, 403);
    }
    const { error: createError } = await admin.auth.admin.createUser({
      email,
      password: passcode,
      email_confirm: true,
      user_metadata: { username, auth_method: "username" },
    });
    if (createError) return json({ error: "تعذر إنشاء الحساب. قد يكون اسم المستخدم مستخدمًا بالفعل." }, 409);
  }

  const { data, error } = await publicClient.auth.signInWithPassword({ email, password: passcode });
  if (error || !data.session) return json({ error: "اسم المستخدم أو رمز الدخول غير صحيح." }, 401);
  return json({ session: data.session, user: { id: data.user.id, username } });
});
