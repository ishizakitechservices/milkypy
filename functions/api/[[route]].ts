import firebaseConfig from "../../firebase-applet-config.json";
import {
  DEFAULT_WORKERS_AI_URL,
  askMilkypyAI,
  buildMilkyChatSystemInstruction,
  formatWorkersAiPrompt,
  stripChunkEmojis,
  stripDecorativeEmojis,
} from "../../src/data/curriculum/aiCurriculumGuide.ts";
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  extractBearerOrCookieToken,
  generateEphemeralSecret,
  hashPasswordPBKDF2,
  isValidEmail,
  isValidLoginUsername,
  isValidUsername,
  normalizeEmail,
  normalizeUsername,
  sha256Hex,
  signSessionToken,
  verifyPasswordAny,
  verifySessionToken,
} from "../../src/lib/authCrypto.ts";

interface CFContext {
  request: Request;
  env: Record<string, string | undefined>;
  params: { route?: string | string[] };
  waitUntil?: (promise: Promise<unknown>) => void;
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
};

function isAllowedOriginEdge(origin: string, request: Request): boolean {
  const lower = origin.toLowerCase();
  if (
    lower === "https://milkypy.com" ||
    lower === "https://www.milkypy.com" ||
    lower === "capacitor://localhost" ||
    lower === "ionic://localhost" ||
    lower === "https://localhost" ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(lower) ||
    /^https:\/\/[a-z0-9-]+\.(workers\.dev|pages\.dev|run\.app)$/.test(lower)
  ) {
    return true;
  }
  try {
    const reqUrl = new URL(request.url);
    const originUrl = new URL(origin);
    return originUrl.host.toLowerCase() === reqUrl.host.toLowerCase();
  } catch {
    return false;
  }
}

function buildCorsHeadersForRequest(request: Request, isPrivate: boolean): Record<string, string> {
  const origin = request.headers.get("Origin") || "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
  };
  if (isPrivate) {
    if (origin && isAllowedOriginEdge(origin, request)) {
      headers["Access-Control-Allow-Origin"] = origin;
      headers["Access-Control-Allow-Credentials"] = "true";
      headers["Vary"] = "Origin";
    }
  } else {
    headers["Access-Control-Allow-Origin"] = origin && isAllowedOriginEdge(origin, request) ? origin : "*";
  }
  return headers;
}

function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
  request?: Request,
  isPrivate = false
): Response {
  const cors = request ? buildCorsHeadersForRequest(request, isPrivate) : CORS_HEADERS;
  const headers = new Headers({
    "Content-Type": "application/json",
    ...cors,
    ...(extraHeaders || {}),
  });
  return new Response(JSON.stringify(data), { status, headers });
}

const EPHEMERAL_EDGE_SECRET = generateEphemeralSecret();
function getEdgeSessionSecret(env: Record<string, string | undefined>): string {
  return (env.SESSION_SECRET || "").trim() || EPHEMERAL_EDGE_SECRET;
}

function passesEdgeCsrfCheck(request: Request): boolean {
  const authHeader = request.headers.get("Authorization") || "";
  if (authHeader.toLowerCase().startsWith("bearer ")) return true;
  if (request.headers.get("X-Requested-With")) return true;
  const origin = request.headers.get("Origin") || "";
  if (origin && isAllowedOriginEdge(origin, request)) return true;
  return !origin;
}

async function getEdgeSession(request: Request, env: Record<string, string | undefined>) {
  const token = extractBearerOrCookieToken(
    request.headers.get("Authorization"),
    request.headers.get("Cookie")
  );
  if (!token) return null;
  return verifySessionToken(token, getEdgeSessionSecret(env));
}

const edgeFeedbackRateLimits = new Map<string, number[]>();
function checkEdgeFeedbackRateLimit(request: Request): boolean {
  const ip =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for") ||
    "edge-client";
  const now = Date.now();
  const recent = (edgeFeedbackRateLimits.get(ip) || []).filter((ts) => now - ts < 600000);
  if (recent.length >= 5) {
    edgeFeedbackRateLimits.set(ip, recent);
    return false;
  }
  recent.push(now);
  edgeFeedbackRateLimits.set(ip, recent);
  return true;
}

function cleanAndParseJson(text: string): any {
  let clean = (text || "").trim();
  if (clean.startsWith("```")) {
    clean = clean.replace(/^```(?:json)?\n?/i, "");
    clean = clean.replace(/\n?```$/, "");
  }
  clean = clean.trim();
  try {
    return JSON.parse(clean);
  } catch {
    const objStart = clean.indexOf("{");
    const objEnd = clean.lastIndexOf("}");
    if (objStart !== -1 && objEnd > objStart) {
      return JSON.parse(clean.slice(objStart, objEnd + 1));
    }
    const arrStart = clean.indexOf("[");
    const arrEnd = clean.lastIndexOf("]");
    if (arrStart !== -1 && arrEnd > arrStart) {
      return JSON.parse(clean.slice(arrStart, arrEnd + 1));
    }
    throw new Error("Invalid JSON response returned from AI.");
  }
}

function clampText(val: unknown, maxChars: number): string {
  const s = typeof val === "string" ? val.trim() : String(val ?? "").trim();
  if (!s || s.length <= maxChars) return s;
  return `${s.slice(0, maxChars)}\n... (truncated)`;
}

function clampMessages(
  messages?: Array<{ role: string; text: string }>
): Array<{ role: "user" | "model"; text: string }> {
  const recent = (messages || []).slice(-6);
  return recent
    .map((m, idx) => {
      const isLast = idx === recent.length - 1;
      const text = clampText(m?.text || "", isLast ? 1200 : 750);
      return {
        role: (m?.role === "assistant" || m?.role === "model" ? "model" : "user") as "user" | "model",
        text,
      };
    })
    .filter((m) => m.text.length > 0);
}

function normalizeGeminiContentsEdge(
  messages?: Array<{ role: string; text: string }>,
  prompt?: string
): Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> {
  const raw = clampMessages(messages);
  if (prompt && prompt.trim()) {
    raw.push({ role: "user", text: clampText(prompt, 3800) });
  }
  while (raw.length > 0 && raw[0].role !== "user") {
    raw.shift();
  }
  const merged: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];
  for (const item of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === item.role) {
      prev.parts[0].text = `${prev.parts[0].text}\n\n${item.text}`;
    } else {
      merged.push({ role: item.role, parts: [{ text: item.text }] });
    }
  }
  if (merged.length === 0) {
    merged.push({ role: "user", parts: [{ text: "Hello" }] });
  }
  return merged;
}

// =====================================================================
// Firestore REST API Helpers (Zero Node.js Dependencies for Edge Runtime)
// =====================================================================

const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;

function toFirestoreValue(val: unknown): Record<string, unknown> {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === "string") return { stringValue: val };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === "object") {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function toFirestoreFields(obj: Record<string, unknown>): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = toFirestoreValue(v);
  }
  return fields;
}

function fromFirestoreValue(val: any): any {
  if (!val || typeof val !== "object") return undefined;
  if ("nullValue" in val) return null;
  if ("stringValue" in val) return val.stringValue;
  if ("booleanValue" in val) return val.booleanValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("arrayValue" in val) return (val.arrayValue?.values || []).map(fromFirestoreValue);
  if ("mapValue" in val) return fromFirestoreFields(val.mapValue?.fields || {});
  return undefined;
}

function fromFirestoreFields(fields: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields || {})) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

async function fsGetDoc(collectionName: string, docId: string): Promise<Record<string, any> | null> {
  const res = await fetch(
    `${FIRESTORE_BASE}/${collectionName}/${encodeURIComponent(docId)}?key=${firebaseConfig.apiKey}`
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Firestore read failed (${res.status}): ${txt}`);
  }
  const data: any = await res.json();
  return fromFirestoreFields(data.fields || {});
}

async function fsCreateDoc(
  collectionName: string,
  docId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const res = await fetch(
    `${FIRESTORE_BASE}/${collectionName}?documentId=${encodeURIComponent(docId)}&key=${firebaseConfig.apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: toFirestoreFields(payload) }),
    }
  );
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Firestore create failed (${res.status}): ${txt}`);
  }
}

async function fsSetDoc(
  collectionName: string,
  docId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const res = await fetch(
    `${FIRESTORE_BASE}/${collectionName}/${encodeURIComponent(docId)}?key=${firebaseConfig.apiKey}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: toFirestoreFields(payload) }),
    }
  );
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Firestore write failed (${res.status}): ${txt}`);
  }
}

async function fsDeleteDoc(collectionName: string, docId: string): Promise<void> {
  const res = await fetch(
    `${FIRESTORE_BASE}/${collectionName}/${encodeURIComponent(docId)}?key=${firebaseConfig.apiKey}`,
    { method: "DELETE" }
  );
  if (!res.ok && res.status !== 404) {
    const txt = await res.text();
    throw new Error(`Firestore delete failed (${res.status}): ${txt}`);
  }
}

async function fsQueryFilesByUser(userId: string): Promise<any[]> {
  const res = await fetch(`${FIRESTORE_BASE}:runQuery?key=${firebaseConfig.apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "files" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "userId" },
            op: "EQUAL",
            value: { stringValue: userId },
          },
        },
      },
    }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Firestore query failed (${res.status}): ${txt}`);
  }
  const rows: any[] = await res.json();
  return rows.filter((r) => r.document?.fields).map((r) => fromFirestoreFields(r.document.fields));
}

// =====================================================================
// Edge AI Cache, Per-IP Rate Limiter & Providers
// =====================================================================

const EDGE_AI_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const isolateAiCache = new Map<string, { data: any; timestamp: number }>();
const isolateRateLimits = new Map<string, { shortWindow: number[]; hourWindow: number[] }>();

function getEdgeCacheApi(): Cache | null {
  try {
    const c = (globalThis as any).caches;
    return c && c.default ? (c.default as Cache) : null;
  } catch {
    return null;
  }
}

async function readEdgeAiCache(cacheHash: string): Promise<any | null> {
  const mem = isolateAiCache.get(cacheHash);
  if (mem && Date.now() - mem.timestamp < EDGE_AI_CACHE_TTL_MS) {
    return mem.data;
  }
  const cacheApi = getEdgeCacheApi();
  if (!cacheApi) return null;
  try {
    const res = await cacheApi.match(`https://ai-cache.milkypy.internal/${cacheHash}`);
    if (res && res.ok) {
      const data = await res.json();
      isolateAiCache.set(cacheHash, { data, timestamp: Date.now() });
      return data;
    }
  } catch {
    // Ignore Cache API errors
  }
  return null;
}

async function writeEdgeAiCache(cacheHash: string, data: any): Promise<void> {
  if (isolateAiCache.size > 250) {
    const firstKey = isolateAiCache.keys().next().value;
    if (firstKey) isolateAiCache.delete(firstKey);
  }
  isolateAiCache.set(cacheHash, { data, timestamp: Date.now() });
  const cacheApi = getEdgeCacheApi();
  if (!cacheApi) return;
  try {
    const res = new Response(JSON.stringify(data), {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=86400",
      },
    });
    await cacheApi.put(`https://ai-cache.milkypy.internal/${cacheHash}`, res);
  } catch {
    // Ignore Cache API errors
  }
}

function checkEdgeRateLimit(request: Request): { allowed: boolean; retryAfterSec?: number } {
  const ip =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "anonymous";
  const now = Date.now();
  const tenMinAgo = now - 10 * 60 * 1000;
  const oneHourAgo = now - 60 * 60 * 1000;

  const entry = isolateRateLimits.get(ip) || { shortWindow: [], hourWindow: [] };
  entry.shortWindow = entry.shortWindow.filter((t) => t > tenMinAgo);
  entry.hourWindow = entry.hourWindow.filter((t) => t > oneHourAgo);

  if (entry.shortWindow.length >= 15) {
    isolateRateLimits.set(ip, entry);
    return { allowed: false, retryAfterSec: 120 };
  }
  if (entry.hourWindow.length >= 40) {
    isolateRateLimits.set(ip, entry);
    return { allowed: false, retryAfterSec: 600 };
  }

  entry.shortWindow.push(now);
  entry.hourWindow.push(now);
  if (isolateRateLimits.size > 500) {
    const firstIp = isolateRateLimits.keys().next().value;
    if (firstIp) isolateRateLimits.delete(firstIp);
  }
  isolateRateLimits.set(ip, entry);
  return { allowed: true };
}

function isRetryableGeminiEdgeError(err: any): boolean {
  const status = err?.status;
  const msg = String(err?.message || "").toUpperCase();
  return (
    status === 503 ||
    status === 502 ||
    status === 504 ||
    status === 500 ||
    status === 429 ||
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("HIGH DEMAND") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("429") ||
    msg.includes("TIMED OUT")
  );
}

async function invokeGeminiEdgeModel(
  model: "gemini-3.1-flash-lite" | "gemini-4-hydrogen",
  contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }>,
  options: {
    apiKey: string;
    systemInstruction?: string;
    responseType?: "json" | "text";
    maxTokens?: number;
  }
): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);
  const thinkingLevel = model === "gemini-3.1-flash-lite" ? "MINIMAL" : "LOW";

  try {
    const generationConfig: any = {
      thinkingConfig: { thinkingLevel },
      ...(model === "gemini-3.1-flash-lite"
        ? { maxOutputTokens: Math.min(options.maxTokens || 650, 900) }
        : {}),
      ...(options.responseType === "json" ? { responseMimeType: "application/json" } : {}),
    };

    const body: any = {
      contents,
      generationConfig,
    };

    if (options.systemInstruction) {
      body.systemInstruction = { parts: [{ text: clampText(options.systemInstruction, 3500) }] };
    }

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        options.apiKey
      )}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "aistudio-build",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      }
    );

    if (!resp.ok) {
      const errText = await resp.text();
      const err: any = new Error(`Gemini API (${model} ${resp.status}): ${errText}`);
      err.status = resp.status;
      if (resp.status === 429) err.rateLimited = true;
      throw err;
    }

    const data: any = await resp.json();
    const parts: any[] = data?.candidates?.[0]?.content?.parts || [];
    const content =
      parts
        .filter((p) => typeof p?.text === "string" && !p?.thought)
        .map((p) => p.text)
        .join("") ||
      parts.map((p) => p?.text || "").join("") ||
      "";

    if (!content.trim()) {
      throw new Error(`Empty response returned from Gemini API (${model}).`);
    }

    if (options.responseType === "json") {
      return cleanAndParseJson(content);
    }
    return { text: content };
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error(`Gemini (${model}) timed out.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiEdge(options: {
  apiKey: string;
  systemInstruction?: string;
  prompt: string;
  messages?: Array<{ role: string; text: string }>;
  responseType?: "json" | "text";
  maxTokens?: number;
}): Promise<any> {
  const contents = normalizeGeminiContentsEdge(options.messages, options.prompt);
  try {
    return await invokeGeminiEdgeModel("gemini-3.1-flash-lite", contents, options);
  } catch (primaryErr: any) {
    if (!isRetryableGeminiEdgeError(primaryErr)) {
      throw primaryErr;
    }
    return await invokeGeminiEdgeModel("gemini-4-hydrogen", contents, options);
  }
}

async function callOpenAiEdge(options: {
  endpoint: string;
  model: string;
  apiKey: string;
  systemInstruction?: string;
  prompt: string;
  messages?: Array<{ role: string; text: string }>;
  responseType?: "json" | "text";
  maxTokens?: number;
}): Promise<any> {
  const formattedMessages: Array<{ role: string; content: string }> = [];
  let systemContent = clampText(options.systemInstruction || "", 4500);
  if (
    options.responseType === "json" &&
    !systemContent.toLowerCase().includes("json") &&
    !options.prompt.toLowerCase().includes("json")
  ) {
    systemContent = `${systemContent ? systemContent + "\n" : ""}Respond ONLY in valid JSON.`;
  }
  if (systemContent) {
    formattedMessages.push({ role: "system", content: systemContent });
  }
  const clampedHistory = clampMessages(options.messages);
  for (const m of clampedHistory) {
    formattedMessages.push({
      role: m.role === "model" ? "assistant" : "user",
      content: m.text,
    });
  }
  if (options.prompt && options.prompt.trim()) {
    formattedMessages.push({ role: "user", content: clampText(options.prompt, 3800) });
  }
  if (formattedMessages.length === 0) {
    formattedMessages.push({ role: "user", content: "Hello" });
  }

  const payload: any = {
    model: options.model,
    messages: formattedMessages,
    temperature: 0.3,
    max_tokens: Math.min(options.maxTokens || 900, 1400),
  };
  if (options.responseType === "json") {
    payload.response_format = { type: "json_object" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  let resp: Response;
  try {
    resp = await fetch(options.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${options.apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  if (!resp.ok) {
    const errText = await resp.text();
    const err: any = new Error(`AI API (${options.model} ${resp.status}): ${errText}`);
    err.status = resp.status;
    if (resp.status === 429) err.rateLimited = true;
    if (resp.status === 401 || resp.status === 403 || errText.includes("invalid_api_key")) {
      err.invalidApiKey = true;
    }
    throw err;
  }

  const data: any = await resp.json();
  const content = data?.choices?.[0]?.message?.content || "";
  if (!content.trim()) {
    throw new Error(`Empty response returned from ${options.model}.`);
  }
  if (options.responseType === "json") {
    return cleanAndParseJson(content);
  }
  return { text: content };
}

let edgeWorkersAiCooldownUntil = 0;
const invalidEdgeGroqKeys = new Set<string>();

function getEdgeWorkersAiUrl(env: Record<string, string | undefined>): string {
  const raw = (env.WORKERS_AI_URL ?? "").trim();
  if (/^(disabled|false|none|off)$/i.test(raw)) return "";
  return raw || DEFAULT_WORKERS_AI_URL;
}

async function callWorkersAiEdge(
  endpointUrl: string,
  options: {
    systemInstruction?: string;
    prompt: string;
    messages?: Array<{ role: string; text: string }>;
    responseType?: "json" | "text";
  }
): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const formattedPrompt = formatWorkersAiPrompt(options);
    const text = await askMilkypyAI(formattedPrompt, {
      endpointUrl,
      signal: controller.signal,
    });
    if (options.responseType === "json") {
      return cleanAndParseJson(text);
    }
    return { text };
  } finally {
    clearTimeout(timer);
  }
}

function getProviderOrder(env: Record<string, string | undefined>): Array<"workers_ai" | "gemini" | "groq"> {
  const preferred = (env.AI_PRIMARY_PROVIDER || "").trim().toLowerCase();
  if (preferred === "gemini") {
    return ["gemini", "workers_ai", "groq"];
  }
  if (preferred === "groq") {
    return ["groq", "workers_ai", "gemini"];
  }
  return ["workers_ai", "gemini", "groq"];
}

async function callCloudflareAi(
  env: Record<string, string | undefined>,
  options: {
    cachePrefix: string;
    systemInstruction?: string;
    prompt: string;
    messages?: Array<{ role: string; text: string }>;
    responseType?: "json" | "text";
    maxTokens?: number;
    waitUntil?: (promise: Promise<unknown>) => void;
  }
): Promise<any> {
  if ((env.DISABLE_CLOUD_AI || "").trim().toLowerCase() === "true") {
    const err: any = new Error("Cloud AI is paused via DISABLE_CLOUD_AI — using built-in offline guide.");
    err.missingApiKey = true;
    throw err;
  }

  const normalizedHistory = clampMessages(options.messages)
    .map((m) => `${m.role}:${m.text}`)
    .join("|");
  const cacheSeed = `${options.cachePrefix}|lite0|${clampText(
    options.systemInstruction || "",
    3500
  )}|${clampText(options.prompt, 3200)}|${normalizedHistory}`;
  const cacheHash = await sha256Hex(cacheSeed);

  const cached = await readEdgeAiCache(cacheHash);
  if (cached) {
    return { ...cached, _fromCache: true };
  }

  const workersUrl = getEdgeWorkersAiUrl(env);
  const geminiKey = (env.GEMINI_API_KEY || "").trim();
  const groqKey = (env.GROQ_API_KEY || "").trim();

  const creds: Record<"workers_ai" | "gemini" | "groq", string> = {
    workers_ai: workersUrl && Date.now() >= edgeWorkersAiCooldownUntil ? workersUrl : "",
    gemini: geminiKey && geminiKey !== "your_gemini_api_key_here" ? geminiKey : "",
    groq: groqKey && groqKey !== "your_groq_api_key_here" && !invalidEdgeGroqKeys.has(groqKey) ? groqKey : "",
  };

  const errors: string[] = [];
  let sawRateLimit = false;
  let sawServiceUnavailable = false;

  for (const provider of getProviderOrder(env)) {
    const credential = creds[provider];
    if (!credential) continue;
    try {
      let res: any;
      if (provider === "workers_ai") {
        res = await callWorkersAiEdge(credential, options);
      } else if (provider === "gemini") {
        res = await callGeminiEdge({ apiKey: credential, ...options });
      } else {
        res = await callOpenAiEdge({
          endpoint: "https://api.groq.com/openai/v1/chat/completions",
          model: "llama-3.3-70b-versatile",
          apiKey: credential,
          ...options,
        });
      }
      const writePromise = writeEdgeAiCache(cacheHash, res);
      if (options.waitUntil) {
        options.waitUntil(writePromise);
      } else {
        writePromise.catch(() => {});
      }
      return { ...res, _engine: provider };
    } catch (e: any) {
      const msg = String(e?.message || e);
      if (provider === "workers_ai") {
        const isDeprecated = msg.includes("5028") || /deprecated/i.test(msg);
        edgeWorkersAiCooldownUntil = Date.now() + (isDeprecated ? 30 * 60 * 1000 : 60000);
        continue;
      }
      if (provider === "groq" && (e?.invalidApiKey || e?.status === 401 || e?.status === 403)) {
        invalidEdgeGroqKeys.add(credential);
        if (errors.length === 0 && !creds.gemini) {
          errors.push("Groq API key is invalid and no fallback Gemini key is configured.");
        }
        continue;
      }
      if (e?.rateLimited || e?.status === 429 || msg.includes("429")) {
        sawRateLimit = true;
      } else if (
        e?.status === 503 ||
        e?.status === 502 ||
        e?.status === 504 ||
        msg.includes("503") ||
        /UNAVAILABLE|HIGH DEMAND/i.test(msg)
      ) {
        sawServiceUnavailable = true;
      }
      errors.push(`${provider}: ${msg}`);
    }
  }

  if (errors.length === 0) {
    const err: any = new Error(
      "GEMINI_API_KEY is not configured in Cloudflare Workers. Add GEMINI_API_KEY in Cloudflare Workers Variables and Secrets."
    );
    err.missingApiKey = true;
    throw err;
  }

  const combinedErr: any = new Error(
    sawRateLimit
      ? "Gemini free-tier quota reached for this minute/day — using built-in Python guide."
      : sawServiceUnavailable
      ? "Cloud AI is temporarily experiencing high demand — using built-in Python guide."
      : errors.join(" | ")
  );
  if (sawRateLimit) combinedErr.rateLimited = true;
  if (sawServiceUnavailable && !sawRateLimit) combinedErr.serviceUnavailable = true;
  throw combinedErr;
}

async function findEdgeAccountByUsername(username: string): Promise<{
  user: Record<string, any>;
  collectionName: "accounts" | "student_accounts";
} | null> {
  const globalAcc = await fsGetDoc("accounts", username);
  if (globalAcc) {
    return { user: globalAcc, collectionName: "accounts" };
  }
  const legacyAcc = await fsGetDoc("student_accounts", username);
  if (legacyAcc) {
    return { user: legacyAcc, collectionName: "student_accounts" };
  }
  return null;
}

async function resolveEdgeUsernameFromEmail(email: string): Promise<string | null> {
  const emailHash = await sha256Hex(email);
  const idxDoc = await fsGetDoc("email_index", emailHash);
  if (idxDoc && typeof idxDoc.userId === "string") {
    return normalizeUsername(idxDoc.userId);
  }
  return null;
}

// =====================================================================
// Main Request Router
// =====================================================================

export async function onRequest(context: CFContext): Promise<Response> {
  const { request, env, waitUntil } = context;
  const url = new URL(request.url);
  const apiPath = url.pathname.replace(/^\/api\/?/, "");
  const isPrivateRoute =
    apiPath.startsWith("auth/") || apiPath.startsWith("user/") || apiPath === "feedback";

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: buildCorsHeadersForRequest(request, isPrivateRoute),
    });
  }

  try {
    // Health check
    if (apiPath === "health" && request.method === "GET") {
      const disabled = (env.DISABLE_CLOUD_AI || "").trim().toLowerCase() === "true";
      const hasWorkersAi = Boolean(getEdgeWorkersAiUrl(env)) && Date.now() >= edgeWorkersAiCooldownUntil;
      const hasGemini = Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY !== "your_gemini_api_key_here");
      const groqKey = (env.GROQ_API_KEY || "").trim();
      const hasGroq = Boolean(groqKey && groqKey !== "your_groq_api_key_here" && !invalidEdgeGroqKeys.has(groqKey));
      const aiConfigured = !disabled && (hasWorkersAi || hasGemini || hasGroq);
      const order = getProviderOrder(env);
      const primaryProvider = disabled
        ? "disabled"
        : order.find((p) => (p === "workers_ai" ? hasWorkersAi : p === "gemini" ? hasGemini : hasGroq)) || "none";
      return jsonResponse({
        status: "ok",
        runtime: "cloudflare-workers",
        aiConfigured,
        primaryProvider,
        timestamp: Date.now(),
      });
    }

    // Native Python execution fallback signal for Edge runtime (forces browser Pyodide WASM)
    if (apiPath === "py/run" && request.method === "POST") {
      return jsonResponse({
        browserWasmRequired: true,
        stdout: "",
        stderr: "",
        isError: false,
      });
    }

    const body: any =
      request.method === "POST" || request.method === "PUT"
        ? await request.json().catch(() => ({}))
        : {};

    // Global Sign Up (Username + Email + PBKDF2 Password)
    if (apiPath === "auth/signup" && request.method === "POST") {
      const username = normalizeUsername(body.username ?? body.userId);
      const email = normalizeEmail(body.email);
      const password = typeof body.password === "string" ? body.password : "";

      if (!isValidUsername(username)) {
        return jsonResponse(
          { error: "Username must be 3–32 characters using letters, numbers, _ or -." },
          400,
          undefined,
          request,
          true
        );
      }
      if (!isValidEmail(email)) {
        return jsonResponse({ error: "Please enter a valid email address." }, 400, undefined, request, true);
      }
      if (password.length < 6 || password.length > 128) {
        return jsonResponse(
          { error: "Password must be between 6 and 128 characters." },
          400,
          undefined,
          request,
          true
        );
      }

      const existing = await findEdgeAccountByUsername(username);
      if (existing) {
        return jsonResponse(
          { error: `Username "${username}" is already taken. Try logging in or pick another username.` },
          409,
          undefined,
          request,
          true
        );
      }

      const existingByEmail = await resolveEdgeUsernameFromEmail(email);
      if (existingByEmail) {
        return jsonResponse(
          { error: `An account with "${email}" already exists. Switch to Log In instead.` },
          409,
          undefined,
          request,
          true
        );
      }

      const now = Date.now();
      const passwordHash = await hashPasswordPBKDF2(password);
      const emailHash = await sha256Hex(email);
      await fsCreateDoc("accounts", username, {
        userId: username,
        username,
        email,
        passwordHash,
        createdAt: now,
        updatedAt: now,
      });
      await fsSetDoc("email_index", emailHash, {
        userId: username,
        createdAt: now,
      });

      const starterFile = {
        id: `file-${username}-1`,
        userId: username,
        name: "main.py",
        code: `# Welcome ${username}! Your Python files auto-save in the cloud.\nprint("Hello, ${username}!")\n`,
        updatedAt: now,
      };
      await fsSetDoc("files", starterFile.id, starterFile);

      const token = await signSessionToken({ sub: username, email }, getEdgeSessionSecret(env));
      return jsonResponse(
        {
          success: true,
          username,
          userId: username,
          email,
          token,
          files: [starterFile],
          message: `Account "@${username}" created!`,
        },
        200,
        { "Set-Cookie": buildSessionCookieHeader(token) },
        request,
        true
      );
    }

    // Global Login (Username or Email + Password)
    if (apiPath === "auth/login" && request.method === "POST") {
      const rawIdentifier = String(
        body.identifier ?? body.username ?? body.email ?? body.userId ?? ""
      )
        .trim()
        .toLowerCase();
      const password = typeof body.password === "string" ? body.password : "";

      if (!rawIdentifier) {
        return jsonResponse({ error: "Enter your username or email address." }, 400, undefined, request, true);
      }
      if (!password) {
        return jsonResponse({ error: "Password is required." }, 400, undefined, request, true);
      }

      let resolvedUsername = "";
      if (rawIdentifier.includes("@")) {
        if (!isValidEmail(rawIdentifier)) {
          return jsonResponse({ error: "Please enter a valid email address." }, 400, undefined, request, true);
        }
        const mapped = await resolveEdgeUsernameFromEmail(rawIdentifier);
        if (!mapped) {
          return jsonResponse(
            { error: `No account found for "${rawIdentifier}". Switch to Sign Up to create one.` },
            404,
            undefined,
            request,
            true
          );
        }
        resolvedUsername = mapped;
      } else {
        if (!isValidLoginUsername(rawIdentifier)) {
          return jsonResponse(
            { error: "Enter a valid username (letters, numbers, _ or -) or email address." },
            400,
            undefined,
            request,
            true
          );
        }
        resolvedUsername = rawIdentifier;
      }

      const found = await findEdgeAccountByUsername(resolvedUsername);
      if (!found) {
        return jsonResponse(
          { error: `No account found for "${rawIdentifier}". Switch to Sign Up to create one.` },
          404,
          undefined,
          request,
          true
        );
      }

      const { user, collectionName } = found;
      const verification = await verifyPasswordAny(password, user.passwordHash);
      if (!verification.valid) {
        return jsonResponse({ error: "Incorrect password. Please try again." }, 401, undefined, request, true);
      }

      if (verification.needsUpgrade || collectionName !== "accounts") {
        const upgradedHash = verification.needsUpgrade
          ? await hashPasswordPBKDF2(password)
          : user.passwordHash;
        await fsSetDoc("accounts", resolvedUsername, {
          userId: resolvedUsername,
          username: resolvedUsername,
          ...(user.email ? { email: normalizeEmail(user.email) } : {}),
          passwordHash: upgradedHash,
          createdAt: user.createdAt || Date.now(),
          updatedAt: Date.now(),
        });
      }

      let files = await fsQueryFilesByUser(resolvedUsername);
      if (files.length === 0) {
        const starterFile = {
          id: `file-${resolvedUsername}-1`,
          userId: resolvedUsername,
          name: "main.py",
          code: `# Welcome ${resolvedUsername}! Your Python files auto-save in the cloud.\nprint("Hello, ${resolvedUsername}!")\n`,
          updatedAt: Date.now(),
        };
        await fsSetDoc("files", starterFile.id, starterFile);
        files = [starterFile];
      }

      const token = await signSessionToken(
        { sub: resolvedUsername, email: user.email },
        getEdgeSessionSecret(env)
      );

      return jsonResponse(
        {
          success: true,
          username: resolvedUsername,
          userId: resolvedUsername,
          email: user.email || undefined,
          token,
          files,
          message: `Welcome back, ${resolvedUsername}!`,
        },
        200,
        { "Set-Cookie": buildSessionCookieHeader(token) },
        request,
        true
      );
    }

    // Session Restore
    if (apiPath === "auth/me" && request.method === "GET") {
      const session = await getEdgeSession(request, env);
      if (!session) {
        return jsonResponse({ success: true, authenticated: false }, 200, undefined, request, true);
      }
      const files = await fsQueryFilesByUser(session.sub);
      return jsonResponse(
        {
          success: true,
          authenticated: true,
          username: session.sub,
          userId: session.sub,
          email: session.email || undefined,
          files,
        },
        200,
        undefined,
        request,
        true
      );
    }

    // Logout
    if (apiPath === "auth/logout" && request.method === "POST") {
      if (!passesEdgeCsrfCheck(request)) {
        return jsonResponse({ error: "Cross-site logout request rejected." }, 403, undefined, request, true);
      }
      return jsonResponse(
        { success: true },
        200,
        { "Set-Cookie": buildClearSessionCookieHeader() },
        request,
        true
      );
    }

    // Fetch authenticated user's cloud files
    if ((apiPath === "user/files" || apiPath.startsWith("user/files/")) && request.method === "GET") {
      const session = await getEdgeSession(request, env);
      if (!session) {
        return jsonResponse({ error: "Please sign in to access your cloud files." }, 401, undefined, request, true);
      }
      const rawParam = apiPath === "user/files" ? "" : apiPath.replace("user/files/", "");
      const requestedId = rawParam ? normalizeUsername(decodeURIComponent(rawParam)) : session.sub;
      if (requestedId !== session.sub) {
        return jsonResponse({ error: "You can only access your own cloud files." }, 403, undefined, request, true);
      }
      const files = await fsQueryFilesByUser(session.sub);
      return jsonResponse({ success: true, userId: session.sub, username: session.sub, files }, 200, undefined, request, true);
    }

    // Save user cloud file (authenticated + ownership verified)
    if (apiPath === "user/files/save" && request.method === "POST") {
      if (!passesEdgeCsrfCheck(request)) {
        return jsonResponse({ error: "Invalid request origin." }, 403, undefined, request, true);
      }
      const session = await getEdgeSession(request, env);
      if (!session) {
        return jsonResponse({ error: "Please sign in to save files to the cloud." }, 401, undefined, request, true);
      }
      const bodyUserId = body.userId ? normalizeUsername(body.userId) : session.sub;
      if (bodyUserId !== session.sub) {
        return jsonResponse({ error: "You can only save files to your own account." }, 403, undefined, request, true);
      }

      const userId = session.sub;
      let fileId = typeof body.fileId === "string" ? body.fileId.trim() : "";
      const name = String(body.name || "untitled.py").trim().slice(0, 120) || "untitled.py";
      const code = typeof body.code === "string" ? body.code : String(body.code ?? "");
      if (code.length > 200000) {
        return jsonResponse({ error: "File exceeds the 200KB cloud file limit." }, 400, undefined, request, true);
      }

      const existingFiles = await fsQueryFilesByUser(userId);
      const existingOwned = existingFiles.find(
        (f) => f.id === fileId || (f.name && f.name.toLowerCase() === name.toLowerCase())
      );
      if (existingOwned) {
        fileId = existingOwned.id;
      } else if (fileId && /^[a-zA-Z0-9_-]{1,128}$/.test(fileId)) {
        const existingDoc = await fsGetDoc("files", fileId);
        if (existingDoc && existingDoc.userId !== userId) {
          return jsonResponse({ error: "Permission denied for target file." }, 403, undefined, request, true);
        }
      } else {
        fileId = `file-${userId}-${Date.now()}`;
      }

      const updatedFile = {
        id: fileId,
        userId,
        name,
        code,
        updatedAt: Date.now(),
      };
      await fsSetDoc("files", fileId, updatedFile);
      const files = await fsQueryFilesByUser(userId);
      return jsonResponse({ success: true, file: updatedFile, files }, 200, undefined, request, true);
    }

    // Delete user cloud file (authenticated + ownership verified)
    if (apiPath === "user/files/delete" && request.method === "POST") {
      if (!passesEdgeCsrfCheck(request)) {
        return jsonResponse({ error: "Invalid request origin." }, 403, undefined, request, true);
      }
      const session = await getEdgeSession(request, env);
      if (!session) {
        return jsonResponse({ error: "Please sign in to delete cloud files." }, 401, undefined, request, true);
      }

      const userId = session.sub;
      const fileId = typeof body.fileId === "string" ? body.fileId.trim() : "";
      if (!fileId || !/^[a-zA-Z0-9_-]{1,128}$/.test(fileId)) {
        return jsonResponse({ error: "Valid File ID is required." }, 400, undefined, request, true);
      }

      const existingDoc = await fsGetDoc("files", fileId);
      if (existingDoc && existingDoc.userId !== userId) {
        return jsonResponse({ error: "You can only delete your own files." }, 403, undefined, request, true);
      }

      await fsDeleteDoc("files", fileId);
      const files = await fsQueryFilesByUser(userId);
      return jsonResponse({ success: true, files }, 200, undefined, request, true);
    }

    // Feedback Config Lookup
    if (apiPath === "feedback/config" && request.method === "GET") {
      const configuredTo = normalizeEmail(env.CONTACT_TO_EMAIL);
      const recipient =
        configuredTo && isValidEmail(configuredTo)
          ? configuredTo
          : "ishizakitechservices@gmail.com";
      return jsonResponse({ success: true, recipient }, 200, undefined, request, true);
    }

    // Feedback Submission (Firestore Drop-Box + Email to CONTACT_TO_EMAIL via Resend when configured)
    if (apiPath === "feedback" && request.method === "POST") {
      if (!checkEdgeFeedbackRateLimit(request)) {
        return jsonResponse(
          { error: "Too many feedback messages sent recently. Please wait a few minutes." },
          429,
          undefined,
          request,
          true
        );
      }

      const rawCategory = String(body.category || "general").trim().toLowerCase();
      const category = ["bug", "feature", "lesson", "general"].includes(rawCategory)
        ? rawCategory
        : "general";
      const subject = clampText(body.subject || "", 140);
      const message = clampText(body.message || "", 2000);
      const senderName = clampText(body.name || "", 80);
      const senderEmail = normalizeEmail(body.email || "");
      const contextStr = clampText(body.context || "", 300);

      if (!message || message.length < 5) {
        return jsonResponse(
          { error: "Please enter at least 5 characters of feedback." },
          400,
          undefined,
          request,
          true
        );
      }
      if (senderEmail && !isValidEmail(senderEmail)) {
        return jsonResponse(
          { error: "Please enter a valid reply-to email address (or leave blank)." },
          400,
          undefined,
          request,
          true
        );
      }

      const session = await getEdgeSession(request, env);
      const feedbackId = `fb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const configuredTo = normalizeEmail(env.CONTACT_TO_EMAIL);
      const recipient =
        configuredTo && isValidEmail(configuredTo)
          ? configuredTo
          : "ishizakitechservices@gmail.com";
      let emailed = false;

      const resendKey = (env.RESEND_API_KEY || "").trim();
      if (resendKey) {
        try {
          const fromEmail =
            (env.CONTACT_FROM_EMAIL || env.FEEDBACK_FROM_EMAIL || "").trim() ||
            "MilkyPy Feedback <onboarding@resend.dev>";
          const emailSubject = `[MilkyPy ${category.toUpperCase()}] ${subject || "New User Feedback"}`;
          const emailBody = [
            `Category: ${category}`,
            subject ? `Subject: ${subject}` : null,
            senderName ? `Name: ${senderName}` : null,
            session?.sub ? `Signed-in Username: ${session.sub}` : null,
            senderEmail ? `Reply Email: ${senderEmail}` : null,
            contextStr ? `Context: ${contextStr}` : null,
            "",
            "Message:",
            message,
          ]
            .filter((line) => line !== null)
            .join("\n");

          const mailRes = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${resendKey}`,
            },
            body: JSON.stringify({
              from: fromEmail,
              to: [recipient],
              ...(senderEmail ? { reply_to: senderEmail } : {}),
              subject: emailSubject,
              text: emailBody,
            }),
          });
          emailed = mailRes.ok;
        } catch {
          emailed = false;
        }
      }

      await fsCreateDoc("feedback", feedbackId, {
        id: feedbackId,
        category,
        ...(subject ? { subject } : {}),
        message,
        ...(senderName ? { senderName } : {}),
        ...(senderEmail ? { senderEmail } : {}),
        ...(session?.sub ? { username: session.sub } : {}),
        ...(contextStr ? { context: contextStr } : {}),
        recipient,
        emailed,
        createdAt: Date.now(),
      });

      return jsonResponse(
        {
          success: true,
          feedbackId,
          recipient,
          emailed,
          message: emailed
            ? `Thank you! Your feedback has been emailed to ${recipient}.`
            : `Feedback saved to our cloud queue for ${recipient}.`,
        },
        200,
        undefined,
        request,
        true
      );
    }

    // Share snippet
    if (apiPath === "snippets/share" && request.method === "POST") {
      const code = (body.code || "").toString();
      const title = (body.title || "Shared Python Script").toString().trim();
      const author = (body.author || "MilkyPy User").toString().trim();
      if (!code.trim()) {
        return jsonResponse({ error: "Code cannot be empty to share" }, 400);
      }
      const snippetId = `snip-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
      const snippetData = {
        id: snippetId,
        code,
        title,
        author,
        createdAt: Date.now(),
      };
      await fsCreateDoc("shared_snippets", snippetId, snippetData);
      const shareUrl = `${url.origin}/?snippet=${snippetId}`;
      return jsonResponse({ success: true, snippetId, shareUrl, snippet: snippetData });
    }

    // Get shared snippet
    if (apiPath.startsWith("snippets/") && request.method === "GET") {
      const snippetId = decodeURIComponent(apiPath.replace("snippets/", "")).trim();
      const snippet = await fsGetDoc("shared_snippets", snippetId);
      if (!snippet) {
        return jsonResponse({ error: "Shared Python snippet not found" }, 404);
      }
      return jsonResponse({ success: true, snippet });
    }

    // Rate-limit guard on all Cloud AI endpoints
    if (apiPath.startsWith("ai/") && request.method === "POST") {
      const limitCheck = checkEdgeRateLimit(request);
      if (!limitCheck.allowed) {
        return jsonResponse(
          {
            success: false,
            rateLimited: true,
            error: "Cloud AI rate limit reached — switching to on-device Python guide.",
          },
          429
        );
      }
    }

    // AI: Debug
    if (apiPath === "ai/debug" && request.method === "POST") {
      if (!body.code) return jsonResponse({ error: "Code is required" }, 400);
      const clampedCode = clampText(body.code, 3000);
      const clampedErr = clampText(body.errorMessage || "", 600);
      const prompt = `Concise Python tutor. No emojis. Fix the bug briefly:
\`\`\`python
${clampedCode}
\`\`\`
Error: ${clampedErr || "Find logical or runtime bug."}
Respond in JSON:
{
  "fixedCode": "string",
  "explanation": "string (1-2 sentences)",
  "bugType": "string",
  "tips": ["string"]
}`;
      const parsed = await callCloudflareAi(env, {
        cachePrefix: "debug_v4",
        systemInstruction: "Fix the Python bug concisely. Keep explanation to 1-2 short sentences and max 2 tips. Output valid JSON.",
        prompt,
        responseType: "json",
        maxTokens: 700,
      });
      if (typeof parsed.explanation === "string") parsed.explanation = stripDecorativeEmojis(parsed.explanation);
      if (Array.isArray(parsed.tips)) {
        parsed.tips = parsed.tips.map((t: any) => (typeof t === "string" ? stripDecorativeEmojis(t) : t));
      }
      return jsonResponse({ success: true, ...parsed });
    }

    // AI: Add comments
    if (apiPath === "ai/add-comments" && request.method === "POST") {
      if (!body.code) return jsonResponse({ error: "Code is required" }, 400);
      const clampedCode = clampText(body.code, 2600);
      const prompt = `Add concise # comments explaining key lines. Keep logic intact. No emojis:
\`\`\`python
${clampedCode}
\`\`\`
Respond in JSON:
{
  "commentedCode": "string",
  "summary": "string (1 sentence)"
}`;
      const parsed = await callCloudflareAi(env, {
        cachePrefix: "comment_v4",
        systemInstruction: "Add short # comments only. Output compact valid JSON with 1-sentence summary.",
        prompt,
        responseType: "json",
        maxTokens: 750,
      });
      if (typeof parsed.summary === "string") parsed.summary = stripDecorativeEmojis(parsed.summary);
      return jsonResponse({ success: true, ...parsed });
    }

    // AI: Explain
    if (apiPath === "ai/explain" && request.method === "POST") {
      if (!body.code) return jsonResponse({ error: "Code is required" }, 400);
      const clampedCode = clampText(body.code, 2600);
      const prompt = `Explain this Python snippet simply (no emojis):
\`\`\`python
${clampedCode}
\`\`\`
Respond in JSON:
{
  "summary": "string (1-2 sentences)",
  "steps": ["string (short step, max 5 items)"],
  "concepts": ["string (max 4 items)"]
}`;
      const parsed = await callCloudflareAi(env, {
        cachePrefix: "explain_v4",
        systemInstruction: "Explain Python briefly in plain words. Keep steps short. Output compact JSON.",
        prompt,
        responseType: "json",
        maxTokens: 550,
      });
      if (typeof parsed.summary === "string") parsed.summary = stripDecorativeEmojis(parsed.summary);
      if (Array.isArray(parsed.steps)) {
        parsed.steps = parsed.steps.map((s: any) => (typeof s === "string" ? stripDecorativeEmojis(s) : s));
      }
      return jsonResponse({ success: true, ...parsed });
    }

    // AI: Hint
    if (apiPath === "ai/hint" && request.method === "POST") {
      const clampedCode = clampText(body.currentCode || "# Empty", 1600);
      const prompt = `Lesson "${clampText(body.lessonTitle || "Python Exercise", 100)}": ${clampText(
        body.lessonDescription || "Practice Python",
        220
      )}.
Goal: ${clampText(body.targetOutput || "Correct solution", 150)}
Code:
\`\`\`python
${clampedCode}
\`\`\`
Give a 1-2 sentence hint without giving the full solution (no emojis). JSON:
{
  "hint": "string",
  "conceptToReview": "string"
}`;
      const parsed = await callCloudflareAi(env, {
        cachePrefix: "hint_v4",
        systemInstruction: "Give a brief 1-2 sentence hint in valid JSON.",
        prompt,
        responseType: "json",
        maxTokens: 200,
      });
      if (typeof parsed.hint === "string") parsed.hint = stripDecorativeEmojis(parsed.hint);
      return jsonResponse({ success: true, ...parsed });
    }

    // AI: Chat (General-purpose + Python & Curriculum Specialist, supports real-time SSE streaming)
    if (apiPath === "ai/chat" && request.method === "POST") {
      const normalizedMessages = clampMessages(body.messages);
      const lastUserMessage = [...normalizedMessages].reverse().find((m) => m.role === "user")?.text || "";

      const effectiveCode = clampText(body.code || body.currentCode || "", 1600);
      const systemInstruction = buildMilkyChatSystemInstruction({
        code: effectiveCode,
        lessonContext: body.lessonContext,
        customSystem: body.systemInstruction,
        latestUserMessage: lastUserMessage,
      });
      const allowEmojis = /emoji|unicode/i.test(lastUserMessage);

      if (body.stream) {
        if ((env.DISABLE_CLOUD_AI || "").trim().toLowerCase() === "true") {
          return jsonResponse(
            {
              success: false,
              missingApiKey: true,
              error: "Cloud AI is paused via DISABLE_CLOUD_AI — using built-in offline guide.",
            },
            503
          );
        }

        const sseHeaders: Record<string, string> = {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          ...CORS_HEADERS,
        };

        const normalizedHistory = normalizedMessages.map((m) => `${m.role}:${m.text}`).join("|");
        const cacheSeed = `chat_v4|lite0|${clampText(systemInstruction || "", 3500)}||${normalizedHistory}`;
        const cacheHash = await sha256Hex(cacheSeed);
        const cached = await readEdgeAiCache(cacheHash);

        if (cached && cached.text) {
          const cachedText = allowEmojis ? cached.text : stripDecorativeEmojis(cached.text);
          const encoder = new TextEncoder();
          const bodyBytes = encoder.encode(
            `data: ${JSON.stringify({ delta: cachedText })}\n\ndata: ${JSON.stringify({
              done: true,
              text: cachedText,
              _fromCache: true,
            })}\n\n`
          );
          return new Response(bodyBytes, { status: 200, headers: sseHeaders });
        }

        const workersUrl = getEdgeWorkersAiUrl(env);
        const order = getProviderOrder(env);
        if (order[0] === "workers_ai" && workersUrl && Date.now() >= edgeWorkersAiCooldownUntil) {
          try {
            const workerRes = await callWorkersAiEdge(workersUrl, {
              systemInstruction,
              prompt: "",
              messages: normalizedMessages,
              responseType: "text",
            });
            const workerText = allowEmojis ? workerRes.text : stripDecorativeEmojis(workerRes.text);
            if (workerText && workerText.trim()) {
              const writePromise = writeEdgeAiCache(cacheHash, { text: workerText });
              if (waitUntil) waitUntil(writePromise);
              else writePromise.catch(() => {});
              const encoder = new TextEncoder();
              const bodyBytes = encoder.encode(
                `data: ${JSON.stringify({ delta: workerText })}\n\ndata: ${JSON.stringify({
                  done: true,
                  text: workerText,
                  _engine: "workers_ai",
                })}\n\n`
              );
              return new Response(bodyBytes, { status: 200, headers: sseHeaders });
            }
          } catch (workerErr: any) {
            const msg = String(workerErr?.message || workerErr);
            const isDeprecated = msg.includes("5028") || /deprecated/i.test(msg);
            edgeWorkersAiCooldownUntil = Date.now() + (isDeprecated ? 30 * 60 * 1000 : 60000);
          }
        }

        const geminiKey = (env.GEMINI_API_KEY || "").trim();
        const validGeminiKey = geminiKey && geminiKey !== "your_gemini_api_key_here" ? geminiKey : "";

        if (validGeminiKey && (order[0] === "gemini" || order[0] === "workers_ai")) {
          const contents = normalizeGeminiContentsEdge(normalizedMessages, "");
          const streamModels: Array<"gemini-3.1-flash-lite" | "gemini-4-hydrogen"> = [
            "gemini-3.1-flash-lite",
            "gemini-4-hydrogen",
          ];
          let lastGeminiResp: Response | null = null;
          let activeModel: "gemini-3.1-flash-lite" | "gemini-4-hydrogen" = "gemini-3.1-flash-lite";

          for (let mIdx = 0; mIdx < streamModels.length; mIdx++) {
            activeModel = streamModels[mIdx];
            const thinkingLevel = activeModel === "gemini-3.1-flash-lite" ? "MINIMAL" : "LOW";
            const geminiBody: any = {
              contents,
              generationConfig: {
                thinkingConfig: { thinkingLevel },
                ...(activeModel === "gemini-3.1-flash-lite" ? { maxOutputTokens: 650 } : {}),
              },
              systemInstruction: { parts: [{ text: clampText(systemInstruction, 3500) }] },
            };

            const geminiResp = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${activeModel}:streamGenerateContent?alt=sse&key=${encodeURIComponent(
                validGeminiKey
              )}`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "User-Agent": "aistudio-build",
                },
                body: JSON.stringify(geminiBody),
              }
            );

            lastGeminiResp = geminiResp;
            if (geminiResp.ok && geminiResp.body) {
              const encoder = new TextEncoder();
              const decoder = new TextDecoder();
              const upstreamReader = geminiResp.body.getReader();

              const sseStream = new ReadableStream({
                async start(controller) {
                  let buffer = "";
                  let accumulated = "";
                  try {
                    while (true) {
                      const { value, done } = await upstreamReader.read();
                      if (done) break;
                      buffer += decoder.decode(value, { stream: true });
                      const lines = buffer.split("\n");
                      buffer = lines.pop() || "";
                      for (const line of lines) {
                        const trimmed = line.trim();
                        if (!trimmed.startsWith("data:")) continue;
                        const payloadStr = trimmed.slice(5).trim();
                        if (!payloadStr || payloadStr === "[DONE]") continue;
                        try {
                          const parsed = JSON.parse(payloadStr);
                          const parts: any[] = parsed?.candidates?.[0]?.content?.parts || [];
                          const rawDelta =
                            parts
                              .filter((p) => typeof p?.text === "string" && !p?.thought)
                              .map((p) => p.text)
                              .join("") || "";
                          if (rawDelta) {
                            accumulated += rawDelta;
                            const delta = allowEmojis ? rawDelta : stripChunkEmojis(rawDelta);
                            if (delta) {
                              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ delta })}\n\n`));
                            }
                          }
                        } catch {
                          // Ignore partial/malformed SSE chunk
                        }
                      }
                    }
                    const finalText = allowEmojis ? accumulated : stripDecorativeEmojis(accumulated);
                    if (finalText.trim()) {
                      const writePromise = writeEdgeAiCache(cacheHash, { text: finalText });
                      if (waitUntil) waitUntil(writePromise);
                      else writePromise.catch(() => {});
                      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ done: true, text: finalText })}\n\n`));
                    } else {
                      controller.enqueue(
                        encoder.encode(`data: ${JSON.stringify({ error: "Empty response returned from AI." })}\n\n`)
                      );
                    }
                    controller.close();
                  } catch (streamErr: any) {
                    try {
                      controller.enqueue(
                        encoder.encode(
                          `data: ${JSON.stringify({ error: streamErr?.message || "Stream interrupted." })}\n\n`
                        )
                      );
                      controller.close();
                    } catch {
                      // Stream already closed
                    }
                  }
                },
                cancel() {
                  upstreamReader.cancel().catch(() => {});
                },
              });

              return new Response(sseStream, { status: 200, headers: sseHeaders });
            }

            if (mIdx === 0 && (geminiResp.status === 503 || geminiResp.status === 429 || geminiResp.status >= 500)) {
              continue;
            }
            break;
          }

          // Fail fast if no valid Groq fallback is available
          const groqKey = (env.GROQ_API_KEY || "").trim();
          if (!groqKey || groqKey === "your_groq_api_key_here" || invalidEdgeGroqKeys.has(groqKey)) {
            const errText = lastGeminiResp ? await lastGeminiResp.text() : "Gemini unavailable";
            const status = lastGeminiResp?.status || 500;
            const isRateLimited = status === 429;
            const isBusy = status === 503 || status === 502 || status === 504;
            return jsonResponse(
              {
                success: false,
                rateLimited: isRateLimited,
                error: isRateLimited
                  ? "Gemini free-tier quota reached for this minute/day — using built-in Python guide."
                  : isBusy
                  ? "Cloud AI is temporarily experiencing high demand — using built-in Python guide."
                  : `Gemini API (${activeModel} ${status}): ${errText}`,
              },
              isRateLimited ? 429 : isBusy ? 503 : 500
            );
          }
        }

        // Fast fallback if Groq is primary/fallback
        const fallbackResult = await callCloudflareAi(env, {
          cachePrefix: "chat_v4",
          systemInstruction,
          prompt: "",
          messages: normalizedMessages,
          responseType: "text",
          maxTokens: 650,
          waitUntil,
        });
        const fallbackText = allowEmojis ? fallbackResult.text : stripDecorativeEmojis(fallbackResult.text);
        const encoder = new TextEncoder();
        const bytes = encoder.encode(
          `data: ${JSON.stringify({ delta: fallbackText })}\n\ndata: ${JSON.stringify({
            done: true,
            text: fallbackText,
          })}\n\n`
        );
        return new Response(bytes, { status: 200, headers: sseHeaders });
      }

      const result = await callCloudflareAi(env, {
        cachePrefix: "chat_v4",
        systemInstruction,
        prompt: "",
        messages: normalizedMessages,
        responseType: "text",
        maxTokens: 650,
        waitUntil,
      });

      const cleanedText = allowEmojis ? result.text : stripDecorativeEmojis(result.text);

      return jsonResponse({ success: true, text: cleanedText, reply: cleanedText });
    }

    // AI: Quiz
    if (apiPath === "ai/quiz" && request.method === "POST") {
      const systemInstruction = `Create one concise Python multiple-choice question. No emojis. JSON only:
{
  "question": "string",
  "codeSnippet": "string",
  "options": ["string", "string", "string", "string"],
  "correctIndex": 0,
  "explanation": "string",
  "hint": "string"
}`;
      const prompt = `Topic: ${clampText(body.lessonTitle || "Python Fundamentals", 100)}
Details: ${clampText(body.lessonConcept || "", 240)}
Difficulty: ${body.difficulty || "intermediate"}`;

      const parsed = await callCloudflareAi(env, {
        cachePrefix: "quiz_v4",
        systemInstruction,
        prompt,
        responseType: "json",
        maxTokens: 400,
      });

      if (parsed && parsed.question && Array.isArray(parsed.options) && typeof parsed.correctIndex === "number") {
        return jsonResponse({
          success: true,
          quiz: {
            id: `ai-quiz-${Date.now()}`,
            lessonId: body.lessonId || "custom",
            topicTitle: body.lessonTitle || "Python Practice",
            type: parsed.codeSnippet ? "predict-output" : "multiple-choice",
            question: parsed.question,
            codeSnippet: parsed.codeSnippet || undefined,
            options: parsed.options,
            correctIndex: parsed.correctIndex,
            explanation: parsed.explanation || "Correct answer.",
            hint: parsed.hint || "Review the lesson concepts.",
            difficulty: body.difficulty || "intermediate",
          },
        });
      }
      return jsonResponse({ success: false, error: "Invalid quiz JSON returned from AI." }, 500);
    }

    return jsonResponse({ error: `Unknown API route: /api/${apiPath}` }, 404);
  } catch (error: any) {
    const status = error?.missingApiKey || error?.serviceUnavailable ? 503 : error?.rateLimited ? 429 : 500;
    return jsonResponse(
      {
        success: false,
        missingApiKey: Boolean(error?.missingApiKey),
        rateLimited: Boolean(error?.rateLimited),
        error: error?.message || "Edge API request failed.",
      },
      status
    );
  }
}
