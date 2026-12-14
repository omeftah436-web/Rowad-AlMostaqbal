const STATUSES = ["فكرة جديدة","قيد التطوير","قيد الاختبار","في المعرض","جاهزة للبيع","قيد التسليم","تم التسليم"];
const KEY = "rowad_future_products_v1", LOG_KEY = "rowad_future_activity_v1";
const $ = id => document.getElementById(id);
const safeRead = (key, fallback) => { try { const value = JSON.parse(localStorage.getItem(key)); return value ?? fallback; } catch { return fallback; } };
let products = [];
let activities = [];
let currentUser = null;
let cloudReady = false;
let activeView = "dashboard";
let authMode = "login";
let lastGeneratedResult = null;
const dateLabel = value => value ? new Date(value + "T00:00:00").toLocaleDateString("ar-LY") : "—";
const nowLabel = () => new Date().toLocaleString("ar-LY",{dateStyle:"medium",timeStyle:"short"});
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const statusClass = status => ({ "قيد التطوير":"s-progress","قيد الاختبار":"s-test","في المعرض":"s-showcase","جاهزة للبيع":"s-ready","قيد التسليم":"s-delivery","تم التسليم":"s-ready" }[status] || "");
async function save(){
 localStorage.setItem(KEY,JSON.stringify(products));
 localStorage.setItem(LOG_KEY,JSON.stringify(activities));
 if(!cloudReady||!currentUser||!window.rowadSupabase)return;
 const client=window.rowadSupabase;
 const rows=products.map(p=>({id:p.id,owner_id:currentUser.id,name:p.name,description:p.description||"",status:p.status,version:p.version||"1.0.0",preview_url:p.link||"",client_name:p.client||"",agreement_date:p.date||null,notes:p.notes||"",updated_at:p.updatedAt||new Date().toISOString()}));
 const logs=activities.filter(a=>a.id).map(a=>({id:a.id,owner_id:currentUser.id,message:a.message}));
 if(rows.length){const {error}=await client.from("workspace_products").upsert(rows);if(error)throw error;}
 if(logs.length){const {error}=await client.from("workspace_activity").upsert(logs);if(error)throw error;}
}
async function log(message){activities.unshift({id:crypto.randomUUID(),message,time:nowLabel()});activities=activities.slice(0,60);try{await save();}catch(error){console.error(error);toast("تعذر مزامنة التحديث");}}
function toast(message){ const el=$("toast"); el.textContent=message; el.classList.add("show"); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove("show"),2600); }
function fillStatuses(){ $("product-status").innerHTML=STATUSES.map(s=>`<option>${s}</option>`).join(""); $("status-filter").innerHTML='<option value="">كل الحالات</option>'+STATUSES.map(s=>`<option>${s}</option>`).join(""); }
function card(p){return `<article class="product-card"><div class="product-card-top"><div class="product-symbol">◇</div><span class="status ${statusClass(p.status)}">${escapeHtml(p.status)}</span></div><h3>${escapeHtml(p.name)}</h3><p class="product-desc">${escapeHtml(p.description || "لا يوجد وصف مضاف لهذه المنظومة بعد.")}</p><div class="product-meta"><span>الإصدار ${escapeHtml(p.version || "1.0.0")}</span><span>${escapeHtml(p.updated || "—")}</span></div><div class="card-actions"><button class="small-btn" data-edit="${p.id}">تعديل التفاصيل</button>${p.link?'<button class="small-btn" data-open="'+escapeHtml(p.id)+'">معاينة ↗</button>':""}<button class="small-btn" data-delete="${p.id}">حذف</button></div></article>`;}
function renderStats(){const count=s=>products.filter(p=>p.status===s).length; const items=[["إجمالي المنظومات",products.length,"▤","كل منتجاتك المسجلة"],["قيد التطوير",count("قيد التطوير"),"⚙","منظومات تعملين عليها"],["في المعرض",count("في المعرض"),"◇","منتجات معروضة"],["تم التسليم",count("تم التسليم"),"✓","عمليات تسليم مكتملة"]];$("stats").innerHTML=items.map(x=>`<div class="stat-card"><div class="stat-top"><span>${x[0]}</span><span class="stat-icon">${x[2]}</span></div><div class="stat-number">${x[1]}</div><div class="stat-foot">${x[3]}</div></div>`).join("");}
function renderActivity(target){$(target).innerHTML=activities.length?activities.slice(0,target==="full-activity"?60:5).map(a=>`<div class="activity-item"><span class="activity-mark">↗</span><div><b>${escapeHtml(a.message)}</b><small>${escapeHtml(a.time)}</small></div></div>`).join():'<div class="empty"><span>◷</span><h3>لا توجد تحديثات حتى الآن</h3><p>سيظهر نشاطك هنا عند إضافة منظومة أو تعديلها.</p></div>';}
function render(){renderStats();$("recent-products").innerHTML=products.slice(0,3).map(card).join("") || '<div class="empty" style="grid-column:1/-1"><span>◇</span><h3>ابدئي بأول منظومة</h3><p>أضيفي فكرة جديدة لتظهر هنا.</p><button class="primary-btn" data-new>＋ منظومة جديدة</button></div>'; const query=($("search").value||"").trim().toLowerCase(),status=$("status-filter").value; const filtered=products.filter(p=>(!status||p.status===status)&&(!query||(p.name+" "+p.description).toLowerCase().includes(query))); $("all-products").innerHTML=filtered.map(card).join(""); $("empty-products").classList.toggle("hidden",filtered.length>0); const shown=products.filter(p=>["في المعرض","جاهزة للبيع"].includes(p.status)); $("showcase-products").innerHTML=shown.map(card).join(""); $("empty-showcase").classList.toggle("hidden",shown.length>0); const clients=products.filter(p=>p.client||["قيد التسليم","تم التسليم"].includes(p.status)); $("clients-table").innerHTML=clients.map(p=>`<tr><td><b>${escapeHtml(p.name)}</b></td><td>${escapeHtml(p.client||"لم يحدد بعد")}</td><td>${escapeHtml(dateLabel(p.date))}</td><td><span class="status ${statusClass(p.status)}">${escapeHtml(p.status)}</span></td><td>${escapeHtml(p.notes||"—")}</td><td><button class="small-btn" data-guide="${escapeHtml(p.id)}">إنشاء دليل التسليم ↗</button></td></tr>`).join(""); $("empty-clients").classList.toggle("hidden",clients.length>0); $("pipeline").innerHTML=STATUSES.slice(0,4).map(s=>`<div class="pipe-item"><div class="pipe-num">${products.filter(p=>p.status===s).length}</div><div class="pipe-label">${s}</div></div>`).join(""); renderActivity("recent-activity");renderActivity("full-activity");}
function showView(view){activeView=view;document.querySelectorAll(".view").forEach(v=>v.classList.add("hidden"));$(view+"-view").classList.remove("hidden");document.querySelectorAll(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.view===view));const titles={builder:["المطوّر الذكي","بناء منظومة جديدة"],dashboard:["مرحبًا بك في روّاد المستقبل","نظرة عامة"],products:["منظوماتي","إدارة المنتجات"],showcase:["معرض المنظومات","المعرض"],clients:["العملاء والتسليم","العملاء"],activity:["سجل التطوير","سجل التطوير"]};$("page-title").textContent=titles[view][0];$("crumb").textContent=titles[view][1];}
function openForm(id){const p=products.find(x=>x.id===id);$("product-form").reset();$("product-id").value=p?.id||"";$("dialog-title").textContent=p?"تعديل بيانات المنظومة":"إضافة منظومة جديدة";$("product-name").value=p?.name||"";$("product-description").value=p?.description||"";$("product-status").value=p?.status||STATUSES[0];$("product-version").value=p?.version||"1.0.0";$("product-link").value=p?.link||"";$("product-client").value=p?.client||"";$("product-date").value=p?.date||"";$("product-notes").value=p?.notes||"";$("product-dialog").showModal();}
function closeForm(){$("product-dialog").close();}
async function saveForm(event){event.preventDefault();const id=$("product-id").value;const item={id:id||crypto.randomUUID(),name:$("product-name").value.trim(),description:$("product-description").value.trim(),status:$("product-status").value,version:$("product-version").value.trim()||"1.0.0",link:$("product-link").value.trim(),client:$("product-client").value.trim(),date:$("product-date").value,notes:$("product-notes").value.trim(),updated:dateLabel(new Date().toISOString().slice(0,10)),updatedAt:new Date().toISOString()};if(!item.name)return;const index=products.findIndex(p=>p.id===id);if(index>=0){products[index]=item;log("تم تحديث بيانات منظومة: "+item.name);}else{products.unshift(item);log("تمت إضافة منظومة جديدة: "+item.name);}try{await save();closeForm();render();toast(index>=0?"تم حفظ التعديلات":"أضيفت المنظومة بنجاح");}catch(error){console.error(error);toast("تعذر الحفظ السحابي: "+(error.message||"تحققي من الاتصال"));}}
document.addEventListener("click",async event=>{const nav=event.target.closest("[data-view]");if(nav)showView(nav.dataset.view);const go=event.target.closest("[data-goto]");if(go)showView(go.dataset.goto);if(event.target.closest("#add-top,#add-products,#empty-add")||event.target.closest("[data-new]"))openForm();const edit=event.target.closest("[data-edit]");if(edit)openForm(edit.dataset.edit);const del=event.target.closest("[data-delete]");if(del){const p=products.find(x=>x.id===del.dataset.delete);if(p&&confirm("هل تريدين حذف منظومة «"+p.name+"»؟")){products=products.filter(x=>x.id!==p.id);try{if(cloudReady&&window.rowadSupabase){const {error}=await window.rowadSupabase.from("workspace_products").delete().eq("id",p.id).eq("owner_id",currentUser.id);if(error)throw error;}await log("تم حذف منظومة: "+p.name);render();toast("تم حذف المنظومة");}catch(error){console.error(error);toast("تعذر حذف المنظومة من قاعدة البيانات");}}}const open=event.target.closest("[data-open]");if(open){const p=products.find(x=>x.id===open.dataset.open);if(p?.link)window.open(p.link,"_blank","noopener,noreferrer");}
 const guide=event.target.closest("[data-guide]");if(guide){const p=products.find(x=>x.id===guide.dataset.guide);if(p)openDeliveryGuide(p);}});
$("product-form").addEventListener("submit",saveForm);$("close-dialog").addEventListener("click",closeForm);$("cancel-dialog").addEventListener("click",closeForm);$("search").addEventListener("input",render);$("status-filter").addEventListener("change",render);
$("today").textContent=new Date().toLocaleDateString("ar-LY",{weekday:"long",day:"numeric",month:"long",year:"numeric"});fillStatuses();render();


function openCloudDialog(){
 const dialog=$("cloud-dialog");if(!dialog)return;
 $("cloud-message").textContent="";$("cloud-signout").classList.toggle("hidden",!currentUser);setAuthMode("login");dialog.showModal();
}
function setAuthMode(mode){
 authMode=mode;$("cloud-title").textContent=mode==="register"?"إنشاء الحساب الأول":"الدخول إلى مساحة العمل";
 $("cloud-submit").textContent=mode==="register"?"إنشاء الحساب ومزامنة البيانات":"دخول ومزامنة";
 $("cloud-mode-toggle").textContent=mode==="register"?"العودة إلى تسجيل الدخول":"إنشاء الحساب الأول";
 $("cloud-signup-wrap").classList.toggle("hidden",mode!=="register");$("cloud-signup-code").required=mode==="register";
 $("cloud-message").textContent=mode==="register"?"يتطلب إنشاء الحساب رمز التسجيل الذي تضبطينه في أسرار Supabase. لا ترسليه لأحد.":"أدخلي بيانات الحساب الذي أنشأتِه.";
}
async function loadCloudWorkspace(){
 const client=window.rowadSupabase;
 const [pResult,aResult]=await Promise.all([
  client.from("workspace_products").select("*").order("updated_at",{ascending:false}),
  client.from("workspace_activity").select("*").order("created_at",{ascending:false}).limit(60)
 ]);
 if(pResult.error)throw pResult.error;if(aResult.error)throw aResult.error;
 const remoteProducts=(pResult.data||[]).map(p=>({id:p.id,name:p.name,description:p.description||"",status:p.status,version:p.version||"1.0.0",link:p.preview_url||"",client:p.client_name||"",date:p.agreement_date||"",notes:p.notes||"",updated:dateLabel((p.updated_at||"").slice(0,10)),updatedAt:p.updated_at||""}));
 const pMap=new Map(remoteProducts.map(p=>[p.id,p]));
 for(const p of safeRead(KEY,[])){const remote=pMap.get(p.id);if(!remote||!p.updatedAt||Date.parse(p.updatedAt)>Date.parse(remote.updatedAt||""))pMap.set(p.id,p);}
 products=[...pMap.values()];
 const remoteActivities=(aResult.data||[]).map(a=>({id:a.id,message:a.message,time:a.created_at?new Date(a.created_at).toLocaleString("ar-LY"):nowLabel()}));
 const aMap=new Map(remoteActivities.map(a=>[a.id,a]));
 for(const a of safeRead(LOG_KEY,[]))if(!aMap.has(a.id))aMap.set(a.id,a);
 activities=[...aMap.values()].slice(0,60);
 await save();render();
}
function updateCloudIndicator(){
 const indicator=$("cloud-status"),button=$("cloud-account");
 if(indicator){indicator.textContent=cloudReady?"مزامنة سحابية مفعّلة":"حفظ محلي";indicator.classList.toggle("is-connected",cloudReady);}
 if(button)button.textContent=cloudReady?"الحساب متصل":"تفعيل المزامنة";
}
async function initCloudAuth(){
 updateCloudIndicator();if(!window.rowadSupabase)return;
 try{
  const {data,error}=await window.rowadSupabase.auth.getSession();if(error)throw error;
  if(data.session?.user){currentUser=data.session.user;cloudReady=true;await loadCloudWorkspace();}
 }catch(error){console.error("Cloud initialization:",error);cloudReady=false;currentUser=null;toast("تعذر تحميل المزامنة؛ بقيت البيانات المحلية متاحة.");}
 updateCloudIndicator();
}
$("cloud-account")?.addEventListener("click",openCloudDialog);
$("close-cloud-dialog")?.addEventListener("click",()=>$("cloud-dialog").close());
$("cloud-mode-toggle")?.addEventListener("click",()=>setAuthMode(authMode==="login"?"register":"login"));
$("cloud-form")?.addEventListener("submit",async event=>{
 event.preventDefault();const message=$("cloud-message"),submit=$("cloud-submit");
 if(!window.rowadSupabase){message.textContent="تعذر الاتصال بمكتبة Supabase. أعيدي تحميل الصفحة.";return;}
 const username=$("cloud-username").value.trim(),passcode=$("cloud-passcode").value,signupCode=$("cloud-signup-code").value;
 submit.disabled=true;message.textContent="جارٍ التحقق من الحساب…";
 try{
  const {data,error}=await window.rowadSupabase.functions.invoke("username-auth",{body:{action:authMode,username,passcode,signupCode}});
  if(error)throw error;if(!data?.session)throw new Error(data?.error||"لم تُرجع خدمة الدخول جلسة صالحة.");
  const {error:setError}=await window.rowadSupabase.auth.setSession(data.session);if(setError)throw setError;
  currentUser=data.session.user;cloudReady=true;await loadCloudWorkspace();updateCloudIndicator();$("cloud-dialog").close();toast("تم تسجيل الدخول وتفعيل المزامنة السحابية.");
 }catch(error){cloudReady=false;updateCloudIndicator();console.error("Username auth:",error);message.textContent=error.message||"تعذر تسجيل الدخول. تأكدي من نشر username-auth وتشغيل ترحيل قاعدة البيانات.";}
 finally{submit.disabled=false;}
});
$("cloud-signout")?.addEventListener("click",async()=>{
 if(!window.rowadSupabase)return;const {error}=await window.rowadSupabase.auth.signOut();
 if(error){$("cloud-message").textContent=error.message;return;}
 currentUser=null;cloudReady=false;updateCloudIndicator();$("cloud-dialog").close();toast("تم تسجيل الخروج. بقيت النسخة المحلية محفوظة على هذا الجهاز.");
});

function openDeliveryGuide(p, sharedView=false){
 const e=escapeHtml;
 const sections=[
 ["بيانات الدخول والرموز","تُسلَّم بيانات حساب الإدارة ورموز المستخدمين عبر قناة خاصة وآمنة. لا تُدرج الرموز السرية في نسخة دليل عامة أو مطبوعة."],
 ["شرح الإدارة","تعرّف الإدارة على لوحة التحكم، وإضافة المستخدمين، وإدارة الصفوف والمواد، ومراجعة سجلات العمل."],
 ["شرح المعلمات","يوضح هذا القسم طريقة دخول المعلمة، وتسجيل الحضور والغياب، وإدخال الدرجات والملاحظات وفق الصلاحيات."],
 ["التقارير والنتائج","شرح الوصول إلى التقارير ومراجعتها وطباعتها أو تصديرها عندما تكون هذه الوظائف متاحة."],
 ["إدارة الرموز","يمكن لمسؤول المنظومة طلب إيقاف رمز أو إعادة إصداره وفق آلية إدارة الحسابات المعتمدة."],
 ["الدعم والتحديثات","للدعم الفني أو طلب تحديث، يرجى التواصل مع الجهة المطوّرة وتحديد اسم المنظومة ووصف المشكلة."]
 ];
 const meta=[["اسم المنظومة",p.name],["الجهة المستلمة",p.client||"المدرسة المستلمة"],["الإصدار",p.version||"1.0.0"],["تاريخ الاتفاق",dateLabel(p.date)],["رابط المنظومة",p.link||"يُضاف بعد النشر"]];
 const sharePayload=btoa(unescape(encodeURIComponent(JSON.stringify({name:p.name,client:p.client||"",version:p.version||"1.0.0",date:p.date||"",link:p.link||""}))));
 const shareUrl=location.origin+location.pathname+"#delivery="+encodeURIComponent(sharePayload);
 const html='<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>دليل التسليم</title><style>*{box-sizing:border-box}body{margin:0;background:#f2f8fb;color:#173b50;font-family:Arial,Tahoma,sans-serif;line-height:1.9}.wrap{max-width:900px;margin:35px auto;padding:0 18px}.hero{background:linear-gradient(120deg,#073b5b,#087eae,#19a9c5);color:#fff;padding:34px;border-radius:22px}.tag{display:inline-block;background:#ffffff22;padding:4px 12px;border-radius:30px;font-size:12px}.hero h1{font-size:30px;margin:14px 0 4px}.hero p{color:#d8f4fa;margin:0}.meta,.section{background:#fff;border:1px solid #dcebf1;border-radius:16px;padding:22px;margin-top:16px}.meta-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}.meta small{display:block;color:#77909d}.section h2{font-size:18px;color:#087eae;margin:0 0 8px}.section p{margin:0;color:#536f7e}.notice{background:#fff8e8;border:1px solid #f0dfb7;border-radius:12px;padding:14px;margin-top:16px;color:#795e26;font-size:13px}.actions{display:flex;gap:10px;margin:18px 0}.actions button{border:0;border-radius:10px;padding:11px 18px;background:#087eae;color:#fff;font-weight:bold;cursor:pointer}.actions .plain{background:#e4f3f8;color:#17617e}footer{text-align:center;color:#8299a5;padding:24px;font-size:12px}@media(max-width:600px){.hero{padding:24px}.hero h1{font-size:23px}.meta-grid{grid-template-columns:1fr}}@media print{body{background:#fff}.wrap{margin:0 auto}.actions{display:none}.hero,.meta,.section{break-inside:avoid;box-shadow:none}}</style></head><body><main class="wrap"><header class="hero"><span class="tag">روّاد المستقبل · دليل التسليم</span><h1>مرحبًا بكم في منظومتكم</h1><p>دليل إرشادي مبسّط للبدء والاستخدام اليومي.</p></header><section class="meta"><div class="meta-grid">'+meta.map(x=>'<div><small>'+e(x[0])+'</small><b>'+e(x[1])+'</b></div>').join("")+'</div></section>'+sections.map((s,i)=>'<section class="section"><h2>'+(i+1)+'. '+e(s[0])+'</h2><p>'+e(s[1])+'</p></section>').join("")+'<div class="notice"><b>تنبيه أمني:</b> هذا الدليل لا يحتوي بيانات دخول أو رموزًا فعلية. تُسلَّم تلك البيانات بشكل منفصل وآمن بعد تجهيز حسابات المدرسة.</div><div class="actions"><button onclick="window.print()">طباعة / حفظ PDF</button><a class="plain" href="https://wa.me/?text='+encodeURIComponent('دليل تسليم المنظومة: '+shareUrl)+'" target="_blank">إرسال عبر واتساب</a><button class="plain" onclick="navigator.clipboard.writeText(location.href).then(()=>alert(&quot;تم نسخ رابط الدليل&quot;))">نسخ رابط الدليل</button><button class="plain" onclick="window.close()">إغلاق الدليل</button></div><footer>روّاد المستقبل · نصنع الأفكار، ونبني بها الغد</footer></main></body></html>';
 const tab=sharedView?window:window.open("","_blank");
 if(!tab){toast("اسمحي بالنوافذ المنبثقة لإنشاء الدليل");return;}
 tab.document.open();tab.document.write(html);tab.document.close();
}

async function analyzeBrief(){
 const name=$("builder-name").value.trim()||"مشروع جديد";
 const type=$("builder-type").value;
 const brief=$("builder-brief").value.trim();
 if(brief.length<30){toast("اكتبي وصفًا أوضح للفكرة، 30 حرفًا على الأقل.");$("builder-brief").focus();return;}
 if(!cloudReady||!window.rowadSupabase){toast("سجّلي الدخول أولًا لتشغيل محرك البناء السحابي.");openCloudDialog();return;}
 const button=$("analyze-brief"),result=$("spec-result");
 button.disabled=true;button.textContent="يجري تحليل الفكرة وبناء الملفات…";
 result.classList.remove("hidden");
 result.innerHTML='<div class="panel-head"><div><h3>محرك البناء الذكي</h3><p>يجري إرسال الوصف إلى الخادم الآمن…</p></div><span class="status s-progress">قيد التنفيذ</span></div>';
 try{
  const {data,error}=await window.rowadSupabase.functions.invoke("ai-builder",{body:{name,type,brief}});
  if(error)throw error;
  if(!data||data.error)throw new Error(data?.error||"لم يصل رد صالح من محرك البناء.");
  lastGeneratedResult=data;renderGeneratedProject(data,name,type);
  await log("تم توليد مسودة ملفات مشروع: "+name);
 }catch(error){
  console.error("AI builder:",error);
  result.innerHTML='<div class="builder-notice"><strong>تعذر إكمال البناء</strong><p>'+escapeHtml(error.message||"تحققي من نشر دالة ai-builder وترحيل قاعدة البيانات وإضافة GEMINI_API_KEY إلى أسرار Supabase.")+'</p></div>';
  toast("لم يكتمل التوليد؛ راجعي إعدادات المحرك.");
 }finally{button.disabled=false;button.textContent="حلّل الفكرة وولّد ملفات المشروع بالذكاء الاصطناعي ←";}
}
function renderGeneratedProject(payload,name,type){
 const r=payload.result||{},files=Array.isArray(r.files)?r.files:[];
 const list=items=>Array.isArray(items)&&items.length?'<ul>'+items.map(x=>'<li>'+escapeHtml(typeof x==="string"?x:(x.name||JSON.stringify(x)))+'</li>').join("")+'</ul>':'<p>لم يحدد النموذج عناصر هنا.</p>';
 const blocks=items=>Array.isArray(items)&&items.length?items.map(item=>'<div class="generated-block"><h4>'+escapeHtml(item.name||"عنصر")+'</h4><p>'+escapeHtml(item.purpose||"")+'</p>'+list(item.permissions||item.roles||item.fields)+'</div>').join(""):'<p>لا توجد عناصر مقترحة.</p>';
 let markup='<div class="panel-head"><div><h3>مخرجات البناء الذكي</h3><p>مسودة مولّدة تحتاج مراجعة واختبارًا قبل اعتمادها.</p></div><span class="status s-progress">مسودة مولّدة</span></div>';
 markup+='<h2>'+escapeHtml(name)+'</h2><p class="spec-type">'+escapeHtml(type)+'</p><div class="generated-summary">'+escapeHtml(r.summary||"ملخص المشروع")+'</div>';
 markup+='<div class="generated-grid"><section class="generated-block"><h4>الأدوار والصلاحيات</h4>'+blocks(r.roles)+'</section><section class="generated-block"><h4>الصفحات</h4>'+blocks(r.pages)+'</section><section class="generated-block"><h4>جداول البيانات والعلاقات</h4>'+blocks(r.tables)+'</section><section class="generated-block"><h4>اختبارات مقترحة</h4>'+list(r.tests)+'</section></div>';
 markup+='<section class="generated-block"><h4>أسئلة تحتاج إجابة قبل اعتماد التصميم</h4>'+list(r.questions)+'</section>';
 markup+='<div class="panel-head" style="margin-top:18px"><div><h3>ملفات المشروع ('+files.length+')</h3><p>يمكن تنزيل الملفات ومراجعتها. لا تُنفّذ تلقائيًا.</p></div><button class="secondary-btn" id="download-project-bundle">تنزيل حزمة JSON</button></div>';
 markup+='<div class="generated-files">'+files.map((file,i)=>'<details class="generated-file"><summary><code>'+escapeHtml(file.path)+'</code> · '+escapeHtml(file.language||"text")+'</summary><pre class="generated-code">'+escapeHtml(file.content)+'</pre><button class="small-btn" data-download-file="'+i+'">تنزيل هذا الملف</button></details>').join("")+'</div>';
 const preview=files.find(file=>/\.html?$/i.test(file.path));
 if(preview)markup+='<h4>معاينة آمنة للواجهة (من دون تشغيل JavaScript)</h4><iframe id="generated-preview" class="generated-preview" sandbox="" title="معاينة HTML آمنة"></iframe>';
 markup+='<div class="builder-notice"><strong>قبل التسليم أو النشر</strong><p>راجعي الصلاحيات والبيانات، واختبري الملفات ببيانات وهمية. لم تُنفّذ أي تغييرات في قاعدة البيانات ولم يُنشر هذا المشروع.</p></div>';
 $("spec-result").innerHTML=markup;
 if(preview){const frame=$("generated-preview");if(frame)frame.srcdoc=preview.content;}
 $("spec-result").classList.remove("hidden");$("spec-result").scrollIntoView({behavior:"smooth",block:"start"});
}
function downloadGeneratedFile(index){
 const file=lastGeneratedResult?.result?.files?.[index];if(!file)return;
 downloadText(file.path.split("/").pop()||"generated-file.txt",file.content,"text/plain;charset=utf-8");
}
function downloadText(filename,content,mime){
 const blob=new Blob([content],{type:mime}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=filename;a.style.display="none";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
document.addEventListener("click",event=>{
 const fileButton=event.target.closest("[data-download-file]");
 if(fileButton)downloadGeneratedFile(Number(fileButton.dataset.downloadFile));
 if(event.target.closest("#download-project-bundle")&&lastGeneratedResult)downloadText("rowad-project-package.json",JSON.stringify(lastGeneratedResult.result,null,2),"application/json;charset=utf-8");
});
$("analyze-brief").addEventListener("click",analyzeBrief);

// يبدأ التطبيق محليًا، وتُفعّل المزامنة فقط بعد جلسة دخول صحيحة.
products=safeRead(KEY,[]);
activities=safeRead(LOG_KEY,[]);
currentUser=null;
cloudReady=false;
render();
initCloudAuth();

(function(){
 const match=location.hash.match(/^#delivery=(.+)$/);
 if(!match)return;
 try{
  const data=JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(match[1])))));
  if(data&&data.name)openDeliveryGuide(data,true);
 }catch(error){console.error("تعذر فتح رابط الدليل",error);}
})();
