import React, { useState, useEffect } from "react";
import { UserCloudFile } from "../types";
import {
  User,
  Mail,
  Lock,
  AlertCircle,
  X,
  ArrowRight,
  Eye,
  EyeOff,
  UserPlus,
  LogIn,
} from "lucide-react";
import { getApiUrl } from "../lib/apiConfig";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (
    username: string,
    files: UserCloudFile[],
    email?: string,
    token?: string
  ) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
}) => {
  const [authTab, setAuthTab] = useState<"login" | "signup">("login");
  const [identifierInput, setIdentifierInput] = useState("");
  const [usernameInput, setUsernameInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [confirmPasswordInput, setConfirmPasswordInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setLoading(false);
    }
  }, [isOpen]);

  const handleSwitchTab = (tab: "login" | "signup") => {
    setAuthTab(tab);
    setError(null);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (authTab === "login") {
      const cleanIdentifier = identifierInput.trim().toLowerCase();
      if (!cleanIdentifier) {
        setError("Please enter your username or email address.");
        return;
      }
      if (cleanIdentifier.includes("@")) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanIdentifier)) {
          setError("Please enter a valid email address.");
          return;
        }
      } else if (!/^[a-zA-Z0-9_-]{2,32}$/.test(cleanIdentifier)) {
        setError("Enter a valid username (letters, numbers, _ or -) or email.");
        return;
      }
      if (!passwordInput) {
        setError("Please enter your password.");
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const res = await fetch(getApiUrl("/api/auth/login"), {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "XMLHttpRequest",
          },
          body: JSON.stringify({
            identifier: cleanIdentifier,
            password: passwordInput,
          }),
        });

        const contentType = res.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          throw new Error("Authentication service returned an unexpected response.");
        }

        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || "Sign in failed.");
        }

        const resolvedName = data.username || data.userId;
        onLoginSuccess(resolvedName, data.files || [], data.email, data.token);
        setPasswordInput("");
        setConfirmPasswordInput("");
        onClose();
      } catch (err: any) {
        setError(err?.message || "Failed to sign in. Check your internet connection.");
      } finally {
        setLoading(false);
      }
      return;
    }

    // Sign Up flow
    const cleanUsername = usernameInput.trim().toLowerCase();
    const cleanEmail = emailInput.trim().toLowerCase();

    if (!cleanUsername || !/^[a-zA-Z0-9_-]{3,32}$/.test(cleanUsername)) {
      setError("Username must be 3–32 characters using only letters, numbers, _ or -.");
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!passwordInput || passwordInput.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setError("Passwords do not match. Please re-enter carefully.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(getApiUrl("/api/auth/signup"), {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({
          username: cleanUsername,
          email: cleanEmail,
          password: passwordInput,
        }),
      });

      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error("Authentication service returned an unexpected response.");
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Account creation failed.");
      }

      const resolvedName = data.username || data.userId;
      onLoginSuccess(resolvedName, data.files || [], data.email, data.token);
      setPasswordInput("");
      setConfirmPasswordInput("");
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to create account. Check your internet connection.");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#15171E] border border-slate-200 dark:border-[#252933] rounded-2xl shadow-2xl overflow-hidden flex flex-col text-slate-800 dark:text-[#F3F4F6]">
        {/* Header */}
        <div className="p-5 bg-white dark:bg-[#15171E] border-b border-slate-200 dark:border-[#252933] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 dark:bg-[#8BBEFF] flex items-center justify-center text-white dark:text-[#08090D] font-bold text-sm shadow-sm">
              {authTab === "signup" ? (
                <UserPlus className="w-5 h-5" />
              ) : (
                <LogIn className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-[#F3F4F6]">
                {authTab === "signup" ? "Create MilkyPy Account" : "Sign In to MilkyPy"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#BFC4CE]">
                Sync your Python files & progress across devices
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#252933] text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Log In / Sign Up Mode Switcher */}
        <div className="px-6 pt-5">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#08090D] border border-slate-200 dark:border-[#252933]">
            <button
              type="button"
              onClick={() => handleSwitchTab("login")}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                authTab === "login"
                  ? "bg-white dark:bg-[#252933] text-blue-600 dark:text-[#8BBEFF] shadow-xs"
                  : "text-slate-500 dark:text-[#BFC4CE] hover:text-slate-800 dark:hover:text-white"
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Log In</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchTab("signup")}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                authTab === "signup"
                  ? "bg-white dark:bg-[#252933] text-blue-600 dark:text-[#8BBEFF] shadow-xs"
                  : "text-slate-500 dark:text-[#BFC4CE] hover:text-slate-800 dark:hover:text-white"
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Sign Up</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/80 rounded-xl text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1 space-y-1">
                <p>{error}</p>
                {authTab === "login" && error.toLowerCase().includes("sign up") && (
                  <button
                    type="button"
                    onClick={() => handleSwitchTab("signup")}
                    className="underline font-bold text-rose-800 dark:text-rose-200 cursor-pointer"
                  >
                    Switch to Sign Up →
                  </button>
                )}
                {authTab === "signup" && error.toLowerCase().includes("log in") && (
                  <button
                    type="button"
                    onClick={() => handleSwitchTab("login")}
                    className="underline font-bold text-rose-800 dark:text-rose-200 cursor-pointer"
                  >
                    Switch to Log In →
                  </button>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {authTab === "login" ? (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-[#BFC4CE] flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-blue-500 dark:text-[#8BBEFF]" />
                  <span>Username or Email</span>
                </label>
                <input
                  type="text"
                  value={identifierInput}
                  onChange={(e) => setIdentifierInput(e.target.value)}
                  placeholder="username or you@example.com"
                  className="w-full bg-slate-50 dark:bg-[#08090D] border border-slate-200 dark:border-[#252933] rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-[#F3F4F6] text-sm focus:outline-none focus:border-blue-500 dark:focus:border-[#8BBEFF] transition-colors"
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                />
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-[#BFC4CE] flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-blue-500 dark:text-[#8BBEFF]" />
                    <span>Username</span>
                  </label>
                  <input
                    type="text"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="e.g. alex_py (3–32 chars)"
                    className="w-full bg-slate-50 dark:bg-[#08090D] border border-slate-200 dark:border-[#252933] rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-[#F3F4F6] text-sm focus:outline-none focus:border-blue-500 dark:focus:border-[#8BBEFF] transition-colors"
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="username"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-[#BFC4CE] flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-blue-500 dark:text-[#8BBEFF]" />
                    <span>Email Address</span>
                  </label>
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-slate-50 dark:bg-[#08090D] border border-slate-200 dark:border-[#252933] rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-[#F3F4F6] text-sm focus:outline-none focus:border-blue-500 dark:focus:border-[#8BBEFF] transition-colors"
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="email"
                  />
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 dark:text-[#BFC4CE] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-blue-500 dark:text-[#8BBEFF]" />
                <span>Password</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={authTab === "signup" ? "Create password (min 6 chars)" : "Enter your password"}
                  className="w-full bg-slate-50 dark:bg-[#08090D] border border-slate-200 dark:border-[#252933] rounded-xl pl-3.5 pr-10 py-2.5 text-slate-900 dark:text-[#F3F4F6] text-sm focus:outline-none focus:border-blue-500 dark:focus:border-[#8BBEFF] transition-colors"
                  autoComplete={authTab === "signup" ? "new-password" : "current-password"}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {authTab === "signup" && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 dark:text-[#BFC4CE] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-blue-500 dark:text-[#8BBEFF]" />
                  <span>Confirm Password</span>
                </label>
                <input
                  type={showPassword ? "text" : "password"}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full bg-slate-50 dark:bg-[#08090D] border border-slate-200 dark:border-[#252933] rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-[#F3F4F6] text-sm focus:outline-none focus:border-blue-500 dark:focus:border-[#8BBEFF] transition-colors"
                  autoComplete="new-password"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-blue-600 hover:bg-blue-500 dark:bg-[#8BBEFF] dark:hover:bg-[#8BBEFF]/90 disabled:opacity-60 text-white dark:text-[#08090D] font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <span>
                {loading
                  ? authTab === "signup"
                    ? "Creating Account..."
                    : "Signing In..."
                  : authTab === "signup"
                  ? "Create Account"
                  : "Sign In"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-[11px] text-slate-500 dark:text-[#BFC4CE]/80 text-center">
            {authTab === "signup"
              ? "Your Python files sync securely in the cloud across web and mobile."
              : "Use your MilkyPy username or email address to access cloud sync."}
          </p>
        </div>
      </div>
    </div>
  );
};

export const StudentAuthModal = AuthModal;
