import React, { useState } from "react";
import { AppMode, ThemeMode } from "../types";
import {
  BookOpen,
  Code2,
  Sun,
  Moon,
  User,
  LogOut,
  Milk,
  Gamepad2,
  Menu,
  X,
  ChevronRight,
  HelpCircle,
  CheckCircle2,
  HardDrive,
  RotateCcw,
  Target,
  MessageSquare,
  Mail,
} from "lucide-react";
import { PWAInstallButton } from "./PWAInstallButton";
import { usePWAInstall } from "../hooks/usePWAInstall";
import {
  subscribeOfflineStatus,
  preloadPyodideForOffline,
  OfflineStatus,
} from "../lib/offlineManager";

interface NavbarProps {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  pyodideStatus: "unloaded" | "loading" | "ready" | "error";
  pyodideProgress?: number;
  pyodideStage?: string;
  onOpenAiAssist: () => void;
  currentUser: string | null;
  currentUserEmail?: string | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenFeedback?: () => void;
  onReloadPyodide?: (simulateCrash?: boolean) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  mode,
  setMode,
  theme,
  setTheme,
  pyodideStatus,
  pyodideProgress = 0,
  pyodideStage,
  onOpenAiAssist,
  currentUser,
  currentUserEmail,
  onOpenAuth,
  onLogout,
  onOpenFeedback,
  onReloadPyodide,
}) => {
  const { isInstalled } = usePWAInstall();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showRuntimeDetails, setShowRuntimeDetails] = useState(false);
  const [offlineStatus, setOfflineStatus] = useState<OfflineStatus>({
    isServiceWorkerReady: false,
    isPyodideCached: false,
    cachedCount: 0,
    totalCount: 6,
    isDownloading: false,
    downloadProgress: 0,
  });

  React.useEffect(() => {
    return subscribeOfflineStatus((status) => {
      setOfflineStatus(status);
    });
  }, []);

  React.useEffect(() => {
    if (!mobileMenuOpen && !showRuntimeDetails) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
        setShowRuntimeDetails(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen, showRuntimeDetails]);

  const handleSelectMode = (newMode: AppMode) => {
    setMode(newMode);
    setMobileMenuOpen(false);
  };

  return (
    <>
      {/* Slim Top-Edge Loading Progress Line for Pyodide (Never breaks header layout) */}
      {pyodideStatus === "loading" && (
        <div className="fixed top-0 left-0 right-0 h-1 z-50 bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-linear-to-r from-amber-500 via-emerald-500 to-blue-500 transition-all duration-300"
            style={{ width: `${Math.max(5, Math.min(100, pyodideProgress))}%` }}
          />
        </div>
      )}

      {/* Main Top Header Bar */}
      <header className="h-14 border-b border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-[#15171E]/80 backdrop-blur-md px-2 sm:px-4 lg:px-6 select-none sticky top-0 z-40">
        <div className="w-full max-w-[2400px] mx-auto h-full flex items-center justify-between gap-1 sm:gap-2">
          {/* Left Side: Brand Logo + Python Runtime Badge */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Brand */}
            <button
              onClick={() => handleSelectMode("playground")}
              className="flex items-center gap-2 text-left focus:outline-hidden cursor-pointer group shrink-0 py-1"
              title="MilkyPy Python IDE"
            >
              <div className="w-8 h-8 bg-linear-to-br from-[#8BBEFF] to-[#65D9D0] dark:from-[#8BBEFF] dark:to-[#A98BFF] rounded-xl flex items-center justify-center text-[#08090D] font-black shadow-xs group-hover:scale-105 transition-transform shrink-0">
                <Milk className="w-4.5 h-4.5 fill-[#08090D]/20" />
              </div>
              <div className="flex flex-col">
                <span className="text-sm xs:text-base sm:text-lg font-extrabold tracking-tight leading-none text-slate-900 dark:text-[#F3F4F6]">
                  Milky<span className="text-[#0284c7] dark:text-[#8BBEFF]">Py</span>
                </span>
                <span className="text-[10px] font-medium text-slate-500 dark:text-[#BFC4CE] leading-none hidden md:inline mt-0.5">
                  Python IDE & Lessons
                </span>
              </div>
            </button>

            {/* Python Status Pill */}
            <button
              onClick={() => setShowRuntimeDetails(!showRuntimeDetails)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                pyodideStatus === "ready"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-[#65D9A3]"
                  : pyodideStatus === "loading"
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-[#F2BC72]"
                  : pyodideStatus === "error"
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-[#F08089]"
                  : "bg-slate-100 dark:bg-[#252933] border-slate-200 dark:border-white/10 text-slate-500 dark:text-[#BFC4CE]"
              }`}
              title="Python runtime status"
            >
              <div
                className={`w-2 h-2 rounded-full shrink-0 ${
                  pyodideStatus === "ready"
                    ? "bg-[#65D9A3] skeuo-indicator text-[#65D9A3]"
                    : pyodideStatus === "loading"
                    ? "bg-[#F2BC72]"
                    : pyodideStatus === "error"
                    ? "bg-[#F08089]"
                    : "bg-[#686D78]"
                }`}
              />
              <span className="text-[11px] font-bold hidden min-[480px]:inline">
                {pyodideStatus === "ready"
                  ? "Ready"
                  : pyodideStatus === "loading"
                  ? "Loading..."
                  : "Python"}
              </span>
            </button>
          </div>

          {/* Center: Desktop & Tablet Mode Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-1 p-1 bg-slate-100/80 dark:bg-[#252933]/70 rounded-xl border border-slate-200/80 dark:border-white/10 shrink-0">
            {/* Playground Mode */}
            <button
              id="tab-playground-mode"
              onClick={() => setMode("playground")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                mode === "playground"
                  ? "bg-white dark:bg-[#15171E] border border-slate-200 dark:border-white/15 shadow-xs text-blue-600 dark:text-[#8BBEFF]"
                  : "text-slate-600 hover:text-slate-900 dark:text-[#BFC4CE] dark:hover:text-[#F3F4F6]"
              }`}
            >
              <Code2 className="w-3.5 h-3.5 shrink-0" />
              <span>Playground</span>
            </button>

            {/* Lessons Mode */}
            <button
              id="tab-study-mode"
              onClick={() => setMode("study")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                mode === "study"
                  ? "bg-white dark:bg-[#15171E] border border-slate-200 dark:border-white/15 shadow-xs text-blue-600 dark:text-[#8BBEFF]"
                  : "text-slate-600 hover:text-slate-900 dark:text-[#BFC4CE] dark:hover:text-[#F3F4F6]"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Lessons</span>
            </button>

            {/* Quiz Mode */}
            <button
              id="tab-quiz-mode"
              onClick={() => setMode("quiz")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                mode === "quiz"
                  ? "bg-white dark:bg-[#15171E] border border-slate-200 dark:border-white/15 shadow-xs text-emerald-600 dark:text-[#65D9D0]"
                  : "text-slate-600 hover:text-slate-900 dark:text-[#BFC4CE] dark:hover:text-[#F3F4F6]"
              }`}
            >
              <Target className="w-3.5 h-3.5 text-emerald-600 dark:text-[#65D9D0] shrink-0" />
              <span>Quiz</span>
            </button>

            {/* Games Mode */}
            <button
              id="tab-games-mode"
              onClick={() => setMode("games")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                mode === "games"
                  ? "bg-white dark:bg-[#15171E] border border-slate-200 dark:border-white/15 shadow-xs text-purple-600 dark:text-[#A98BFF]"
                  : "text-slate-600 hover:text-slate-900 dark:text-[#BFC4CE] dark:hover:text-[#F3F4F6]"
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5 text-[#A98BFF] shrink-0" />
              <span>Games</span>
            </button>
          </nav>

          {/* Right Side: Primary Mobile/Desktop Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Account Badge / Sign In Trigger (Visible on sm+ and inside mobile drawer) */}
            <div className="hidden sm:flex items-center">
              {currentUser ? (
                <div
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-blue-50/80 dark:bg-[#252933] border border-blue-200/80 dark:border-white/10 text-xs font-mono font-bold text-blue-700 dark:text-[#8BBEFF] shrink-0"
                  title={currentUserEmail ? `${currentUser} (${currentUserEmail})` : currentUser}
                >
                  <User className="w-3.5 h-3.5 text-blue-600 dark:text-[#8BBEFF] shrink-0" />
                  <span className="truncate max-w-[120px]">{currentUser}</span>
                  <button
                    onClick={onLogout}
                    className="ml-0.5 p-0.5 text-slate-400 hover:text-rose-500 transition-colors cursor-pointer shrink-0"
                    title="Sign Out"
                  >
                    <LogOut className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={onOpenAuth}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#252933] hover:bg-slate-200 dark:hover:bg-[#353A46] border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-[#F3F4F6] transition-all cursor-pointer shrink-0 touch-target"
                  title="Sign In or Sign Up for Cloud Sync"
                >
                  <User className="w-3.5 h-3.5 text-blue-600 dark:text-[#8BBEFF] shrink-0" />
                  <span>Sign In</span>
                </button>
              )}
            </div>

            {/* Feedback Trigger (Desktop) */}
            {onOpenFeedback && (
              <button
                id="btn-open-feedback"
                type="button"
                onClick={onOpenFeedback}
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-slate-600 hover:text-slate-900 dark:text-[#BFC4CE] dark:hover:text-[#F3F4F6] bg-slate-100 hover:bg-slate-200 dark:bg-[#252933] dark:hover:bg-[#353A46] border border-slate-200 dark:border-white/10 text-xs font-bold transition-colors cursor-pointer shrink-0 touch-target"
                title="Send feedback to ishizakitechservices@gmail.com"
              >
                <Mail className="w-3.5 h-3.5 text-blue-600 dark:text-[#8BBEFF] shrink-0" />
                <span className="hidden lg:inline">Feedback</span>
              </button>
            )}

            {/* Code Help Trigger */}
            <button
              id="btn-ai-assist"
              type="button"
              onClick={onOpenAiAssist}
              className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-[#8BBEFF] dark:hover:bg-[#73aef8] text-white dark:text-[#08090D] text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0 touch-target whitespace-nowrap"
              title="Code Help (Ctrl+K)"
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden min-[380px]:inline">Code Help</span>
              <span className="min-[380px]:hidden">Help</span>
            </button>

            {/* Theme Toggle (Light / Dark) */}
            <button
              id="btn-theme-toggle"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="hidden sm:flex p-2 rounded-xl text-slate-600 hover:text-slate-900 dark:text-[#BFC4CE] dark:hover:text-[#F3F4F6] bg-slate-100 hover:bg-slate-200 dark:bg-[#252933] dark:hover:bg-[#353A46] border border-slate-200 dark:border-white/10 transition-colors cursor-pointer shrink-0 touch-target items-center justify-center"
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? <Sun className="w-4 h-4 text-[#F2BC72]" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>

            {/* Global Shortcuts & Help Popover */}
            <div className="relative group/help shrink-0 hidden lg:block">
              <button
                id="btn-global-help"
                className="p-2 rounded-xl text-slate-600 hover:text-slate-900 dark:text-[#BFC4CE] dark:hover:text-[#F3F4F6] bg-slate-100 hover:bg-slate-200 dark:bg-[#252933] dark:hover:bg-[#353A46] border border-slate-200 dark:border-white/10 transition-colors cursor-help shrink-0 flex items-center justify-center"
                title="Keyboard Shortcuts"
              >
                <HelpCircle className="w-4 h-4 text-blue-600 dark:text-[#8BBEFF]" />
              </button>

              {/* Hover Popover dropdown */}
              <div className="absolute right-0 top-full mt-2 w-64 bg-white dark:bg-[#15171E] border border-slate-200 dark:border-white/12 rounded-2xl p-4 shadow-2xl space-y-3 opacity-0 pointer-events-none group-hover/help:opacity-100 group-hover/help:pointer-events-auto transition-all duration-200 z-50">
                <h4 className="text-xs font-bold font-sans text-slate-900 dark:text-[#F3F4F6] border-b border-slate-100 dark:border-white/10 pb-2">
                  Keyboard Shortcuts
                </h4>
                <div className="space-y-2 font-sans">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-600 dark:text-[#BFC4CE]">Run Code</span>
                    <kbd className="px-1.5 py-0.5 bg-slate-100 dark:bg-[#08090D] border border-slate-200 dark:border-white/10 rounded text-slate-700 dark:text-[#F3F4F6] font-mono font-bold text-[10px]">Ctrl+Enter</kbd>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-600 dark:text-[#BFC4CE]">Code Help</span>
                    <kbd className="px-1.5 py-0.5 bg-slate-100 dark:bg-[#08090D] border border-slate-200 dark:border-white/10 rounded text-slate-700 dark:text-[#F3F4F6] font-mono font-bold text-[10px]">Ctrl+K</kbd>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-600 dark:text-[#BFC4CE]">Autocomplete</span>
                    <kbd className="px-1.5 py-0.5 bg-slate-100 dark:bg-[#08090D] border border-slate-200 dark:border-white/10 rounded text-slate-700 dark:text-[#F3F4F6] font-mono font-bold text-[10px]">Ctrl+Space</kbd>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-600 dark:text-[#BFC4CE]">Format Code</span>
                    <kbd className="px-1.5 py-0.5 bg-slate-100 dark:bg-[#08090D] border border-slate-200 dark:border-white/10 rounded text-slate-700 dark:text-[#F3F4F6] font-mono font-bold text-[10px]">Alt+Shift+F</kbd>
                  </div>
                </div>
                <p className="text-[10px] font-sans text-slate-400 dark:text-[#BFC4CE]/70 leading-normal border-t border-slate-100 dark:border-white/10 pt-2">
                  Tip: Hover over functions in the editor to inspect signatures and type hints instantly!
                </p>
              </div>
            </div>

            {/* Mobile Drawer Menu Toggle */}
            <button
              id="btn-mobile-menu-toggle"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 dark:text-[#BFC4CE] dark:hover:text-[#F3F4F6] bg-slate-100 hover:bg-slate-200 dark:bg-[#252933] dark:hover:bg-[#353A46] border border-slate-200 dark:border-white/10 transition-colors cursor-pointer shrink-0 touch-target flex items-center justify-center"
              aria-label="Toggle navigation drawer"
              title="Open navigation menu drawer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Runtime Details Popover Dropdown */}
      {showRuntimeDetails && (
        <div className="fixed inset-0 z-50" onClick={() => setShowRuntimeDetails(false)}>
          <div className="absolute top-14 left-3 sm:left-4 z-50">
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-72 sm:w-80 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl space-y-3 font-sans text-xs"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  Python Status
                </span>
                <button
                  onClick={() => setShowRuntimeDetails(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {pyodideStatus === "ready" ? (
                <div className="space-y-3 py-1">
                  <div>
                    <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Python is Ready
                    </p>
                    <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed mt-1">
                      Python runs directly on your device in the browser.
                    </p>
                  </div>

                  {/* Offline Readiness Card */}
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                        <HardDrive className="w-3.5 h-3.5 text-blue-500" />
                        <span>Offline Support</span>
                      </div>
                      {offlineStatus.isPyodideCached ? (
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Ready Offline
                        </span>
                      ) : (
                        <span className="text-[10px] text-amber-500 font-medium">
                          {offlineStatus.cachedCount}/{offlineStatus.totalCount} Saved
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      {offlineStatus.isPyodideCached
                        ? "Python files are saved in your browser so everything works without internet."
                        : "Saving Python files for offline use."}
                    </p>
                    {!offlineStatus.isPyodideCached && (
                      <button
                        onClick={() => preloadPyodideForOffline()}
                        disabled={offlineStatus.isDownloading}
                        className="w-full mt-1 py-1 px-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[10px] transition-all disabled:opacity-50 cursor-pointer"
                      >
                        {offlineStatus.isDownloading
                          ? `Saving (${offlineStatus.downloadProgress}%)...`
                          : "Save for Offline Use"}
                      </button>
                    )}
                  </div>
                </div>
              ) : pyodideStatus === "loading" ? (
                <div className="p-2.5 bg-amber-50 dark:bg-amber-950/50 rounded-xl border border-amber-200/70 dark:border-amber-900/60 space-y-2">
                  <div className="flex justify-between text-xs text-amber-800 dark:text-amber-300 font-semibold">
                    <span>{pyodideStage || "Starting Python..."}</span>
                    <span>{pyodideProgress}%</span>
                  </div>
                  <div className="h-1.5 bg-amber-200 dark:bg-amber-900/80 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full transition-all duration-300"
                      style={{ width: `${pyodideProgress}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-900/60 space-y-3">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                      <X className="w-4 h-4 text-rose-500" /> Python Failed to Start
                    </p>
                    <p className="text-[11px] text-rose-600/90 dark:text-rose-400/90 leading-normal">
                      {pyodideStage || "Could not load Python. Try reloading below."}
                    </p>
                  </div>

                  {onReloadPyodide && (
                    <button
                      onClick={() => {
                        onReloadPyodide(false);
                      }}
                      className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reload Python</span>
                    </button>
                  )}

                  <p className="text-[10px] text-slate-500 leading-tight">
                    You can keep editing your code while Python reloads.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Drawer Navigation Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex justify-end">
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs"
          />

          <div className="relative w-[86vw] max-w-sm h-[100dvh] bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col justify-between p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto">
            <div className="space-y-5">
              {/* Header in Drawer */}
              <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 bg-blue-600 rounded-lg flex items-center justify-center text-white">
                    <Milk className="w-4 h-4 fill-white/20" />
                  </div>
                  <span className="font-bold text-base text-slate-900 dark:text-slate-100">
                    MilkyPy
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Close navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Account Auth Section */}
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/80">
                {currentUser ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/60 flex items-center justify-center text-blue-600 dark:text-blue-400 font-mono font-bold text-xs shrink-0">
                          {currentUser.substring(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            @{currentUser}
                          </div>
                          <div className="text-[10px] text-emerald-600 dark:text-emerald-400 truncate">
                            {currentUserEmail || "Cloud Sync Active"}
                          </div>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onLogout();
                        setMobileMenuOpen(false);
                      }}
                      className="w-full min-h-[40px] flex items-center justify-center gap-1.5 py-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-lg border border-rose-200 dark:border-rose-900/40 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Sign in with your username or email to save Python files across devices.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenAuth();
                        setMobileMenuOpen(false);
                      }}
                      className="w-full min-h-[42px] flex items-center justify-center gap-1.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs cursor-pointer"
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Sign In / Sign Up</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Primary Mode Navigation Links */}
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-400 block pb-0.5">
                  Sections
                </span>

                <button
                  type="button"
                  onClick={() => handleSelectMode("playground")}
                  className={`w-full min-h-[44px] flex items-center justify-between p-3 rounded-xl transition-all cursor-pointer ${
                    mode === "playground"
                      ? "bg-blue-600 text-white font-bold shadow-xs"
                      : "bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700/60"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Code2 className="w-4 h-4" />
                    <span className="text-xs">Playground</span>
                  </div>
                  <ChevronRight className="w-4 h-4 opacity-70" />
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectMode("study")}
                  className={`w-full min-h-[44px] flex items-center justify-between p-3 rounded-xl transition-all cursor-pointer ${
                    mode === "study"
                      ? "bg-blue-600 text-white font-bold shadow-xs"
                      : "bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700/60"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <BookOpen className="w-4 h-4" />
                    <span className="text-xs">Lessons</span>
                  </div>
                  <ChevronRight className="w-4 h-4 opacity-70" />
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectMode("quiz")}
                  className={`w-full min-h-[44px] flex items-center justify-between p-3 rounded-xl transition-all cursor-pointer ${
                    mode === "quiz"
                      ? "bg-emerald-600 text-white font-bold shadow-xs"
                      : "bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700/60"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Target
                      className={`w-4 h-4 ${
                        mode === "quiz" ? "text-white" : "text-emerald-600 dark:text-[#65D9D0]"
                      }`}
                    />
                    <span className="text-xs">Python Quiz</span>
                  </div>
                  <ChevronRight className="w-4 h-4 opacity-70" />
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectMode("games")}
                  className={`w-full min-h-[44px] flex items-center justify-between p-3 rounded-xl transition-all cursor-pointer ${
                    mode === "games"
                      ? "bg-purple-600 text-white font-bold shadow-xs"
                      : "bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700/60"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Gamepad2
                      className={`w-4 h-4 ${
                        mode === "games" ? "text-white" : "text-purple-600 dark:text-[#A98BFF]"
                      }`}
                    />
                    <span className="text-xs">Games</span>
                  </div>
                  <ChevronRight className="w-4 h-4 opacity-70" />
                </button>

                {/* Code Help Trigger */}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAiAssist();
                  }}
                  className="w-full min-h-[44px] flex items-center justify-between p-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <MessageSquare className="w-4 h-4" />
                    <span>Code Help</span>
                  </div>
                  <ChevronRight className="w-4 h-4 opacity-70" />
                </button>

                {/* Send Feedback Trigger */}
                {onOpenFeedback && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenFeedback();
                    }}
                    className="w-full min-h-[44px] flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700/60 font-semibold text-xs cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <Mail className="w-4 h-4 text-blue-600 dark:text-[#8BBEFF]" />
                      <span>Send Feedback</span>
                    </div>
                    <ChevronRight className="w-4 h-4 opacity-70" />
                  </button>
                )}
              </div>

              {/* Offline & Python Status Summary */}
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                    <HardDrive className="w-3.5 h-3.5 text-blue-500" />
                    <span>Offline Support</span>
                  </span>
                  {offlineStatus.isPyodideCached ? (
                    <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      Ready Offline
                    </span>
                  ) : (
                    <span className="text-[11px] text-amber-600 dark:text-amber-400 font-mono">
                      {offlineStatus.cachedCount}/{offlineStatus.totalCount}
                    </span>
                  )}
                </div>
                {!offlineStatus.isPyodideCached && (
                  <button
                    type="button"
                    onClick={() => preloadPyodideForOffline()}
                    disabled={offlineStatus.isDownloading}
                    className="w-full min-h-[38px] py-1.5 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {offlineStatus.isDownloading
                      ? `Saving (${offlineStatus.downloadProgress}%)...`
                      : "Save for Offline Use"}
                  </button>
                )}
                {pyodideStatus === "error" && onReloadPyodide && (
                  <button
                    type="button"
                    onClick={() => onReloadPyodide(false)}
                    className="w-full min-h-[38px] py-1.5 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reload Python</span>
                  </button>
                )}
              </div>

              {/* PWA App Installation Trigger */}
              {!isInstalled && (
                <div>
                  <PWAInstallButton />
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Theme</span>
                <button
                  type="button"
                  onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                  className="min-h-[38px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium cursor-pointer"
                >
                  {theme === "dark" ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-500" />}
                  <span>{theme === "dark" ? "Dark" : "Light"}</span>
                </button>
              </div>

              <div className="text-[11px] text-slate-400 text-center">
                Learn Python at your own pace
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Sticky Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/85 dark:bg-[#15171E]/90 backdrop-blur-md border-t border-slate-200/80 dark:border-white/10 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-around shadow-2xl">
        {/* Playground Tab */}
        <button
          onClick={() => handleSelectMode("playground")}
          className={`flex-1 min-w-0 flex flex-col items-center justify-center py-1.5 px-2 rounded-xl transition-all cursor-pointer touch-target ${
            mode === "playground"
              ? "text-blue-600 dark:text-[#8BBEFF] font-bold bg-blue-50/60 dark:bg-white/5"
              : "text-slate-500 dark:text-[#BFC4CE] hover:text-slate-900 dark:hover:text-[#F3F4F6]"
          }`}
        >
          <Code2 className="w-5 h-5 mb-0.5 shrink-0" />
          <span className="text-[10px] font-semibold leading-tight truncate">Code</span>
        </button>

        {/* Lessons Tab */}
        <button
          onClick={() => handleSelectMode("study")}
          className={`flex-1 min-w-0 flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all cursor-pointer touch-target ${
            mode === "study"
              ? "text-blue-600 dark:text-[#8BBEFF] font-bold bg-blue-50/60 dark:bg-white/5"
              : "text-slate-500 dark:text-[#BFC4CE] hover:text-slate-900 dark:hover:text-[#F3F4F6]"
          }`}
        >
          <BookOpen className="w-5 h-5 mb-0.5 shrink-0" />
          <span className="text-[10px] font-semibold leading-tight truncate">Lessons</span>
        </button>

        {/* Quiz Tab */}
        <button
          onClick={() => handleSelectMode("quiz")}
          className={`flex-1 min-w-0 flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all cursor-pointer touch-target ${
            mode === "quiz"
              ? "text-emerald-600 dark:text-[#65D9D0] font-bold bg-emerald-50/60 dark:bg-white/5"
              : "text-slate-500 dark:text-[#BFC4CE] hover:text-slate-900 dark:hover:text-[#F3F4F6]"
          }`}
        >
          <Target className="w-5 h-5 mb-0.5 shrink-0" />
          <span className="text-[10px] font-semibold leading-tight truncate">Quiz</span>
        </button>

        {/* Games Tab */}
        <button
          onClick={() => handleSelectMode("games")}
          className={`flex-1 min-w-0 flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all cursor-pointer touch-target ${
            mode === "games"
              ? "text-purple-600 dark:text-[#A98BFF] font-bold bg-purple-50/60 dark:bg-white/5"
              : "text-slate-500 dark:text-[#BFC4CE] hover:text-slate-900 dark:hover:text-[#F3F4F6]"
          }`}
        >
          <Gamepad2 className="w-5 h-5 mb-0.5 shrink-0" />
          <span className="text-[10px] font-semibold leading-tight truncate">Games</span>
        </button>

        {/* More / Menu Drawer Trigger */}
        <button
          onClick={() => setMobileMenuOpen(true)}
          className="flex-1 min-w-0 flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-slate-500 dark:text-[#BFC4CE] hover:text-slate-900 dark:hover:text-[#F3F4F6] transition-all cursor-pointer touch-target"
        >
          <Menu className="w-5 h-5 mb-0.5 shrink-0" />
          <span className="text-[10px] font-semibold leading-tight truncate">Menu</span>
        </button>
      </nav>
    </>
  );
};
