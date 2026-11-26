import React, { useState, useEffect } from "react";
import { AppMode, FeedbackCategory } from "../types";
import {
  Mail,
  Send,
  X,
  CheckCircle2,
  AlertCircle,
  Bug,
  Lightbulb,
  BookOpen,
  MessageCircle,
  ExternalLink,
} from "lucide-react";
import { getApiUrl } from "../lib/apiConfig";

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: string | null;
  currentUserEmail?: string | null;
  authToken?: string | null;
  currentMode: AppMode;
}

const CATEGORIES: Array<{
  id: FeedbackCategory;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: "bug", label: "Bug Report", icon: Bug },
  { id: "feature", label: "Feature Idea", icon: Lightbulb },
  { id: "lesson", label: "Lesson Note", icon: BookOpen },
  { id: "general", label: "General", icon: MessageCircle },
];

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  currentUserEmail,
  authToken,
  currentMode,
}) => {
  const [category, setCategory] = useState<FeedbackCategory>("general");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [includeContext, setIncludeContext] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recipientEmail, setRecipientEmail] = useState("ishizakitechservices@gmail.com");
  const [submittedResult, setSubmittedResult] = useState<{
    message: string;
    emailed: boolean;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setSubmittedResult(null);
      if (currentUser && !name) setName(currentUser);
      if (currentUserEmail && !email) setEmail(currentUserEmail);
      fetch(getApiUrl("/api/feedback/config"))
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.success && typeof d.recipient === "string" && d.recipient.includes("@")) {
            setRecipientEmail(d.recipient);
          }
        })
        .catch(() => {});
    }
  }, [isOpen, currentUser, currentUserEmail]);

  if (!isOpen) return null;

  const deviceContext =
    typeof window !== "undefined"
      ? `Section: ${currentMode} | Screen: ${window.innerWidth}x${window.innerHeight}`
      : `Section: ${currentMode}`;

  const buildMailtoHref = () => {
    const mailSubject = encodeURIComponent(
      `[MilkyPy ${category.toUpperCase()}] ${subject.trim() || "User Feedback"}`
    );
    const bodyParts = [
      name.trim() ? `From: ${name.trim()}` : null,
      email.trim() ? `Reply-To: ${email.trim()}` : null,
      includeContext ? `Context: ${deviceContext}` : null,
      "",
      message.trim(),
    ]
      .filter((l) => l !== null)
      .join("\n");
    return `mailto:${recipientEmail}?subject=${mailSubject}&body=${encodeURIComponent(bodyParts)}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedMsg = message.trim();
    const trimmedEmail = email.trim();

    if (trimmedMsg.length < 5) {
      setError("Please enter at least 5 characters so we know how we can help.");
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setError("Please enter a valid email address (or leave Reply Email blank).");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      const res = await fetch(getApiUrl("/api/feedback"), {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({
          category,
          name: name.trim(),
          email: trimmedEmail,
          subject: subject.trim(),
          message: trimmedMsg,
          context: includeContext ? deviceContext : "",
        }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error("Feedback service unavailable right now. Use Open in Email App below.");
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not send feedback.");
      }

      if (typeof data.recipient === "string" && data.recipient.includes("@")) {
        setRecipientEmail(data.recipient);
      }

      setSubmittedResult({
        message: data.message,
        emailed: Boolean(data.emailed),
      });
    } catch (err: any) {
      setError(err?.message || "Network error while sending feedback.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetAndClose = () => {
    setSubject("");
    setMessage("");
    setSubmittedResult(null);
    setError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#15171E] border border-slate-200 dark:border-[#252933] rounded-2xl shadow-2xl overflow-hidden flex flex-col text-slate-800 dark:text-[#F3F4F6] max-h-[92dvh]">
        {/* Header */}
        <div className="p-5 bg-white dark:bg-[#15171E] border-b border-slate-200 dark:border-[#252933] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 dark:bg-[#8BBEFF] flex items-center justify-center text-white dark:text-[#08090D] shadow-sm">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-[#F3F4F6]">
                Send Feedback
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#BFC4CE]">
                Directly to <span className="font-mono font-semibold">{recipientEmail}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#252933] text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors cursor-pointer"
            aria-label="Close feedback modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          {submittedResult ? (
            <div className="space-y-4 py-2 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  Feedback Received
                </h4>
                <p className="text-xs text-slate-600 dark:text-[#BFC4CE] leading-relaxed">
                  {submittedResult.message}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                {!submittedResult.emailed && (
                  <a
                    href={buildMailtoHref()}
                    className="flex-1 min-h-[42px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#252933] hover:bg-slate-200 dark:hover:bg-[#323846] text-slate-800 dark:text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Also Open in Email App</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleResetAndClose}
                  className="flex-1 min-h-[42px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 dark:bg-[#8BBEFF] dark:hover:bg-[#8BBEFF]/90 text-white dark:text-[#08090D] text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/80 rounded-xl text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="flex-1 space-y-1.5">
                    <p>{error}</p>
                    <a
                      href={buildMailtoHref()}
                      className="inline-flex items-center gap-1 underline font-bold text-rose-800 dark:text-rose-200"
                    >
                      <span>Email {recipientEmail} directly</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}

              {/* Category selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-[#BFC4CE]">
                  Topic
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {CATEGORIES.map((cat) => {
                    const Icon = cat.icon;
                    const active = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategory(cat.id)}
                        className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          active
                            ? "bg-blue-600 dark:bg-[#8BBEFF] border-blue-600 dark:border-[#8BBEFF] text-white dark:text-[#08090D] shadow-xs"
                            : "bg-slate-50 dark:bg-[#08090D] border-slate-200 dark:border-[#252933] text-slate-600 dark:text-[#BFC4CE] hover:border-slate-300 dark:hover:border-slate-600"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Name + Reply Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-[#BFC4CE]">
                    Name <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={80}
                    placeholder="Your name or username"
                    className="w-full bg-slate-50 dark:bg-[#08090D] border border-slate-200 dark:border-[#252933] rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:border-blue-500 dark:focus:border-[#8BBEFF]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-[#BFC4CE]">
                    Reply Email <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    maxLength={120}
                    placeholder="you@example.com"
                    className="w-full bg-slate-50 dark:bg-[#08090D] border border-slate-200 dark:border-[#252933] rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:border-blue-500 dark:focus:border-[#8BBEFF]"
                  />
                </div>
              </div>

              {/* Subject */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-[#BFC4CE]">
                  Subject <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  maxLength={140}
                  placeholder="Short summary..."
                  className="w-full bg-slate-50 dark:bg-[#08090D] border border-slate-200 dark:border-[#252933] rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:border-blue-500 dark:focus:border-[#8BBEFF]"
                />
              </div>

              {/* Message */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-600 dark:text-[#BFC4CE]">
                    Message
                  </label>
                  <span className="text-[11px] font-mono text-slate-400">
                    {message.length}/2000
                  </span>
                </div>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={2000}
                  rows={4}
                  required
                  placeholder="Describe a bug, suggest a feature, or tell us how MilkyPy is working for you..."
                  className="w-full bg-slate-50 dark:bg-[#08090D] border border-slate-200 dark:border-[#252933] rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-[#F3F4F6] focus:outline-none focus:border-blue-500 dark:focus:border-[#8BBEFF] resize-y min-h-[100px]"
                />
              </div>

              {/* Include context checkbox */}
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-[#BFC4CE] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeContext}
                  onChange={(e) => setIncludeContext(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Include active section ({currentMode}) & viewport size</span>
              </label>

              {/* Actions */}
              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#252933]">
                <a
                  href={buildMailtoHref()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-[#BFC4CE] hover:bg-slate-100 dark:hover:bg-[#252933] transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Email App</span>
                </a>

                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[42px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 dark:bg-[#8BBEFF] dark:hover:bg-[#8BBEFF]/90 disabled:opacity-60 text-white dark:text-[#08090D] text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? "Sending..." : `Send to ${recipientEmail}`}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
