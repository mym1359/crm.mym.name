(() => {
  const script = document.currentScript;
  if (!script || document.querySelector("[data-mym-chat]")) return;
  const origin = new URL(script.src).origin;
  const config = new URL("/api/widget", origin);
  config.searchParams.set("parent", location.origin);
  fetch(config, { credentials: "omit" }).then((response) => response.ok ? response.json() : null).then((options) => {
    if (!options?.allowed) return;
    const slot = document.createElement("div");
    slot.dataset.mymChat = "";
    slot.lang = "fa";
    const shadow = slot.attachShadow({ mode: "open" });
    const launcher = document.createElement("button");
    launcher.type = "button";
    launcher.textContent = "گفتگو با MYM";
    launcher.setAttribute("aria-expanded", "false");
    launcher.style.cssText = "border:0;border-radius:26px;padding:12px 20px;min-height:44px;background:white;color:#10212e;font:600 14px system-ui;cursor:pointer;box-shadow:0 6px 26px #091e2c32";
    launcher.style.border = "2px solid " + options.color;
    const frame = document.createElement("iframe");
    frame.title = "دستیار مشاورهٔ MYM";
    frame.referrerPolicy = "no-referrer";
    frame.hidden = true;
    frame.style.cssText = "width:min(380px,calc(100vw - 32px));height:min(580px,calc(100dvh - 100px));border:1px solid #cedce2;border-radius:14px;background:white;box-shadow:0 10px 40px #091e2c24";
    launcher.addEventListener("click", () => {
      frame.hidden = !frame.hidden;
      if (!frame.hidden && !frame.src) frame.src = origin + "/widget";
      launcher.setAttribute("aria-expanded", String(!frame.hidden));
      launcher.textContent = frame.hidden ? "گفتگو با MYM" : "بستن گفتگو";
    });
    slot.style.cssText = "position:fixed;bottom:16px;z-index:2147483640;display:grid;justify-items:end;gap:12px";
    slot.style[options.position === "left" ? "left" : "right"] = "16px";
    shadow.append(frame,launcher);
    document.body.append(slot);
  }).catch(() => {});
})();
