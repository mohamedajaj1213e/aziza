(function () {
const AZ = window.AZIZA;
const { CONFIG, TYPES, GOVERNORATES, LISTINGS, SERVICES, STEPS, FAQS } = AZ;
const imagesOf = AZ.imagesOf;

const govById = Object.fromEntries(GOVERNORATES.map((g) => [g.id, g]));
const typeById = Object.fromEntries(TYPES.map((t) => [t.id, t]));
const GROUP_ORDER = ["سكني", "تجاري", "أراضٍ ومزارع", "سيارات"];

const ICONS = {
  house: '<path d="M4 11.5 12 4l8 7.5V20H4z"/><path d="M10 20v-5h4v5"/>',
  apartment: '<path d="M4 20V5h16v15"/><path d="M8 9h2M14 9h2M8 13h2M14 13h2M4 20h16"/>',
  villa: '<path d="M3 12 12 4l9 8"/><path d="M6 11v9h12v-9"/><path d="M12 20v-4"/>',
  land: '<path d="M3 18 8.5 9l4 6 3-3L21 18z"/><path d="M3 18h18"/>',
  farm: '<path d="M12 21V11"/><path d="M12 14c-3-1-5-4-5-7 3 0 5 2 5 4 0-2 2-4 5-4 0 3-2 6-5 7"/>',
  shop: '<path d="M4 10h16l-1.2-5H5.2z"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>',
  kiosk: '<path d="M7 20V10h10v10"/><path d="M5 10l7-5 7 5"/><path d="M10 20v-4h4v4"/>',
  office: '<path d="M5 20V4h14v16"/><path d="M9 8h2M13 8h2M9 12h2M13 12h2M9 16h2M13 16h2"/>',
  clinic: '<path d="M5 20V8l7-4 7 4v12"/><path d="M12 10v7M9 13.5h6"/>',
  hall: '<path d="M4 20V9l8-4 8 4v11"/><path d="M8 20v-5h8v5"/><path d="M4 12h16"/>',
  cafe: '<path d="M6 8h9v5a4 4 0 0 1-4 4H8a2 2 0 0 1-2-2z"/><path d="M15 9h2.2a2.2 2.2 0 0 1 0 4.4H15"/><path d="M8 20h8"/>',
  restaurant: '<path d="M8 3v8"/><path d="M6 3v4a2 2 0 0 0 4 0V3"/><path d="M8 11v10"/><path d="M16 3v18"/><path d="M16 8h3"/>',
  hotel: '<path d="M4 20V7l8-3 8 3v13"/><path d="M4 20h16"/><path d="M10 20v-5h4v5"/>',
  warehouse: '<path d="M3 10 12 5l9 5v10H3z"/><path d="M9 20v-6h6v6"/>',
  club: '<circle cx="12" cy="8" r="3"/><path d="M5.5 20c.8-3.2 3-4.8 6.5-4.8s5.7 1.6 6.5 4.8"/>',
  carwash: '<path d="M5 16h14v3H5z"/><path d="M7 16l1.6-5h6.8L17 16"/><path d="M8 19v1.5M16 19v1.5"/><path d="M12 4v3"/>',
  car: '<path d="M4 15h16v3.5H4z"/><path d="M6 15l2-5h8l2 5"/><circle cx="7.5" cy="18.5" r="1.2"/><circle cx="16.5" cy="18.5" r="1.2"/>'
};

let mapInstance = null;
let mapPayload = null;
let activeGallery = [];
let flash = null;
let filtersOpen = false;
let toastTimer = 0;

const view = document.getElementById("view");

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function format(n) {
  return new Intl.NumberFormat("en-US").format(n);
}

function money(n) {
  return "$" + format(n);
}

function norm(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

function adsCount(n) {
  if (n === 0) return "لا توجد إعلانات مطابقة";
  if (n === 1) return "إعلان واحد";
  if (n === 2) return "إعلانان";
  if (n <= 10) return n + " إعلانات";
  return n + " إعلاناً";
}

function byId(id) {
  return LISTINGS.find((item) => item.id === id);
}

function dealLabel(deal) {
  return deal === "rent" ? "للإيجار" : "للبيع";
}

function discount(item) {
  if (!item.offer || !item.oldPrice) return 0;
  return Math.round((1 - item.price / item.oldPrice) * 100);
}

function areaText(item) {
  if (!item.area) return "";
  if ((item.type === "land" || item.type === "farm") && item.area >= 1000) {
    const donum = item.area / 1000;
    const nice = Number.isInteger(donum) ? String(donum) : String(Math.round(donum * 10) / 10);
    return nice + " دونم";
  }
  return format(item.area) + " م²";
}

function areaDetail(item) {
  if (!item.area) return "";
  const meters = format(item.area) + " م²";
  if ((item.type === "land" || item.type === "farm") && item.area >= 1000) {
    return meters + " — " + areaText(item);
  }
  return meters;
}

function place(item) {
  return item.city + " · " + (govById[item.gov]?.name || "");
}

function priceHtml(item, big) {
  const old = item.oldPrice ? `<bdi class="price-old">${money(item.oldPrice)}</bdi>` : "";
  const main = `<bdi class="price${big ? " price-lg" : ""}">${money(item.price)}</bdi>`;
  const per = item.deal === "rent" ? '<span class="per">/ شهرياً</span>' : "";
  return old + main + per;
}

function svg(paths) {
  return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${paths}</svg>`;
}

function typeIcon(id) {
  return `<span class="cat-ico">${svg(ICONS[id] || ICONS.house)}</span>`;
}

function loadFavs() {
  try {
    const parsed = JSON.parse(localStorage.getItem("aziza-favs") || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function updateFavCount() {
  const n = loadFavs().length;
  const el = document.getElementById("fav-count");
  if (!el) return;
  el.textContent = n ? String(n) : "";
  el.hidden = !n;
}

function heartBtn(id) {
  const on = loadFavs().includes(id);
  return `<button class="heart${on ? " is-on" : ""}" type="button" data-fav="${esc(id)}" aria-pressed="${on ? "true" : "false"}" aria-label="حفظ في المفضلة">${svg('<path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9z"/>')}</button>`;
}

function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
}

function currentHash() {
  try {
    return decodeURIComponent(location.hash || "#/");
  } catch {
    return location.hash || "#/";
  }
}

function parseRoute() {
  const raw = currentHash().replace(/^#/, "") || "/";
  const qIndex = raw.indexOf("?");
  const path = (qIndex >= 0 ? raw.slice(0, qIndex) : raw).replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(qIndex >= 0 ? raw.slice(qIndex + 1) : "");
  const parts = path.split("/").filter(Boolean);
  return { name: parts[0] || "home", parts, params, path };
}

function navigate(path) {
  const next = "#" + path;
  if (currentHash() === next) render();
  else location.hash = path;
}

function queryFrom(form) {
  const params = new URLSearchParams();
  new FormData(form).forEach((value, key) => {
    const text = String(value).trim();
    if (!text || (key === "sort" && text === "new")) return;
    params.set(key, text);
  });
  const offer = form.querySelector('[name="offer"]');
  if (offer && !offer.checked) params.delete("offer");
  const q = params.toString();
  return q ? "?" + q : "";
}

function hrefWith(base, params, key, value) {
  const next = new URLSearchParams(params);
  if (value) next.set(key, value);
  else next.delete(key);
  const q = next.toString();
  return "#" + base + (q ? "?" + q : "");
}

function waLink(text) {
  const number = String(CONFIG.whatsapp).replace(/\D/g, "");
  return "https://wa.me/" + number + "?text=" + encodeURIComponent(text);
}

function listingUrl(id) {
  const url = new URL(location.href);
  url.hash = "/property/" + id;
  return url.toString();
}

function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  return new Promise((resolve, reject) => {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    if (ok) resolve();
    else reject(new Error("copy"));
  });
}

function saveLead(kind, data) {
  try {
    const all = JSON.parse(localStorage.getItem("aziza-leads") || "[]");
    all.unshift({ kind, data, at: new Date().toISOString() });
    localStorage.setItem("aziza-leads", JSON.stringify(all.slice(0, 40)));
  } catch { /* التخزين المحلي اختياري */ }
}

function specLine(item) {
  if (item.type === "car") {
    return [item.year, format(item.km) + " كم", item.gearbox].filter(Boolean).join(" · ");
  }
  return [areaText(item), item.rooms ? item.rooms + " غرف" : "", item.baths ? item.baths + " حمام" : ""]
    .filter(Boolean)
    .join(" · ");
}

function card(item) {
  const type = typeById[item.type];
  const photo = imagesOf(item)[0];
  const offer = item.offer ? `<span class="badge badge-offer">خصم ${discount(item)}%</span>` : "";
  return `<article class="card">
    <div class="card-media">
      <a href="#/property/${esc(item.id)}"><img src="${esc(photo)}" alt="${esc(item.title)}" loading="lazy"></a>
      <div class="badges">
        <span class="badge">${esc(type?.singular || "")}</span>
        <span class="badge ${item.deal === "rent" ? "badge-rent" : ""}">${dealLabel(item.deal)}</span>
        ${offer}
      </div>
      ${heartBtn(item.id)}
    </div>
    <div class="card-body">
      <h3><a href="#/property/${esc(item.id)}">${esc(item.title)}</a></h3>
      <p class="loc">${esc(place(item))}</p>
      <p class="specs">${esc(specLine(item))}</p>
      <div class="card-foot">
        <div>${priceHtml(item)}</div>
        <a class="more" href="#/property/${esc(item.id)}">التفاصيل</a>
      </div>
    </div>
  </article>`;
}

function cards(items) {
  if (!items.length) {
    return `<div class="empty"><h3>لا توجد إعلانات مطابقة</h3><p>جرّب محافظة أو قسماً آخر، أو أرسل طلبك ليبحث المكتب لك.</p><a class="btn btn-ink" href="#/request">طلب عقار</a></div>`;
  }
  return `<div class="cards">${items.map(card).join("")}</div>`;
}

function options(list, current, placeholder) {
  const head = `<option value="">${esc(placeholder)}</option>`;
  const body = list.map((item) => `<option value="${esc(item.id)}"${item.id === current ? " selected" : ""}>${esc(item.name)}</option>`).join("");
  return head + body;
}

function filterForm(params, base) {
  const type = params.get("type") || "";
  const gov = params.get("gov") || "";
  const deal = params.get("deal") || "";
  const sort = params.get("sort") || "new";
  const q = params.get("q") || "";
  const min = params.get("min") || "";
  const max = params.get("max") || "";
  const offer = params.get("offer") === "1" ? " checked" : "";
  return `<details class="filters-wrap"${filtersOpen ? " open" : ""}>
    <summary class="filters-summary">تصفية النتائج</summary>
    <form class="filters" data-filter-form="${esc(base)}">
      <h2>تصفية</h2>
      <label class="field">بحث
        <input name="q" value="${esc(q)}" placeholder="حي، مدينة، أو رقم الإعلان">
      </label>
      <label class="field">القسم
        <select name="type">${options(TYPES, type, "كل الأقسام")}</select>
      </label>
      <label class="field">المحافظة
        <select name="gov">${options(GOVERNORATES, gov, "كل المحافظات")}</select>
      </label>
      <label class="field">الغرض
        <select name="deal">
          <option value="">الكل</option>
          <option value="sale"${deal === "sale" ? " selected" : ""}>للبيع</option>
          <option value="rent"${deal === "rent" ? " selected" : ""}>للإيجار</option>
        </select>
      </label>
      <div class="duo">
        <label class="field">السعر من
          <input name="min" type="number" min="0" inputmode="numeric" value="${esc(min)}" placeholder="0">
        </label>
        <label class="field">إلى
          <input name="max" type="number" min="0" inputmode="numeric" value="${esc(max)}" placeholder="أي سعر">
        </label>
      </div>
      <label class="field">الترتيب
        <select name="sort">
          <option value="new"${sort === "new" ? " selected" : ""}>الأحدث</option>
          <option value="price-asc"${sort === "price-asc" ? " selected" : ""}>السعر: الأقل</option>
          <option value="price-desc"${sort === "price-desc" ? " selected" : ""}>السعر: الأعلى</option>
          <option value="area"${sort === "area" ? " selected" : ""}>المساحة: الأكبر</option>
        </select>
      </label>
      <label class="check"><input type="checkbox" name="offer" value="1"${offer}> العروض فقط</label>
      <button class="btn btn-ink btn-block" type="submit">تطبيق البحث</button>
      <a class="text-link" href="#${esc(base)}">مسح التصفية</a>
    </form>
  </details>`;
}

function activeChips(params, base) {
  const chips = [];
  const add = (key, label) => {
    const next = new URLSearchParams(params);
    next.delete(key);
    const q = next.toString();
    chips.push(`<a class="chip-x" href="#${base}${q ? "?" + q : ""}">${esc(label)} <span aria-hidden="true">×</span></a>`);
  };
  if (params.get("type") && typeById[params.get("type")]) add("type", typeById[params.get("type")].name);
  if (params.get("gov") && govById[params.get("gov")]) add("gov", govById[params.get("gov")].name);
  if (params.get("deal")) add("deal", params.get("deal") === "rent" ? "للإيجار" : "للبيع");
  if (params.get("offer")) add("offer", "العروض");
  if (params.get("q")) add("q", params.get("q"));
  if (params.get("min")) add("min", "من " + params.get("min"));
  if (params.get("max")) add("max", "إلى " + params.get("max"));
  if (!chips.length) return "";
  return `<div class="chip-row">${chips.join("")}<a class="chip-x" href="#${base}">مسح الكل</a></div>`;
}

function segment(params, base) {
  const deal = params.get("deal") || "";
  const link = (value, label) => `<a class="${deal === value ? "is-on" : ""}" href="${hrefWith(base, params, "deal", value)}">${label}</a>`;
  return `<div class="segment" aria-label="الغرض">${link("", "الكل")}${link("sale", "للبيع")}${link("rent", "للإيجار")}</div>`;
}

function applyParams(params) {
  let items = LISTINGS.slice();
  const type = params.get("type");
  const gov = params.get("gov");
  const deal = params.get("deal");
  const q = norm(params.get("q"));
  const min = params.get("min");
  const max = params.get("max");
  const sort = params.get("sort") || "new";
  if (type) items = items.filter((item) => item.type === type);
  if (gov) items = items.filter((item) => item.gov === gov);
  if (deal) items = items.filter((item) => item.deal === deal);
  if (params.get("offer")) items = items.filter((item) => item.offer);
  if (min) items = items.filter((item) => item.price >= Number(min));
  if (max) items = items.filter((item) => item.price <= Number(max));
  if (q) {
    items = items.filter((item) => norm([
      item.title, item.city, item.address, item.description, item.ref,
      typeById[item.type]?.name, typeById[item.type]?.singular, govById[item.gov]?.name
    ].join(" ")).includes(q));
  }
  items.sort((a, b) => {
    if (sort === "price-asc") return a.price - b.price;
    if (sort === "price-desc") return b.price - a.price;
    if (sort === "area") return (b.area || 0) - (a.area || 0);
    return String(b.date).localeCompare(String(a.date));
  });
  return items;
}

function crumbs(items) {
  const all = [{ href: "#/", label: "الرئيسية" }, ...items];
  const html = all.map((item, index) => {
    if (index === all.length - 1 || !item.href) return `<span>${esc(item.label)}</span>`;
    return `<a href="${item.href}">${esc(item.label)}</a>`;
  }).join('<span aria-hidden="true">/</span>');
  return `<nav class="crumbs" aria-label="مسار التنقل">${html}</nav>`;
}

function legend() {
  return `<div class="legend"><span><i class="dot sale"></i> للبيع</span><span><i class="dot rent"></i> للإيجار</span><span><i class="dot offer"></i> عرض</span></div>`;
}

function mapBlock(large, note, withLegend) {
  return `<div id="leaflet" class="map${large ? " map-lg" : ""}"></div>${withLegend ? legend() : ""}<p class="fine">${esc(note)}</p>`;
}

function categoriesHtml() {
  return GROUP_ORDER.map((group) => {
    const types = TYPES.filter((type) => type.group === group);
    const cells = types.map((type) => {
      const n = LISTINGS.filter((item) => item.type === type.id).length;
      return `<a class="cat" href="#/listings?type=${type.id}">${typeIcon(type.id)}<span><strong>${esc(type.name)}</strong><small>${esc(adsCount(n))}</small></span></a>`;
    }).join("");
    return `<div class="cat-group"><h3>${esc(group)}</h3><div class="cats">${cells}</div></div>`;
  }).join("");
}

function govGrid(items) {
  return `<div class="govs">${GOVERNORATES.map((gov) => {
    const n = (items || LISTINGS).filter((item) => item.gov === gov.id).length;
    return `<a class="gov" href="#/governorate/${gov.id}"><strong>${esc(gov.name)}</strong><span class="count">${esc(adsCount(n))}</span><em>${esc(gov.blurb)}</em></a>`;
  }).join("")}</div>`;
}

function heroSearch() {
  return `<form id="hero-search" class="search-card">
    <div class="search-grid">
      <label class="field">القسم
        <select name="type">${options(TYPES, "", "كل الأقسام")}</select>
      </label>
      <label class="field">المحافظة
        <select name="gov">${options(GOVERNORATES, "", "كل المحافظات")}</select>
      </label>
      <label class="field">الغرض
        <select name="deal">
          <option value="">الكل</option>
          <option value="sale">للبيع</option>
          <option value="rent">للإيجار</option>
        </select>
      </label>
      <label class="field field-q">كلمة
        <input name="q" placeholder="حي، مدينة، أو رقم الإعلان">
      </label>
      <button class="btn btn-brass" type="submit">ابحث</button>
    </div>
  </form>`;
}

function renderHome() {
  const hero = byId("az-19") || LISTINGS[0];
  const heroPhoto = imagesOf(hero)[0];
  const featured = LISTINGS.filter((item) => item.featured).sort((a, b) => b.date.localeCompare(a.date));
  const offers = LISTINGS.filter((item) => item.offer).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  mapPayload = { items: LISTINGS, maxZoom: 11 };
  return `<section class="hero-band">
      <div class="wrap hero-grid">
        <div>
          <p class="kicker">مكتب عزيزة · بيع · شراء · تأجير</p>
          <h1>بيت، أرض، محل أو سيارة في محافظتك</h1>
          <p class="lede">إعلانات في المحافظات السورية الأربع عشرة: منازل وفيلات وأراضٍ ومحال ومزارع وسيارات، ومع كل إعلان موقعه على الخريطة.</p>
          ${heroSearch()}
          <div class="hero-stats">
            <div><b>${LISTINGS.length}</b><span>إعلان معروض</span></div>
            <div><b>${GOVERNORATES.length}</b><span>محافظة سورية</span></div>
            <div><b>${TYPES.length}</b><span>قسماً للبحث</span></div>
            <div><b>${LISTINGS.filter((item) => item.offer).length}</b><span>عروض خاصة</span></div>
          </div>
          <div class="hero-links">
            <a href="#/offers">عروض هذا الأسبوع</a>
            <a href="#/map">الخريطة</a>
            <a href="#/request">طلب شراء أو استئجار</a>
          </div>
        </div>
        <div class="hero-visual">
          <a href="#/property/${hero.id}"><img src="${esc(heroPhoto)}" alt="${esc(hero.title)}" fetchpriority="high"></a>
          <a class="float-card" href="#/property/${hero.id}">
            <span>إعلان مختار</span>
            <strong>${esc(hero.title)}</strong>
            <bdi class="price">${money(hero.price)}</bdi>
          </a>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <div class="section-head">
          <div>
            <p class="kicker">الأقسام</p>
            <h2>ماذا تبحث عنه؟</h2>
            <p class="muted">سكني وتجاري وأراضٍ وسيارات. اضغط القسم لترى إعلاناته.</p>
          </div>
          <a class="text-link" href="#/listings">كل الإعلانات</a>
        </div>
        ${categoriesHtml()}
      </div>
    </section>
    <section class="section band-white">
      <div class="wrap">
        <div class="section-head">
          <div>
            <p class="kicker">مختارات</p>
            <h2>إعلانات يبرزها المكتب</h2>
          </div>
          <a class="text-link" href="#/listings">تصفح الكل</a>
        </div>
        ${cards(featured)}
      </div>
    </section>
    <section class="section band-ink">
      <div class="wrap">
        <div class="section-head">
          <div>
            <p class="kicker">العروض</p>
            <h2>أسعار أخفض من الطرح السابق</h2>
            <p class="muted">العرض يظهر السعر القديم والجديد حتى تعرف مقدار الفرق.</p>
          </div>
          <a class="text-link" href="#/offers">كل العروض</a>
        </div>
        ${cards(offers)}
      </div>
    </section>
    <section class="section band-white">
      <div class="wrap">
        <div class="section-head">
          <div>
            <p class="kicker">الخريطة</p>
            <h2>كل الإعلانات على خريطة واحدة</h2>
            <p class="muted">اختر دبّوساً لفتح الإعلان. الموقع تقريبي داخل المدينة أو الحي.</p>
          </div>
          <a class="text-link" href="#/map">الخريطة الكاملة</a>
        </div>
        ${mapBlock(false, "الموقع تقريبي داخل المدينة أو الحي، ويُؤكد العنوان الدقيق عند المعاينة.", true)}
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <div class="section-head">
          <div>
            <p class="kicker">المحافظات</p>
            <h2>من دمشق إلى الحسكة</h2>
          </div>
          <a class="text-link" href="#/governorates">دليل المحافظات</a>
        </div>
        ${govGrid()}
      </div>
    </section>
    <section class="section band-sand">
      <div class="wrap">
        <div class="section-head">
          <div>
            <p class="kicker">المكتب</p>
            <h2>ماذا نفعل في الصفقة؟</h2>
          </div>
          <a class="text-link" href="#/about?go=faq">أسئلة قبل أن تتصل</a>
        </div>
        <div class="services">${SERVICES.map((service) => `<article class="service"><strong>${esc(service.title)}</strong><p>${esc(service.text)}</p></article>`).join("")}</div>
        <div class="steps">${STEPS.map((step) => `<article class="step"><b>${esc(step.n)}</b><h3>${esc(step.title)}</h3><p>${esc(step.text)}</p></article>`).join("")}</div>
      </div>
    </section>
    <div class="wrap cta-wrap">
      <div class="cta">
        <div>
          <h2>لم تجد ما تبحث عنه؟</h2>
          <p>أرسل طلب شراء أو استئجار: النوع، المحافظة، والميزانية. نبحث لك ونتواصل عبر واتساب.</p>
        </div>
        <a class="btn btn-brass" href="#/request">اطلب عقاراً</a>
      </div>
    </div>`;
}

function renderListings(route) {
  const items = applyParams(route.params);
  mapPayload = null;
  const titleBits = [];
  if (route.params.get("type") && typeById[route.params.get("type")]) titleBits.push(typeById[route.params.get("type")].name);
  if (route.params.get("gov") && govById[route.params.get("gov")]) titleBits.push(govById[route.params.get("gov")].name);
  const heading = titleBits.length ? titleBits.join(" في ") : "كل الإعلانات";
  return `<div class="wrap page">
    ${crumbs([{ href: "#/listings", label: "العقارات" }, { label: heading }])}
    <div class="page-intro">
      <p class="kicker">البحث</p>
      <h1>${esc(heading)}</h1>
      <p class="muted">صفِّ حسب القسم والمحافظة والسعر، أو اعرض النتائج للبيع وللإيجار.</p>
    </div>
    <div class="layout">
      ${filterForm(route.params, "/listings")}
      <div>
        <div class="results-bar">
          <p>${esc(adsCount(items.length))}</p>
          ${segment(route.params, "/listings")}
        </div>
        ${activeChips(route.params, "/listings")}
        ${cards(items)}
      </div>
    </div>
  </div>`;
}

function renderOffers() {
  const items = LISTINGS.filter((item) => item.offer).sort((a, b) => discount(b) - discount(a));
  mapPayload = { items, maxZoom: 11 };
  return `<div class="wrap page">
    ${crumbs([{ label: "العروض" }])}
    <div class="page-intro">
      <p class="kicker">قسم العروض</p>
      <h1>إعلانات بسعر أخفض</h1>
      <p class="muted">هذه عقارات وسيارات طُرحت سابقاً بسعر أعلى. السعر القديم يبقى ظاهراً بجانب السعر الحالي.</p>
    </div>
    ${cards(items)}
    <div class="block">
      <h2>أماكن العروض</h2>
      ${mapBlock(false, "كل دبّوس أحمر عرض حالي. افتحه لترى فرق السعر.", true)}
    </div>
  </div>`;
}

function sideList(items) {
  if (!items.length) return `<div class="empty"><h3>لا توجد نتائج على الخريطة</h3><p>وسّع البحث أو امسح التصفية.</p></div>`;
  return `<div class="side-list">${items.map((item) => `<a class="side-item" href="#/property/${esc(item.id)}">
      <img src="${esc(imagesOf(item)[0])}" alt="">
      <div><strong>${esc(item.title)}</strong><span>${esc(place(item))}</span><bdi class="price">${money(item.price)}</bdi></div>
    </a>`).join("")}</div>`;
}

function renderMap(route) {
  const items = applyParams(route.params);
  mapPayload = { items, maxZoom: 12 };
  return `<div class="wrap page">
    ${crumbs([{ label: "الخريطة" }])}
    <div class="page-intro">
      <p class="kicker">الخريطة</p>
      <h1>أين يقع الإعلان؟</h1>
      <p class="muted">حرّك الخريطة واختر دبّوساً. للبيع باللون النحاسي، للإيجار بالأخضر، والعرض بالأحمر.</p>
    </div>
    <div class="results-bar">
      <p>${esc(adsCount(items.length))}</p>
      ${segment(route.params, "/map")}
    </div>
    ${activeChips(route.params, "/map")}
    <div class="map-layout">
      <div class="map-side">
        <div class="map-side-list">${sideList(items)}</div>
        ${filterForm(route.params, "/map")}
      </div>
      <div class="map-pane">${mapBlock(true, "الموقع تقريبي. العنوان الدقيق يُؤكد عند المعاينة.", true)}</div>
    </div>
  </div>`;
}

function renderGovernorates() {
  mapPayload = { items: LISTINGS, maxZoom: 8 };
  return `<div class="wrap page">
    ${crumbs([{ label: "المحافظات" }])}
    <div class="page-intro">
      <p class="kicker">سوريا</p>
      <h1>المحافظات الأربع عشرة</h1>
      <p class="muted">اختر المحافظة لترى إعلاناتها وخريطتها. التغطية تشمل دمشق وريفها وحلب وحمص وحماة والساحل والجنوب والشرق.</p>
    </div>
    ${govGrid()}
    <div class="block">${mapBlock(false, "توزّع الإعلانات الحالية على المحافظات.", true)}</div>
  </div>`;
}

function renderGovernorate(route) {
  const gov = govById[route.parts[1]];
  if (!gov) return renderMissing();
  const items = LISTINGS.filter((item) => item.gov === gov.id).sort((a, b) => b.date.localeCompare(a.date));
  mapPayload = { items, zoom: 12, maxZoom: 13 };
  return `<div class="wrap page">
    ${crumbs([{ href: "#/governorates", label: "المحافظات" }, { label: gov.name }])}
    <div class="page-intro">
      <p class="kicker">محافظة</p>
      <h1>${esc(gov.name)}</h1>
      <p class="muted">${esc(gov.blurb)} ${esc(adsCount(items.length))} في هذه المحافظة.</p>
    </div>
    ${mapBlock(false, "مواقع تقريبية داخل " + gov.name + ".", true)}
    <div class="results-bar" style="margin-top:18px">
      <p>${esc(adsCount(items.length))}</p>
      <a class="text-link" href="#/listings?gov=${gov.id}">تصفية أكثر</a>
    </div>
    ${cards(items)}
  </div>`;
}

function specItems(item) {
  const rows = [];
  if (item.type === "car") {
    rows.push(["السنة", item.year], ["المسافة", format(item.km) + " كم"], ["الوقود", item.fuel], ["ناقل الحركة", item.gearbox]);
  } else {
    if (item.area) rows.push(["المساحة", areaDetail(item)]);
    if (item.rooms) rows.push([item.type === "hotel" ? "الغرف الفندقية" : "الغرف", String(item.rooms)]);
    if (item.baths) rows.push(["الحمامات", String(item.baths)]);
    if (item.floor) rows.push(["الطابق", item.floor]);
    if (item.zone) rows.push(["التنظيم", item.zone]);
    if (item.face) rows.push(["الواجهة", item.face]);
  }
  rows.push(["المحافظة", govById[item.gov]?.name || ""]);
  rows.push(["المدينة / الحي", item.city]);
  rows.push(["الغرض", dealLabel(item.deal)]);
  rows.push(["رقم الإعلان", item.ref]);
  return rows;
}

function similar(item) {
  const sameType = LISTINGS.filter((other) => other.id !== item.id && other.type === item.type);
  const sameGov = LISTINGS.filter((other) => other.id !== item.id && other.gov === item.gov && other.type !== item.type);
  return [...sameType, ...sameGov].slice(0, 3);
}

function renderProperty(route) {
  const item = byId(route.parts[1]);
  if (!item) return renderMissing();
  activeGallery = imagesOf(item);
  mapPayload = { items: [item], zoom: 15, maxZoom: 16 };
  const type = typeById[item.type];
  const shots = activeGallery.map((url, index) => `<button class="thumb${index === 0 ? " is-on" : ""}" type="button" data-shot="${index}" aria-label="صورة ${index + 1}"><img src="${esc(url)}" alt=""></button>`).join("");
  const specs = specItems(item).map((row) => `<div class="spec"><span>${esc(row[0])}</span><b>${esc(row[1])}</b></div>`).join("");
  const features = (item.features || []).map((feature) => `<span class="chip">${esc(feature)}</span>`).join("");
  const related = similar(item);
  const wa = waLink(`مرحباً، أود الاستفسار عن ${item.title} (${item.ref}) في ${place(item)}.`);
  const gmaps = `https://www.google.com/maps?q=${item.lat},${item.lng}`;
  return `<div class="wrap page">
    ${crumbs([
      { href: "#/listings", label: "العقارات" },
      { href: "#/listings?type=" + item.type, label: type?.name || "" },
      { label: item.title }
    ])}
    <div class="prop-head">
      <div>
        <p class="kicker">${esc(type?.singular || "")} · ${esc(item.ref)} · ${dealLabel(item.deal)}</p>
        <h1>${esc(item.title)}</h1>
        <p class="loc">${esc(item.address)} — ${esc(place(item))}</p>
      </div>
      <div class="prop-actions">
        ${heartBtn(item.id).replace('class="heart', 'class="icon-btn heart')}
        <button class="icon-btn" type="button" data-share="${esc(item.id)}" aria-label="مشاركة الإعلان">
          ${svg('<circle cx="18" cy="5" r="2.2"/><circle cx="6" cy="12" r="2.2"/><circle cx="18" cy="19" r="2.2"/><path d="m8 11 8-5M8 13l8 5"/>')}
        </button>
      </div>
    </div>
    <div class="detail">
      <div>
        <div class="gallery-main"><img id="gallery-main" src="${esc(activeGallery[0])}" alt="${esc(item.title)}"></div>
        <div class="thumbs">${shots}</div>
        ${(item.videos || []).length ? `<div class="prop-videos">${item.videos.map((url) => `<video class="prop-video" controls preload="metadata" src="${esc(url)}"></video>`).join("")}</div>` : ""}
        <div class="spec-grid">${specs}</div>
        <div class="block" id="prop-map">
          <h2>الموقع على الخريطة</h2>
          ${mapBlock(false, "موقع تقريبي داخل الحي. العنوان الدقيق يُرسل عند جدية المعاينة.", false)}
          <div class="map-links">
            <a class="btn btn-line btn-sm" href="${esc(gmaps)}" target="_blank" rel="noopener noreferrer">فتح في خرائط غوغل</a>
            <a class="btn btn-line btn-sm" href="#/map?gov=${item.gov}">إعلانات المحافظة على الخريطة</a>
          </div>
        </div>
        <div class="block">
          <h2>وصف الإعلان</h2>
          <p>${esc(item.description)}</p>
        </div>
        <div class="block">
          <h2>المزايا</h2>
          <div class="chips">${features}</div>
        </div>
      </div>
      <aside class="detail-side">
        <div class="price-card">
          <p class="kicker">${item.offer ? "عرض · خصم " + discount(item) + "%" : dealLabel(item.deal)}</p>
          <div style="margin:8px 0 4px">${priceHtml(item)}</div>
          <p class="fine">${item.deal === "rent" ? "الإيجار شهري وبالدولار." : "السعر بالدولار الأمريكي وقابل للنقاش."}</p>
          <div class="stack">
            <a class="btn btn-wa btn-block" href="${esc(wa)}" target="_blank" rel="noopener noreferrer">اسأل عبر واتساب</a>
            <a class="btn btn-ink btn-block" href="tel:${esc(CONFIG.phone)}">اتصل <bdi class="ltr">${esc(CONFIG.phoneDisplay)}</bdi></a>
            <button class="btn btn-line btn-block" type="button" data-jump="prop-map">شاهد الموقع على الخريطة</button>
          </div>
        </div>
      </aside>
    </div>
    ${related.length ? `<div class="block"><h2>إعلانات قريبة</h2><div style="margin-top:12px">${cards(related)}</div></div>` : ""}
  </div>`;
}

function formFields(kind) {
  const deal = kind === "request"
    ? `<label class="field">الغرض
        <select name="deal" required>
          <option value="شراء">شراء</option>
          <option value="استئجار">استئجار</option>
        </select>
      </label>`
    : `<label class="field">الموضوع
        <select name="topic">
          <option value="استفسار عام">استفسار عام</option>
          <option value="طلب معاينة">طلب معاينة</option>
          <option value="تقييم عقار">تقييم عقار</option>
          <option value="عرض عقار للبيع أو للإيجار">عرض عقار للبيع أو للإيجار</option>
        </select>
      </label>`;
  const extra = kind === "request"
    ? `<label class="field">القسم
        <select name="type">${options(TYPES, "", "أي قسم")}</select>
      </label>
      <label class="field">المحافظة
        <select name="gov">${options(GOVERNORATES, "", "أي محافظة")}</select>
      </label>
      <div class="duo">
        <label class="field">الميزانية بالدولار
          <input name="budget" inputmode="numeric" placeholder="مثال: 80000">
        </label>
        <label class="field">المساحة التقريبية
          <input name="area" placeholder="مثال: 150 م²">
        </label>
      </div>
      <label class="field">التفاصيل
        <textarea name="note" placeholder="الحي المرغوب، عدد الغرف، أو أي شرط مهم"></textarea>
      </label>`
    : `<label class="field">الرسالة
        <textarea name="note" required placeholder="اكتب استفسارك"></textarea>
      </label>`;
  return `<label class="field">الاسم
      <input name="name" required autocomplete="name" placeholder="اسمك">
    </label>
    <label class="field">الهاتف
      <input name="phone" required autocomplete="tel" inputmode="tel" placeholder="09xxxxxxxx">
    </label>
    ${deal}
    ${extra}
    <p class="form-error" hidden></p>
    <button class="btn btn-ink" type="submit">${kind === "request" ? "تجهيز الطلب" : "تجهيز الرسالة"}</button>`;
}

function successPanel(title, text) {
  return `<div class="success panel">
    <h2>${esc(title)}</h2>
    <p>الرسالة جاهزة. أرسلها عبر واتساب ليصلك المكتب على رقمه، أو انسخها إن رغبت.</p>
    <pre class="copy-block" id="ready-text">${esc(text)}</pre>
    <div class="stack" style="display:flex;flex-wrap:wrap;gap:8px">
      <a class="btn btn-wa" href="${esc(waLink(text))}" target="_blank" rel="noopener noreferrer">إرسال عبر واتساب</a>
      <button class="btn btn-line" type="button" data-copy="ready-text">نسخ النص</button>
    </div>
  </div>`;
}

function renderRequest() {
  const body = flash?.view === "request"
    ? successPanel("تم تجهيز طلبك", flash.text)
    : `<form id="request-form" class="panel">${formFields("request")}</form>`;
  mapPayload = null;
  return `<div class="wrap page">
    ${crumbs([{ label: "طلب عقار" }])}
    <div class="split">
      <div>
        <div class="page-intro">
          <p class="kicker">شراء واستئجار</p>
          <h1>لم تجد الإعلان؟ اطلبه</h1>
          <p class="muted">صف ما تريده: قسم، محافظة، وميزانية. نجهّز رسالة واضحة وترسلها للمكتب عبر واتساب.</p>
        </div>
        ${body}
      </div>
      <aside class="panel">
        <h2>ماذا يحدث بعد الطلب؟</h2>
        <p class="muted" style="margin-top:8px">يقرأ المكتب التفاصيل ويبحث ضمن الشبكة الحالية وفي ما يرد من ملاك. إن وُجد تطابق نتواصل معك على الرقم الذي كتبته.</p>
        <p style="margin-top:14px"><a class="btn btn-line" href="tel:${esc(CONFIG.phone)}">أو اتصل <bdi class="ltr">${esc(CONFIG.phoneDisplay)}</bdi></a></p>
      </aside>
    </div>
  </div>`;
}

function renderContact() {
  mapPayload = { office: true };
  const body = flash?.view === "contact"
    ? successPanel("تم تجهيز رسالتك", flash.text)
    : `<form id="contact-form" class="panel">${formFields("contact")}</form>`;
  return `<div class="wrap page">
    ${crumbs([{ label: "تواصل" }])}
    <div class="page-intro">
      <p class="kicker">المكتب</p>
      <h1>تواصل مع عزيزة</h1>
      <p class="muted">${esc(CONFIG.address)} · ${esc(CONFIG.hours)}</p>
    </div>
    <div class="split">
      <div>${body}</div>
      <aside>
        <div class="panel" style="margin-bottom:12px">
          <strong>الهاتف</strong>
          <p><a class="ltr" href="tel:${esc(CONFIG.phone)}">${esc(CONFIG.phoneDisplay)}</a></p>
          <strong>واتساب</strong>
          <p><a href="${esc(waLink("مرحباً، أود الاستفسار عن إعلانات مكتب عزيزة."))}" target="_blank" rel="noopener noreferrer">مراسلة المكتب</a></p>
          <strong>العنوان</strong>
          <p>${esc(CONFIG.address)}</p>
        </div>
        ${mapBlock(false, "موقع مقر المكتب في " + CONFIG.address + ".", false)}
      </aside>
    </div>
  </div>`;
}

function renderAbout() {
  mapPayload = null;
  return `<div class="wrap page">
    ${crumbs([{ label: "المكتب" }])}
    <div class="page-intro">
      <img class="about-logo" src="assets/logo.png" alt="شعار مكتب عزيزة" width="180" height="100">
      <p class="kicker">من نحن</p>
      <h1>مكتب عزيزة للوساطة</h1>
      <p class="muted prose">نعمل في البيع والشراء والتأجير داخل سوريا: سكن، تجارة، أراضٍ، مزارع، وسيارات. الإعلان عندنا يُظهر السعر والمكان، والوسيط يتابع المعاينة حتى الاتفاق.</p>
    </div>
    <div class="services">${SERVICES.map((service) => `<article class="service"><strong>${esc(service.title)}</strong><p>${esc(service.text)}</p></article>`).join("")}</div>
    <div class="block" id="faq">
      <h2>أسئلة شائعة</h2>
      <div style="margin-top:12px">${FAQS.map((item) => `<details class="faq"><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`).join("")}</div>
    </div>
    <div class="block">
      <a class="btn btn-ink" href="#/contact">عنوان المكتب والتواصل</a>
    </div>
  </div>`;
}

function renderFavorites() {
  const ids = loadFavs();
  const items = LISTINGS.filter((item) => ids.includes(item.id));
  mapPayload = null;
  return `<div class="wrap page">
    ${crumbs([{ label: "المفضلة" }])}
    <div class="page-intro">
      <p class="kicker">محفوظاتك</p>
      <h1>الإعلانات التي حفظتها</h1>
      <p class="muted">تبقى المفضلة على هذا الجهاز فقط.</p>
    </div>
    ${items.length ? cards(items) : `<div class="empty"><h3>لا توجد مفضلة بعد</h3><p>اضغط القلب على أي إعلان ليحفظ هنا.</p><a class="btn btn-ink" href="#/listings">تصفح الإعلانات</a></div>`}
  </div>`;
}

function applyListings(items) {
  if (!Array.isArray(items)) return;
  LISTINGS.splice(0, LISTINGS.length, ...items);
}

function recordVisit() {
  if (parseRoute().name === "admin") return;
  fetch("/api/visit", { method: "POST", credentials: "same-origin" }).catch(() => {});
}

async function loadVisitCount() {
  const el = document.getElementById("visit-count");
  if (!el) return;
  try {
    const data = await staffApi("/api/visits");
    el.textContent = String(data.today || 0);
  } catch (error) {
    el.textContent = "—";
  }
}

function refreshListings() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  return fetch("/api/listings", { signal: controller.signal, headers: { Accept: "application/json" } })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data && Array.isArray(data.listings)) applyListings(data.listings);
    })
    .catch(() => {})
    .finally(() => clearTimeout(timer));
}

async function staffApi(url, options) {
  const res = await fetch(url, Object.assign({
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" }
  }, options || {}));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "تعذّر تنفيذ الطلب.");
  return data;
}

function adminLogin(message) {
  return `<div class="page-intro">
      <p class="kicker">للموظف</p>
      <h1>دخول لوحة المكتب</h1>
      <p class="muted">من هنا يضيف الموظف بيتاً أو يحذف إعلاناً، ويظهر التغيير للزوار.</p>
    </div>
    <form id="admin-login" class="panel" style="max-width:420px">
      <label class="field">كلمة المرور
        <input name="password" type="password" required autocomplete="current-password">
      </label>
      <p class="form-error">${esc(message || "")}</p>
      <button class="btn btn-ink" type="submit">دخول</button>
    </form>`;
}

function adminDesk() {
  const types = TYPES.map((type) => `<option value="${esc(type.id)}"${type.id === "house" ? " selected" : ""}>${esc(type.name)}</option>`).join("");
  const govs = GOVERNORATES.map((gov) => `<option value="${esc(gov.id)}"${gov.id === "idlib" ? " selected" : ""}>${esc(gov.name)}</option>`).join("");
  const rows = LISTINGS.map((item) => `<article class="admin-row">
      <div>
        <strong>${esc(item.title)}</strong>
        <p>${esc(typeById[item.type]?.singular || "")} · ${esc(dealLabel(item.deal))} · ${esc(item.city)} · ${money(item.price)}</p>
      </div>
      <button class="btn btn-line btn-sm" type="button" data-delete="${esc(item.id)}">حذف</button>
    </article>`).join("");
  return `<div class="admin-head">
      <div class="page-intro">
        <p class="kicker">للموظف</p>
        <h1>إضافة البيوت وحذفها</h1>
        <p class="muted">أضف صور العقار وفيديو إن وُجد، ثم انقر على الخريطة لتحديد موقعه. يظهر الإعلان للزوار فور الحفظ.</p>
      </div>
      <div class="visit-card panel">
        <b id="visit-count">…</b>
        <span>زيارات اليوم</span>
      </div>
      <button class="btn btn-line" type="button" id="admin-logout">خروج</button>
    </div>
    <div class="admin-grid">
      <form id="admin-add" class="panel">
        <div class="admin-fields">
          <label class="field wide">عنوان الإعلان
            <input name="title" required maxlength="140" placeholder="منزل عربي في الدانا">
          </label>
          <label class="field">القسم
            <select name="type">${types}</select>
          </label>
          <label class="field">الغرض
            <select name="deal"><option value="sale">للبيع</option><option value="rent">للإيجار</option></select>
          </label>
          <label class="field">المحافظة
            <select name="gov">${govs}</select>
          </label>
          <label class="field">المدينة أو الحي
            <input name="city" required maxlength="80" placeholder="الدانا">
          </label>
          <label class="field wide">العنوان
            <input name="address" required maxlength="160" placeholder="شارع الكهرباء">
          </label>
          <label class="field">السعر بالدولار
            <input name="price" required inputmode="decimal" placeholder="85000">
          </label>
          <label class="field property-only">المساحة م²
            <input name="area" inputmode="decimal" placeholder="180">
          </label>
          <label class="field property-only">الغرف
            <input name="rooms" inputmode="numeric" placeholder="4">
          </label>
          <label class="field property-only">الحمامات
            <input name="baths" inputmode="numeric" placeholder="2">
          </label>
          <label class="field wide property-only">الطابق أو التوزيع
            <input name="floor" maxlength="40" placeholder="أرضي">
          </label>
          <div class="car-only">
            <label class="field">سنة السيارة
              <input name="year" inputmode="numeric" placeholder="2019">
            </label>
            <label class="field">المسافة كم
              <input name="km" inputmode="numeric" placeholder="70000">
            </label>
            <label class="field">الوقود
              <select name="fuel"><option>بنزين</option><option>ديزل</option><option>كهرباء</option></select>
            </label>
            <label class="field">ناقل الحركة
              <select name="gearbox"><option>أوتوماتيك</option><option>عادي</option></select>
            </label>
          </div>
          <label class="field wide">الوصف
            <textarea name="description" required maxlength="2000" placeholder="صف البيت: المساحة، الحالة، وما يميزه."></textarea>
          </label>
          <label class="field wide">المزايا، مفصولة بفاصلة
            <input name="features" placeholder="كهرباء، ماء، واجهة حجرية">
          </label>
          <label class="field wide">صور العقار
            <input name="photos" type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple>
          </label>
          <label class="field wide">فيديو العقار
            <input name="videos" type="file" accept="video/mp4,video/webm" multiple>
          </label>
          <div class="wide">
            <span class="field">موقع العقار على الخريطة</span>
            <div id="admin-map" class="map admin-map" aria-label="خريطة تحديد موقع العقار"></div>
            <p class="fine">انقر مكان العقار. إن لم تحدد نقطة يُستخدم وسط المحافظة.</p>
            <input name="lat" type="hidden">
            <input name="lng" type="hidden">
          </div>
          <label class="checkline wide"><input name="atOffice" type="checkbox"> تثبيت الدبوس عند مقر المكتب</label>
          <label class="checkline"><input name="offer" type="checkbox"> عرض بسعر أخفض</label>
          <label class="field">السعر القديم
            <input name="oldPrice" inputmode="decimal" placeholder="90000">
          </label>
        </div>
        <p class="form-error" id="admin-error"></p>
        <button class="btn btn-ink" type="submit">حفظ الإعلان</button>
      </form>
      <aside class="panel">
        <h2>الإعلانات الحالية</h2>
        <div class="admin-list">${rows || "<p class='muted'>لا توجد إعلانات.</p>"}</div>
      </aside>
    </div>`;
}

function renderAdmin() {
  mapPayload = null;
  return `<div class="wrap page" id="admin-root"><p class="muted">جاري فتح لوحة الموظف…</p></div>`;
}

async function mountAdmin() {
  const root = document.getElementById("admin-root");
  if (!root) return;
  let signedIn = false;
  let message = "";
  try {
    const session = await staffApi("/api/session");
    signedIn = session.ok;
    if (!signedIn && session.ready === false) message = "كلمة مرور الموظف غير مضبوطة على السيرفر.";
  } catch (error) {
    message = "تعذّر الاتصال بالسيرفر. افتح الموقع من خلال السيرفر وليس كملف محفوظ.";
  }
  destroyAdminMap();
  root.innerHTML = signedIn ? adminDesk() : adminLogin(message);
  root.onsubmit = onAdminSubmit;
  root.onclick = onAdminClick;
  const type = root.querySelector('[name="type"]');
  const form = root.querySelector("#admin-add");
  if (type && form) type.onchange = () => form.classList.toggle("is-car", type.value === "car");
  if (form) mountAdminMap(form);
  if (signedIn) loadVisitCount();
}

async function onAdminSubmit(event) {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  if (form.id !== "admin-login" && form.id !== "admin-add") return;
  event.preventDefault();
  const error = form.querySelector(".form-error");
  if (error) error.textContent = "";
  try {
    if (form.id === "admin-login") {
      await staffApi("/api/login", {
        method: "POST",
        body: JSON.stringify({ password: new FormData(form).get("password") })
      });
      await mountAdmin();
      return;
    }
    const button = form.querySelector('[type="submit"]');
    if (button) button.disabled = true;
    const data = {};
    new FormData(form).forEach((value, key) => {
      if (value instanceof File) return;
      data[key] = value;
    });
    data.offer = form.querySelector('[name="offer"]').checked;
    if (form.querySelector('[name="atOffice"]').checked) {
      data.lat = CONFIG.office.lat;
      data.lng = CONFIG.office.lng;
    }
    data.photos = await uploadMedia(form.querySelector('[name="photos"]').files);
    data.videos = await uploadMedia(form.querySelector('[name="videos"]').files);
    const saved = await staffApi("/api/listings", { method: "POST", body: JSON.stringify(data) });
    applyListings(saved.listings);
    toast(saved.warning || "أُضيف الإعلان");
    await mountAdmin();
  } catch (err) {
    if (error) error.textContent = err.message;
    const button = form.querySelector('[type="submit"]');
    if (button) button.disabled = false;
  }
}

async function uploadMedia(fileList) {
  const files = Array.from(fileList || []).filter((file) => file && file.size > 0);
  if (!files.length) return [];
  const body = new FormData();
  files.forEach((file) => body.append("files", file));
  const res = await fetch("/api/uploads", { method: "POST", credentials: "same-origin", body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "تعذّر رفع الملفات.");
  return (data.files || []).map((file) => file.url);
}

let adminMap = null;

function destroyAdminMap() {
  if (adminMap) {
    adminMap.remove();
    adminMap = null;
  }
}

function mountAdminMap(form) {
  destroyAdminMap();
  const el = document.getElementById("admin-map");
  if (!el || typeof L === "undefined") return;
  const latInput = form.querySelector('[name="lat"]');
  const lngInput = form.querySelector('[name="lng"]');
  const govSelect = form.querySelector('[name="gov"]');
  const officeBox = form.querySelector('[name="atOffice"]');
  const start = govById[govSelect.value] || { lat: CONFIG.office.lat, lng: CONFIG.office.lng };
  const map = L.map(el, { scrollWheelZoom: false }).setView([start.lat, start.lng], 12);
  adminMap = map;
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap"
  }).addTo(map);
  let marker = null;
  function place(lat, lng, zoom) {
    latInput.value = Number(lat).toFixed(6);
    lngInput.value = Number(lng).toFixed(6);
    if (marker) marker.setLatLng([lat, lng]);
    else marker = L.marker([lat, lng], { icon: makeIcon({ deal: "sale" }) }).addTo(map);
    if (zoom) map.setView([lat, lng], zoom);
  }
  map.on("click", (event) => {
    officeBox.checked = false;
    place(event.latlng.lat, event.latlng.lng);
  });
  govSelect.addEventListener("change", () => {
    if (latInput.value) return;
    const next = govById[govSelect.value];
    if (next) map.setView([next.lat, next.lng], 11);
  });
  officeBox.addEventListener("change", () => {
    if (!officeBox.checked) return;
    place(CONFIG.office.lat, CONFIG.office.lng, 15);
  });
  map.on("click", () => map.scrollWheelZoom.enable());
  setTimeout(() => map.invalidateSize(), 200);
}

async function onAdminClick(event) {
  const root = event.currentTarget;
  if (event.target.id === "admin-logout") {
    await staffApi("/api/logout", { method: "POST", body: "{}" }).catch(() => {});
    await mountAdmin();
    return;
  }
  const button = event.target.closest("[data-delete]");
  if (!button) return;
  const item = byId(button.dataset.delete);
  if (!item || !confirm("حذف «" + item.title + "» من الموقع؟")) return;
  button.disabled = true;
  try {
    const saved = await staffApi("/api/listings/" + encodeURIComponent(item.id), { method: "DELETE" });
    applyListings(saved.listings);
    toast(saved.warning || "حُذف الإعلان");
    await mountAdmin();
  } catch (err) {
    button.disabled = false;
    const error = root.querySelector("#admin-error");
    if (error) error.textContent = err.message;
    else toast(err.message);
  }
}

function renderMissing() {
  mapPayload = null;
  return `<div class="wrap page"><div class="empty"><h3>الصفحة غير موجودة</h3><p>ربما نُقل الإعلان أو الرابط ناقص.</p><a class="btn btn-ink" href="#/">العودة للرئيسية</a></div></div>`;
}

function renderFooter() {
  const pages = [
    ["#/", "الرئيسية"],
    ["#/listings", "العقارات"],
    ["#/offers", "العروض"],
    ["#/map", "الخريطة"],
    ["#/governorates", "المحافظات"],
    ["#/about", "المكتب"],
    ["#/contact", "تواصل"],
    ["#/request", "طلب عقار"],
    ["#/favorites", "المفضلة"]
  ];
  document.getElementById("footer").innerHTML = `<div class="wrap">
    <div class="foot-grid">
      <div>
        <a class="foot-logo" href="#/"><img src="assets/logo.png" alt="شعار مكتب عزيزة" width="140" height="78"></a>
        <span class="foot-brand">عزيزة</span>
        <p>بيع وشراء وتأجير في المحافظات السورية، مع خريطة لكل إعلان.</p>
        <p style="margin-top:10px"><a class="ltr" href="tel:${esc(CONFIG.phone)}">${esc(CONFIG.phoneDisplay)}</a></p>
        <p>${esc(CONFIG.address)}</p>
      </div>
      <div>
        <div class="foot-title">الأقسام</div>
        <ul class="cols-2">${TYPES.map((type) => `<li><a href="#/listings?type=${type.id}">${esc(type.name)}</a></li>`).join("")}</ul>
      </div>
      <div>
        <div class="foot-title">المحافظات</div>
        <ul class="cols-2">${GOVERNORATES.map((gov) => `<li><a href="#/governorate/${gov.id}">${esc(gov.name)}</a></li>`).join("")}</ul>
      </div>
      <div>
        <div class="foot-title">الصفحات</div>
        <ul>${pages.map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join("")}</ul>
      </div>
    </div>
    <div class="legal"><span>© ${new Date().getFullYear()} مكتب عزيزة العقاري</span><span>بيع · شراء · تأجير</span><a href="#/admin">لوحة الموظف</a></div>
  </div>`;
}

function setMeta(title, description) {
  document.title = title;
  const meta = document.querySelector('meta[name="description"]');
  if (meta && description) meta.setAttribute("content", description);
}

function navKey(name) {
  if (name === "property") return "listings";
  if (name === "governorate") return "governorates";
  return name || "home";
}

function highlightNav(name) {
  const key = navKey(name);
  document.querySelectorAll("[data-nav]").forEach((link) => {
    const on = link.dataset.nav === key;
    link.classList.toggle("is-on", on);
    if (on) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

function destroyMap() {
  if (mapInstance) {
    mapInstance.remove();
    mapInstance = null;
  }
}

function makeIcon(item) {
  const kind = item.office ? "office" : item.offer ? "offer" : item.deal === "rent" ? "rent" : "sale";
  return L.divIcon({
    className: "pin-wrap",
    html: `<span class="pin ${kind}"></span>`,
    iconSize: [22, 22],
    iconAnchor: [11, 20],
    popupAnchor: [0, -16]
  });
}

function mountMap() {
  const el = document.getElementById("leaflet");
  if (!el || !mapPayload) return;
  if (typeof L === "undefined") {
    el.innerHTML = '<p class="map-fallback">تعذّر تحميل الخريطة. تحقق من الاتصال ثم أعد فتح الصفحة.</p>';
    return;
  }
  const map = L.map(el, { scrollWheelZoom: false });
  mapInstance = map;
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap"
  }).addTo(map);
  map.on("click", () => map.scrollWheelZoom.enable());
  map.on("mouseout", () => map.scrollWheelZoom.disable());

  if (mapPayload.office) {
    const point = [CONFIG.office.lat, CONFIG.office.lng];
    map.setView(point, 15);
    L.marker(point, { icon: makeIcon({ office: true }) })
      .addTo(map)
      .bindPopup(`<div class="pop"><strong>مقر مكتب عزيزة</strong><div>${esc(CONFIG.address)}</div></div>`, { maxWidth: 220 })
      .openPopup();
  } else {
    const items = mapPayload.items || [];
    items.forEach((item) => {
      L.marker([item.lat, item.lng], { icon: makeIcon(item) })
        .addTo(map)
        .bindPopup(`<div class="pop"><strong>${esc(item.title)}</strong><div>${priceHtml(item)}</div><a href="#/property/${esc(item.id)}">عرض الإعلان</a></div>`, { maxWidth: 230 });
    });
    if (items.length === 1) map.setView([items[0].lat, items[0].lng], mapPayload.zoom || 14);
    else if (items.length > 1) {
      map.fitBounds(L.latLngBounds(items.map((item) => [item.lat, item.lng])), {
        padding: [32, 32],
        maxZoom: mapPayload.maxZoom || 12
      });
    } else map.setView([35.2, 38.5], 6);
  }
  setTimeout(() => map.invalidateSize(), 150);
}

function phoneOk(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15;
}

function requestText(data) {
  const typeName = data.type && typeById[data.type] ? typeById[data.type].name : "أي قسم";
  const govName = data.gov && govById[data.gov] ? govById[data.gov].name : "أي محافظة";
  return [
    "طلب جديد لمكتب عزيزة",
    "الاسم: " + data.name,
    "الهاتف: " + data.phone,
    "الغرض: " + (data.deal || "شراء"),
    "القسم: " + typeName,
    "المحافظة: " + govName,
    data.budget ? "الميزانية: " + data.budget + " دولار" : "",
    data.area ? "المساحة التقريبية: " + data.area : "",
    data.note ? "التفاصيل: " + data.note : ""
  ].filter(Boolean).join("\n");
}

function contactText(data) {
  return [
    "رسالة إلى مكتب عزيزة",
    "الاسم: " + data.name,
    "الهاتف: " + data.phone,
    "الموضوع: " + (data.topic || "استفسار عام"),
    "الرسالة: " + (data.note || "")
  ].join("\n");
}

function readForm(form) {
  const data = {};
  new FormData(form).forEach((value, key) => { data[key] = String(value).trim(); });
  return data;
}

function showFormError(form, message) {
  const el = form.querySelector(".form-error");
  if (!el) return;
  el.hidden = !message;
  el.textContent = message || "";
}

function closeNav() {
  document.body.classList.remove("nav-open");
  const btn = document.getElementById("menu-btn");
  if (btn) btn.setAttribute("aria-expanded", "false");
}

function render(options = {}) {
  const route = parseRoute();
  if (flash && flash.view !== route.name) flash = null;
  const open = document.querySelector(".filters-wrap");
  if (open) filtersOpen = open.open;
  destroyAdminMap();
  destroyMap();
  let html = "";
  let title = "مكتب عزيزة العقاري";
  let description = "بيع وشراء وتأجير في المحافظات السورية، مع خريطة لكل إعلان.";

  if (route.name === "home") {
    html = renderHome();
    title = "مكتب عزيزة العقاري | بيع وشراء وتأجير";
  } else if (route.name === "listings") {
    html = renderListings(route);
    title = "الإعلانات | عزيزة";
  } else if (route.name === "offers") {
    html = renderOffers();
    title = "العروض | عزيزة";
  } else if (route.name === "map") {
    html = renderMap(route);
    title = "الخريطة | عزيزة";
  } else if (route.name === "governorates") {
    html = renderGovernorates();
    title = "المحافظات | عزيزة";
  } else if (route.name === "governorate") {
    html = renderGovernorate(route);
    const gov = govById[route.parts[1]];
    title = (gov ? gov.name : "المحافظة") + " | عزيزة";
  } else if (route.name === "property") {
    const item = byId(route.parts[1]);
    html = renderProperty(route);
    if (item) {
      title = item.title + " | عزيزة";
      description = item.description;
    }
  } else if (route.name === "about") {
    html = renderAbout();
    title = "المكتب | عزيزة";
  } else if (route.name === "contact") {
    html = renderContact();
    title = "تواصل | عزيزة";
  } else if (route.name === "request") {
    html = renderRequest();
    title = "طلب عقار | عزيزة";
  } else if (route.name === "favorites") {
    html = renderFavorites();
    title = "المفضلة | عزيزة";
  } else if (route.name === "admin") {
    html = renderAdmin();
    title = "لوحة الموظف | عزيزة";
  } else html = renderMissing();

  view.innerHTML = html;
  if (window.matchMedia("(min-width: 901px)").matches) {
    document.querySelectorAll(".filters-wrap").forEach((el) => { el.open = true; });
  }
  setMeta(title, description);
  highlightNav(route.name);
  updateFavCount();
  closeNav();
  mountMap();
  if (route.name === "admin") mountAdmin();

  const jump = route.params.get("go");
  if (jump) {
    requestAnimationFrame(() => document.getElementById(jump)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  } else if (options.scroll !== false) {
    window.scrollTo(0, 0);
  }
}

function toggleFav(id) {
  const favs = loadFavs();
  const index = favs.indexOf(id);
  const added = index < 0;
  if (added) favs.push(id);
  else favs.splice(index, 1);
  localStorage.setItem("aziza-favs", JSON.stringify(favs));
  updateFavCount();
  toast(added ? "أُضيف إلى المفضلة" : "أُزيل من المفضلة");
  if (parseRoute().name === "favorites") render({ scroll: false });
  else {
    document.querySelectorAll(`[data-fav="${CSS.escape(id)}"]`).forEach((btn) => {
      btn.classList.toggle("is-on", added);
      btn.setAttribute("aria-pressed", added ? "true" : "false");
    });
  }
}

function bind() {
  document.getElementById("top-phone").textContent = CONFIG.phoneDisplay;
  document.getElementById("top-phone").href = "tel:" + CONFIG.phone;
  document.getElementById("top-hours").textContent = CONFIG.hours;
  renderFooter();

  document.getElementById("menu-btn").addEventListener("click", () => {
    const open = document.body.classList.toggle("nav-open");
    document.getElementById("menu-btn").setAttribute("aria-expanded", open ? "true" : "false");
  });

  document.addEventListener("click", (event) => {
    const fav = event.target.closest("[data-fav]");
    if (fav) {
      event.preventDefault();
      toggleFav(fav.dataset.fav);
      return;
    }
    const shot = event.target.closest("[data-shot]");
    if (shot) {
      const main = document.getElementById("gallery-main");
      const index = Number(shot.dataset.shot);
      if (main && activeGallery[index]) main.src = activeGallery[index];
      shot.parentElement.querySelectorAll("[data-shot]").forEach((btn) => btn.classList.toggle("is-on", btn === shot));
      return;
    }
    const share = event.target.closest("[data-share]");
    if (share) {
      const item = byId(share.dataset.share);
      if (!item) return;
      const url = listingUrl(item.id);
      const payload = { title: item.title, text: item.title + " — مكتب عزيزة", url };
      if (navigator.share) {
        navigator.share(payload).catch(() => {});
      } else {
        copyText(url).then(() => toast("تم نسخ رابط الإعلان")).catch(() => toast("تعذّر نسخ الرابط"));
      }
      return;
    }
    const copy = event.target.closest("[data-copy]");
    if (copy) {
      const source = document.getElementById(copy.dataset.copy);
      if (!source) return;
      copyText(source.textContent || "").then(() => toast("تم نسخ النص")).catch(() => toast("تعذّر النسخ"));
      return;
    }
    const jump = event.target.closest("[data-jump]");
    if (jump) {
      document.getElementById(jump.dataset.jump)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (document.body.classList.contains("nav-open") && !event.target.closest(".site-nav") && !event.target.closest("#menu-btn")) {
      closeNav();
    }
  });

  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.id === "admin-login" || form.id === "admin-add") return;
    if (form.id === "hero-search" || form.dataset.filterForm) {
      event.preventDefault();
      const base = form.dataset.filterForm || "/listings";
      navigate(base + queryFrom(form));
      return;
    }
    if (form.id === "request-form" || form.id === "contact-form") {
      event.preventDefault();
      const data = readForm(form);
      if (!data.name || !phoneOk(data.phone)) {
        showFormError(form, "اكتب الاسم ورقم هاتف صحيح.");
        return;
      }
      if (form.id === "contact-form" && !data.note) {
        showFormError(form, "اكتب الرسالة قبل الإرسال.");
        return;
      }
      const kind = form.id === "request-form" ? "request" : "contact";
      const text = kind === "request" ? requestText(data) : contactText(data);
      saveLead(kind, data);
      flash = { view: kind, text };
      render({ scroll: false });
    }
  });

  document.addEventListener("change", (event) => {
    const form = event.target.closest("[data-filter-form]");
    if (!form) return;
    if (event.target.matches("select, input[type=checkbox]")) {
      navigate(form.dataset.filterForm + queryFrom(form));
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeNav();
  });

  document.addEventListener("error", (event) => {
    if (event.target && event.target.tagName === "IMG") event.target.remove();
  }, true);

  window.addEventListener("hashchange", () => render());
  render();
  recordVisit();
}

refreshListings().finally(bind);
})();
