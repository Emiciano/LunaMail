import { AlarmClock, AlertCircle, Archive, CheckCheck, Inbox, MailOpen, Paperclip, RefreshCw, Search, SquarePen, Star, Tag as TagIcon, Trash2, X } from "lucide-react";
import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { useShallow } from "zustand/react/shallow";
import { accountColor } from "../lib/accountColors";
import { cn } from "../lib/cn";
import { cleanPreview } from "../lib/preview";
import { useMailStore } from "../stores/mailStore";
import type { Email } from "../types";
import { folderLabel } from "./MailSidebar";
import { SenderAvatar } from "./SenderAvatar";
import { SnoozeMenu } from "./SnoozeMenu";

const PAGE_SIZE = 30;

export function MailList() {
  const {
    accounts, folders, emails, selectedEmail, selectedFolderId, selectedView, selectedEmailIds,
    selectedCategoryId, categories, query,
    search, selectCategory, selectEmail, toggleEmailSelection, setEmailSelection,
    deleteSelected, markReadSelected, archiveSelected, toggleFavoriteSelected, toggleImportantSelected,
    quickAction, sync, loading, hasSynced, syncError, settings, tags, searchFilters, setSearchFilters, setSelectedEmailTags,
    snoozeSelected, unsnoozeEmail, openComposer
  } = useMailStore(useShallow((state) => ({
    accounts: state.accounts,
    folders: state.folders,
    emails: state.emails,
    selectedEmail: state.selectedEmail,
    selectedFolderId: state.selectedFolderId,
    selectedView: state.selectedView,
    selectedEmailIds: state.selectedEmailIds,
    selectedCategoryId: state.selectedCategoryId,
    categories: state.categories,
    query: state.query,
    search: state.search,
    selectCategory: state.selectCategory,
    selectEmail: state.selectEmail,
    toggleEmailSelection: state.toggleEmailSelection,
    setEmailSelection: state.setEmailSelection,
    deleteSelected: state.deleteSelected,
    markReadSelected: state.markReadSelected,
    archiveSelected: state.archiveSelected,
    toggleFavoriteSelected: state.toggleFavoriteSelected,
    toggleImportantSelected: state.toggleImportantSelected,
    quickAction: state.quickAction,
    sync: state.sync,
    loading: state.loading,
    hasSynced: state.hasSynced,
    syncError: state.syncError,
    settings: state.settings,
    tags: state.tags,
    searchFilters: state.searchFilters,
    setSearchFilters: state.setSearchFilters,
    setSelectedEmailTags: state.setSelectedEmailTags,
    snoozeSelected: state.snoozeSelected,
    unsnoozeEmail: state.unsnoozeEmail,
    openComposer: state.openComposer
  })));
  const snoozedView = selectedView === "snoozed";
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [searchDraft, setSearchDraft] = useState(query);
  const [tagPickerOpen, setTagPickerOpen] = useState(false);
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const selectedIdSet = useMemo(() => new Set(selectedEmailIds), [selectedEmailIds]);
  const filterCounts = useMemo(() => ({
    all: emails.length,
    unread: emails.filter((email) => !email.isRead).length,
    attachments: emails.filter((email) => email.hasAttachments).length,
    favorites: emails.filter((email) => email.isFavorite).length
  }), [emails]);
  const filteredEmails = useMemo(() => emails.filter((email) => matchesQuickFilter(email, quickFilter)), [emails, quickFilter]);
  const leavingKey = [query, selectedCategoryId, quickFilter, JSON.stringify(searchFilters)].join("|");
  const { rows: listRows, leavingIds } = useLeavingRows(filteredEmails, leavingKey);
  const visibleEmails = useMemo(() => listRows.slice(0, visibleCount + leavingIds.size), [listRows, visibleCount, leavingIds]);
  const accountById = useMemo(() => new Map(accounts.map((account) => [account.id, account])), [accounts]);
  const selectedCount = selectedEmailIds.length;
  const allSelected = filteredEmails.length > 0 && filteredEmails.every((email) => selectedIdSet.has(email.id));
  const permanentlyDeletes = selectedView === "folder"
    && folders.some((folder) => folder.id === selectedFolderId && folder.role === "trash");
  // In Gesendet und Entwürfe zählt, an wen die Mail ging, nicht man selbst.
  const showsRecipient = selectedView === "folder"
    && folders.some((folder) => folder.id === selectedFolderId && (folder.role === "sent" || folder.role === "drafts"));
  const showsMailList = selectedView !== "dashboard" && selectedView !== "health";
  const selectedFolder = selectedView === "folder" ? folders.find((folder) => folder.id === selectedFolderId) : undefined;
  // Ein Ordner gehört immer zu genau einem Konto: dort (und mit nur einem Konto) hilft das Konto-Etikett nicht.
  const showsAccount = accounts.length > 1 && selectedView !== "folder";
  const title = selectedFolder ? folderLabel(selectedFolder) : viewTitle(selectedView, selectedCategoryId);
  const subtitle = [
    selectedFolder && accounts.length > 1 ? accountById.get(selectedFolder.accountId)?.displayName : undefined,
    `${emails.length} ${emails.length === 1 ? "Nachricht" : "Nachrichten"}`,
    filterCounts.unread > 0 ? `${filterCounts.unread} ungelesen` : undefined
  ].filter(Boolean).join(" · ");

  function openTagPicker() {
    const selectedEmails = emails.filter((email) => selectedIdSet.has(email.id));
    const sharedTags = tags
      .filter((tag) => selectedEmails.some((email) => email.tags.some((emailTag) => emailTag.id === tag.id)))
      .map((tag) => tag.id);
    setSelectedTagIds(sharedTags);
    setTagPickerOpen(true);
  }

  async function applySelectedTags() {
    await setSelectedEmailTags(selectedTagIds);
    setTagPickerOpen(false);
  }

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedFolderId, selectedView, emails.length, quickFilter]);

  useEffect(() => {
    setQuickFilter("all");
  }, [selectedFolderId, selectedView]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void search(searchDraft);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [search, searchDraft]);

  return (
    <section className="relative flex h-full min-h-0 flex-col bg-canvas">
      <header className="flex shrink-0 flex-wrap items-end justify-between gap-x-5 gap-y-3 px-5 pt-10 lg:px-10 lg:pt-12">
        <div className="min-w-0">
          <h1 className="truncate font-display text-[32px] font-extrabold leading-[36px]">{title}</h1>
          <p key={subtitle} className="view-enter mt-1.5 truncate text-[14px] font-medium text-label-2">{subtitle}</p>
        </div>
        {showsMailList ? (
          <div className="flex min-w-0 items-center gap-2.5">
            <label className="search-field flex h-10 w-[300px] min-w-0 items-center gap-2.5 rounded-[12px] bg-card px-3.5 text-label-2 shadow-card transition-[width,box-shadow] duration-300 ease-out focus-within:w-[380px] focus-within:ring-2 focus-within:ring-ink/15">
              <Search size={16} className="shrink-0" />
              <input
                id="mail-search-input"
                className="h-full min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-label-2"
                placeholder={selectedFolder ? `In ${folderLabel(selectedFolder)} suchen` : "Suchen"}
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
              />
              {searchDraft ? (
                <button type="button" className="rounded-full p-0.5 text-label-3 hover:text-ink" onClick={() => setSearchDraft("")} title="Suche löschen">
                  <X size={15} />
                </button>
              ) : <span className="shrink-0 rounded-[6px] bg-ink/[0.06] px-1.5 py-0.5 text-[11px] font-semibold text-label-2">Strg F</span>}
            </label>
            <button
              type="button"
              className="pressable inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-card text-ink shadow-card hover:shadow-lift"
              title="Aktualisieren"
              aria-label="Aktualisieren"
              onClick={() => void sync(false)}
            >
              <RefreshCw size={16} className={cn(loading && "animate-spin")} />
            </button>
            <button
              type="button"
              className="hero-card pressable inline-flex h-10 shrink-0 items-center gap-2 rounded-[12px] px-4 text-[14px] font-semibold"
              disabled={accounts.length === 0}
              onClick={() => openComposer()}
            >
              <SquarePen size={16} /> Neue Mail
            </button>
          </div>
        ) : null}
      </header>

      {showsMailList ? (
        <div className="shrink-0 px-5 pb-3.5 pt-5 lg:px-10">
          <div className="flex items-center justify-between gap-4">
            <div className="scrollbar-hidden flex min-w-0 gap-0.5 overflow-x-auto rounded-[12px] bg-ink/[0.05] p-[3px] shadow-[inset_0_1px_2px_rgba(0,0,0,0.06)]" role="tablist" aria-label="Filter">
              {QUICK_FILTERS.map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  role="tab"
                  aria-selected={quickFilter === filter.id}
                  className={cn(
                    "pressable inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] px-3 text-[13px] font-semibold transition-[background-color,color,box-shadow]",
                    quickFilter === filter.id ? "bg-card text-ink shadow-card" : "text-label-2 hover:text-ink"
                  )}
                  onClick={() => setQuickFilter(filter.id)}
                >
                  {filter.label}
                  <span className={cn("text-[12px] tabular-nums", quickFilter === filter.id ? "text-label-2" : "text-label-3")}>{filterCounts[filter.id]}</span>
                </button>
              ))}
            </div>
            <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-[13px] font-semibold text-label-2 hover:text-ink">
              <input type="checkbox" checked={allSelected} onChange={(event) => setEmailSelection(event.target.checked ? filteredEmails.map((email) => email.id) : [])} className="mail-checkbox h-[17px] w-[17px]" />
              {selectedCount > 0 ? `${selectedCount} ausgewählt` : "Alle auswählen"}
            </label>
          </div>
          {selectedView === "unifiedInbox" && categories.length > 0 ? (
            <div className="scrollbar-hidden mt-2.5 flex gap-1.5 overflow-x-auto text-[13px] font-semibold">
              <ChipButton active={!selectedCategoryId} onClick={() => void selectCategory(undefined)}>Alle Kategorien</ChipButton>
              {categories.map((category) => (
                <ChipButton key={category.id} active={selectedCategoryId === category.id} onClick={() => void selectCategory(category.id)}>{category.label}</ChipButton>
              ))}
            </div>
          ) : null}
          {tags.length > 0 ? (
            <div className="scrollbar-hidden mt-2.5 flex gap-1.5 overflow-x-auto text-[13px] font-semibold">
              <ChipButton active={!searchFilters.tagId} onClick={() => void setSearchFilters({ ...searchFilters, tagId: undefined })}>Alle Tags</ChipButton>
              {tags.map((tag) => (
                <ChipButton key={tag.id} active={searchFilters.tagId === tag.id} onClick={() => void setSearchFilters({ ...searchFilters, tagId: tag.id })}>
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tag.color }} />
                  {tag.name}
                </ChipButton>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {showsMailList ? (
        <div className="mx-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-[18px] bg-card shadow-card lg:mx-10">
          <div
            className="mail-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-28 pt-1"
            onScroll={(event) => {
              const element = event.currentTarget;
              if (element.scrollTop + element.clientHeight >= element.scrollHeight - 240 && visibleCount < filteredEmails.length) {
                setVisibleCount((count) => Math.min(count + PAGE_SIZE, filteredEmails.length));
              }
            }}
          >
            {loading && emails.length === 0 ? <MailListSkeleton /> : null}
            {!loading && filteredEmails.length === 0 ? (
              <div className="view-enter mx-auto flex max-w-sm flex-col items-center px-6 py-16 text-center">
                <span className="pop-in flex h-14 w-14 items-center justify-center rounded-[14px] bg-surface text-label-2">
                  {snoozedView ? <AlarmClock size={20} /> : syncError ? <AlertCircle size={20} /> : <MailOpen size={20} />}
                </span>
                <h2 className="mt-4 font-display text-[20px] font-bold">
                  {emails.length > 0 ? "Nichts für diesen Filter" : snoozedView ? "Keine Erinnerungen" : accounts.length === 0 ? "Noch kein Konto verbunden" : syncError ? "Synchronisation fehlgeschlagen" : hasSynced ? "Keine Nachrichten gefunden" : "Bereit für die erste Synchronisierung"}
                </h2>
                <p className="mt-2 text-[14px] leading-5 text-label-2">
                  {emails.length > 0 ? "Wähle oben „Alle“, um wieder alle Nachrichten zu sehen." : snoozedView ? "Stelle eine Mail mit dem Wecker-Symbol oder der Taste H zurück. Sie kommt zur gewählten Zeit wieder in den Posteingang." : accounts.length === 0 ? "Verbinde in den Einstellungen ein E-Mail-Konto, um loszulegen." : syncError ? syncError : hasSynced ? "In dieser Ansicht gibt es momentan keine passenden E-Mails." : "LunaMail lädt deine Nachrichten sicher auf dieses Gerät."}
                </p>
                {accounts.length > 0 && !hasSynced && emails.length === 0 ? (
                  <button className="accent-primary mt-5 inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-[14px] font-bold" onClick={() => void sync(false)}>
                    <RefreshCw size={13} /> Jetzt synchronisieren
                  </button>
                ) : null}
              </div>
            ) : null}
            {visibleEmails.map((email, index) => {
              const group = snoozedView ? undefined : dayGroup(email.receivedAt);
              const previous = index > 0 && !snoozedView ? dayGroup(visibleEmails[index - 1].receivedAt) : undefined;
              return (
                <Fragment key={email.id}>
                  {group && group !== previous ? (
                    <div className="px-3 pb-1.5 pt-4 text-[12px] font-bold uppercase tracking-[0.05em] text-label-3">{group}</div>
                  ) : null}
                  <MailRow
                    email={email}
                    active={selectedEmail?.id === email.id}
                    selected={selectedIdSet.has(email.id)}
                    anySelected={selectedCount > 0}
                    accountLabel={showsAccount ? accountById.get(email.accountId)?.displayName : undefined}
                    accountColor={accountColor(accounts.findIndex((account) => account.id === email.accountId), settings.accountAppearance?.[String(email.accountId)]?.color)}
                    permanentlyDeletes={permanentlyDeletes}
                    showsRecipient={showsRecipient}
                    snoozedView={snoozedView}
                    onUnsnooze={unsnoozeEmail}
                    enterIndex={index < 15 ? index : 0}
                    leaving={leavingIds.has(email.id)}
                    onSelect={selectEmail}
                    onToggleSelection={toggleEmailSelection}
                    onQuickAction={quickAction}
                  />
                </Fragment>
              );
            })}
          </div>
        </div>
      ) : null}

      {showsMailList && selectedCount > 0 ? (
        <SelectionBar
          selectedCount={selectedCount}
          permanentlyDeletes={permanentlyDeletes}
          onClear={() => setEmailSelection([])}
          onRead={() => void markReadSelected()}
          onFavorite={() => void toggleFavoriteSelected()}
          onSnooze={(until) => void snoozeSelected(until)}
          onImportant={() => void toggleImportantSelected()}
          onTags={openTagPicker}
          onArchive={() => void archiveSelected()}
          onDelete={() => void deleteSelected()}
        />
      ) : null}

      {tagPickerOpen ? (
        <div className="overlay-enter fixed inset-0 z-[2147483646] flex items-center justify-center bg-scrim/40 p-6" onClick={() => setTagPickerOpen(false)}>
          <section className="dialog-enter w-[min(420px,calc(100vw-2rem))] rounded-[14px] border border-line bg-canvas p-5 shadow-float" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold">Tags zuweisen</h2>
                <p className="mt-1 text-xs text-ink/45">{selectedCount} ausgewählte Nachrichten</p>
              </div>
              <button className="rounded-lg p-2 text-ink/45 hover:bg-ink/[0.06] hover:text-ink" onClick={() => setTagPickerOpen(false)}>
                <X size={17} />
              </button>
            </div>
            <div className="mail-scroll mt-4 max-h-72 space-y-2 overflow-y-auto">
              {tags.length === 0 ? (
                <p className="rounded-lg border border-ink/[0.06] px-3 py-4 text-sm text-ink/45">Erstelle zuerst unter Einstellungen → Tags einen Tag.</p>
              ) : null}
              {tags.map((tag) => (
                <label key={tag.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-ink/[0.06] px-3 py-3 hover:bg-ink/[0.04]">
                  <input
                    type="checkbox"
                    className="mail-checkbox h-4 w-4"
                    checked={selectedTagIds.includes(tag.id)}
                    onChange={(event) => setSelectedTagIds((current) => event.target.checked ? [...current, tag.id] : current.filter((id) => id !== tag.id))}
                  />
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: tag.color }} />
                  <span className="text-sm font-medium">{tag.name}</span>
                </label>
              ))}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button className="rounded-lg px-3 py-2 text-sm text-ink/55 hover:bg-ink/[0.06] hover:text-ink" onClick={() => setTagPickerOpen(false)}>Abbrechen</button>
              <button className="accent-primary rounded-lg px-4 py-2 text-sm font-semibold" onClick={() => void applySelectedTags()}>Tags anwenden</button>
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}

type QuickFilter = "all" | "unread" | "attachments" | "favorites";

const QUICK_FILTERS: { id: QuickFilter; label: string }[] = [
  { id: "all", label: "Alle" },
  { id: "unread", label: "Ungelesen" },
  { id: "attachments", label: "Mit Anhang" },
  { id: "favorites", label: "Favoriten" }
];

function matchesQuickFilter(email: Email, filter: QuickFilter) {
  if (filter === "unread") return !email.isRead;
  if (filter === "attachments") return email.hasAttachments;
  if (filter === "favorites") return email.isFavorite;
  return true;
}

function ChipButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className={cn("pressable inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[9px] px-3", active ? "bg-ink text-canvas" : "bg-card text-ink/80 shadow-card hover:text-ink")}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** Schwebende Leiste, nur solange Mails ausgewählt sind. */
function SelectionBar({
  selectedCount, permanentlyDeletes, onClear, onRead, onFavorite, onSnooze, onImportant, onTags, onArchive, onDelete
}: {
  selectedCount: number;
  permanentlyDeletes: boolean;
  onClear: () => void;
  onRead: () => void;
  onFavorite: () => void;
  onSnooze: (until: Date) => void;
  onImportant: () => void;
  onTags: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const action = "pressable inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-[rgb(127_127_127/0.16)] px-2.5 text-[13px] font-semibold transition-colors hover:bg-[rgb(127_127_127/0.28)]";
  return (
    <div className="slide-up-in hero-card absolute bottom-7 left-1/2 z-40 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-1.5 overflow-visible rounded-[16px] py-1.5 pl-4 pr-1.5" role="toolbar" aria-label="Aktionen für die Auswahl">
      <span className="mr-2 shrink-0 whitespace-nowrap text-[14px] font-bold">{selectedCount} ausgewählt</span>
      <button type="button" className={action} onClick={onRead}><CheckCheck size={15} /> Gelesen</button>
      <SnoozeMenu onSnooze={onSnooze} placement="above" align="left" buttonClassName={action} trigger={<><AlarmClock size={15} /> Erinnern</>} />
      <button type="button" className={action} onClick={onFavorite}><Star size={15} /> Favorit</button>
      <button type="button" className={action} onClick={onImportant}><AlertCircle size={15} /> Wichtig</button>
      <button type="button" className={action} onClick={onTags}><TagIcon size={15} /> Tags</button>
      <button type="button" className={action} onClick={onArchive}><Archive size={15} /> Archivieren</button>
      <button type="button" className={cn(action, "text-[#FF6B6B]")} onClick={onDelete}><Trash2 size={15} /> {permanentlyDeletes ? "Endgültig löschen" : "Löschen"}</button>
      <button type="button" className="pressable inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] hover:bg-[rgb(127_127_127/0.2)]" onClick={onClear} title="Auswahl aufheben" aria-label="Auswahl aufheben">
        <X size={16} />
      </button>
    </div>
  );
}

const MailRow = memo(function MailRow({
  email, active, selected, anySelected, accountLabel, accountColor, permanentlyDeletes, showsRecipient, snoozedView, enterIndex, leaving,
  onSelect, onToggleSelection, onQuickAction, onUnsnooze
}: {
  snoozedView: boolean;
  onUnsnooze: (id: number) => Promise<void>;
  email: Email;
  active: boolean;
  selected: boolean;
  anySelected: boolean;
  accountLabel?: string;
  accountColor?: string;
  permanentlyDeletes: boolean;
  showsRecipient: boolean;
  enterIndex: number;
  leaving: boolean;
  onSelect: (email: Email) => Promise<void>;
  onToggleSelection: (id: number, selected: boolean) => void;
  onQuickAction: (emailId: number, action: "delete" | "favorite" | "important" | "read" | "archive" | "snooze") => Promise<void>;
}) {
  const timeLabel = useMemo(() => (snoozedView && email.snoozedUntil ? formatSnoozeTime(email.snoozedUntil) : formatMailTime(email.receivedAt)), [email.receivedAt, email.snoozedUntil, snoozedView]);
  const counterpart = showsRecipient && email.recipients ? email.recipients.split(",")[0] : email.sender;
  const sender = senderName(counterpart) || accountLabel || "Unbekannter Absender";
  const unread = !email.isRead;
  // Höhe merken, damit die Zeile beim Entfernen genau aus ihrer echten Höhe zusammenklappt.
  const rowRef = useRef<HTMLDivElement>(null);
  const heightRef = useRef(0);
  useLayoutEffect(() => {
    if (!leaving && rowRef.current) heightRef.current = rowRef.current.offsetHeight;
  });

  function openFromKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    void onSelect(email);
  }

  const preview = useMemo(() => cleanPreview(email.preview), [email.preview]);

  return (
    <div
      role="button"
      tabIndex={0}
      className={cn(
        "mail-row group relative flex h-[64px] w-full cursor-pointer items-center gap-3.5 rounded-[12px] pl-3 pr-3 text-left transition-colors duration-150",
        leaving ? "mail-row-leave" : "mail-row-enter",
        active ? "bg-surface" : selected ? "bg-ink/[0.06]" : unread ? "bg-[rgb(var(--unread)/0.09)] hover:bg-[rgb(var(--unread)/0.14)]" : "hover:bg-ink/[0.035]"
      )}
      ref={rowRef}
      style={{ "--i": enterIndex, ...(leaving && heightRef.current ? { "--leave-h": `${heightRef.current}px` } : {}) } as CSSProperties}
      aria-hidden={leaving || undefined}
      aria-label={unread ? `Ungelesen: ${sender}` : undefined}
      onClick={() => void onSelect(email)}
      onKeyDown={openFromKeyboard}
    >
      {unread ? <span className="absolute bottom-3 left-0 top-3 w-[3px] rounded-full bg-[rgb(var(--unread))]" aria-hidden="true" /> : null}
      <span className="group/tile relative shrink-0">
        <SenderTile address={counterpart} name={sender} hidden={selected || anySelected} />
        <input
          type="checkbox"
          checked={selected}
          onChange={(event) => onToggleSelection(email.id, event.target.checked)}
          onClick={(event) => event.stopPropagation()}
          className={cn("mail-checkbox absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 transition-opacity", selected || anySelected ? "opacity-100" : "opacity-0 group-hover/tile:opacity-100 group-focus-visible:opacity-100")}
          aria-label="Mail auswählen"
        />
        {unread && !anySelected ? <span className="dot-in absolute -left-1 -top-1 h-3.5 w-3.5 rounded-full border-[2.5px] border-card bg-[rgb(var(--unread))]" aria-hidden="true" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-2">
          <span className={cn("min-w-0 flex-1 truncate text-[14px] leading-5", unread ? "font-extrabold text-ink" : "font-medium text-ink/70")}>{sender}</span>
          {accountLabel ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-label-3">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accountColor ?? "rgb(var(--label-3))" }} />
              {accountLabel}
            </span>
          ) : null}
          {email.tags.slice(0, 2).map((tag) => (
            <span key={tag.id} className="inline-flex shrink-0 items-center gap-1 rounded-[6px] bg-ink/[0.05] px-1.5 py-px text-[11px] font-medium text-label-2">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tag.color }} />
              {tag.name}
            </span>
          ))}
          {email.hasAttachments ? <Paperclip size={13} className="shrink-0 text-label-2" /> : null}
          {email.isImportant ? <AlertCircle size={13} className="pop-in shrink-0 text-flag" /> : null}
          {email.isFavorite ? <Star size={13} className="pop-in shrink-0 fill-flag text-flag" /> : null}
          {snoozedView ? <AlarmClock size={13} className="shrink-0 text-label-2" /> : null}
          <time className={cn("shrink-0 whitespace-nowrap text-[12px] tabular-nums transition-opacity group-hover:opacity-0", unread ? "font-bold text-[rgb(var(--unread))]" : "font-medium text-label-3")}>{timeLabel}</time>
        </span>
        <span className="mt-0.5 block truncate text-[13px] leading-5">
          <span className={unread ? "font-bold text-ink" : "font-normal text-ink/65"}>{email.subject || "(Kein Betreff)"}</span>
          {preview ? <span className={unread ? "text-label-2" : "text-label-3"}> – {preview}</span> : null}
        </span>
      </span>
      <span className="pointer-events-none absolute right-2.5 top-1/2 flex -translate-y-1/2 translate-x-2 scale-95 items-center gap-0.5 rounded-[11px] bg-card p-[3px] opacity-0 shadow-lift transition-[opacity,transform] duration-200 ease-out group-hover:pointer-events-auto group-hover:translate-x-0 group-hover:scale-100 group-hover:opacity-100">
        <QuickButton label={email.isRead ? "Als ungelesen markieren" : "Als gelesen markieren"} onClick={() => void onQuickAction(email.id, "read")}><MailOpen size={15} /></QuickButton>
        {snoozedView
          ? <QuickButton label="Jetzt zurückholen" onClick={() => void onUnsnooze(email.id)}><Inbox size={15} /></QuickButton>
          : <QuickButton label="In einer Stunde erinnern" onClick={() => void onQuickAction(email.id, "snooze")}><AlarmClock size={15} /></QuickButton>}
        <QuickButton label="Favorit" active={email.isFavorite} onClick={() => void onQuickAction(email.id, "favorite")}><Star size={15} /></QuickButton>
        <QuickButton label="Wichtig" active={email.isImportant} onClick={() => void onQuickAction(email.id, "important")}><AlertCircle size={15} /></QuickButton>
        <QuickButton label="Archivieren" onClick={() => void onQuickAction(email.id, "archive")}><Archive size={15} /></QuickButton>
        <QuickButton label={permanentlyDeletes ? "Endgültig löschen" : "Löschen"} danger onClick={() => void onQuickAction(email.id, "delete")}><Trash2 size={15} /></QuickButton>
      </span>
    </div>
  );
});

/** Runde Kachel mit Initialen, wie die Absender-Kacheln der Android-App. */
function SenderTile({ address, name, hidden }: { address: string; name: string; hidden: boolean }) {
  return (
    <SenderAvatar
      address={address}
      name={name}
      className={cn("h-[38px] w-[38px] text-[13px] transition-opacity", hidden ? "opacity-0" : "group-hover/tile:opacity-0")}
    />
  );
}

function QuickButton({ label, children, onClick, active = false, danger = false }: { label: string; children: ReactNode; onClick: () => void; active?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "pressable inline-flex h-[30px] w-[30px] items-center justify-center rounded-[8px] transition-colors",
        active ? "text-flag" : danger ? "text-label-2 hover:bg-danger/10 hover:text-danger" : "text-label-2 hover:bg-surface hover:text-ink"
      )}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      title={label}
      aria-label={label}
    >
      {children}
    </button>
  );
}

type Ghost = { email: Email; index: number };

/**
 * Hält gerade entfernte Mails (gelöscht, archiviert, verschoben) kurz in der Liste,
 * damit sie sichtbar herausgleiten statt zu verschwinden. Wechselt die Suche oder der
 * Filter, wird nichts animiert.
 */
function useLeavingRows(emails: Email[], key: string) {
  const [tracked, setTracked] = useState<{ emails: Email[]; key: string; ghosts: Ghost[] }>({ emails, key, ghosts: [] });
  if (tracked.emails !== emails || tracked.key !== key) {
    let ghosts: Ghost[] = [];
    if (tracked.key === key) {
      const nextIds = new Set(emails.map((email) => email.id));
      const previousIds = new Set(tracked.emails.map((email) => email.id));
      const removed = tracked.emails.flatMap((email, index) => (nextIds.has(email.id) ? [] : [{ email, index }]));
      const added = emails.some((email) => !previousIds.has(email.id));
      if (removed.length > 0 && removed.length <= 50 && !added) ghosts = removed;
    }
    setTracked({ emails, key, ghosts });
  }

  useEffect(() => {
    if (tracked.ghosts.length === 0) return;
    const timer = window.setTimeout(() => setTracked((current) => ({ ...current, ghosts: [] })), 280);
    return () => window.clearTimeout(timer);
  }, [tracked.ghosts]);

  return useMemo(() => {
    const rows = [...tracked.emails];
    for (const ghost of tracked.ghosts) rows.splice(Math.min(ghost.index, rows.length), 0, ghost.email);
    return { rows, leavingIds: new Set(tracked.ghosts.map((ghost) => ghost.email.id)) };
  }, [tracked]);
}

function MailListSkeleton() {
  return (
    <div className="space-y-1 p-3">
      {Array.from({ length: 7 }).map((_, index) => (
        <div key={index} className="stagger-item flex gap-3 py-3" style={{ "--i": index } as CSSProperties}>
          <div className="shimmer h-11 w-11 rounded-full" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="shimmer h-3 w-1/2 rounded-full" />
            <div className="shimmer h-3 w-3/4 rounded-full" />
            <div className="shimmer h-3 w-2/3 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

function senderName(sender: string) {
  const name = sender.replace(/<[^>]*>/g, "").replace(/["']/g, "").trim();
  return name || sender.match(/<([^>]+)>/)?.[1] || sender;
}

function viewTitle(view: ReturnType<typeof useMailStore.getState>["selectedView"], selectedCategoryId?: number) {
  if (view === "dashboard") return "Dashboard";
  if (view === "health") return "Systemstatus";
  if (view === "unifiedInbox") return selectedCategoryId ? "Alle Posteingänge · Kategorie" : "Alle Posteingänge";
  if (view === "favorites") return "Favoriten";
  if (view === "important") return "Wichtig";
  if (view === "snoozed") return "Erinnerungen";
  return "Nachrichten";
}

/** Überschrift der Tagesgruppe in der Liste. */
function dayGroup(value: string) {
  const date = new Date(value);
  const startOfDay = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86_400_000);
  if (days <= 0) return "Heute";
  if (days === 1) return "Gestern";
  if (days < 7) return "Diese Woche";
  if (days < 31) return "Diesen Monat";
  return "Älter";
}

function formatSnoozeTime(value: string) {
  const date = new Date(value);
  const time = date.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  const startOfDay = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const days = Math.round((startOfDay(date) - startOfDay(new Date())) / 86_400_000);
  if (days <= 0) return `Heute, ${time}`;
  if (days === 1) return `Morgen, ${time}`;
  return `${date.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" })}, ${time}`;
}

/** „14:32“, „Gestern“, „Montag“ oder „03.10.26“ – wie in der Android-App. */
function formatMailTime(value: string) {
  const date = new Date(value);
  const startOfDay = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86_400_000);
  if (days <= 0) return date.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  if (days === 1) return "Gestern";
  if (days < 7) return date.toLocaleDateString("de-DE", { weekday: "long" });
  return date.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" });
}
