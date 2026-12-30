import { SquarePen } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { Dashboard } from "../components/Dashboard";
import { MailList } from "../components/MailList";
import { MailReader } from "../components/MailReader";
import { MailSidebar } from "../components/MailSidebar";
import { SystemStatus } from "../components/SystemStatus";
import { isDesktop } from "../services/desktop";
import { mailService } from "../services/mailService";
import { useMailStore } from "../stores/mailStore";

export function AppLayout() {
  const { accounts, selectedView, viewKey, openComposer } = useMailStore(useShallow((state) => ({
    accounts: state.accounts,
    selectedView: state.selectedView,
    viewKey: [state.selectedView, state.selectedFolderId, state.selectedSpecialAccountId, state.selectedCategoryId].join(":"),
    openComposer: state.openComposer
  })));
  const hasAccounts = accounts.length > 0;

  return (
    <div className="relative h-full overflow-hidden bg-canvas text-ink">
      {isDesktop ? <div className="titlebar-drag absolute left-[260px] right-[138px] top-0 z-40 h-9" /> : null}
      {isDesktop ? (
        // Fensterknöpfe in Windows-11-Größe direkt in der Ecke: das Fenster hat nur einen Rahmen, den von Windows.
        <div className="absolute right-0 top-0 z-[70] flex">
          <button className="window-button titlebar-no-drag" onClick={() => void window.electronAPI?.window.minimize()} title="Minimieren" aria-label="Minimieren">
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M0 5h10" stroke="currentColor" strokeWidth="1" /></svg>
          </button>
          <button className="window-button titlebar-no-drag" onClick={() => void window.electronAPI?.window.toggleMaximize()} title="Maximieren" aria-label="Maximieren">
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="0.5" y="0.5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1" /></svg>
          </button>
          <button className="window-button window-button-close titlebar-no-drag" onClick={() => void mailService.requestClose()} title="Schließen" aria-label="Schließen">
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M0.5 0.5l9 9M9.5 0.5l-9 9" stroke="currentColor" strokeWidth="1" /></svg>
          </button>
        </div>
      ) : null}

      <section className="tr-shell flex h-full min-h-0 overflow-hidden bg-sidebar">
        <MailSidebar />
        <div className="app-workspace relative flex min-w-0 flex-1 overflow-hidden bg-canvas lg:rounded-tl-[18px] lg:shadow-sheet">
          <div className="relative min-w-0 flex-1 overflow-hidden">
            <div key={viewKey} className="view-enter h-full">
              {selectedView === "dashboard" ? <Dashboard /> : selectedView === "health" ? <SystemStatus /> : <MailList />}
            </div>
          </div>
          <MailReader />
          {/* Dashboard und Mail-Listen haben „Neue Mail“ oben im Kopf. */}
          {selectedView !== "health" ? null : <button
            className="group pressable fab-enter accent-primary compose-fab absolute bottom-6 right-6 z-30 inline-flex h-14 w-14 items-center justify-center rounded-full shadow-float transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!hasAccounts}
            onClick={() => openComposer()}
            title="Neue Nachricht"
            aria-label="Neue Nachricht"
          >
            <SquarePen size={22} className="transition-transform duration-300 [transition-timing-function:var(--ease-spring)] group-hover:-rotate-12 group-hover:scale-110" />
          </button>}
        </div>
      </section>
    </div>
  );
}
