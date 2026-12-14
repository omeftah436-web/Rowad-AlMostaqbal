const STATUSES = ["فكرة جديدة","قيد التطوير","قيد الاختبار","في المعرض","جاهزة للبيع","قيد التسليم","تم التسليم"];
const KEY = "rowad_future_products_v1", LOG_KEY = "rowad_future_activity_v1";
const $ = id => document.getElementById(id);
const safeRead = (key, fallback) => { try { const value = JSON.parse(localStorage.getItem(key)); return value ?? fallback; } catch { return fallback; } };
let products = [];
let activities = [];
let currentUser = null;
let cloudReady = false;
let activeView = "dashboard";
const dateLabel = value => value ? new Date(value + "T00:00:00").toLocaleDateString("ar-LY") : "—";
const nowLabel = () => new Date().toLocaleString("ar-LY",{dateStyle:"medium",timeStyle:"short"});
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const statusClass = status => ({ "قيد التطوير":"s-progress","قيد الاختبار":"s-test","في المعرض":"s-showcase","جاهزة للبيع":"s-ready","قيد التسليم":"s-delivery","تم التسليم":"s-ready" }[status] || "");
async function save(){
 localStorage.setItem(KEY,JSON.stringify(products));
 localStorage.setItem(LOG_KEY,JSON.stringify(activities));
 if(!cloudReady||!currentUser||!window.rowadSupabase)return;
 const client=window.rowadSupabase;
 const rows=products.map(p=>({id:p.id,owner_id:currentUser.id,name:p.name,description:p.description||"",status:p.status,version:p.version||"1.0.0",preview_url:p.link||"",client_name:p.client||"",agreement_date:p.date||null,notes:p.notes||"",updated_at:new Date().toISOString()}));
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
async function saveForm(event){event.preventDefault();const id=$("product-id").value;const item={id:id||crypto.randomUUID(),name:$("product-name").value.trim(),description:$("product-description").value.trim(),status:$("product-status").value,version:$("product-version").value.trim()||"1.0.0",link:$("product-link").value.trim(),client:$("product-client").value.trim(),date:$("product-date").value,notes:$("product-notes").value.trim(),updated:dateLabel(new Date().toISOString().slice(0,10))};if(!item.name)return;const index=products.findIndex(p=>p.id===id);if(index>=0){products[index]=item;log("تم تحديث بيانات منظومة: "+item.name);}else{products.unshift(item);log("تمت إضافة منظومة جديدة: "+item.name);}try{await save();closeForm();render();toast(index>=0?"تم حفظ التعديلات":"أضيفت المنظومة بنجاح");}catch(error){console.error(error);toast("تعذر الحفظ السحابي: "+(error.message||"تحققي من الاتصال"));}}
document.addEventListener("click",async event=>{const nav=event.target.closest("[data-view]");if(nav)showView(nav.dataset.view);const go=event.target.closest("[data-goto]");if(go)showView(go.dataset.goto);if(event.target.closest("#add-top,#add-products,#empty-add")||event.target.closest("[data-new]"))openForm();const edit=event.target.closest("[data-edit]");if(edit)openForm(edit.dataset.edit);const del=event.target.closest("[data-delete]");if(del){const p=products.find(x=>x.id===del.dataset.delete);if(p&&confirm("هل تريدين حذف منظومة «"+p.name+"»؟")){products=products.filter(x=>x.id!==p.id);try{if(cloudReady&&window.rowadSupabase){const {error}=await window.rowadSupabase.from("workspace_products").delete().eq("id",p.id).eq("owner_id",currentUser.id);if(error)throw error;}await log("تم حذف منظومة: "+p.name);render();toast("تم حذف المنظومة");}catch(error){console.error(error);toast("تعذر حذف المنظومة من قاعدة البيانات");}}}const open=event.target.closest("[data-open]");if(open){const p=products.find(x=>x.id===open.dataset.open);if(p?.link)window.open(p.link,"_blank","noopener,noreferrer");}
 const guide=event.target.closest("[data-guide]");if(guide){const p=products.find(x=>x.id===guide.dataset.guide);if(p)openDeliveryGuide(p);}});
$("product-form").addEventListener("submit",saveForm);$("close-dialog").addEventListener("click",closeForm);$("cancel-dialog").addEventListener("click",closeForm);$("search").addEventListener("input",render);$("status-filter").addEventListener("change",render);
$("today").textContent=new Date().toLocaleDateString("ar-LY",{weekday:"long",day:"numeric",month:"long",year:"numeric"});fillStatuses();render();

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
 const html='<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>دليل التسليم</title><style>*{box-sizing:border-box}body{margin:0;background:#f2f8fb;color:#173b50;font-family:Arial,Tahoma,sans-serif;line-height:1.9}.wrap{max-width:900px;margin:35px auto;padding:0 18px}.hero{background:linear-gradient(120deg,#073b5b,#087eae,#19a9c5);color:#fff;padding:34px;border-radius:22px}.tag{display:inline-block;background:#ffffff22;padding:4px 12px;border-radius:30px;font-size:12px}.hero h1{font-size:30px;margin:14px 0 4px}.hero p{color:#d8f4fa;margin:0}.meta,.section{background:#fff;border:1px solid #dcebf1;border-radius:16px;padding:22px;margin-top:16px}.meta-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}.meta small{display:block;color:#77909d}.section h2{font-size:18px;color:#087eae;margin:0 0 8px}.section p{margin:0;color:#536f7e}.notice{background:#fff8e8;border:1px solid #f0dfb7;border-radius:12px;padding:14px;margin-top:16px;color:#795e26;font-size:13px}.actions{display:flex;gap:10px;margin:18px 0}.actions button{border:0;border-radius:10px;padding:11px 18px;background:#087eae;color:#fff;font-weight:bold;cursor:pointer}.actions .plain{background:#e4f3f8;color:#17617e}footer{text-align:center;color:#8299a5;padding:24px;font-size:12px}@media(max-width:600px){.hero{padding:24px}.hero h1{font-size:23px}.meta-grid{grid-template-columns:1fr}}@media print{body{background:#fff}.wrap{margin:0 auto}.actions{display:none}.hero,.meta,.section{break-inside:avoid;box-shadow:none}}</style></head><body><main class="wrap"><header class="hero"><span class="tag">روّاد المستقبل · دليل التسليم</span><h1>مرحبًا بكم في منظومتكم</h1><p>دليل إرشادي مبسّط للبدء والاستخدام اليومي.</p></header><section class="meta"><div class="meta-grid">'+meta.map(x=>'<div><small>'+e(x[0])+'</small><b>'+e(x[1])+'</b></div>').join("")+'</div></section>'+sections.map((s,i)=>'<section class="section"><h2>'+(i+1)+'. '+e(s[0])+'</h2><p>'+e(s[1])+'</p></section>').join("")+'<div class="notice"><b>تنبيه أمني:</b> هذا الدليل لا يحتوي بيانات دخول أو رموزًا فعلية. تُسلَّم تلك البيانات بشكل منفصل وآمن بعد تجهيز حسابات المدرسة.</div><div class="actions"><button onclick="window.print()">طباعة / حفظ PDF</button><button class="plain" onclick="navigator.clipboard.writeText('${shareUrl}').then(()=>alert('تم نسخ رابط الدليل'))">نسخ رابط الدليل</button><button class="plain" onclick="window.open('https://wa.me/?text='+encodeURIComponent('دليل تسليم المنظومة: ${shareUrl}'),'_blank')">إرسال عبر واتساب</button><button class="plain" onclick="window.close()">إغلاق الدليل</button></div><footer>روّاد المستقبل · نصنع الأفكار، ونبني بها الغد</footer></main></body></html>';
 const tab=sharedView?window:window.open("","_blank");
 if(!tab){toast("اسمحي بالنوافذ المنبثقة لإنشاء الدليل");return;}
 tab.document.open();tab.document.write(html);tab.document.close();
}

function analyzeBrief(){
 const name=$("builder-name").value.trim()||"مشروع جديد";
 const type=$("builder-type").value;
 const brief=$("builder-brief").value.trim();
 if(brief.length<30){toast("اكتبي وصفًا أوضح للفكرة، 30 حرفًا على الأقل.");$("builder-brief").focus();return;}
 const result=$("spec-result");
 const lines=brief.split(/[،,؛;\\n.]+/).map(x=>x.trim()).filter(x=>x.length>3);
 const unique=[...new Set(lines)].slice(0,14);
 result.innerHTML='<div class="panel-head"><div><h3>مسودة مواصفات المشروع</h3><p>هذه مسودة منظمة من النص الذي أدخلتِه، وليست كودًا مولّدًا.</p></div><span class="status s-progress">مسودة أولية</span></div><h2>'+escapeHtml(name)+'</h2><p class="spec-type">'+escapeHtml(type)+'</p><div class="spec-summary"><b>الوصف الأصلي</b><p>'+escapeHtml(brief)+'</p></div><h4>نقاط ومتطلبات مستخرجة من وصفك</h4><ul>'+unique.map(x=>'<li>'+escapeHtml(x)+'</li>').join("")+'</ul><div class="builder-notice"><strong>الخطوة التالية</strong><p>بعد ربط محرك الذكاء الاصطناعي، سيحوّل هذا الوصف إلى تحليل متطلبات، مخطط صفحات، صلاحيات، تصميم قاعدة بيانات، ثم ملفات المشروع القابلة للمعاينة.</p></div><button class="secondary-btn" id="copy-spec">نسخ وصف المشروع</button>';
 result.classList.remove("hidden");
 $("copy-spec").addEventListener("click",()=>{const textValue="اسم المشروع: "+name+"\\nالنوع: "+type+"\\nالوصف: "+brief;navigator.clipboard?.writeText(textValue).then(()=>toast("تم نسخ وصف المشروع")).catch(()=>toast("تعذر النسخ من هذا المتصفح"));});
 result.scrollIntoView({behavior:"smooth",block:"start"});
}

$("analyze-brief").addEventListener("click",analyzeBrief);

// يبدأ التطبيق مباشرة دون فرض تسجيل دخول.
// تحفظ البيانات محليًا في هذا المتصفح، ويمكن إضافة المزامنة السحابية الاختيارية لاحقًا.
products=safeRead(KEY,[]);
activities=safeRead(LOG_KEY,[]);
currentUser=null;
cloudReady=false;

render();

(function(){
 const match=location.hash.match(/^#delivery=(.+)$/);
 if(!match)return;
 try{
  const data=JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(match[1])))));
  if(data&&data.name)openDeliveryGuide(data,true);
 }catch(error){console.error("تعذر فتح رابط الدليل",error);}
})();
