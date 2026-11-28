"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 8765;
const DATA_FILE = path.join(ROOT, "data", "listings.json");
const VISITS_FILE = path.join(ROOT, "data", "visits.json");
const UPLOAD_DIR = path.join(ROOT, "uploads");
const IMAGE_MAX = 8 * 1024 * 1024;
const VIDEO_MAX = 40 * 1024 * 1024;
const UPLOAD_MAX = 80 * 1024 * 1024;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const STAFF_SALT = "d1cb9746cf15edda77bbaee720193c5e";
const STAFF_HASH = "979971d6bb9277f609752e5f52f2830eca478d0ac5999fb3b1160ed1c28b3129";
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || "";
const GITHUB_REPO = process.env.GITHUB_REPO || "mohamedajaj1213e/aziza";
const GITHUB_BRANCH = process.env.GITHUB_BRANCH || "listings";
const GITHUB_PATH = "data/listings.json";
const SESSION_MS = 12 * 60 * 60 * 1000;
const SCRYPT = { N: 16384, r: 8, p: 1 };

const TYPES = new Set([
  "house", "apartment", "villa", "shop", "kiosk", "office", "clinic", "hall",
  "cafe", "restaurant", "hotel", "warehouse", "club", "carwash", "land", "farm", "car"
]);

const GOVS = {
  damascus: [33.5138, 36.2765],
  "rif-dimashq": [33.52, 36.4],
  aleppo: [36.2021, 37.1343],
  homs: [34.7324, 36.7137],
  hama: [35.1318, 36.7578],
  latakia: [35.5317, 35.7906],
  tartus: [34.889, 35.8866],
  idlib: [35.9306, 36.6339],
  daraa: [32.6189, 36.1021],
  suwayda: [32.7094, 36.5695],
  quneitra: [33.1259, 35.8246],
  deir: [35.3354, 40.1408],
  raqqa: [35.9594, 39.0025],
  hasakah: [36.5024, 40.7477]
};

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

const BLOCKED = new Set(["server.js", "package.json", "package-lock.json", "render.yaml"]);

let listings = [];
let visits = {};
let githubSha = "";
let writeChain = Promise.resolve();
const sessions = new Map();
const attempts = new Map();

function loadLocal() {
  listings = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  if (!Array.isArray(listings)) throw new Error("listings.json must be an array");
}

function today() {
  return new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function loadVisits() {
  try {
    const parsed = JSON.parse(fs.readFileSync(VISITS_FILE, "utf8"));
    visits = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    visits = {};
  }
}

function saveVisits() {
  const keys = Object.keys(visits).sort().slice(-14);
  const keep = {};
  keys.forEach((key) => {
    keep[key] = visits[key];
  });
  visits = keep;
  fs.mkdirSync(path.dirname(VISITS_FILE), { recursive: true });
  fs.writeFileSync(VISITS_FILE, JSON.stringify(visits, null, 2) + "\n");
}

function visitCookie(day, req) {
  const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  return "aziza_seen=" + day + "; HttpOnly; SameSite=Lax; Path=/; Max-Age=172800" + secure;
}

function recordVisit(req) {
  const day = today();
  const cookies = parseCookies(req);
  const count = Number(visits[day]) || 0;
  if (cookies.aziza_staff && currentSession(req)) return { today: count, cookie: "" };
  if (cookies.aziza_seen === day) return { today: count, cookie: "" };
  visits[day] = count + 1;
  saveVisits();
  return { today: visits[day], cookie: visitCookie(day, req) };
}

function clean(value, max) {
  return String(value ?? "")
    .replace(/[\u0000-\u001F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function optionalNumber(value, min, max) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return NaN;
  return n;
}

function passwordOk(input) {
  const given = String(input || "");
  if (ADMIN_PASSWORD) {
    const a = Buffer.from(given);
    const b = Buffer.from(ADMIN_PASSWORD);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  if (!STAFF_HASH || !STAFF_SALT) return false;
  const hash = crypto.scryptSync(given, STAFF_SALT, 32, SCRYPT);
  const expected = Buffer.from(STAFF_HASH, "hex");
  return crypto.timingSafeEqual(hash, expected);
}

function staffReady() {
  return Boolean(ADMIN_PASSWORD || (STAFF_HASH && STAFF_SALT));
}

function clientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req.socket.remoteAddress || "local";
}

function tooManyAttempts(ip) {
  const now = Date.now();
  const row = attempts.get(ip);
  if (!row || row.reset < now) return false;
  return row.count >= 8;
}

function noteAttempt(ip, success) {
  const now = Date.now();
  const row = attempts.get(ip);
  if (success) {
    attempts.delete(ip);
    return;
  }
  if (!row || row.reset < now) attempts.set(ip, { count: 1, reset: now + 10 * 60 * 1000 });
  else row.count += 1;
}

function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || "").split(";").forEach((part) => {
    const index = part.indexOf("=");
    if (index > 0) out[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  });
  return out;
}

function currentSession(req) {
  const token = parseCookies(req).aziza_staff;
  if (!token) return null;
  const row = sessions.get(token);
  if (!row) return null;
  if (row.expires < Date.now()) {
    sessions.delete(token);
    return null;
  }
  return token;
}

function cookie(token, req) {
  const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  if (!token) return "aziza_staff=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0" + secure;
  return "aziza_staff=" + token + "; HttpOnly; SameSite=Lax; Path=/; Max-Age=" + Math.floor(SESSION_MS / 1000) + secure;
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "");
  try {
    return new URL(origin).host === host;
  } catch (error) {
    return false;
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 100000) {
        reject(Object.assign(new Error("الطلب كبير جداً."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(Object.assign(new Error("البيانات غير مفهومة."), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function send(res, status, payload, extraHeaders) {
  const body = JSON.stringify(payload);
  res.writeHead(status, Object.assign({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }, extraHeaders || {}));
  res.end(body);
}

function nextRef() {
  let max = 2400;
  listings.forEach((item) => {
    const n = Number(String(item.ref || "").replace(/\D/g, ""));
    if (n > max) max = n;
  });
  return "AZ-" + (max + 1);
}

function createListing(body) {
  const title = clean(body.title, 140);
  const type = clean(body.type, 20);
  const deal = body.deal === "rent" ? "rent" : body.deal === "sale" ? "sale" : "";
  const gov = clean(body.gov, 30);
  const city = clean(body.city, 80);
  const address = clean(body.address, 160);
  const description = clean(body.description, 2000);
  const price = Number(body.price);
  if (title.length < 4) throw Object.assign(new Error("اكتب عنوان الإعلان."), { status: 400 });
  if (!TYPES.has(type)) throw Object.assign(new Error("اختر قسماً صحيحاً."), { status: 400 });
  if (!deal) throw Object.assign(new Error("حدد البيع أو الإيجار."), { status: 400 });
  if (!GOVS[gov]) throw Object.assign(new Error("اختر المحافظة."), { status: 400 });
  if (city.length < 2) throw Object.assign(new Error("اكتب المدينة أو الحي."), { status: 400 });
  if (address.length < 4) throw Object.assign(new Error("اكتب العنوان."), { status: 400 });
  if (description.length < 12) throw Object.assign(new Error("اكتب وصفاً أوضح للإعلان."), { status: 400 });
  if (!Number.isFinite(price) || price <= 0 || price > 100000000) {
    throw Object.assign(new Error("السعر غير صالح."), { status: 400 });
  }

  let lat = Number(body.lat);
  let lng = Number(body.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    lat = GOVS[gov][0];
    lng = GOVS[gov][1];
  }
  if (lat < 32 || lat > 37.6 || lng < 35.4 || lng > 42.5) {
    throw Object.assign(new Error("الموقع خارج سوريا."), { status: 400 });
  }

  const features = String(body.features || "")
    .split(/[,،]/)
    .map((part) => clean(part, 40))
    .filter(Boolean)
    .slice(0, 12);
  const photo = clean(body.photo, 400);
  const photos = mediaUrls(body.photos, 8, isPhotoUrl);
  const videos = mediaUrls(body.videos, 2, isVideoUrl);
  if (isPhotoUrl(photo) && photos.indexOf(photo) < 0) photos.unshift(photo);
  const offer = body.offer === true || body.offer === "true" || body.offer === "on";
  const oldPrice = Number(body.oldPrice);
  if (offer && (!Number.isFinite(oldPrice) || oldPrice <= price)) {
    throw Object.assign(new Error("السعر القديم يجب أن يكون أعلى من السعر الجديد."), { status: 400 });
  }

  const item = {
    id: "az-" + Date.now().toString(36),
    title,
    type,
    deal,
    gov,
    city,
    address,
    price,
    lat,
    lng,
    img: 0,
    description,
    date: today(),
    ref: nextRef()
  };

  const area = optionalNumber(body.area, 1, 10000000);
  const rooms = optionalNumber(body.rooms, 1, 40);
  const baths = optionalNumber(body.baths, 1, 20);
  const floor = clean(body.floor, 40);
  if (Number.isNaN(area) || Number.isNaN(rooms) || Number.isNaN(baths)) {
    throw Object.assign(new Error("المساحة أو عدد الغرف غير صالح."), { status: 400 });
  }
  if (type === "car") {
    const year = optionalNumber(body.year, 1980, 2035);
    const km = optionalNumber(body.km, 0, 2000000);
    if (!year || Number.isNaN(year) || km == null || Number.isNaN(km)) {
      throw Object.assign(new Error("اكتب سنة السيارة والمسافة."), { status: 400 });
    }
    item.year = year;
    item.km = km == null ? 0 : km;
    item.fuel = clean(body.fuel, 20) || "بنزين";
    item.gearbox = clean(body.gearbox, 20) || "أوتوماتيك";
  } else {
    if (area) item.area = area;
    if (rooms) item.rooms = rooms;
    if (baths) item.baths = baths;
    if (floor) item.floor = floor;
  }
  if (features.length) item.features = features;
  if (offer) {
    item.offer = true;
    item.oldPrice = oldPrice;
  }
  if (photos.length) item.photos = photos.slice(0, 8);
  if (videos.length) item.videos = videos;
  return item;
}

function mediaUrls(value, limit, accept) {
  const list = Array.isArray(value) ? value : [];
  return list.map((entry) => clean(entry, 240)).filter(accept).slice(0, limit);
}

function isPhotoUrl(url) {
  return /^\/uploads\/[a-f0-9]{24}\.(jpe?g|png|webp|gif)$/i.test(url) || /^https:\/\/\S+$/i.test(url);
}

function isVideoUrl(url) {
  return /^\/uploads\/[a-f0-9]{24}\.(mp4|webm)$/i.test(url);
}

function sniffMedia(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", kind: "image" };
  if (buf.length >= 8 && buf[0] === 0x89 && buf.toString("ascii", 1, 4) === "PNG") return { ext: "png", kind: "image" };
  if (buf.length >= 6 && buf.toString("ascii", 0, 4) === "GIF8") return { ext: "gif", kind: "image" };
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return { ext: "webp", kind: "image" };
  if (buf.length >= 12 && buf.toString("ascii", 4, 8) === "ftyp") return { ext: "mp4", kind: "video" };
  if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return { ext: "webm", kind: "video" };
  return null;
}

function parseMultipart(buffer, boundary) {
  const files = [];
  const marker = Buffer.from("--" + boundary);
  const sep = Buffer.from("\r\n--" + boundary);
  let cursor = buffer.indexOf(marker);
  if (cursor < 0) return files;
  cursor += marker.length;
  while (cursor < buffer.length) {
    if (buffer.subarray(cursor, cursor + 2).equals(Buffer.from("--"))) break;
    if (buffer.subarray(cursor, cursor + 2).equals(Buffer.from("\r\n"))) cursor += 2;
    const next = buffer.indexOf(sep, cursor);
    const chunk = buffer.subarray(cursor, next === -1 ? buffer.length : next);
    const splitAt = chunk.indexOf(Buffer.from("\r\n\r\n"));
    if (splitAt > 0) {
      const headers = chunk.subarray(0, splitAt).toString("utf8");
      const body = chunk.subarray(splitAt + 4);
      if (/filename="/i.test(headers) && body.length) files.push(body);
    }
    if (next === -1) break;
    cursor = next + sep.length;
  }
  return files;
}

function readUploads(req) {
  return new Promise((resolve, reject) => {
    const header = String(req.headers["content-type"] || "");
    const match = header.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    if (!match) {
      reject(Object.assign(new Error("ارفع الصور أو الفيديو من النموذج."), { status: 400 }));
      return;
    }
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > UPLOAD_MAX) {
        reject(Object.assign(new Error("حجم الملفات أكبر من المسموح."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(parseMultipart(Buffer.concat(chunks), match[1] || match[2]));
      } catch (error) {
        reject(Object.assign(new Error("تعذّر قراءة الملفات."), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

async function saveUploads(req) {
  const parts = await readUploads(req);
  if (!parts.length) throw Object.assign(new Error("اختر صورة أو فيديو."), { status: 400 });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const saved = [];
  let images = 0;
  let videos = 0;
  for (const body of parts) {
    const kind = sniffMedia(body);
    if (!kind) throw Object.assign(new Error("يُقبل JPG وPNG وWEBP وGIF وMP4 وWEBM فقط."), { status: 400 });
    const max = kind.kind === "video" ? VIDEO_MAX : IMAGE_MAX;
    if (body.length > max) {
      throw Object.assign(new Error(kind.kind === "video" ? "الفيديو أكبر من 40 ميغابايت." : "الصورة أكبر من 8 ميغابايت."), { status: 413 });
    }
    if (kind.kind === "video") videos += 1;
    else images += 1;
    if (images > 8 || videos > 2) throw Object.assign(new Error("الحد 8 صور وفيديوهان لكل إعلان."), { status: 400 });
    const name = crypto.randomBytes(12).toString("hex") + "." + kind.ext;
    fs.writeFileSync(path.join(UPLOAD_DIR, name), body);
    saved.push({ url: "/uploads/" + name, kind: kind.kind });
  }
  return saved;
}

function removeUploads(item) {
  const urls = [].concat(item.photos || [], item.videos || []);
  urls.forEach((url) => {
    if (!isPhotoUrl(url) && !isVideoUrl(url)) return;
    if (!String(url).startsWith("/uploads/")) return;
    const name = path.basename(url);
    if (!/^[a-f0-9]{24}\.(jpe?g|png|webp|gif|mp4|webm)$/i.test(name)) return;
    fs.unlink(path.join(UPLOAD_DIR, name), () => {});
  });
}

function githubHeaders() {
  return {
    Accept: "application/vnd.github+json",
    Authorization: "Bearer " + GITHUB_TOKEN,
    "User-Agent": "aziza-office",
    "X-GitHub-Api-Version": "2022-11-28"
  };
}

async function github(method, apiPath, body) {
  const res = await fetch("https://api.github.com" + apiPath, {
    method,
    headers: Object.assign(githubHeaders(), body ? { "Content-Type": "application/json" } : {}),
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch (error) {
    data = { message: text };
  }
  return { ok: res.ok, status: res.status, data };
}

async function ensureBranch() {
  const existing = await github("GET", "/repos/" + GITHUB_REPO + "/branches/" + GITHUB_BRANCH);
  if (existing.ok) return;
  const main = await github("GET", "/repos/" + GITHUB_REPO + "/git/ref/heads/main");
  if (!main.ok) throw new Error(main.data && main.data.message ? main.data.message : "تعذّر قراءة المستودع.");
  const created = await github("POST", "/repos/" + GITHUB_REPO + "/git/refs", {
    ref: "refs/heads/" + GITHUB_BRANCH,
    sha: main.data.object.sha
  });
  if (!created.ok && created.status !== 422) {
    throw new Error(created.data && created.data.message ? created.data.message : "تعذّر حفظ الإعلانات.");
  }
}

async function loadRemote() {
  if (!GITHUB_TOKEN) return false;
  const file = await github("GET", "/repos/" + GITHUB_REPO + "/contents/" + GITHUB_PATH + "?ref=" + GITHUB_BRANCH);
  if (!file.ok || !file.data || !file.data.content) return false;
  const text = Buffer.from(String(file.data.content).replace(/\s/g, ""), "base64").toString("utf8");
  const parsed = JSON.parse(text);
  if (!Array.isArray(parsed)) return false;
  listings = parsed;
  githubSha = file.data.sha || "";
  fs.writeFileSync(DATA_FILE, JSON.stringify(listings, null, 2) + "\n");
  return true;
}

async function saveRemote(text) {
  if (!GITHUB_TOKEN) return false;
  await ensureBranch();
  const current = await github("GET", "/repos/" + GITHUB_REPO + "/contents/" + GITHUB_PATH + "?ref=" + GITHUB_BRANCH);
  const sha = current.ok && current.data ? current.data.sha : githubSha || undefined;
  const put = await github("PUT", "/repos/" + GITHUB_REPO + "/contents/" + GITHUB_PATH, {
    message: "Update listings from the staff desk",
    content: Buffer.from(text, "utf8").toString("base64"),
    branch: GITHUB_BRANCH,
    sha
  });
  if (!put.ok) throw new Error(put.data && put.data.message ? put.data.message : "تعذّر حفظ النسخة الدائمة.");
  githubSha = put.data && put.data.content ? put.data.content.sha : "";
  return true;
}

function persist() {
  const text = JSON.stringify(listings, null, 2) + "\n";
  fs.writeFileSync(DATA_FILE, text);
  writeChain = writeChain.then(() => saveRemote(text), () => saveRemote(text));
  return writeChain.then(() => {
    if (!GITHUB_TOKEN && process.env.RENDER) {
      return { durable: false, warning: "حُفظ الإعلان على السيرفر الحالي. لن يبقى بعد إعادة التشغيل إلا بعد ضبط GITHUB_TOKEN." };
    }
    return { durable: Boolean(GITHUB_TOKEN) };
  }).catch((error) => {
    console.error("Listing backup failed:", error.message);
    return { durable: false, warning: "حُفظ الإعلان الآن، لكن النسخة الدائمة لم تُكتب. قد يختفي بعد إعادة تشغيل السيرفر." };
  });
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === "/") rel = "/index.html";
  if (rel.includes("\0")) {
    res.writeHead(400);
    res.end("Bad request");
    return;
  }
  const file = path.resolve(ROOT, "." + rel);
  const root = path.resolve(ROOT);
  if (file !== root && !file.startsWith(root + path.sep)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  const base = path.basename(file);
  if (base.startsWith(".") || BLOCKED.has(base) || rel.startsWith("/data/")) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("غير موجود");
      return;
    }
    const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
    const cache = /\.(png|jpe?g|gif|svg|webp|ico|mp4|webm)$/i.test(file)
      ? "public, max-age=86400"
      : "no-cache";
    res.writeHead(200, {
      "Content-Type": type,
      "Cache-Control": cache,
      "X-Content-Type-Options": "nosniff"
    });
    fs.createReadStream(file).pipe(res);
  });
}

async function handleApi(req, res, parts) {
  if (!sameOrigin(req)) {
    send(res, 403, { error: "الطلب مرفوض." });
    return;
  }
  const method = req.method;
  const name = parts[1] || "";
  const id = parts[2] ? decodeURIComponent(parts[2]) : "";

  if (method === "GET" && name === "listings" && !id) {
    send(res, 200, { listings });
    return;
  }
  if (method === "POST" && name === "visit") {
    const visit = recordVisit(req);
    send(res, 200, { ok: true }, visit.cookie ? { "Set-Cookie": visit.cookie } : undefined);
    return;
  }
  if (method === "GET" && name === "session") {
    send(res, 200, { ok: Boolean(currentSession(req)), ready: staffReady() });
    return;
  }
  if (method === "POST" && name === "logout") {
    const token = currentSession(req);
    if (token) sessions.delete(token);
    send(res, 200, { ok: true }, { "Set-Cookie": cookie("", req) });
    return;
  }
  if (method === "POST" && name === "login") {
    const ip = clientIp(req);
    if (tooManyAttempts(ip)) {
      send(res, 429, { error: "محاولات كثيرة. انتظر عشر دقائق ثم أعد المحاولة." });
      return;
    }
    if (!staffReady()) {
      send(res, 503, { error: "كلمة مرور الموظف غير مضبوطة على السيرفر." });
      return;
    }
    const body = await readBody(req);
    if (!passwordOk(body.password)) {
      noteAttempt(ip, false);
      send(res, 401, { error: "كلمة المرور غير صحيحة." });
      return;
    }
    noteAttempt(ip, true);
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, { expires: Date.now() + SESSION_MS });
    send(res, 200, { ok: true }, { "Set-Cookie": cookie(token, req) });
    return;
  }

  if (!currentSession(req)) {
    send(res, 401, { error: "سجل الدخول أولاً." });
    return;
  }

  if (method === "GET" && name === "visits") {
    const day = today();
    send(res, 200, { date: day, today: Number(visits[day]) || 0 });
    return;
  }

  if (method === "POST" && name === "uploads") {
    const files = await saveUploads(req);
    send(res, 201, { files });
    return;
  }
  if (method === "POST" && name === "listings" && !id) {
    const body = await readBody(req);
    const item = createListing(body);
    listings.unshift(item);
    const saved = await persist();
    send(res, 201, Object.assign({ listings, item }, saved));
    return;
  }
  if (method === "DELETE" && name === "listings" && id) {
    const index = listings.findIndex((item) => item.id === id);
    if (index < 0) {
      send(res, 404, { error: "الإعلان غير موجود." });
      return;
    }
    removeUploads(listings[index]);
    listings.splice(index, 1);
    const saved = await persist();
    send(res, 200, Object.assign({ listings }, saved));
    return;
  }
  send(res, 404, { error: "غير موجود." });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts[0] === "api") {
    handleApi(req, res, parts).catch((error) => {
      if (res.headersSent) return;
      send(res, error.status || 500, { error: error.message || "تعذّر تنفيذ الطلب." });
    });
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    res.end("Method not allowed");
    return;
  }
  try {
    serveStatic(req, res, url.pathname);
  } catch (error) {
    if (!res.headersSent) {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("طلب غير صالح");
    }
  }
});

async function boot() {
  loadLocal();
  loadVisits();
  try {
    await Promise.race([
      loadRemote(),
      new Promise((resolve, reject) => setTimeout(() => reject(new Error("timeout")), 8000))
    ]);
  } catch (error) {
    console.error("Using the listings shipped with the site.");
  }
  server.listen(PORT, () => {
    console.log("Aziza listening on " + PORT);
  });
}

boot().catch((error) => {
  console.error(error);
  process.exit(1);
});
