import { LogoMark } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="no-print mt-auto border-t border-slate-100 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm text-slate-500 sm:flex-row sm:px-6">
        <div className="flex items-center gap-2">
          <LogoMark size={18} />
          <span>Maddux · Proposals with pinpoint control</span>
        </div>
        <div className="flex items-center gap-4">
          <span>AI drafts can be wrong. Review before you send.</span>
          <a className="hover:text-brand-600" href="https://github.com/mrbags/maddux" target="_blank" rel="noreferrer">
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
