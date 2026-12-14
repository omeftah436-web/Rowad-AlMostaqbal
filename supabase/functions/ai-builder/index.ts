import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const schema = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING" },
    questions: { type: "ARRAY", items: { type: "STRING" } },
    roles: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING" }, permissions: { type: "ARRAY", items: { type: "STRING" } } }, required: ["name", "permissions"] } },
    pages: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING" }, purpose: { type: "STRING" }, roles: { type: "ARRAY", items: { type: "STRING" } } }, required: ["name", "purpose", "roles"] } },
    tables: { type: "ARRAY", items: { type: "OBJECT", properties: { name: { type: "STRING" }, fields: { type: "ARRAY", items: { type: "STRING" } }, relationships: { type: "ARRAY", items: { type: "STRING" } } }, required: ["name", "fields", "relationships"] } },
    tests: { type: "ARRAY", items: { type: "STRING" } },
    files: { type: "ARRAY", items: { type: "OBJECT", properties: { path: { type: "STRING" }, language: { type: "STRING" }, content: { type: "STRING" } }, required: ["path", "language", "content"] } }
  },
  required: ["summary", "questions", "roles", "pages", "tables", "tests", "files"]
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "سجّلي الدخول أولًا لتشغيل المحرك." }, 401);
  if (!geminiKey) return json({ error: "لم تتم إضافة GEMINI_API_KEY إلى أسرار Supabase بعد." }, 503);

  const client = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError || !userData.user) return json({ error: "جلسة الدخول غير صالحة. سجّلي الدخول مجددًا." }, 401);

  let body: { name?: string; type?: string; brief?: string };
  try { body = await req.json(); } catch { return json({ error: "بيانات الطلب غير صالحة." }, 400); }
  const name = String(body.name || "مشروع جديد").trim().slice(0, 120);
  const type = String(body.type || "").trim().slice(0, 100);
  const brief = String(body.brief || "").trim();
  if (brief.length < 30 || brief.length > 12000) return json({ error: "اكتبي وصفًا بين 30 و12000 حرف." }, 400);

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await client.from("workspace_generations")
    .select("*", { count: "exact", head: true }).gte("created_at", since);
  if (countError) return json({ error: "شغّلي ترحيل قاعدة بيانات محرك البناء أولًا." }, 503);
  if ((count || 0) >= 10) return json({ error: "وصلتِ إلى الحد التجريبي: 10 عمليات بناء خلال 24 ساعة." }, 429);

  const prompt = `أنت مهندس برمجيات خبير. حلّل طلب بناء منظومة ثم أنشئ مخططًا أوليًا وملفات مصدر قابلة للمراجعة.
اسم المشروع: ${name}
النوع: ${type}
وصف المستخدم:
${brief}

قواعد إلزامية:
- أخرج JSON مطابقًا للمخطط فقط.
- اجعل الواجهات عربية RTL ومتجاوبة.
- اقترح فصل بيانات كل عميل/مدرسة وصلاحيات أقل امتيازًا.
- لا تضع كلمات مرور أو مفاتيح أو بيانات أشخاص حقيقية.
- لا تنفذ أوامر قاعدة بيانات ولا تفترض الموافقة على migrations.
- أنشئ ملفات مشروع أولية عملية، بحد أقصى 8 ملفات، كل ملف بحد أقصى 18000 حرف.
- استخدم مسارات نسبية آمنة تبدأ بـ generated/ ولا تستخدم .. أو مسارات مطلقة.
- أدرج اختبارات مقترحة ومواطن تحتاج إلى توضيح ضمن questions.
- لا تدّع أن الكود مختبر أو منشور.`;

  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: schema, temperature: 0.2, maxOutputTokens: 8192 }
    })
  });
  if (!response.ok) {
    const details = await response.text();
    return json({ error: "تعذر على مزوّد الذكاء الاصطناعي إكمال الطلب.", providerStatus: response.status, details: details.slice(0, 500) }, 502);
  }
  const payload = await response.json();
  const raw = payload?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("");
  let result;
  try { result = JSON.parse(raw); } catch { return json({ error: "وصل رد غير مكتمل من النموذج. أعيدي المحاولة بوصف أقصر." }, 502); }

  if (!Array.isArray(result.files) || result.files.length > 8) return json({ error: "مخرجات الملفات تجاوزت الحدود الآمنة." }, 502);
  for (const file of result.files) {
    if (typeof file.path !== "string" || !file.path.startsWith("generated/") || file.path.includes("..") || file.path.startsWith("/") || typeof file.content !== "string" || file.content.length > 18000) {
      return json({ error: "رفضنا ملفًا لأن مساره أو حجمه غير آمن." }, 502);
    }
  }

  const { data: saved, error: saveError } = await client.from("workspace_generations").insert({
    owner_id: userData.user.id, project_name: name, project_type: type, brief, result
  }).select("id,created_at").single();
  if (saveError) return json({ error: "تم التوليد لكن تعذر حفظ النسخة في السحابة." }, 500);

  if (result.files.length) {
    const rows = result.files.map((f: { path: string; language: string; content: string }) => ({
      owner_id: userData.user!.id, generation_id: saved.id, file_path: f.path, language: f.language, content: f.content
    }));
    const { error: filesError } = await client.from("workspace_generated_files").insert(rows);
    if (filesError) return json({ error: "تم حفظ المواصفات، لكن تعذر حفظ بعض الملفات." }, 500);
  }
  return json({ id: saved.id, createdAt: saved.created_at, result });
});
