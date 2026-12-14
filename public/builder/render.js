export const css = `
.site{font-family:Manrope,system-ui,sans-serif;background:var(--bg);color:var(--ink);min-height:100vh;display:flex;flex-direction:column;container-type:inline-size}
.site h2,.site h3,.site .brand{font-family:Sora,system-ui,sans-serif;margin:0}
.site nav{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:16px 6%;background:#fff}
.site .brand{font-size:20px;font-weight:700;margin-right:auto}
.site nav button{border:0;background:none;font:inherit;color:var(--ink);padding:8px 14px;border-radius:99px;cursor:pointer}
.site .page{display:none;padding:56px 6%;flex:1}
.site[data-page=home] .home,.site[data-page=about] .about,.site[data-page=services] .services,.site[data-page=gallery] .gallery,.site[data-page=contact] .contact{display:block}
.site[data-page=home] [data-go=home],.site[data-page=about] [data-go=about],.site[data-page=services] [data-go=services],.site[data-page=gallery] [data-go=gallery],.site[data-page=contact] [data-go=contact]{background:var(--main);color:#fff}
.site h2{font-size:clamp(28px,5cqw,52px);line-height:1.15;max-width:18ch;margin-bottom:18px}
.site p{line-height:1.7;max-width:60ch;white-space:pre-line}
.site .banner{background:var(--ink);color:#fff;border-radius:28px;padding:64px 7%;position:relative;overflow:hidden}
.site .banner::after{content:"";position:absolute;width:260px;height:260px;border-radius:50%;border:48px solid var(--main);right:-90px;top:-90px}
.site .banner>*{position:relative;z-index:1}
.site .cta{margin-top:14px;border:0;border-radius:99px;padding:13px 26px;font:inherit;font-weight:700;background:var(--main);color:#fff;cursor:pointer}
.site .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:18px;margin-top:26px}
.site .card{background:#fff;border-radius:18px;padding:24px;border-top:6px solid var(--main)}
.site .tile{aspect-ratio:4/3;border-radius:18px;background:var(--main);color:#fff;display:flex;align-items:flex-end;padding:18px;font-weight:700}
.site .tile:nth-child(even){background:var(--ink)}
.site footer{padding:22px 6%;background:var(--ink);color:#fff}
.business{--bg:#f3f6fc;--ink:#0d1b3d;--main:#2f5bea}
.shop{--bg:#fdf4f6;--ink:#2d1030;--main:#d12e6a}
.portfolio{--bg:#f0f7f5;--ink:#08282a;--main:#0b8a72}
.restaurant{--bg:#fff8f1;--ink:#33160c;--main:#d9480f}
.clinic{--bg:#f2f9fd;--ink:#0b3350;--main:#0a7fc2}
.school{--bg:#f6f4fd;--ink:#22194d;--main:#6741d9}
.site nav{position:sticky;top:0;z-index:5;box-shadow:0 2px 12px #0001}
.site[data-page=home] .page{display:block}
.site .page+.page{border-top:1px solid #0001}
.site[data-page=home] .page{flex:none}
.site footer{margin-top:auto}
.site .stats .card{text-align:center;font-weight:700;font-size:18px}
.site h3.sub{margin-top:38px;font-size:22px}
.site details{background:#fff;border-radius:14px;padding:16px 20px;margin-top:12px}
.site summary{font-weight:700;cursor:pointer}
.site[data-page=home] .faq{display:none}
.site h2.al-left,.site h3.al-left{text-align:left;margin-left:0;margin-right:auto}
.site h2.al-center,.site h3.al-center{text-align:center;margin-left:auto;margin-right:auto}
.site h2.al-right,.site h3.al-right{text-align:right;margin-left:auto;margin-right:0}
.site .logo{height:44px;max-width:120px;object-fit:contain;vertical-align:middle;margin-right:10px}
.site figure{margin:0;background:#fff;border-radius:18px;overflow:hidden}
.site figure img{display:block;width:100%;aspect-ratio:4/3;object-fit:cover}
.site figcaption{padding:12px 16px;font-weight:700}
.shop .banner,.restaurant .banner{text-align:center}
.shop .banner *,.restaurant .banner *{margin-left:auto;margin-right:auto}
.clinic .banner,.school .banner{background:var(--main)}
.clinic .banner::after,.school .banner::after{border-color:var(--ink)}
.clinic .cta,.school .cta{background:var(--ink)}
`;
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const lines = s => String(s || "").split("\n").filter(x => x.trim());
const go = p => `onclick="this.closest('.site').dataset.page='${p}'"`;

export function siteHtml(d, type, page = "home"){
  const cards = lines(d.list).map(x => { const [h,...r] = x.split(":"); return `<div class="card"><h3>${esc(h)}</h3><p>${esc(r.join(":").trim())}</p></div>`; }).join("");
  const boxes = v => lines(v).map(x => { const [h,...r] = x.split(":"); return `<div class="card"><h3>${esc(h)}</h3><p>${esc(r.join(":").trim())}</p></div>`; }).join("");
  const stats = lines(d.stats).map(x => `<div class="card">${esc(x)}</div>`).join("");
  const faq = lines(d.faq).map(x => { const i = x.indexOf("?") + 1; return `<details><summary>${esc(i ? x.slice(0,i) : x)}</summary><p>${esc(i ? x.slice(i).trim() : "")}</p></details>`; }).join("");
  const pic = v => String(v || "").startsWith("data:image/") ? esc(v) : "";
  const al = k => ["left","center","right"].includes(d[k + "Align"]) ? ` al-${d[k + "Align"]}` : "";
  const tiles = (d.photos || []).map(x => pic(x.img) ? `<figure><img src="${pic(x.img)}" alt="${esc(x.cap)}"><figcaption>${esc(x.cap)}</figcaption></figure>` : `<div class="tile">${esc(x.cap)}</div>`).join("");
  const logo = pic(d.logo) ? `<img class="logo" src="${pic(d.logo)}" alt="">` : "";
  const nav = ["home","about","services","gallery","contact"].map(p => `<button data-go="${p}" ${go(p)}>${p[0].toUpperCase() + p.slice(1)}</button>`).join("");
  return `<div class="site ${type}" data-page="${page}">
    <nav><span class="brand">${logo}${esc(d.name)}</span>${nav}</nav>
    <section class="page home"><div class="banner"><h2 class="${al("title")}">${esc(d.title)}</h2><p>${esc(d.intro)}</p><button class="cta" ${go("contact")}>Contact us</button></div><div class="grid stats">${stats}</div></section>
    <section class="page about"><h2 class="${al("aboutTitle")}">${esc(d.aboutTitle)}</h2><p>${esc(d.about)}</p><h3 class="sub${al("aboutTitle")}">Why choose us</h3><div class="grid">${boxes(d.why)}</div></section>
    <section class="page services"><h2 class="${al("servicesTitle")}">${esc(d.servicesTitle)}</h2><div class="grid">${cards}</div><div class="faq"><h3 class="sub${al("servicesTitle")}">Common questions</h3>${faq}</div></section>
    <section class="page gallery"><h2 class="${al("galleryTitle")}">${esc(d.galleryTitle)}</h2><div class="grid">${tiles}</div></section>
    <section class="page contact"><h2 class="${al("contactTitle")}">${esc(d.contactTitle)}</h2><div class="grid"><div class="card"><h3>Reach us</h3><p>${esc(d.contact)}</p></div><div class="card"><h3>Working hours</h3><p>${esc(d.hours)}</p></div></div></section>
    <footer>${esc(d.name)}</footer>
  </div>`;
}
