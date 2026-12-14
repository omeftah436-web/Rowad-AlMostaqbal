(() => {
  const installButton = document.getElementById("pwa-install");
  let installPrompt = null;
  const isInstalled = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(error => {
        console.error("تعذر تفعيل وضع التطبيق:", error);
      });
    });
  }

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
    if (installButton) installButton.textContent = "تثبيت روّاد المستقبل";
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    if (installButton) installButton.textContent = "التطبيق مثبّت";
  });

  if (installButton) {
    installButton.addEventListener("click", async () => {
      if (isInstalled()) {
        alert("روّاد المستقبل مثبت بالفعل على هذا الجهاز.");
        return;
      }
      if (!installPrompt) {
        alert("لتثبيت التطبيق على Chromebook: افتحي قائمة Chrome ⋮، ثم اختاري «حفظ ومشاركة» أو «تثبيت الصفحة كتطبيق» إذا ظهر الخيار.");
        return;
      }
      installPrompt.prompt();
      await installPrompt.userChoice;
      installPrompt = null;
    });
  }
})();
