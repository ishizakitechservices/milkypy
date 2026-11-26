process.env.DISABLE_HMR = "true";
import "dotenv/config";

import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { spawn } from "child_process";
import { createServer as createViteServer } from "vite";
import { initializeApp } from "firebase/app";
import { getFirestore, collection, doc, setDoc, getDoc, getDocs, deleteDoc, query, where } from "firebase/firestore";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import {
  DEFAULT_WORKERS_AI_URL,
  askMilkypyAI,
  buildMilkyChatSystemInstruction,
  formatWorkersAiPrompt,
  stripChunkEmojis,
  stripDecorativeEmojis,
} from "./src/data/curriculum/aiCurriculumGuide.ts";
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
} from "./src/lib/authCrypto.ts";

const app = express();
const PORT = 3000;

// Enforce WWW & HTTPS 301 Redirects for production custom domain milkypy.com
app.use((req, res, next) => {
  const host = ((req.headers["x-forwarded-host"] as string) || req.headers.host || "").toLowerCase();
  const proto = ((req.headers["x-forwarded-proto"] as string) || req.protocol || "https").toLowerCase();

  if (host === "www.milkypy.com") {
    return res.redirect(301, `https://milkypy.com${req.originalUrl || req.url}`);
  }
  if (host === "milkypy.com" && proto === "http") {
    return res.redirect(301, `https://milkypy.com${req.originalUrl || req.url}`);
  }
  next();
});

// Enable CORS & standard security headers (omits X-Frame-Options so embedded previews work)
function isAllowedOrigin(origin: string, req: express.Request): boolean {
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
  const hostHeader = ((req.headers["x-forwarded-host"] as string) || req.headers.host || "").toLowerCase();
  try {
    const parsed = new URL(origin);
    return Boolean(hostHeader && parsed.host.toLowerCase() === hostHeader);
  } catch {
    return false;
  }
}

app.use((req, res, next) => {
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : "";
  const isAuthOrPrivate =
    req.path.startsWith("/api/auth") ||
    req.path.startsWith("/api/user") ||
    req.path.startsWith("/api/feedback");

  if (isAuthOrPrivate) {
    if (origin && isAllowedOrigin(origin, req)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Vary", "Origin");
    }
  } else {
    res.setHeader("Access-Control-Allow-Origin", origin && isAllowedOrigin(origin, req) ? origin : "*");
  }

  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: "5mb" }));

// Persistent JSON Storage Path (local backup / legacy support)
const DB_FILE = path.join(process.cwd(), "user_cloud_db.json");

interface StoredUser {
  userId: string;
  username?: string;
  email?: string;
  passwordHash: string;
  createdAt: number;
  updatedAt?: number;
}

interface StoredCloudFile {
  id: string;
  userId: string;
  name: string;
  code: string;
  updatedAt: number;
}

export interface StoredSharedSnippet {
  id: string;
  code: string;
  title: string;
  author: string;
  createdAt: number;
}

interface StoredFeedback {
  id: string;
  category: "bug" | "feature" | "lesson" | "general";
  subject?: string;
  message: string;
  senderName?: string;
  senderEmail?: string;
  username?: string;
  context?: string;
  recipient: string;
  emailed: boolean;
  createdAt: number;
}

interface DBData {
  users: Record<string, StoredUser>;
  files: Record<string, StoredCloudFile[]>;
  sharedSnippets?: Record<string, StoredSharedSnippet>;
  feedback?: StoredFeedback[];
}

const loadDB = (): DBData => {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      return JSON.parse(raw);
    }
  } catch (e) {
    console.warn("Failed to read DB file, initializing fresh store:", e);
  }
  return { users: {}, files: {}, feedback: [] };
};

const saveDB = (data: DBData) => {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    console.error("Failed to write DB file:", e);
  }
};

let db = loadDB();

// Initialize Firebase
const firebaseConfig = JSON.parse(fs.readFileSync(path.join(process.cwd(), "firebase-applet-config.json"), "utf8"));
const firebaseApp = initializeApp({
  projectId: firebaseConfig.projectId,
  appId: firebaseConfig.appId,
  apiKey: firebaseConfig.apiKey,
  authDomain: firebaseConfig.authDomain,
});
const firestore = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);

const EPHEMERAL_SESSION_SECRET = generateEphemeralSecret();
function getSessionSecret(): string {
  return (process.env.SESSION_SECRET || "").trim() || EPHEMERAL_SESSION_SECRET;
}

function passesCsrfCheck(req: express.Request): boolean {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
    return true;
  }
  if (req.headers["x-requested-with"]) {
    return true;
  }
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : "";
  if (origin && isAllowedOrigin(origin, req)) {
    return true;
  }
  return !origin;
}

async function getAuthenticatedSession(req: express.Request) {
  const token = extractBearerOrCookieToken(
    req.headers.authorization,
    typeof req.headers.cookie === "string" ? req.headers.cookie : undefined
  );
  if (!token) return null;
  return verifySessionToken(token, getSessionSecret());
}

const serverFeedbackRateLimits = new Map<string, number[]>();
function checkFeedbackRateLimit(req: express.Request): boolean {
  const ip =
    ((req.headers["x-forwarded-for"] as string) || "").split(",")[0].trim() ||
    req.ip ||
    "unknown";
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const recent = (serverFeedbackRateLimits.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 5) {
    serverFeedbackRateLimits.set(ip, recent);
    return false;
  }
  recent.push(now);
  serverFeedbackRateLimits.set(ip, recent);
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
    throw new Error("Invalid JSON response from AI.");
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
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

function normalizeGeminiContents(
  messages?: Array<{ role: string; text: string }>,
  prompt?: string
): Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> {
  const raw = clampMessages(messages);
  if (prompt && prompt.trim()) {
    raw.push({ role: "user", text: clampText(prompt, 3800) });
  }

  // Gemini requires contents to start with a user turn and alternate cleanly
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

// Smart In-Memory Cache for zero-cost repeated queries
interface AICacheEntry {
  data: any;
  timestamp: number;
}
const aiResponseCache = new Map<string, AICacheEntry>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 Hours

function getCacheKey(type: string, prompt: string, extra?: string): string {
  const normalized = `${type}:${prompt.trim().replace(/\s+/g, " ")}:${(extra || "").trim()}`;
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash << 5) - hash + normalized.charCodeAt(i);
    hash |= 0;
  }
  return `${type}_${Math.abs(hash)}`;
}

// Per-IP Sliding-Window Rate Limiter for Cloud AI endpoints
const serverAiRateLimits = new Map<string, { shortWindow: number[]; hourWindow: number[] }>();

function checkServerAiRateLimit(req: express.Request): { allowed: boolean } {
  const forwarded = req.headers["x-forwarded-for"];
  const ip =
    (typeof forwarded === "string" ? forwarded.split(",")[0].trim() : undefined) ||
    req.ip ||
    "anonymous";
  const now = Date.now();
  const tenMinAgo = now - 10 * 60 * 1000;
  const oneHourAgo = now - 60 * 60 * 1000;

  const entry = serverAiRateLimits.get(ip) || { shortWindow: [], hourWindow: [] };
  entry.shortWindow = entry.shortWindow.filter((t) => t > tenMinAgo);
  entry.hourWindow = entry.hourWindow.filter((t) => t > oneHourAgo);

  if (entry.shortWindow.length >= 15 || entry.hourWindow.length >= 40) {
    serverAiRateLimits.set(ip, entry);
    return { allowed: false };
  }

  entry.shortWindow.push(now);
  entry.hourWindow.push(now);
  if (serverAiRateLimits.size > 500) {
    const firstIp = serverAiRateLimits.keys().next().value;
    if (firstIp) serverAiRateLimits.delete(firstIp);
  }
  serverAiRateLimits.set(ip, entry);
  return { allowed: true };
}

let serverWorkersAiCooldownUntil = 0;
const invalidGroqKeys = new Set<string>();

function isRetryableGeminiError(err: any): boolean {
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

function getServerWorkersAiUrl(): string {
  const raw = (process.env.WORKERS_AI_URL ?? "").trim();
  if (/^(disabled|false|none|off)$/i.test(raw)) return "";
  return raw || DEFAULT_WORKERS_AI_URL;
}

async function callWorkersAiDirect(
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

function getServerProviderOrder(): Array<"workers_ai" | "gemini" | "groq"> {
  const preferred = (process.env.AI_PRIMARY_PROVIDER || "").trim().toLowerCase();
  if (preferred === "gemini") return ["gemini", "workers_ai", "groq"];
  if (preferred === "groq") return ["groq", "workers_ai", "gemini"];
  return ["workers_ai", "gemini", "groq"];
}

// Reusable Gemini SDK client cache (avoids recreating client overhead per request)
const geminiClientCache = new Map<string, GoogleGenAI>();

function getGeminiClient(apiKey: string): GoogleGenAI {
  let client = geminiClientCache.get(apiKey);
  if (!client) {
    client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    if (geminiClientCache.size > 8) {
      const firstKey = geminiClientCache.keys().next().value;
      if (firstKey) geminiClientCache.delete(firstKey);
    }
    geminiClientCache.set(apiKey, client);
  }
  return client;
}

function normalizeGeminiError(err: any): Error & { status?: number; rateLimited?: boolean } {
  const outErr: any = err instanceof Error ? err : new Error(String(err));
  const msg = String(outErr.message || "");
  const status =
    err?.status ??
    (msg.includes("503") || msg.includes("UNAVAILABLE")
      ? 503
      : msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")
      ? 429
      : msg.includes("403") || msg.includes("PERMISSION_DENIED")
      ? 403
      : msg.includes("400") || msg.includes("API_KEY_INVALID")
      ? 400
      : undefined);
  if (status) outErr.status = status;
  if (status === 429) outErr.rateLimited = true;
  return outErr;
}

async function invokeGeminiModel(
  ai: GoogleGenAI,
  model: "gemini-3.1-flash-lite" | "gemini-4-hydrogen",
  contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }>,
  options: {
    systemInstruction?: string;
    responseType?: "json" | "text";
    maxTokens?: number;
  }
): Promise<any> {
  const controller = new AbortController();
  const thinkingLevel = model === "gemini-3.1-flash-lite" ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
  try {
    const config: any = {
      abortSignal: controller.signal,
      ...(options.systemInstruction ? { systemInstruction: clampText(options.systemInstruction, 3500) } : {}),
      thinkingConfig: { thinkingLevel },
      ...(model === "gemini-3.1-flash-lite"
        ? { maxOutputTokens: Math.min(options.maxTokens || 650, 900) }
        : {}),
      ...(options.responseType === "json" ? { responseMimeType: "application/json" } : {}),
    };

    const response = await withTimeout(
      ai.models.generateContent({
        model,
        contents,
        config,
      }),
      20000,
      `Gemini (${model})`
    );

    const content = response.text || "";
    if (!content.trim()) {
      throw new Error(`Empty response returned from Gemini (${model}).`);
    }

    if (options.responseType === "json") {
      return cleanAndParseJson(content);
    }
    return { text: content };
  } catch (err: any) {
    controller.abort();
    throw normalizeGeminiError(err);
  }
}

// Gemini SDK Caller (@google/genai) — gemini-3.1-flash-lite (MINIMAL) primary, gemini-4-hydrogen (LOW) fallback on 503/429
async function callGeminiDirect(options: {
  systemInstruction?: string;
  prompt: string;
  messages?: Array<{ role: "user" | "assistant" | "model"; text: string }>;
  responseType?: "json" | "text";
  maxTokens?: number;
  apiKey: string;
}): Promise<any> {
  const ai = getGeminiClient(options.apiKey);
  const contents = normalizeGeminiContents(options.messages, options.prompt);

  try {
    return await invokeGeminiModel(ai, "gemini-3.1-flash-lite", contents, options);
  } catch (primaryErr: any) {
    if (!isRetryableGeminiError(primaryErr)) {
      throw primaryErr;
    }
    console.warn(
      `[gemini] gemini-3.1-flash-lite unavailable (${primaryErr?.status || "transient"}); falling back to gemini-4-hydrogen.`
    );
    return await invokeGeminiModel(ai, "gemini-4-hydrogen", contents, options);
  }
}

// OpenAI-Compatible Caller (Groq / DeepSeek)
async function callOpenAiCompatible(options: {
  endpoint: string;
  model: string;
  apiKey: string;
  systemInstruction?: string;
  prompt: string;
  messages?: Array<{ role: "user" | "assistant" | "model"; text: string }>;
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
  const timeoutTimer = setTimeout(() => controller.abort(), 35000);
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
    clearTimeout(timeoutTimer);
  }

  if (!resp.ok) {
    const errText = await resp.text();
    const err: any = new Error(`AI API (${options.model}) returned error ${resp.status}: ${errText}`);
    err.status = resp.status;
    if (resp.status === 429) err.rateLimited = true;
    if (resp.status === 401 || resp.status === 403 || errText.includes("invalid_api_key")) {
      err.invalidApiKey = true;
    }
    throw err;
  }

  const data = await resp.json();
  const content = data.choices?.[0]?.message?.content || "";
  if (!content.trim()) {
    throw new Error(`Empty response returned from ${options.model}.`);
  }
  if (options.responseType === "json") {
    return cleanAndParseJson(content);
  }
  return { text: content };
}

// Unified AI Engine (Gemini primary via @google/genai, optional Groq free-tier fallback)
async function callPlatformAi(options: {
  cacheKeyPrefix: string;
  systemInstruction?: string;
  prompt: string;
  messages?: Array<{ role: "user" | "assistant" | "model"; text: string }>;
  responseType?: "json" | "text";
  maxTokens?: number;
}): Promise<any> {
  if ((process.env.DISABLE_CLOUD_AI || "").trim().toLowerCase() === "true") {
    const missingErr: any = new Error("Cloud AI is paused via DISABLE_CLOUD_AI — using built-in offline guide.");
    missingErr.missingApiKey = true;
    throw missingErr;
  }

  const clampedHistory = clampMessages(options.messages);
  const fullText =
    "lite0|" +
    clampText(options.prompt, 3200) +
    clampText(options.systemInstruction || "", 3500) +
    clampedHistory.map((m) => `${m.role}:${m.text}`).join("|");
  const cacheKey = getCacheKey(options.cacheKeyPrefix, fullText);
  const cached = aiResponseCache.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return { ...cached.data, _fromCache: true };
  }

  const workersUrl = getServerWorkersAiUrl();
  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const groqKey = (process.env.GROQ_API_KEY || "").trim();

  const creds: Record<"workers_ai" | "gemini" | "groq", string> = {
    workers_ai: workersUrl && Date.now() >= serverWorkersAiCooldownUntil ? workersUrl : "",
    gemini: geminiKey && geminiKey !== "your_gemini_api_key_here" ? geminiKey : "",
    groq: groqKey && groqKey !== "your_groq_api_key_here" && !invalidGroqKeys.has(groqKey) ? groqKey : "",
  };

  const errors: string[] = [];
  let sawRateLimit = false;
  let sawServiceUnavailable = false;

  for (const provider of getServerProviderOrder()) {
    const credential = creds[provider];
    if (!credential) continue;
    try {
      let result: any;
      if (provider === "workers_ai") {
        result = await callWorkersAiDirect(credential, options);
      } else if (provider === "gemini") {
        result = await callGeminiDirect({ ...options, apiKey: credential });
      } else {
        result = await callOpenAiCompatible({
          endpoint: "https://api.groq.com/openai/v1/chat/completions",
          model: "llama-3.3-70b-versatile",
          apiKey: credential,
          ...options,
        });
      }
      aiResponseCache.set(cacheKey, { data: result, timestamp: Date.now() });
      return { ...result, _engine: provider };
    } catch (err: any) {
      const msg = String(err?.message || err);
      if (provider === "workers_ai") {
        const isDeprecated = msg.includes("5028") || /deprecated/i.test(msg);
        serverWorkersAiCooldownUntil = Date.now() + (isDeprecated ? 30 * 60 * 1000 : 60000);
        console.warn(`[workers_ai skipped -> Gemini fallback]: ${msg}`);
        continue;
      }
      if (provider === "groq" && (err?.invalidApiKey || err?.status === 401 || err?.status === 403)) {
        invalidGroqKeys.add(credential);
        console.info("[groq] GROQ_API_KEY was rejected (401/403); disabling invalid key for this session.");
        if (errors.length === 0 && !creds.gemini) {
          errors.push("Groq API key is invalid and no fallback Gemini key is configured.");
        }
        continue;
      }
      if (err?.rateLimited || err?.status === 429 || msg.includes("429")) {
        sawRateLimit = true;
      } else if (
        err?.status === 503 ||
        err?.status === 502 ||
        err?.status === 504 ||
        msg.includes("503") ||
        /UNAVAILABLE|HIGH DEMAND/i.test(msg)
      ) {
        sawServiceUnavailable = true;
      }
      console.warn(`[${provider} AI Error]:`, msg);
      errors.push(`${provider}: ${msg}`);
    }
  }

  if (errors.length === 0) {
    const missingErr: any = new Error(
      "GEMINI_API_KEY is not configured on the server. Set GEMINI_API_KEY in environment variables."
    );
    missingErr.missingApiKey = true;
    throw missingErr;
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

// Pyodide Sync Input store
const pendingInputs = new Map<string, (text: string) => void>();

app.get("/api/pyodide/wait-input", (req, res) => {
  const sessionId = req.query.sessionId as string;
  if (!sessionId) return res.status(400).send("");

  const timeout = setTimeout(() => {
    pendingInputs.delete(sessionId);
    res.send("");
  }, 300000);

  pendingInputs.set(sessionId, (text: string) => {
    clearTimeout(timeout);
    res.send(text);
  });
});

app.post("/api/pyodide/submit-input", express.json(), (req, res) => {
  const { sessionId, input } = req.body;
  const resolver = pendingInputs.get(sessionId);
  if (resolver) {
    pendingInputs.delete(sessionId);
    resolver(input);
    res.json({ success: true });
  } else {
    res.status(404).json({ error: "Session not waiting" });
  }
});

// Instant Native Server Python Execution Endpoint (Zero-Latency Fallback & Hybrid Runner)
app.post("/api/py/run", (req, res) => {
  try {
    const { code, input } = req.body;
    if (typeof code !== "string") {
      res.status(400).json({ error: "Code string is required" });
      return;
    }

    const startTime = Date.now();
    let stdout = "";
    let stderr = "";
    let finished = false;

    const pyProcess = spawn("python3", ["-u", "-c", code], {
      timeout: 10000,
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });

    const timeoutTimer = setTimeout(() => {
      if (!finished) {
        finished = true;
        pyProcess.kill("SIGKILL");
        res.json({
          stdout,
          stderr: stderr ? `${stderr}\nExecution timed out (10s limit).` : "Execution timed out (10s limit).",
          executionTimeMs: Date.now() - startTime,
          isError: true,
        });
      }
    }, 10000);

    if (typeof input === "string" && input.length > 0) {
      pyProcess.stdin.write(input.endsWith("\n") ? input : input + "\n");
      pyProcess.stdin.end();
    } else {
      pyProcess.stdin.end();
    }

    pyProcess.stdout.on("data", (data) => {
      stdout += data.toString();
      if (stdout.length > 500000) {
        pyProcess.kill("SIGKILL");
      }
    });

    pyProcess.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    pyProcess.on("close", (exitCode) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeoutTimer);
      const executionTimeMs = Date.now() - startTime;
      res.json({
        stdout,
        stderr,
        executionTimeMs,
        isError: exitCode !== 0 || !!stderr.trim().length,
      });
    });

    pyProcess.on("error", (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeoutTimer);
      res.json({
        stdout,
        stderr: "Native execution error: " + err.message,
        executionTimeMs: Date.now() - startTime,
        isError: true,
      });
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Execution failed" });
  }
});

// API Routes
app.get("/api/health", (_req, res) => {
  const disabled = (process.env.DISABLE_CLOUD_AI || "").trim().toLowerCase() === "true";
  const hasWorkersAi = Boolean(getServerWorkersAiUrl()) && Date.now() >= serverWorkersAiCooldownUntil;
  const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "your_gemini_api_key_here");
  const groqKey = (process.env.GROQ_API_KEY || "").trim();
  const hasGroq = Boolean(groqKey && groqKey !== "your_groq_api_key_here" && !invalidGroqKeys.has(groqKey));
  const aiConfigured = !disabled && (hasWorkersAi || hasGemini || hasGroq);
  const order = getServerProviderOrder();
  const primaryProvider = disabled
    ? "disabled"
    : order.find((p) => (p === "workers_ai" ? hasWorkersAi : p === "gemini" ? hasGemini : hasGroq)) || "none";
  res.json({ status: "ok", runtime: "node-express", aiConfigured, primaryProvider, timestamp: Date.now() });
});

async function getUserFilesFromFirestore(userId: string): Promise<StoredCloudFile[]> {
  try {
    const q = query(collection(firestore, "files"), where("userId", "==", userId));
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => d.data() as StoredCloudFile);
  } catch (e) {
    console.warn("Firestore files read fallback to local store:", e);
    return db.files[userId] || [];
  }
}

async function ensureStarterFileForUser(userId: string): Promise<StoredCloudFile[]> {
  let files = await getUserFilesFromFirestore(userId);
  if (files.length === 0) {
    const localFiles = db.files[userId];
    if (localFiles && localFiles.length > 0) {
      files = localFiles;
    } else {
      files = [
        {
          id: `file-${userId}-1`,
          userId,
          name: "main.py",
          code: `# Welcome ${userId}! Your Python files auto-save in the cloud.\nprint("Hello, ${userId}!")\n`,
          updatedAt: Date.now(),
        },
      ];
    }
    for (const f of files) {
      try {
        await setDoc(doc(firestore, "files", f.id), f);
      } catch (fsErr) {
        console.warn("Firestore starter file sync warning:", fsErr);
      }
    }
    db.files[userId] = files;
    saveDB(db);
  }
  return files;
}

async function findAccountByUsername(username: string): Promise<{
  user: StoredUser;
  collectionName: "accounts" | "student_accounts" | "local";
} | null> {
  try {
    const globalSnap = await getDoc(doc(firestore, "accounts", username));
    if (globalSnap.exists()) {
      return { user: globalSnap.data() as StoredUser, collectionName: "accounts" };
    }
  } catch (fsErr) {
    console.warn("Firestore global account lookup warning:", fsErr);
  }

  try {
    const legacySnap = await getDoc(doc(firestore, "student_accounts", username));
    if (legacySnap.exists()) {
      return { user: legacySnap.data() as StoredUser, collectionName: "student_accounts" };
    }
  } catch (fsErr) {
    console.warn("Firestore legacy account lookup warning:", fsErr);
  }

  if (db.users[username]) {
    return { user: db.users[username], collectionName: "local" };
  }
  return null;
}

async function resolveUsernameFromEmail(email: string): Promise<string | null> {
  const emailHash = await sha256Hex(email);
  try {
    const idxSnap = await getDoc(doc(firestore, "email_index", emailHash));
    if (idxSnap.exists()) {
      const data = idxSnap.data() as { userId?: string };
      if (data?.userId) return normalizeUsername(data.userId);
    }
  } catch (fsErr) {
    console.warn("Firestore email index lookup warning:", fsErr);
  }

  for (const [k, u] of Object.entries(db.users)) {
    if (u.email && normalizeEmail(u.email) === email) {
      return normalizeUsername(u.userId || k);
    }
  }
  return null;
}

// Global Sign Up Endpoint (Username + Email + PBKDF2 Password)
app.post("/api/auth/signup", async (req, res) => {
  try {
    const username = normalizeUsername(req.body.username ?? req.body.userId);
    const email = normalizeEmail(req.body.email);
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!isValidUsername(username)) {
      res.status(400).json({
        error: "Username must be 3–32 characters using letters, numbers, _ or -.",
      });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: "Password must be between 6 and 128 characters." });
      return;
    }

    const existingAccount = await findAccountByUsername(username);
    if (existingAccount) {
      res.status(409).json({
        error: `Username "${username}" is already taken. Try logging in or pick another username.`,
      });
      return;
    }

    const existingByEmail = await resolveUsernameFromEmail(email);
    if (existingByEmail) {
      res.status(409).json({
        error: `An account with "${email}" already exists. Switch to Log In instead.`,
      });
      return;
    }

    const now = Date.now();
    const passwordHash = await hashPasswordPBKDF2(password);
    const emailHash = await sha256Hex(email);
    const newUser: StoredUser = {
      userId: username,
      username,
      email,
      passwordHash,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await setDoc(doc(firestore, "accounts", username), newUser);
      await setDoc(doc(firestore, "email_index", emailHash), {
        userId: username,
        createdAt: now,
      });
    } catch (fsErr) {
      console.warn("Firestore account write warning:", fsErr);
    }

    db.users[username] = newUser;
    saveDB(db);

    const files = await ensureStarterFileForUser(username);
    const token = await signSessionToken({ sub: username, email }, getSessionSecret());
    res.setHeader("Set-Cookie", buildSessionCookieHeader(token));

    res.json({
      success: true,
      username,
      userId: username,
      email,
      token,
      files,
      message: `Account "@${username}" created!`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Sign up failed" });
  }
});

// Global Login Endpoint (Username or Email + Password)
app.post("/api/auth/login", async (req, res) => {
  try {
    const rawIdentifier = String(
      req.body.identifier ?? req.body.username ?? req.body.email ?? req.body.userId ?? ""
    )
      .trim()
      .toLowerCase();
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!rawIdentifier) {
      res.status(400).json({ error: "Enter your username or email address." });
      return;
    }
    if (!password) {
      res.status(400).json({ error: "Password is required." });
      return;
    }

    let resolvedUsername = "";
    if (rawIdentifier.includes("@")) {
      if (!isValidEmail(rawIdentifier)) {
        res.status(400).json({ error: "Please enter a valid email address." });
        return;
      }
      const mapped = await resolveUsernameFromEmail(rawIdentifier);
      if (!mapped) {
        res.status(404).json({
          error: `No account found for "${rawIdentifier}". Switch to Sign Up to create one.`,
        });
        return;
      }
      resolvedUsername = mapped;
    } else {
      if (!isValidLoginUsername(rawIdentifier)) {
        res.status(400).json({
          error: "Enter a valid username (letters, numbers, _ or -) or email address.",
        });
        return;
      }
      resolvedUsername = rawIdentifier;
    }

    const found = await findAccountByUsername(resolvedUsername);
    if (!found) {
      res.status(404).json({
        error: `No account found for "${rawIdentifier}". Switch to Sign Up to create one.`,
      });
      return;
    }

    const { user, collectionName } = found;
    const verification = await verifyPasswordAny(password, user.passwordHash);
    if (!verification.valid) {
      res.status(401).json({ error: "Incorrect password. Please try again." });
      return;
    }

    // Seamlessly upgrade legacy SHA-256/local accounts to salted PBKDF2 in /accounts
    if (verification.needsUpgrade || collectionName !== "accounts") {
      const upgradedHash = verification.needsUpgrade
        ? await hashPasswordPBKDF2(password)
        : user.passwordHash;
      const upgradedUser: StoredUser = {
        userId: resolvedUsername,
        username: resolvedUsername,
        ...(user.email ? { email: normalizeEmail(user.email) } : {}),
        passwordHash: upgradedHash,
        createdAt: user.createdAt || Date.now(),
        updatedAt: Date.now(),
      };
      try {
        await setDoc(doc(firestore, "accounts", resolvedUsername), upgradedUser);
      } catch (fsErr) {
        console.warn("Firestore account upgrade warning:", fsErr);
      }
      db.users[resolvedUsername] = upgradedUser;
      saveDB(db);
    }

    const files = await ensureStarterFileForUser(resolvedUsername);
    const token = await signSessionToken(
      { sub: resolvedUsername, email: user.email },
      getSessionSecret()
    );
    res.setHeader("Set-Cookie", buildSessionCookieHeader(token));

    res.json({
      success: true,
      username: resolvedUsername,
      userId: resolvedUsername,
      email: user.email || undefined,
      token,
      files,
      message: `Welcome back, ${resolvedUsername}!`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Authentication failed" });
  }
});

// Session Restore Endpoint
app.get("/api/auth/me", async (req, res) => {
  try {
    const session = await getAuthenticatedSession(req);
    if (!session) {
      res.json({ success: true, authenticated: false });
      return;
    }
    const files = await getUserFilesFromFirestore(session.sub);
    res.json({
      success: true,
      authenticated: true,
      username: session.sub,
      userId: session.sub,
      email: session.email || undefined,
      files,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Session check failed" });
  }
});

// Logout Endpoint
app.post("/api/auth/logout", (req, res) => {
  if (!passesCsrfCheck(req)) {
    res.status(403).json({ error: "Cross-site logout request rejected." });
    return;
  }
  res.setHeader("Set-Cookie", buildClearSessionCookieHeader());
  res.json({ success: true });
});

// Fetch authenticated user's cloud files
app.get("/api/user/files/:userId?", async (req, res) => {
  try {
    const session = await getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: "Please sign in to access your cloud files." });
      return;
    }
    const requestedId = req.params.userId ? normalizeUsername(req.params.userId) : session.sub;
    if (requestedId !== session.sub) {
      res.status(403).json({ error: "You can only access your own cloud files." });
      return;
    }
    const files = await getUserFilesFromFirestore(session.sub);
    res.json({ success: true, userId: session.sub, username: session.sub, files });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Failed to fetch cloud files" });
  }
});

// Save user cloud file (authenticated + ownership verified)
app.post("/api/user/files/save", async (req, res) => {
  try {
    if (!passesCsrfCheck(req)) {
      res.status(403).json({ error: "Invalid request origin." });
      return;
    }
    const session = await getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: "Please sign in to save files to the cloud." });
      return;
    }

    const bodyUserId = req.body.userId ? normalizeUsername(req.body.userId) : session.sub;
    if (bodyUserId !== session.sub) {
      res.status(403).json({ error: "You can only save files to your own account." });
      return;
    }

    const userId = session.sub;
    let fileId = typeof req.body.fileId === "string" ? req.body.fileId.trim() : "";
    const name = String(req.body.name || "untitled.py").trim().slice(0, 120) || "untitled.py";
    const code = typeof req.body.code === "string" ? req.body.code : String(req.body.code ?? "");
    if (code.length > 200000) {
      res.status(400).json({ error: "File exceeds the 200KB cloud file limit." });
      return;
    }

    const existingFiles = await getUserFilesFromFirestore(userId);
    const existingOwned = existingFiles.find(
      (f) => f.id === fileId || f.name.toLowerCase() === name.toLowerCase()
    );
    if (existingOwned) {
      fileId = existingOwned.id;
    } else if (fileId && /^[a-zA-Z0-9_-]{1,128}$/.test(fileId)) {
      try {
        const snap = await getDoc(doc(firestore, "files", fileId));
        if (snap.exists() && snap.data()?.userId !== userId) {
          res.status(403).json({ error: "Permission denied for target file." });
          return;
        }
      } catch {}
    } else {
      fileId = `file-${userId}-${Date.now()}`;
    }

    const updatedFile: StoredCloudFile = {
      id: fileId,
      userId,
      name,
      code,
      updatedAt: Date.now(),
    };

    try {
      await setDoc(doc(firestore, "files", fileId), updatedFile);
    } catch (fsErr) {
      console.warn("Firestore save file fallback:", fsErr);
    }

    const localList = db.files[userId] || [];
    const idx = localList.findIndex((f) => f.id === fileId);
    if (idx >= 0) localList[idx] = updatedFile;
    else localList.push(updatedFile);
    db.files[userId] = localList;
    saveDB(db);

    const files = await getUserFilesFromFirestore(userId);
    res.json({
      success: true,
      file: updatedFile,
      files: files.length > 0 ? files : localList,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Failed to save cloud file" });
  }
});

// Delete user cloud file (authenticated + ownership verified)
app.post("/api/user/files/delete", async (req, res) => {
  try {
    if (!passesCsrfCheck(req)) {
      res.status(403).json({ error: "Invalid request origin." });
      return;
    }
    const session = await getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: "Please sign in to delete cloud files." });
      return;
    }

    const userId = session.sub;
    const fileId = typeof req.body.fileId === "string" ? req.body.fileId.trim() : "";
    if (!fileId || !/^[a-zA-Z0-9_-]{1,128}$/.test(fileId)) {
      res.status(400).json({ error: "Valid File ID is required." });
      return;
    }

    try {
      const snap = await getDoc(doc(firestore, "files", fileId));
      if (snap.exists() && snap.data()?.userId !== userId) {
        res.status(403).json({ error: "You can only delete your own files." });
        return;
      }
      await deleteDoc(doc(firestore, "files", fileId));
    } catch (fsErr) {
      console.warn("Firestore delete file warning:", fsErr);
    }

    if (db.files[userId]) {
      db.files[userId] = db.files[userId].filter((f) => f.id !== fileId);
      saveDB(db);
    }

    const files = await getUserFilesFromFirestore(userId);
    res.json({ success: true, files });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Failed to delete cloud file" });
  }
});

const DEFAULT_FEEDBACK_TO_EMAIL = "ishizakitechservices@gmail.com";
const DEFAULT_FEEDBACK_FROM_EMAIL = "MilkyPy Feedback <onboarding@resend.dev>";

function resolveFeedbackRecipient(): string {
  const configured = normalizeEmail(process.env.CONTACT_TO_EMAIL);
  return configured && isValidEmail(configured) ? configured : DEFAULT_FEEDBACK_TO_EMAIL;
}

function resolveFeedbackSender(): string {
  return (
    (process.env.CONTACT_FROM_EMAIL || process.env.FEEDBACK_FROM_EMAIL || "").trim() ||
    DEFAULT_FEEDBACK_FROM_EMAIL
  );
}

app.get("/api/feedback/config", (_req, res) => {
  res.json({ success: true, recipient: resolveFeedbackRecipient() });
});

// User Feedback Submission Endpoint (Persists to Firestore + sends via Resend to CONTACT_TO_EMAIL when configured)
app.post("/api/feedback", async (req, res) => {
  try {
    if (!checkFeedbackRateLimit(req)) {
      res.status(429).json({ error: "Too many feedback messages sent recently. Please wait a few minutes." });
      return;
    }

    const rawCategory = String(req.body.category || "general").trim().toLowerCase();
    const category = (["bug", "feature", "lesson", "general"].includes(rawCategory)
      ? rawCategory
      : "general") as "bug" | "feature" | "lesson" | "general";

    const subject = clampText(req.body.subject || "", 140);
    const message = clampText(req.body.message || "", 2000);
    const senderName = clampText(req.body.name || "", 80);
    const senderEmail = normalizeEmail(req.body.email || "");
    const context = clampText(req.body.context || "", 300);

    if (!message || message.length < 5) {
      res.status(400).json({ error: "Please enter at least 5 characters of feedback." });
      return;
    }
    if (senderEmail && !isValidEmail(senderEmail)) {
      res.status(400).json({ error: "Please enter a valid reply-to email address (or leave blank)." });
      return;
    }

    const session = await getAuthenticatedSession(req);
    const feedbackId = `fb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const recipient = resolveFeedbackRecipient();

    let emailed = false;
    const resendKey = (process.env.RESEND_API_KEY || "").trim();
    if (resendKey) {
      try {
        const fromEmail = resolveFeedbackSender();
        const emailSubject = `[MilkyPy ${category.toUpperCase()}] ${subject || "New User Feedback"}`;
        const emailBody = [
          `Category: ${category}`,
          subject ? `Subject: ${subject}` : null,
          senderName ? `Name: ${senderName}` : null,
          session?.sub ? `Signed-in Username: ${session.sub}` : null,
          senderEmail ? `Reply Email: ${senderEmail}` : null,
          context ? `Context: ${context}` : null,
          "",
          "Message:",
          message,
        ]
          .filter((line) => line !== null)
          .join("\n");

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 6000);
        try {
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
            signal: controller.signal,
          });
          emailed = mailRes.ok;
          if (!mailRes.ok) {
            const errTxt = await mailRes.text().catch(() => "");
            console.warn(`Feedback email delivery returned ${mailRes.status}: ${errTxt}`);
          }
        } finally {
          clearTimeout(timeout);
        }
      } catch (mailErr) {
        console.warn("Feedback email delivery skipped:", mailErr);
      }
    }

    const record: StoredFeedback = {
      id: feedbackId,
      category,
      ...(subject ? { subject } : {}),
      message,
      ...(senderName ? { senderName } : {}),
      ...(senderEmail ? { senderEmail } : {}),
      ...(session?.sub ? { username: session.sub } : {}),
      ...(context ? { context } : {}),
      recipient,
      emailed,
      createdAt: Date.now(),
    };

    try {
      await setDoc(doc(firestore, "feedback", feedbackId), record);
    } catch (fsErr) {
      console.warn("Firestore feedback save warning:", fsErr);
    }

    if (!Array.isArray(db.feedback)) db.feedback = [];
    db.feedback.push(record);
    saveDB(db);

    res.json({
      success: true,
      feedbackId,
      recipient,
      emailed,
      message: emailed
        ? `Thank you! Your feedback has been emailed to ${recipient}.`
        : `Feedback saved to our cloud queue for ${recipient}.`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Failed to submit feedback." });
  }
});

// Share code snippet permanently via Firebase
app.post("/api/snippets/share", async (req, res) => {
  try {
    const code = (req.body.code || "").toString();
    const title = (req.body.title || "Shared Python Script").toString().trim();
    const author = (req.body.author || "MilkyPy User").toString().trim();

    if (!code.trim()) {
      res.status(400).json({ error: "Code cannot be empty to share" });
      return;
    }

    const snippetId = `snip-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
    const snippetData: StoredSharedSnippet = {
      id: snippetId,
      code,
      title,
      author,
      createdAt: Date.now(),
    };

    try {
      await setDoc(doc(firestore, "shared_snippets", snippetId), snippetData);
    } catch (fsErr) {
      console.warn("Firestore save warning, falling back to local store:", fsErr);
    }

    const localDb = loadDB();
    if (!localDb.sharedSnippets) localDb.sharedSnippets = {};
    localDb.sharedSnippets[snippetId] = snippetData;
    saveDB(localDb);

    const proto = (req.headers["x-forwarded-proto"] as string) || "https";
    const host = (req.headers["x-forwarded-host"] as string) || req.headers.host || "localhost:3000";
    const shareUrl = `${proto}://${host}/?snippet=${snippetId}`;

    res.json({
      success: true,
      snippetId,
      shareUrl,
      snippet: snippetData,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Failed to generate share link" });
  }
});

// Fetch shared snippet by unique ID
app.get("/api/snippets/:id", async (req, res) => {
  try {
    const snippetId = (req.params.id || "").trim();
    if (!snippetId) {
      res.status(400).json({ error: "Snippet ID is required" });
      return;
    }

    try {
      const snap = await getDoc(doc(firestore, "shared_snippets", snippetId));
      if (snap.exists()) {
        res.json({ success: true, snippet: snap.data() });
        return;
      }
    } catch (fsErr) {
      console.warn("Firestore snippet read fallback:", fsErr);
    }

    const localDb = loadDB();
    const localSnippet = localDb.sharedSnippets?.[snippetId];
    if (localSnippet) {
      res.json({ success: true, snippet: localSnippet });
      return;
    }

    res.status(404).json({ error: "Shared Python snippet not found" });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Failed to load shared snippet" });
  }
});

// Middleware: Rate limit all Cloud AI endpoints
app.use("/api/ai", (req, res, next) => {
  if (req.method === "POST") {
    const check = checkServerAiRateLimit(req);
    if (!check.allowed) {
      res.status(429).json({
        success: false,
        rateLimited: true,
        error: "Cloud AI rate limit reached — switching to on-device Python guide.",
      });
      return;
    }
  }
  next();
});

// AI Endpoint: Debug & Fix Code
app.post("/api/ai/debug", async (req, res) => {
  try {
    const { code, errorMessage } = req.body;
    if (!code) {
      res.status(400).json({ error: "Code is required" });
      return;
    }

    const clampedCode = clampText(code, 3000);
    const clampedErr = clampText(errorMessage || "", 600);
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

    const parsed = await callPlatformAi({
      cacheKeyPrefix: "debug_v4",
      systemInstruction: "Fix the Python bug concisely. Keep explanation to 1-2 short sentences and max 2 tips. Output valid JSON.",
      prompt,
      responseType: "json",
      maxTokens: 700,
    });

    if (typeof parsed.explanation === "string") {
      parsed.explanation = stripDecorativeEmojis(parsed.explanation);
    }
    if (Array.isArray(parsed.tips)) {
      parsed.tips = parsed.tips.map((t: any) => (typeof t === "string" ? stripDecorativeEmojis(t) : t));
    }

    res.json({ success: true, ...parsed });
  } catch (error: any) {
    const isTransient = Boolean(error?.missingApiKey || error?.rateLimited || error?.serviceUnavailable);
    if (isTransient) {
      console.warn("AI Debug fallback:", error.message);
    } else {
      console.error("AI Debug Error:", error);
    }
    const status = error?.missingApiKey || error?.serviceUnavailable ? 503 : error?.rateLimited ? 429 : 500;
    res.status(status).json({
      success: false,
      missingApiKey: Boolean(error?.missingApiKey),
      rateLimited: Boolean(error?.rateLimited),
      error: error.message || "Failed to process AI debugging request.",
    });
  }
});

// AI Endpoint: Add Guided Comments
app.post("/api/ai/add-comments", async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) {
      res.status(400).json({ error: "Code is required" });
      return;
    }

    const clampedCode = clampText(code, 2600);
    const prompt = `Add concise # comments explaining key lines. Keep logic intact. No emojis:
\`\`\`python
${clampedCode}
\`\`\`
Respond in JSON:
{
  "commentedCode": "string",
  "summary": "string (1 sentence)"
}`;

    const parsed = await callPlatformAi({
      cacheKeyPrefix: "comment_v4",
      systemInstruction: "Add short # comments only. Output compact valid JSON with 1-sentence summary.",
      prompt,
      responseType: "json",
      maxTokens: 750,
    });

    if (typeof parsed.summary === "string") {
      parsed.summary = stripDecorativeEmojis(parsed.summary);
    }

    res.json({ success: true, ...parsed });
  } catch (error: any) {
    const isTransient = Boolean(error?.missingApiKey || error?.rateLimited || error?.serviceUnavailable);
    if (isTransient) {
      console.warn("AI Comment fallback:", error.message);
    } else {
      console.error("AI Comment Error:", error);
    }
    const status = error?.missingApiKey || error?.serviceUnavailable ? 503 : error?.rateLimited ? 429 : 500;
    res.status(status).json({
      success: false,
      missingApiKey: Boolean(error?.missingApiKey),
      rateLimited: Boolean(error?.rateLimited),
      error: error.message || "Failed to generate comments.",
    });
  }
});

// AI Endpoint: Explain Code
app.post("/api/ai/explain", async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) {
      res.status(400).json({ error: "Code is required" });
      return;
    }

    const clampedCode = clampText(code, 2600);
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

    const parsed = await callPlatformAi({
      cacheKeyPrefix: "explain_v4",
      systemInstruction: "Explain Python briefly in plain words. Keep steps short. Output compact JSON.",
      prompt,
      responseType: "json",
      maxTokens: 550,
    });

    if (typeof parsed.summary === "string") {
      parsed.summary = stripDecorativeEmojis(parsed.summary);
    }
    if (Array.isArray(parsed.steps)) {
      parsed.steps = parsed.steps.map((s: any) => (typeof s === "string" ? stripDecorativeEmojis(s) : s));
    }

    res.json({ success: true, ...parsed });
  } catch (error: any) {
    const isTransient = Boolean(error?.missingApiKey || error?.rateLimited || error?.serviceUnavailable);
    if (isTransient) {
      console.warn("AI Explain fallback:", error.message);
    } else {
      console.error("AI Explain Error:", error);
    }
    const status = error?.missingApiKey || error?.serviceUnavailable ? 503 : error?.rateLimited ? 429 : 500;
    res.status(status).json({
      success: false,
      missingApiKey: Boolean(error?.missingApiKey),
      rateLimited: Boolean(error?.rateLimited),
      error: error.message || "Failed to explain code.",
    });
  }
});

// AI Endpoint: Progressive Lesson Hint
app.post("/api/ai/hint", async (req, res) => {
  try {
    const { lessonTitle, lessonDescription, currentCode, targetOutput } = req.body;
    const clampedCode = clampText(currentCode || "# Empty", 1600);
    const prompt = `Lesson "${clampText(lessonTitle || "Python Exercise", 100)}": ${clampText(
      lessonDescription || "Practice Python",
      220
    )}.
Goal: ${clampText(targetOutput || "Correct solution", 150)}
Code:
\`\`\`python
${clampedCode}
\`\`\`
Give a 1-2 sentence hint without giving the full solution (no emojis). JSON:
{
  "hint": "string",
  "conceptToReview": "string"
}`;

    const parsed = await callPlatformAi({
      cacheKeyPrefix: "hint_v4",
      systemInstruction: "Give a brief 1-2 sentence hint in valid JSON.",
      prompt,
      responseType: "json",
      maxTokens: 200,
    });

    if (typeof parsed.hint === "string") {
      parsed.hint = stripDecorativeEmojis(parsed.hint);
    }

    res.json({ success: true, ...parsed });
  } catch (error: any) {
    const isTransient = Boolean(error?.missingApiKey || error?.rateLimited || error?.serviceUnavailable);
    if (isTransient) {
      console.warn("AI Hint fallback:", error.message);
    } else {
      console.error("AI Hint Error:", error);
    }
    const status = error?.missingApiKey || error?.serviceUnavailable ? 503 : error?.rateLimited ? 429 : 500;
    res.status(status).json({
      success: false,
      missingApiKey: Boolean(error?.missingApiKey),
      rateLimited: Boolean(error?.rateLimited),
      error: error.message || "Failed to generate hint.",
    });
  }
});

// AI Endpoint: Chat Assistant (Supports fast SSE streaming when req.body.stream === true)
app.post("/api/ai/chat", async (req, res) => {
  try {
    const { messages, code, currentCode, lessonContext, systemInstruction: customSystem, stream } = req.body;
    const normalizedMessages = clampMessages(messages);
    const lastUserMessage = [...normalizedMessages].reverse().find((m) => m.role === "user")?.text || "";

    const effectiveCode = clampText(code || currentCode || "", 1600);
    const systemInstruction = buildMilkyChatSystemInstruction({
      code: effectiveCode,
      lessonContext,
      customSystem,
      latestUserMessage: lastUserMessage,
    });
    const allowEmojis = /emoji|unicode/i.test(lastUserMessage);

    if (stream) {
      if ((process.env.DISABLE_CLOUD_AI || "").trim().toLowerCase() === "true") {
        res.status(503).json({
          success: false,
          missingApiKey: true,
          error: "Cloud AI is paused via DISABLE_CLOUD_AI — using built-in offline guide.",
        });
        return;
      }

      const fullKeyInput =
        "lite0|" +
        clampText(systemInstruction || "", 3500) +
        normalizedMessages.map((m) => `${m.role}:${m.text}`).join("|");
      const cacheKey = getCacheKey("chat_v4", fullKeyInput);
      const cached = aiResponseCache.get(cacheKey);

      const startSseHeaders = () => {
        res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.setHeader("X-Accel-Buffering", "no");
        res.flushHeaders?.();
      };

      if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS && cached.data?.text) {
        const cachedText = allowEmojis ? cached.data.text : stripDecorativeEmojis(cached.data.text);
        startSseHeaders();
        res.write(`data: ${JSON.stringify({ delta: cachedText })}\n\n`);
        res.write(`data: ${JSON.stringify({ done: true, text: cachedText, _fromCache: true })}\n\n`);
        res.end();
        return;
      }

      const workersUrl = getServerWorkersAiUrl();
      const order = getServerProviderOrder();
      if (order[0] === "workers_ai" && workersUrl && Date.now() >= serverWorkersAiCooldownUntil) {
        try {
          const workerRes = await callWorkersAiDirect(workersUrl, {
            systemInstruction,
            prompt: "",
            messages: normalizedMessages,
            responseType: "text",
          });
          const workerText = allowEmojis ? workerRes.text : stripDecorativeEmojis(workerRes.text);
          if (workerText && workerText.trim()) {
            aiResponseCache.set(cacheKey, { data: { text: workerText }, timestamp: Date.now() });
            startSseHeaders();
            res.write(`data: ${JSON.stringify({ delta: workerText })}\n\n`);
            res.write(`data: ${JSON.stringify({ done: true, text: workerText, _engine: "workers_ai" })}\n\n`);
            res.end();
            return;
          }
        } catch (workerErr: any) {
          const msg = String(workerErr?.message || workerErr);
          const isDeprecated = msg.includes("5028") || /deprecated/i.test(msg);
          serverWorkersAiCooldownUntil = Date.now() + (isDeprecated ? 30 * 60 * 1000 : 60000);
          console.warn("[workers_ai fallback to Gemini]:", msg);
        }
      }

      const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
      const validGeminiKey = geminiKey && geminiKey !== "your_gemini_api_key_here" ? geminiKey : "";

      if (validGeminiKey && (order[0] === "gemini" || order[0] === "workers_ai")) {
        const ai = getGeminiClient(validGeminiKey);
        const contents = normalizeGeminiContents(normalizedMessages, "");
        let clientClosed = false;
        let activeAttemptController: AbortController | null = null;
        res.on("close", () => {
          if (!res.writableEnded) {
            clientClosed = true;
            activeAttemptController?.abort();
          }
        });

        let headersSent = false;
        let accumulated = "";
        const streamModels: Array<"gemini-3.1-flash-lite" | "gemini-4-hydrogen"> = [
          "gemini-3.1-flash-lite",
          "gemini-4-hydrogen",
        ];
        let lastStreamErr: any = null;

        for (let mIdx = 0; mIdx < streamModels.length; mIdx++) {
          if (clientClosed) break;
          const activeModel = streamModels[mIdx];
          const thinkingLevel =
            activeModel === "gemini-3.1-flash-lite" ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
          const attemptController = new AbortController();
          activeAttemptController = attemptController;
          const streamTimeout = setTimeout(() => attemptController.abort(), 22000);

          try {
            const streamResp = await ai.models.generateContentStream({
              model: activeModel,
              contents,
              config: {
                abortSignal: attemptController.signal,
                systemInstruction: clampText(systemInstruction, 3500),
                thinkingConfig: { thinkingLevel },
                ...(activeModel === "gemini-3.1-flash-lite" ? { maxOutputTokens: 650 } : {}),
              },
            });

            for await (const chunk of streamResp) {
              if (clientClosed) break;
              const rawDelta = chunk.text || "";
              if (!rawDelta) continue;
              if (!headersSent) {
                startSseHeaders();
                headersSent = true;
              }
              accumulated += rawDelta;
              const delta = allowEmojis ? rawDelta : stripChunkEmojis(rawDelta);
              if (delta) {
                res.write(`data: ${JSON.stringify({ delta })}\n\n`);
              }
            }

            if (clientClosed) {
              if (!res.writableEnded) res.end();
              return;
            }

            if (!accumulated.trim()) {
              throw new Error(`Empty response returned from Gemini (${activeModel}).`);
            }

            const finalText = allowEmojis ? accumulated : stripDecorativeEmojis(accumulated);
            aiResponseCache.set(cacheKey, { data: { text: finalText }, timestamp: Date.now() });
            if (!headersSent) startSseHeaders();
            res.write(`data: ${JSON.stringify({ done: true, text: finalText })}\n\n`);
            res.end();
            return;
          } catch (streamErr: any) {
            lastStreamErr = normalizeGeminiError(streamErr);
            if (clientClosed) {
              if (!res.writableEnded) res.end();
              return;
            }
            if (headersSent) {
              res.write(
                `data: ${JSON.stringify({ error: lastStreamErr?.message || "Stream interrupted." })}\n\n`
              );
              res.end();
              return;
            }
            if (mIdx === 0 && isRetryableGeminiError(lastStreamErr)) {
              console.warn(
                `[gemini stream] ${activeModel} unavailable (${lastStreamErr?.status || "transient"}); falling back to gemini-4-hydrogen.`
              );
              continue;
            }
            break;
          } finally {
            clearTimeout(streamTimeout);
            if (activeAttemptController === attemptController) {
              activeAttemptController = null;
            }
          }
        }

        if (lastStreamErr) {
          // Only fall through to Groq fallback if a valid (non-rejected) GROQ_API_KEY is configured
          const groqKey = (process.env.GROQ_API_KEY || "").trim();
          if (!groqKey || groqKey === "your_groq_api_key_here" || invalidGroqKeys.has(groqKey)) {
            if (isRetryableGeminiError(lastStreamErr) && !lastStreamErr?.rateLimited) {
              const busyErr: any = new Error(
                "Cloud AI is temporarily experiencing high demand — using built-in Python guide."
              );
              busyErr.serviceUnavailable = true;
              throw busyErr;
            }
            throw lastStreamErr;
          }
        }
      }

      // Fallback fast path for Groq / cached SSE
      const fallbackResult = await callPlatformAi({
        cacheKeyPrefix: "chat_v4",
        systemInstruction,
        prompt: "",
        messages: normalizedMessages,
        responseType: "text",
        maxTokens: 650,
      });
      const fallbackText = allowEmojis ? fallbackResult.text : stripDecorativeEmojis(fallbackResult.text);
      startSseHeaders();
      res.write(`data: ${JSON.stringify({ delta: fallbackText })}\n\n`);
      res.write(`data: ${JSON.stringify({ done: true, text: fallbackText })}\n\n`);
      res.end();
      return;
    }

    const result = await callPlatformAi({
      cacheKeyPrefix: "chat_v4",
      systemInstruction,
      prompt: "",
      messages: normalizedMessages,
      responseType: "text",
      maxTokens: 650,
    });

    const cleanedText = allowEmojis ? result.text : stripDecorativeEmojis(result.text);

    res.json({ success: true, text: cleanedText, reply: cleanedText });
  } catch (error: any) {
    const isTransient = Boolean(error?.missingApiKey || error?.rateLimited || error?.serviceUnavailable);
    if (isTransient) {
      console.warn("AI Chat fallback:", error.message);
    } else {
      console.error("AI Chat Error:", error);
    }
    const status = error?.missingApiKey || error?.serviceUnavailable ? 503 : error?.rateLimited ? 429 : 500;
    res.status(status).json({
      success: false,
      missingApiKey: Boolean(error?.missingApiKey),
      rateLimited: Boolean(error?.rateLimited),
      error: error.message || "Failed to generate chat response.",
    });
  }
});

// AI Endpoint: Dynamic Randomized AI Quiz Generator
app.post("/api/ai/quiz", async (req, res) => {
  try {
    const { lessonTitle, lessonConcept, difficulty } = req.body;

    const systemInstruction = `Create one concise Python multiple-choice question. No emojis. JSON only:
{
  "question": "string",
  "codeSnippet": "string",
  "options": ["string", "string", "string", "string"],
  "correctIndex": 0,
  "explanation": "string",
  "hint": "string"
}`;

    const prompt = `Topic: ${clampText(lessonTitle || "Python Fundamentals", 100)}
Details: ${clampText(lessonConcept || "", 240)}
Difficulty: ${difficulty || "intermediate"}`;

    const parsed = await callPlatformAi({
      cacheKeyPrefix: "quiz_v4",
      systemInstruction,
      prompt,
      responseType: "json",
      maxTokens: 400,
    });

    if (parsed && parsed.question && Array.isArray(parsed.options) && typeof parsed.correctIndex === "number") {
      res.json({
        success: true,
        quiz: {
          id: `ai-quiz-${Date.now()}`,
          lessonId: req.body.lessonId || "custom",
          topicTitle: lessonTitle || "Python Practice",
          type: parsed.codeSnippet ? "predict-output" : "multiple-choice",
          question: parsed.question,
          codeSnippet: parsed.codeSnippet || undefined,
          options: parsed.options,
          correctIndex: parsed.correctIndex,
          explanation: parsed.explanation || "Correct answer.",
          hint: parsed.hint || "Review the lesson concepts.",
          difficulty: difficulty || "intermediate",
        },
      });
    } else {
      throw new Error("Invalid quiz JSON structure received from model");
    }
  } catch (error: any) {
    console.warn("AI Quiz generation error:", error.message);
    const status = error?.missingApiKey || error?.serviceUnavailable ? 503 : error?.rateLimited ? 429 : 500;
    res.status(status).json({
      success: false,
      missingApiKey: Boolean(error?.missingApiKey),
      rateLimited: Boolean(error?.rateLimited),
      error: error.message || "Failed to generate AI quiz",
    });
  }
});

// Vite & Static file setup
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });
    // Intercept /@vite/client to suppress benign WebSocket reconnect notice
    app.get("/@vite/client", async (req, res, next) => {
      try {
        const mod = await vite.transformRequest("/@vite/client");
        if (mod && mod.code) {
          const patched = mod.code
            .replace(
              'reject(new Error("WebSocket closed without opened."));',
              'resolve();'
            )
            .replace(
              'reject(new Error("WebSocket closed without opened."))',
              'resolve()'
            )
            .replace(
              /console\.error\(`\[vite\] failed to connect to websocket.*?\);/g,
              '/* suppressed */'
            );
          res.set({ "Content-Type": "application/javascript" });
          return res.send(patched);
        }
      } catch (err) {
        // Fallback to default vite middleware
      }
      next();
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MilkPy server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
