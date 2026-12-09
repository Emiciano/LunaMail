import { transitionTheme } from "../hooks/useTheme";
import { create } from "zustand";
import { isDesktop, listenDesktop } from "../services/desktop";
import type { Account, BlockedSender, Contact, Draft, Email, Folder, HealthStatus, MailCounts, MailRule, RuleInput, Settings, SmartCategory, SyncReport, Tag } from "../types";
import { mailService, type BlockScope, type BackendView, type MailQueryFilters } from "../services/mailService";
import { ensureNotificationPermission, showDesktopNotification } from "../services/notifications";
import { parseSearchQuery } from "../lib/searchParser";

const notifiedMessageIds = new Set<number>();
let refreshScheduled: number | undefined;
let listenersReady = false;
let islandTimer: number | undefined;
let islandCounter = 0;
const pendingSends = new Map<number, { timer: number; draft: Draft }>();
/** Mails, die in der Oberfläche schon entfernt sind, deren Server-Auftrag aber noch läuft. */
const pendingRemoval = new Set<number>();

function withoutPending(emails: Email[]) {
  return pendingRemoval.size ? emails.filter((email) => !pendingRemoval.has(email.id)) : emails;
}

/** Wie mailService.getEmails, blendet aber Mails aus, die gerade gelöscht oder verschoben werden. */
const fetchEmails: typeof mailService.getEmails = (...args) => mailService.getEmails(...args).then(withoutPending);

export type IslandKind = "info" | "success" | "error" | "sending";
export type Island = {
  id: number;
  kind: IslandKind;
  message: string;
  actionLabel?: string;
  action?: () => void;
  /** Für „Wird gesendet“: Ende des Countdowns als Zeitstempel. */
  endsAt?: number;
};
export type SnoozePreset = { id: string; label: string; detail: string; until: Date };

type MailState = {
  accounts: Account[];
  folders: Folder[];
  emails: Email[];
  selectedAccountId?: number;
  selectedFolderId?: number;
  selectedView: "folder" | "favorites" | "important" | "unifiedInbox" | "snoozed" | "dashboard" | "health";
  selectedSpecialAccountId?: number;
  selectedCategoryId?: number;
  selectedEmail?: Email;
  selectedEmailIds: number[];
  mailCounts: MailCounts;
  mailCountsAccountId?: number;
  tags: Tag[];
  categories: SmartCategory[];
  rules: MailRule[];
  contacts: Contact[];
  searchFilters: MailQueryFilters;
  query: string;
  loading: boolean;
  startupStatus?: string;
  syncing: boolean;
  accountSyncing: Record<number, boolean>;
  syncStatus: string;
  syncError?: string;
  hasSynced: boolean;
  lastSyncAt?: string;
  databaseSizeBytes: number;
  healthStatus?: HealthStatus;
  settings: Settings;
  composer?: Partial<Draft>;
  drafts: Draft[];
  settingsOpen: boolean;
  island?: Island;
  showIsland: (island: Omit<Island, "id">, durationMs?: number) => void;
  dismissIsland: () => void;
  openSnoozed: () => Promise<void>;
  snoozeSelected: (until: Date, ids?: number[]) => Promise<void>;
  unsnoozeEmail: (id: number) => Promise<void>;
  markUnreadSelected: () => Promise<void>;
  openAdjacentEmail: (direction: 1 | -1) => Promise<void>;
  replyAllToSelected: () => void;
  quickReply: (body: string) => Promise<void>;
  blockedSenders: BlockedSender[];
  loadBlockedSenders: () => Promise<void>;
  blockSender: (sender: string, scope?: BlockScope) => Promise<void>;
  markNotSpam: (email: Email) => Promise<void>;
  markAsSpam: (email: Email) => Promise<void>;
  unblockSender: (address: string) => Promise<void>;
  unsubscribeEmail: (email: Email) => Promise<boolean>;
  loadInitial: () => Promise<void>;
  saveAccount: (account: Parameters<typeof mailService.saveAccount>[0]) => Promise<void>;
  connectGoogleAccount: (clientId: string) => Promise<void>;
  deleteAccount: (accountId: number) => Promise<void>;
  testAccount: (accountId: number) => Promise<void>;
  selectAccount: (accountId: number) => Promise<void>;
  selectFolder: (folderId: number) => Promise<void>;
  selectSpecialView: (view: "favorites" | "important", accountId: number) => Promise<void>;
  openUnifiedInbox: (accountId?: number) => Promise<void>;
  openHealth: () => Promise<void>;
  selectCategory: (categoryId?: number) => Promise<void>;
  openDashboard: () => void;
  selectEmail: (email: Email) => Promise<void>;
  toggleEmailSelection: (id: number, selected: boolean) => void;
  setEmailSelection: (ids: number[]) => void;
  clearEmailSelection: () => void;
  refreshCurrentView: () => Promise<void>;
  closeEmail: () => void;
  sync: (allAccounts?: boolean) => Promise<void>;
  realtimeSyncInboxes: () => Promise<void>;
  loadOlderMessages: () => Promise<void>;
  search: (query: string) => Promise<void>;
  setSearchFilters: (filters: MailQueryFilters) => Promise<void>;
  openComposer: (draft?: Partial<Draft>) => void;
  editDraft: (draft: Draft) => void;
  closeComposer: () => void;
  loadDrafts: (accountId?: number) => Promise<void>;
  saveComposerDraft: (draft: Draft) => Promise<number>;
  deleteComposerDraft: (id: number) => Promise<void>;
  openSettings: () => void;
  closeSettings: () => void;
  sendComposer: (draft: Draft) => Promise<void>;
  deleteSelected: () => Promise<void>;
  markReadSelected: () => Promise<void>;
  archiveSelected: () => Promise<void>;
  moveSelected: (targetFolderId: number) => Promise<void>;
  toggleFavoriteSelected: () => Promise<void>;
  toggleImportantSelected: () => Promise<void>;
  replyToSelected: () => void;
  forwardSelected: () => void;
  updateSettings: (settings: Settings) => Promise<void>;
  loadTags: () => Promise<void>;
  loadRules: (accountId?: number) => Promise<void>;
  saveRule: (rule: RuleInput) => Promise<void>;
  deleteRule: (id: number) => Promise<void>;
  loadContacts: (query?: string) => Promise<void>;
  saveContact: (contact: Parameters<typeof mailService.saveContact>[0]) => Promise<void>;
  deleteContact: (id: number) => Promise<void>;
  createTag: (name: string, color: string) => Promise<void>;
  saveTag: (tag: Tag | Omit<Tag, "id">) => Promise<void>;
  deleteTag: (id: number) => Promise<void>;
  setEmailTags: (emailId: number, tagIds: number[]) => Promise<void>;
  setSelectedEmailTags: (tagIds: number[]) => Promise<void>;
  quickAction: (emailId: number, action: "delete" | "favorite" | "important" | "read" | "archive" | "snooze") => Promise<void>;
  handleSyncAccountComplete: (report: SyncReport) => void;
  handleSyncAccountError: (payload: { accountId: number; message: string }) => void;
  handleEmailHydrated: (email: Email) => void;
};

const defaultSettings: Settings = {
  theme: "light",
  accentColor: "white",
  layoutMode: "standard",
  fontSize: 16,
  syncIntervalMinutes: 15,
  externalImages: "never",
  senderLogos: true,
  allowLocalSecretFallback: false,
  notificationsEnabled: true,
  notificationSound: true,
  notificationPreview: false,
  runInBackground: true,
  accountNotifications: {},
  accountAppearance: {},
  signature: "",
  signatureAuto: false,
  undoSendSeconds: 5
};

const THEMES: Settings["theme"][] = ["light", "dark", "silver"];

function normalizeSettings(settings: Settings): Settings {
  const merged = { ...defaultSettings, ...settings };
  return THEMES.includes(merged.theme) ? merged : { ...merged, theme: defaultSettings.theme };
}

function resolveCountScopeAccountId(state: Pick<MailState, "selectedAccountId" | "selectedSpecialAccountId" | "accounts">): number | undefined {
  return state.selectedSpecialAccountId ?? state.selectedAccountId ?? state.accounts[0]?.id;
}

function resolveBackendView(view: MailState["selectedView"]): BackendView | undefined {
  if (view === "favorites" || view === "important" || view === "snoozed") return view;
  if (view === "unifiedInbox") return "unified_inbox";
  return undefined;
}

type StoreGet = () => MailState;
type StoreSet = (
  partial: Partial<MailState> | ((state: MailState) => Partial<MailState>)
) => void;

function patchReadState(set: StoreSet, ids: number[], read: boolean) {
  const idSet = new Set(ids);
  set((state) => {
    let unreadDelta = 0;
    const folderDeltas = new Map<number, number>();
    for (const id of ids) {
      const previous = state.emails.find((item) => item.id === id);
      if (!previous || previous.isRead === read) continue;
      const delta = read ? -1 : 1;
      unreadDelta += delta;
      folderDeltas.set(previous.folderId, (folderDeltas.get(previous.folderId) ?? 0) + delta);
    }
    return {
      emails: state.emails.map((item) => (idSet.has(item.id) ? { ...item, isRead: read } : item)),
      selectedEmail:
        state.selectedEmail && idSet.has(state.selectedEmail.id)
          ? { ...state.selectedEmail, isRead: read }
          : state.selectedEmail,
      mailCounts: unreadDelta === 0
        ? state.mailCounts
        : {
            ...state.mailCounts,
            unread: Math.max(0, state.mailCounts.unread + unreadDelta)
          },
      folders: folderDeltas.size === 0
        ? state.folders
        : state.folders.map((folder) => {
            const delta = folderDeltas.get(folder.id);
            return delta ? { ...folder, unreadCount: Math.max(0, folder.unreadCount + delta) } : folder;
          })
    };
  });
}

function isAnyAccountSyncing(accountSyncing: Record<number, boolean>) {
  return Object.values(accountSyncing).some(Boolean);
}

function setAccountSyncing(
  set: StoreSet,
  accountIds: number[],
  syncing: boolean
) {
  set((state) => {
    const accountSyncing = { ...state.accountSyncing };
    for (const id of accountIds) {
      accountSyncing[id] = syncing;
    }
    return {
      accountSyncing,
      syncing: isAnyAccountSyncing(accountSyncing)
    };
  });
}

async function refreshMailboxMetadata(get: StoreGet, set: StoreSet) {
  const countScopeAccountId = resolveCountScopeAccountId(get());
  try {
    const [folders, mailCounts] = await Promise.all([
      mailService.getFolders(),
      mailService.getMailCounts(countScopeAccountId)
    ]);
    set({ folders, mailCounts, mailCountsAccountId: countScopeAccountId });
  } catch {
    // Background refresh should not block UI interactions.
  }
}

async function refreshVisibleEmails(get: StoreGet, set: StoreSet) {
  const view = get().selectedView;
  const specialAccountId = get().selectedSpecialAccountId;
  const countScopeAccountId = resolveCountScopeAccountId(get());
  const [emails, folders, mailCounts] = await Promise.all([
    view === "folder"
      ? fetchEmails(get().selectedFolderId, get().query, undefined, get().selectedAccountId, get().searchFilters)
      : view === "dashboard" || view === "health"
        ? Promise.resolve(get().emails)
        : fetchEmails(undefined, get().query, resolveBackendView(view), specialAccountId, get().searchFilters),
    mailService.getFolders(),
    mailService.getMailCounts(countScopeAccountId)
  ]);
  window.requestAnimationFrame(() => {
    set({
      emails,
      folders,
      mailCounts,
      mailCountsAccountId: countScopeAccountId
    });
  });
}

function scheduleBackgroundRefresh(get: StoreGet, set: StoreSet) {
  if (refreshScheduled) window.clearTimeout(refreshScheduled);
  refreshScheduled = window.setTimeout(() => {
    refreshScheduled = undefined;
    void refreshVisibleEmails(get, set);
  }, 300);
}

async function notifyNewMessages(report: SyncReport, state: MailState) {
  const allNewMessages = report.newMessages ?? [];
  const notificationsEnabled = state.settings.notificationsEnabled;
  if (!notificationsEnabled || allNewMessages.length === 0) return;
  if (document.hasFocus() && !document.hidden) return;

  const permissionGranted = await ensureNotificationPermission();
  if (!permissionGranted) return;

  for (const item of allNewMessages) {
    if (notifiedMessageIds.has(item.emailId)) continue;
    if (item.isRead) continue;
    if (item.folderRole === "spam" || item.folderRole === "drafts") continue;
    const accountAllowed = state.settings.accountNotifications?.[String(item.accountId)] ?? true;
    if (!accountAllowed) continue;
    notifiedMessageIds.add(item.emailId);
    const account = state.accounts.find((entry) => entry.id === item.accountId);
    const title = state.settings.notificationPreview ? (item.subject || "Neue Mail") : "Neue Mail";
    const body = state.settings.notificationPreview
      ? `${item.sender} · ${account?.displayName ?? account?.email ?? "Account"}`
      : `Neuer Eingang in ${account?.displayName ?? account?.email ?? "Account"}`;
    await showDesktopNotification({
      title,
      body,
      silent: !state.settings.notificationSound,
      target: {
        emailId: item.emailId,
        accountId: item.accountId,
        folderId: item.folderId
      },
      onOpen: async (target) => {
        const store = useMailStore.getState();
        await store.selectAccount(target.accountId);
        await store.selectFolder(target.folderId);
        const full = await mailService.getEmail(target.emailId);
        await store.selectEmail(full);
      }
    });
  }
}

/** Vorschläge für „Später erinnern“, wie in Apple Mail: heute Abend, morgen früh, Wochenende, nächste Woche. */
export function snoozePresets(now = new Date()): SnoozePreset[] {
  const at = (days: number, hour: number) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, 0, 0, 0);
    return date;
  };
  const weekday = (date: Date) => date.toLocaleDateString("de-DE", { weekday: "short" }).replace(".", "");
  const time = (date: Date) => `${weekday(date)}, ${date.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}`;
  const presets: SnoozePreset[] = [];
  const inOneHour = new Date(now.getTime() + 60 * 60_000);
  presets.push({ id: "hour", label: "In einer Stunde", detail: inOneHour.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }), until: inOneHour });
  if (now.getHours() < 17) {
    const evening = at(0, 18);
    presets.push({ id: "evening", label: "Heute Abend", detail: time(evening), until: evening });
  }
  const tomorrow = at(1, 8);
  presets.push({ id: "tomorrow", label: "Morgen früh", detail: time(tomorrow), until: tomorrow });
  const day = now.getDay();
  if (day >= 1 && day <= 4) {
    const saturday = at(6 - day, 9);
    presets.push({ id: "weekend", label: "Am Wochenende", detail: time(saturday), until: saturday });
  }
  const daysToMonday = ((8 - day) % 7) || 7;
  const monday = at(daysToMonday, 8);
  presets.push({ id: "next-week", label: "Nächste Woche", detail: time(monday), until: monday });
  return presets;
}

/** Signatur mit dem üblichen Trenner „-- “, damit Mailprogramme sie erkennen. */
export function signatureBlock(settings: Settings) {
  const text = (settings.signature ?? "").trim();
  return text ? `\n\n-- \n${text}` : "";
}

function selectionOrOpen(get: StoreGet) {
  const state = get();
  return state.selectedEmailIds.length ? state.selectedEmailIds : state.selectedEmail ? [state.selectedEmail.id] : [];
}

/** Die Mail, die nach dem Entfernen von `ids` in der Liste an deren Stelle rückt. */
function emailAfterRemoval(emails: Email[], ids: number[]) {
  const removed = new Set(ids);
  const lastIndex = Math.max(...emails.map((email, index) => (removed.has(email.id) ? index : -1)));
  if (lastIndex < 0) return undefined;
  return emails.slice(lastIndex + 1).find((email) => !removed.has(email.id))
    ?? [...emails.slice(0, lastIndex)].reverse().find((email) => !removed.has(email.id));
}

function ownAddresses(state: MailState) {
  return new Set(state.accounts.map((account) => account.email.toLowerCase()));
}

function splitAddresses(value?: string) {
  return (value ?? "").split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((item) => item.trim()).filter(Boolean);
}

function bareAddress(value: string) {
  return (value.match(/<([^<>\s]+@[^<>\s]+)>/)?.[1] ?? value.match(/[^\s<>"',;]+@[^\s<>"',;]+/)?.[0] ?? value).toLowerCase();
}

function replySubject(subject: string) {
  return /^(re|aw):/i.test(subject.trim()) ? subject : `Re: ${subject}`;
}

function quoteBody(selected: Email) {
  const receivedAt = new Date(selected.receivedAt).toLocaleString("de-DE", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return [
    `Am ${receivedAt} schrieb ${selected.sender}:`,
    "> " + (selected.bodyText || selected.preview || "").split("\n").join("\n> ")
  ].join("\n");
}

function replyThreading(selected: Email) {
  return /^<[^<>\s]+>$/.test(selected.messageId) ? { inReplyTo: selected.messageId, references: selected.messageId } : {};
}

/** „Rückgängig“ für Löschen und Archivieren: Mails zurück in ihren ursprünglichen Ordner. */
function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function byNewest(a: Email, b: Email) {
  return b.receivedAt.localeCompare(a.receivedAt);
}

type Removal = {
  ids: number[];
  /** Server-Auftrag; läuft im Hintergrund, die Oberfläche wartet nicht darauf. */
  run: () => Promise<unknown>;
  failure: string;
  success: (count: number) => Omit<Island, "id">;
};

/**
 * Entfernt Mails sofort aus Liste und Leser (die Zeile gleitet heraus, die nächste Mail
 * rückt nach) und schickt den Auftrag danach an den Server. Schlägt er fehl, kommen die
 * Mails zurück. So fühlt sich Löschen und Archivieren sofort an, auch bei langsamem IMAP.
 */
function removeOptimistically(get: StoreGet, set: StoreSet, removal: Removal) {
  const { ids } = removal;
  const state = get();
  const idSet = new Set(ids);
  const opened = state.selectedEmail;
  const readerWasOpen = Boolean(opened) && state.selectedEmailIds.length === 0;
  const removed = state.emails.filter((email) => idSet.has(email.id));
  if (opened && idSet.has(opened.id) && !removed.some((email) => email.id === opened.id)) removed.push(opened);
  const nextEmail = readerWasOpen ? emailAfterRemoval(state.emails, ids) : undefined;

  ids.forEach((id) => pendingRemoval.add(id));
  // Zähler in der Seitenleiste gleich mitziehen, nicht erst nach dem Server.
  const unreadByFolder = new Map<number, number>();
  for (const email of removed) if (!email.isRead) unreadByFolder.set(email.folderId, (unreadByFolder.get(email.folderId) ?? 0) + 1);
  const unreadRemoved = [...unreadByFolder.values()].reduce((sum, value) => sum + value, 0);
  set({
    folders: unreadRemoved ? state.folders.map((folder) => (unreadByFolder.has(folder.id) ? { ...folder, unreadCount: Math.max(0, folder.unreadCount - unreadByFolder.get(folder.id)!) } : folder)) : state.folders,
    mailCounts: unreadRemoved && state.mailCounts ? { ...state.mailCounts, unread: Math.max(0, state.mailCounts.unread - unreadRemoved) } : state.mailCounts,
    emails: state.emails.filter((email) => !idSet.has(email.id)),
    selectedEmail: readerWasOpen && opened && !idSet.has(opened.id) ? opened : undefined,
    selectedEmailIds: [],
    syncError: undefined
  });
  if (nextEmail) void get().selectEmail(nextEmail);

  const job = removal.run().finally(() => ids.forEach((id) => pendingRemoval.delete(id)));
  get().showIsland(removal.success(ids.length));
  job.then(
    () => scheduleBackgroundRefresh(get, set),
    (error) => {
      // Zurück in die Liste, wenn der Server nicht mitgespielt hat.
      set((current) => {
        const present = new Set(current.emails.map((email) => email.id));
        return { emails: [...current.emails, ...removed.filter((email) => !present.has(email.id))].sort(byNewest) };
      });
      get().showIsland({ kind: "error", message: `${removal.failure}: ${errorText(error)}` });
      scheduleBackgroundRefresh(get, set);
    }
  );
  return { job, removed };
}

/** „Rückgängig“: Mails sofort zurück in die Liste, dann (nach dem Löschauftrag) auf dem Server zurückschieben. */
async function restoreEmails(get: StoreGet, set: StoreSet, originalFolders: Map<number, number>, removed: Email[], job: Promise<unknown>) {
  set((current) => {
    const present = new Set(current.emails.map((email) => email.id));
    return { emails: [...current.emails, ...removed.filter((email) => !present.has(email.id))].sort(byNewest) };
  });
  const ids = [...originalFolders.keys()];
  ids.forEach((id) => pendingRemoval.delete(id));
  try {
    await job.catch(() => undefined);
    const byFolder = new Map<number, number[]>();
    for (const [id, folderId] of originalFolders) byFolder.set(folderId, [...(byFolder.get(folderId) ?? []), id]);
    await Promise.all([...byFolder].map(([folderId, folderIds]) => mailService.moveEmails(folderIds, folderId)));
    get().showIsland({ kind: "success", message: originalFolders.size === 1 ? "Wiederhergestellt" : `${originalFolders.size} Nachrichten wiederhergestellt` });
  } catch (error) {
    get().showIsland({ kind: "error", message: `Wiederherstellen fehlgeschlagen: ${errorText(error)}` });
  }
  await refreshVisibleEmails(get, set);
}

export function setupMailStoreListeners() {
  if (listenersReady || !isDesktop) return;
  listenersReady = true;
  void listenDesktop<SyncReport>("sync-account-complete", (event) => {
    useMailStore.getState().handleSyncAccountComplete(event.payload);
  });
  void listenDesktop<{ accountId: number; message: string }>("sync-account-error", (event) => {
    useMailStore.getState().handleSyncAccountError(event.payload);
  });
  void listenDesktop<Email>("email-hydrated", (event) => {
    useMailStore.getState().handleEmailHydrated(event.payload);
  });
  void listenDesktop<number[]>("snooze-due", (event) => {
    const count = Array.isArray(event.payload) ? event.payload.length : 0;
    const store = useMailStore.getState();
    void refreshVisibleEmails(useMailStore.getState, useMailStore.setState);
    if (count > 0) store.showIsland({ kind: "info", message: count === 1 ? "Eine Erinnerung ist fällig" : `${count} Erinnerungen sind fällig` });
  });
}

export const useMailStore = create<MailState>((set, get) => ({
  accounts: [],
  folders: [],
  emails: [],
  query: "",
  selectedView: "folder",
  selectedEmailIds: [],
  loading: false,
  startupStatus: undefined,
  syncing: false,
  accountSyncing: {},
  syncStatus: "",
  hasSynced: false,
  databaseSizeBytes: 0,
  settings: defaultSettings,
  mailCounts: { favorites: 0, important: 0, unread: 0, withAttachments: 0, today: 0, thisWeek: 0, perAccount: [] },
  mailCountsAccountId: undefined,
  tags: [],
  categories: [],
  rules: [],
  contacts: [],
  searchFilters: {},
  drafts: [],
  settingsOpen: false,
  blockedSenders: [],
  async loadInitial() {
    set({ loading: true, startupStatus: "Konten laden..." });
    try {
      const accounts = await mailService.getAccounts();
      set({ startupStatus: "Ordner und Einstellungen laden..." });
      const [folders, settings, tags, categories, rules, contacts, databaseSizeBytes, healthStatus] = await Promise.all([
        mailService.getFolders(),
        mailService.getSettings(),
        mailService.getTags(),
        mailService.getCategories(),
        mailService.getRules(),
        mailService.getContacts(),
        mailService.getDatabaseSize(),
        mailService.getHealthStatus()
      ]);
      const normalizedSettings = normalizeSettings(settings);
      const selectedAccountId = normalizedSettings.defaultAccountId ?? accounts.find((account) => account.isDefault)?.id ?? accounts[0]?.id;
      const accountFolders = selectedAccountId
        ? folders.filter((folder) => folder.accountId === selectedAccountId)
        : folders;
      const selectedFolderId = accountFolders.find((folder) => folder.role === "inbox")?.id ?? accountFolders[0]?.id;
      set({ startupStatus: "Mails und Entwürfe laden..." });
      const [emails, drafts, mailCounts] = await Promise.all([
        selectedFolderId ? fetchEmails(selectedFolderId) : Promise.resolve([]),
        mailService.getDrafts(selectedAccountId),
        mailService.getMailCounts(selectedAccountId)
      ]);
      set({ accounts, folders, settings: normalizedSettings, selectedAccountId: undefined, selectedFolderId: undefined, selectedView: "dashboard", selectedSpecialAccountId: undefined, selectedCategoryId: undefined, selectedEmail: undefined, emails, selectedEmailIds: [], mailCounts, mailCountsAccountId: selectedAccountId, drafts, tags, categories, rules, contacts, databaseSizeBytes, healthStatus });
    } finally {
      set({ loading: false, startupStatus: undefined });
    }
  },
  async saveAccount(account) {
    set({ loading: true, syncError: undefined, syncStatus: "Konto wird gespeichert..." });
    try {
      const saved = await mailService.saveAccount(account);
      set({ selectedAccountId: saved.id, syncStatus: "Konto gespeichert." });
      await get().loadInitial();
      // Run first sync in background to avoid blocking UI after account save.
      set({ syncStatus: "Konto gespeichert. Initiale Synchronisation läuft im Hintergrund..." });
      void get().sync(false);
    } catch (error) {
      set({ syncError: String(error), syncStatus: "Konto konnte nicht gespeichert werden" });
      throw error;
    } finally {
      set({ loading: false });
    }
  },
  async connectGoogleAccount(clientId) {
    set({ loading: true, syncError: undefined, syncStatus: "Google-Anmeldung wird geöffnet..." });
    try {
      const saved = await mailService.connectGoogleAccount(clientId);
      set({ selectedAccountId: saved.id, syncStatus: "Google-Konto verbunden." });
      await get().loadInitial();
      set({ syncStatus: "Google-Konto verbunden. Initiale Synchronisation läuft im Hintergrund..." });
      void get().sync(false);
    } catch (error) {
      set({ syncError: String(error), syncStatus: "Google-Konto konnte nicht verbunden werden" });
      throw error;
    } finally {
      set({ loading: false });
    }
  },
  async deleteAccount(accountId) {
    set({ loading: true, syncError: undefined });
    try {
      await mailService.deleteAccount(accountId);
      await get().loadInitial();
    } catch (error) {
      set({ syncError: String(error) });
    } finally {
      set({ loading: false });
    }
  },
  async testAccount(accountId) {
    set({ syncStatus: "Verbindung wird getestet...", syncError: undefined });
    try {
      const result = await mailService.testAccount(accountId);
      if (result.imapOk && result.smtpOk) {
        set({ syncStatus: "IMAP und SMTP erfolgreich" });
        return;
      }
      const errors = [result.imapError, result.smtpError].filter(Boolean).join("\n");
      set({
        syncError: errors || "Kontotest fehlgeschlagen",
        syncStatus: "IMAP/SMTP Test fehlgeschlagen"
      });
    } catch (error) {
      set({ syncError: String(error), syncStatus: "Verbindung fehlgeschlagen" });
    }
  },
  async selectAccount(accountId) {
    const folders = get().folders.filter((folder) => folder.accountId === accountId);
    const selectedFolderId = folders.find((folder) => folder.role === "inbox")?.id ?? folders[0]?.id;
    set({ selectedAccountId: accountId, selectedFolderId, selectedView: "folder", selectedSpecialAccountId: undefined, selectedCategoryId: undefined, selectedEmail: undefined, selectedEmailIds: [], searchFilters: {}, loading: true });
    try {
      const [emails, mailCounts] = await Promise.all([
        selectedFolderId ? fetchEmails(selectedFolderId, get().query, undefined, accountId, get().searchFilters) : Promise.resolve([]),
        mailService.getMailCounts(accountId)
      ]);
      set({ emails, mailCounts, mailCountsAccountId: accountId });
    } catch (error) {
      set({ syncError: `Ordner konnte nicht geladen werden: ${String(error)}`, emails: [] });
    } finally {
      set({ loading: false });
    }
  },
  async selectFolder(folderId) {
    const folder = get().folders.find((item) => item.id === folderId);
    set({ selectedAccountId: folder?.accountId ?? get().selectedAccountId, selectedFolderId: folderId, selectedView: "folder", selectedSpecialAccountId: undefined, selectedCategoryId: undefined, selectedEmail: undefined, selectedEmailIds: [], searchFilters: {}, loading: true });
    try {
      const [emails, mailCounts] = await Promise.all([
        fetchEmails(folderId, get().query, undefined, folder?.accountId, get().searchFilters),
        mailService.getMailCounts(folder?.accountId ?? get().selectedAccountId)
      ]);
      set({ emails, mailCounts, mailCountsAccountId: folder?.accountId ?? get().selectedAccountId });
    } catch (error) {
      set({ syncError: `Ordner konnte nicht geladen werden: ${String(error)}`, emails: [] });
    } finally {
      set({ loading: false });
    }
  },
  async selectSpecialView(view, accountId) {
    set({ selectedView: view, selectedAccountId: accountId, selectedSpecialAccountId: accountId, selectedFolderId: undefined, selectedCategoryId: undefined, selectedEmail: undefined, selectedEmailIds: [], searchFilters: {}, loading: true });
    try {
      const [emails, mailCounts] = await Promise.all([
        fetchEmails(undefined, get().query, view, accountId, get().searchFilters),
        mailService.getMailCounts(accountId)
      ]);
      set({ emails, mailCounts, mailCountsAccountId: accountId });
    } catch (error) {
      set({ syncError: `Ansicht konnte nicht geladen werden: ${String(error)}`, emails: [] });
    } finally {
      set({ loading: false });
    }
  },
  async openUnifiedInbox(accountId) {
    set({ selectedView: "unifiedInbox", selectedSpecialAccountId: accountId, selectedFolderId: undefined, selectedCategoryId: undefined, selectedEmail: undefined, selectedEmailIds: [], loading: true });
    try {
      const [emails, mailCounts] = await Promise.all([
        fetchEmails(undefined, get().query, "unified_inbox", accountId, get().searchFilters),
        mailService.getMailCounts(accountId)
      ]);
      set({ emails, mailCounts, mailCountsAccountId: accountId });
    } catch (error) {
      set({ syncError: `Die gemeinsamen Posteingänge konnten nicht geladen werden: ${String(error)}`, emails: [] });
    } finally {
      set({ loading: false });
    }
  },
  async openHealth() {
    set({ selectedView: "health", selectedEmail: undefined, selectedEmailIds: [], loading: true, syncError: undefined });
    try {
      const [healthStatus, categories] = await Promise.all([
        mailService.getHealthStatus(),
        mailService.getCategories()
      ]);
      set({ healthStatus, categories });
    } catch (error) {
      set({ syncError: `Der Systemstatus konnte nicht geladen werden: ${String(error)}` });
    } finally {
      set({ loading: false });
    }
  },
  async selectCategory(categoryId) {
    set({ selectedCategoryId: categoryId, selectedView: "unifiedInbox", selectedFolderId: undefined, selectedEmail: undefined, selectedEmailIds: [], loading: true });
    try {
      const filters = { ...get().searchFilters, categoryId };
      const emails = await fetchEmails(undefined, get().query, "unified_inbox", get().selectedSpecialAccountId, filters);
      set({ searchFilters: filters, emails });
    } finally {
      set({ loading: false });
    }
  },
  openDashboard() {
    set({ selectedView: "dashboard", selectedAccountId: undefined, selectedFolderId: undefined, selectedSpecialAccountId: undefined, selectedCategoryId: undefined, selectedEmail: undefined, selectedEmailIds: [], searchFilters: {} });
  },
  async selectEmail(email) {
    set({ syncError: undefined, selectedEmail: email, selectedEmailIds: [] });
    if (!email.isRead) {
      patchReadState(set, [email.id], true);
      void mailService.markRead(email.id, true);
    }
    void mailService
      .getEmail(email.id)
      .then((detail) => {
        set((state) => ({
          selectedEmail:
            state.selectedEmail?.id === email.id ? { ...state.selectedEmail, ...detail } : state.selectedEmail
        }));
      })
      .catch((error) => set({ syncError: `Mail konnte nicht geöffnet werden: ${String(error)}` }));
    void mailService.hydrateEmail(email.id);
  },
  closeEmail() {
    set({ selectedEmail: undefined });
  },
  toggleEmailSelection(id, selected) {
    set((state) => ({
      selectedEmailIds: selected
        ? state.selectedEmailIds.includes(id)
          ? state.selectedEmailIds
          : [...state.selectedEmailIds, id]
        : state.selectedEmailIds.filter((item) => item !== id)
    }));
  },
  setEmailSelection(ids) {
    set({ selectedEmailIds: [...new Set(ids)] });
  },
  clearEmailSelection() {
    set({ selectedEmailIds: [] });
  },
  async refreshCurrentView() {
    set({ syncError: undefined });
    try {
      await refreshVisibleEmails(get, set);
      set({ selectedEmailIds: [], syncStatus: "Ansicht aktualisiert" });
    } catch (error) {
      set({ syncError: `Aktualisieren fehlgeschlagen: ${String(error)}` });
    }
  },
  async sync(allAccounts = false) {
    const accountId = allAccounts ? undefined : get().selectedAccountId ?? get().accounts[0]?.id;
    if (!allAccounts && !accountId) return;
    const targetAccountIds = allAccounts
      ? get().accounts.map((account) => account.id)
      : [accountId!];
    if (targetAccountIds.some((id) => get().accountSyncing[id])) return;

    const accountName = accountId
      ? get().accounts.find((account) => account.id === accountId)?.displayName
      : undefined;
    setAccountSyncing(set, targetAccountIds, true);
    set({
      syncError: undefined,
      syncStatus: allAccounts
        ? "Synchronisiere alle Konten..."
        : `Synchronisiere ${accountName ?? "Konto"}...`
    });
    const request = allAccounts
      ? mailService.syncAllMessages()
      : mailService.syncAllMessages(accountId);
    void request.catch((error) => {
      setAccountSyncing(set, targetAccountIds, false);
      set({
        syncStatus: "Synchronisation fehlgeschlagen",
        syncError: error instanceof Error ? error.message : String(error)
      });
    });
  },
  async realtimeSyncInboxes() {
    const accounts = get().accounts;
    if (!accounts.length) return;
    const pendingAccountIds = accounts
      .map((account) => account.id)
      .filter((id) => !get().accountSyncing[id]);
    if (!pendingAccountIds.length) return;

    setAccountSyncing(set, pendingAccountIds, true);
    set({
      syncError: undefined,
      syncStatus: "Auto-Sync aktiv..."
    });
    for (const accountId of pendingAccountIds) {
      void mailService.syncInbox(accountId).catch((error) => {
        setAccountSyncing(set, [accountId], false);
        set({
          syncStatus: "Automatische Synchronisation fehlgeschlagen",
          syncError: error instanceof Error ? error.message : String(error)
        });
      });
    }
  },
  handleSyncAccountComplete(report) {
    const accountIds =
      report.accountId <= 0 ? get().accounts.map((account) => account.id) : [report.accountId];
    setAccountSyncing(set, accountIds, false);
    set({
      hasSynced: true,
      lastSyncAt: new Date().toISOString(),
      syncStatus:
        report.messagesSynced > 0
          ? `${report.messagesSynced}/${Math.max(report.requestedMessages, report.messagesSynced)} Mails synchronisiert`
          : "Synchronisation abgeschlossen",
      syncError: report.errors.length ? report.errors.join("\n") : undefined
    });
    if (report.spamFiltered) {
      get().showIsland({ kind: "success", message: `Spam-Schutz · ${report.spamFiltered} ${report.spamFiltered === 1 ? "Mail" : "Mails"} aussortiert` }, 5000);
    }
    if (report.messagesSynced > 0 || (report.newMessages?.length ?? 0) > 0) {
      scheduleBackgroundRefresh(get, set);
    } else {
      void refreshMailboxMetadata(get, set);
    }
    if (!isDesktop) {
      void notifyNewMessages(report, get());
    }
  },
  handleSyncAccountError(payload) {
    const accountIds =
      payload.accountId <= 0 ? get().accounts.map((account) => account.id) : [payload.accountId];
    setAccountSyncing(set, accountIds, false);
    set({
      hasSynced: true,
      syncStatus: "Synchronisation fehlgeschlagen",
      syncError: payload.message
    });
  },
  handleEmailHydrated(email) {
    set((state) => ({
      selectedEmail: state.selectedEmail?.id === email.id ? email : state.selectedEmail
    }));
  },
  async loadOlderMessages() {
    const accountId = get().selectedAccountId ?? get().accounts[0]?.id;
    if (!accountId) return;
    const folderId = get().selectedView === "folder" ? get().selectedFolderId : undefined;
    set({ syncError: undefined, syncStatus: "Lade ältere Nachrichten..." });
    try {
      const report = await mailService.loadOlderMessages(accountId, folderId);
      const view = get().selectedView;
      const specialAccountId = get().selectedSpecialAccountId;
      const countScopeAccountId = resolveCountScopeAccountId(get());
      const [emails, folders, mailCounts] = await Promise.all([
        view === "folder"
          ? fetchEmails(get().selectedFolderId, get().query, undefined, get().selectedAccountId, get().searchFilters)
          : fetchEmails(undefined, get().query, resolveBackendView(view), specialAccountId, get().searchFilters),
        mailService.getFolders(),
        mailService.getMailCounts(countScopeAccountId)
      ]);
      set({
        emails,
        folders,
        mailCounts,
        mailCountsAccountId: countScopeAccountId,
        hasSynced: true,
        syncStatus: `${report.messagesSynced} ältere Nachrichten geladen`,
        syncError: report.errors.length ? report.errors.join("\n") : undefined
      });
    } catch (error) {
      set({ syncError: String(error), syncStatus: "Ältere Nachrichten konnten nicht geladen werden" });
    }
  },
  async search(query) {
    set({ query, loading: true });
    try {
      const view = get().selectedView;
      const specialAccountId = get().selectedSpecialAccountId;
      const parsed = parseSearchQuery(query);
      const mergedFilters = { ...get().searchFilters, ...parsed.filters };
      const emails = view === "folder"
        ? await fetchEmails(get().selectedFolderId, parsed.freeText, undefined, get().selectedAccountId, mergedFilters)
        : await fetchEmails(undefined, parsed.freeText, resolveBackendView(view), specialAccountId, mergedFilters);
      set({ emails });
    } finally {
      set({ loading: false });
    }
  },
  async setSearchFilters(filters) {
    set({ searchFilters: filters, loading: true });
    try {
      const view = get().selectedView;
      const specialAccountId = get().selectedSpecialAccountId;
      const parsed = parseSearchQuery(get().query);
      const mergedFilters = { ...filters, ...parsed.filters };
      const emails = view === "folder"
        ? await fetchEmails(get().selectedFolderId, parsed.freeText, undefined, get().selectedAccountId, mergedFilters)
        : await fetchEmails(undefined, parsed.freeText, resolveBackendView(view), specialAccountId, mergedFilters);
      set({ emails });
    } finally {
      set({ loading: false });
    }
  },
  openComposer(draft) {
    const accountId = draft?.accountId ?? get().selectedAccountId ?? get().accounts[0]?.id;
    set({ composer: { accountId, attachments: [], ...draft } });
    void get().loadDrafts(accountId);
  },
  editDraft(draft) {
    set({ composer: { ...draft, attachments: draft.attachments ?? [] } });
  },
  closeComposer() {
    set({ composer: undefined });
  },
  async loadDrafts(accountId) {
    const drafts = await mailService.getDrafts(accountId ?? get().selectedAccountId);
    set({ drafts });
  },
  async saveComposerDraft(draft) {
    const id = await mailService.saveDraft(draft);
    const accountId = draft.accountId ?? get().selectedAccountId;
    const drafts = await mailService.getDrafts(accountId);
    // Den offenen Editor nicht neu setzen: sonst springt beim Tippen der Cursor.
    set({ drafts });
    return id;
  },
  async deleteComposerDraft(id) {
    await mailService.deleteDraft(id);
    set((state) => ({
      drafts: state.drafts.filter((draft) => draft.id !== id),
      composer: state.composer?.id === id ? undefined : state.composer
    }));
  },
  openSettings() {
    set({ settingsOpen: true });
  },
  closeSettings() {
    set({ settingsOpen: false });
  },
  async sendComposer(draft) {
    const seconds = get().settings.undoSendSeconds ?? 5;
    if (seconds <= 0) {
      await mailService.sendMail(draft);
      const drafts = await mailService.getDrafts(draft.accountId);
      set({ composer: undefined, drafts });
      get().showIsland({ kind: "success", message: "Nachricht gesendet" });
      return;
    }
    // „Senden rückgängig“: erst als Entwurf sichern, dann nach Ablauf der Frist wirklich senden.
    const id = await mailService.saveDraft(draft);
    const saved: Draft = { ...draft, id };
    set({ composer: undefined });
    const key = ++islandCounter;
    const timer = window.setTimeout(() => {
      pendingSends.delete(key);
      void (async () => {
        try {
          await mailService.sendMail(saved);
          const drafts = await mailService.getDrafts(saved.accountId);
          set({ drafts });
          get().showIsland({ kind: "success", message: "Nachricht gesendet" });
        } catch (error) {
          get().showIsland({
            kind: "error",
            message: `Senden fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`,
            actionLabel: "Öffnen",
            action: () => get().openComposer(saved)
          }, 12_000);
        }
      })();
    }, seconds * 1000);
    pendingSends.set(key, { timer, draft: saved });
    get().showIsland({
      kind: "sending",
      message: "Wird gesendet",
      endsAt: Date.now() + seconds * 1000,
      actionLabel: "Rückgängig",
      action: () => {
        const pending = pendingSends.get(key);
        if (!pending) return;
        window.clearTimeout(pending.timer);
        pendingSends.delete(key);
        get().openComposer(pending.draft);
      }
    }, seconds * 1000);
  },
  async deleteSelected() {
    const selectedIds = selectionOrOpen(get);
    if (!selectedIds.length) return;
    const selectedFolder = get().folders.find((folder) => folder.id === get().selectedFolderId);
    const permanent = get().selectedView === "folder" && selectedFolder?.role === "trash";
    const known = new Map([...get().emails, ...(get().selectedEmail ? [get().selectedEmail!] : [])].map((email) => [email.id, email.folderId]));
    const originalFolders = new Map(selectedIds.flatMap((id) => (known.has(id) ? [[id, known.get(id)!] as const] : [])));
    const label = selectedIds.length === 1 ? "Nachricht" : `${selectedIds.length} Nachrichten`;
    const { job, removed } = removeOptimistically(get, set, {
      ids: selectedIds,
      run: () => (permanent ? mailService.deleteEmailsPermanently(selectedIds) : mailService.deleteEmails(selectedIds)),
      failure: "Löschen fehlgeschlagen",
      success: () => permanent
        ? { kind: "success", message: `${label} endgültig gelöscht` }
        : { kind: "success", message: `${label} in den Papierkorb gelegt`, actionLabel: "Rückgängig", action: () => void restoreEmails(get, set, originalFolders, removed, job) }
    });
    void job.catch(() => undefined);
  },
  async markReadSelected() {
    const selectedIds = selectionOrOpen(get);
    if (!selectedIds.length) return;
    patchReadState(set, selectedIds, true);
    set({ selectedEmailIds: [] });
    void Promise.all(selectedIds.map((id) => mailService.markRead(id, true)));
  },
  async markUnreadSelected() {
    const selectedIds = selectionOrOpen(get);
    if (!selectedIds.length) return;
    patchReadState(set, selectedIds, false);
    set({ selectedEmailIds: [], selectedEmail: undefined });
    void Promise.all(selectedIds.map((id) => mailService.markRead(id, false)));
  },
  async archiveSelected() {
    const selectedIds = selectionOrOpen(get);
    if (!selectedIds.length) return;
    const emailsById = new Map(get().emails.map((email) => [email.id, email]));
    const opened = get().selectedEmail;
    if (opened) emailsById.set(opened.id, opened);
    const archiveByAccount = new Map(
      get().folders
        .filter((folder) => folder.role === "archive")
        .map((folder) => [folder.accountId, folder.id])
    );
    const originalFolders = new Map(selectedIds.flatMap((id) => {
      const email = emailsById.get(id);
      return email ? [[id, email.folderId] as const] : [];
    }));
    const targets = new Map<number, number[]>();
    for (const id of selectedIds) {
      const email = emailsById.get(id);
      const archiveFolderId = email ? archiveByAccount.get(email.accountId) : undefined;
      if (!email) continue;
      if (!archiveFolderId) {
        get().showIsland({ kind: "error", message: "Archivieren fehlgeschlagen: Kein Archiv-Ordner gefunden." });
        return;
      }
      targets.set(archiveFolderId, [...(targets.get(archiveFolderId) ?? []), id]);
    }
    const { job, removed } = removeOptimistically(get, set, {
      ids: selectedIds,
      run: () => Promise.all([...targets].map(([folderId, ids]) => mailService.moveEmails(ids, folderId))),
      failure: "Archivieren fehlgeschlagen",
      success: (count) => ({
        kind: "success",
        message: count === 1 ? "Archiviert" : `${count} Nachrichten archiviert`,
        actionLabel: "Rückgängig",
        action: () => void restoreEmails(get, set, originalFolders, removed, job)
      })
    });
    void job.catch(() => undefined);
  },
  async snoozeSelected(until, ids) {
    const selectedIds = ids ?? selectionOrOpen(get);
    if (!selectedIds.length) return;
    const emailsBefore = get().emails;
    const readerWasOpen = Boolean(get().selectedEmail) && !ids && get().selectedEmailIds.length === 0;
    const nextEmail = readerWasOpen ? emailAfterRemoval(emailsBefore, selectedIds) : undefined;
    const idSet = new Set(selectedIds);
    set({ emails: emailsBefore.filter((email) => !idSet.has(email.id)), selectedEmail: readerWasOpen ? undefined : get().selectedEmail, selectedEmailIds: [] });
    try {
      await Promise.all(selectedIds.map((id) => mailService.snoozeEmail(id, until.toISOString())));
    } catch (error) {
      set({ emails: emailsBefore });
      get().showIsland({ kind: "error", message: `Erinnerung konnte nicht gesetzt werden: ${error instanceof Error ? error.message : String(error)}` });
      return;
    }
    if (nextEmail) void get().selectEmail(nextEmail);
    const when = until.toLocaleString("de-DE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    get().showIsland({
      kind: "success",
      message: `Erinnerung: ${when}`,
      actionLabel: "Rückgängig",
      action: () => {
        void Promise.all(selectedIds.map((id) => mailService.unsnoozeEmail(id))).then(() => refreshVisibleEmails(get, set));
      }
    });
    await refreshVisibleEmails(get, set);
  },
  async unsnoozeEmail(id) {
    set((state) => ({ emails: state.selectedView === "snoozed" ? state.emails.filter((email) => email.id !== id) : state.emails }));
    await mailService.unsnoozeEmail(id);
    get().showIsland({ kind: "success", message: "Zurück im Posteingang" });
    await refreshVisibleEmails(get, set);
  },
  async openSnoozed() {
    set({ selectedView: "snoozed", selectedAccountId: undefined, selectedSpecialAccountId: undefined, selectedFolderId: undefined, selectedCategoryId: undefined, selectedEmail: undefined, selectedEmailIds: [], searchFilters: {}, loading: true });
    try {
      const [emails, mailCounts] = await Promise.all([
        fetchEmails(undefined, get().query, "snoozed"),
        mailService.getMailCounts(undefined)
      ]);
      set({ emails, mailCounts, mailCountsAccountId: undefined });
    } catch (error) {
      set({ syncError: `Erinnerungen konnten nicht geladen werden: ${String(error)}`, emails: [] });
    } finally {
      set({ loading: false });
    }
  },
  async openAdjacentEmail(direction) {
    const { emails, selectedEmail } = get();
    if (emails.length === 0) return;
    const index = selectedEmail ? emails.findIndex((email) => email.id === selectedEmail.id) : -1;
    const next = index < 0 ? emails[0] : emails[index + direction];
    if (next) await get().selectEmail(next);
  },
  async loadBlockedSenders() {
    set({ blockedSenders: await mailService.getBlockedSenders() });
  },
  async blockSender(sender, scope = "address") {
    try {
      const result = await mailService.blockSender(sender, true, scope);
      const opened = get().selectedEmail;
      const openedAddress = opened ? bareAddress(opened.sender) : "";
      if (opened && (openedAddress === result.address || (result.type === "domain" && (openedAddress.endsWith(`@${result.address}`) || openedAddress.endsWith(`.${result.address}`))))) {
        set({ selectedEmail: undefined });
      }
      await get().loadBlockedSenders();
      const label = result.type === "domain" ? `${result.address} blockiert` : "Absender blockiert";
      get().showIsland({
        kind: "success",
        message: result.moved > 0
          ? `${label} · ${result.moved} ${result.moved === 1 ? "Mail" : "Mails"} im Papierkorb`
          : label,
        actionLabel: "Rückgängig",
        action: () => void get().unblockSender(result.address)
      }, 7000);
    } catch (error) {
      get().showIsland({ kind: "error", message: `Blockieren fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}` });
    }
    await refreshVisibleEmails(get, set);
  },
  async markNotSpam(email) {
    try {
      await mailService.markNotSpam(email.id);
      if (get().selectedEmail?.id === email.id) set({ selectedEmail: { ...email, spam: undefined } });
      get().showIsland({ kind: "success", message: "Kein Spam · zurück im Posteingang" });
    } catch (error) {
      get().showIsland({ kind: "error", message: `Fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}` });
    }
    await refreshVisibleEmails(get, set);
  },
  async markAsSpam(email) {
    try {
      await mailService.markAsSpam(email.id);
      if (get().selectedEmail?.id === email.id) set({ selectedEmail: undefined });
      get().showIsland({ kind: "success", message: "Als Spam gemeldet · ähnliche Mails werden aussortiert" });
    } catch (error) {
      get().showIsland({ kind: "error", message: `Fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}` });
    }
    await refreshVisibleEmails(get, set);
  },
  async unblockSender(address) {
    await mailService.unblockSender(address);
    await get().loadBlockedSenders();
    get().showIsland({ kind: "success", message: `${address} nicht mehr blockiert` });
  },
  async unsubscribeEmail(email) {
    try {
      const result = await mailService.unsubscribe(email.id);
      if (!result.completed) {
        get().showIsland({ kind: "info", message: "Die Abmeldeseite des Absenders wurde im Browser geöffnet" });
        return false;
      }
      const now = new Date().toISOString();
      const sender = bareAddress(email.sender);
      set((state) => ({
        emails: state.emails.map((item) => (bareAddress(item.sender) === sender ? { ...item, unsubscribedAt: now } : item)),
        selectedEmail: state.selectedEmail && bareAddress(state.selectedEmail.sender) === sender ? { ...state.selectedEmail, unsubscribedAt: now } : state.selectedEmail
      }));
      get().showIsland({ kind: "success", message: "Abgemeldet · kann beim Absender ein paar Tage dauern" }, 7000);
      return true;
    } catch (error) {
      get().showIsland({ kind: "error", message: `Abmelden fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}` }, 8000);
      return false;
    }
  },
  showIsland(island, durationMs = 5000) {
    if (islandTimer) window.clearTimeout(islandTimer);
    const id = ++islandCounter;
    set({ island: { ...island, id } });
    islandTimer = window.setTimeout(() => {
      if (get().island?.id === id) set({ island: undefined });
    }, Math.max(1500, durationMs));
  },
  dismissIsland() {
    if (islandTimer) window.clearTimeout(islandTimer);
    set({ island: undefined });
  },
  async moveSelected(targetFolderId) {
    const selectedIds = get().selectedEmailIds.length
      ? get().selectedEmailIds
      : get().selectedEmail
        ? [get().selectedEmail!.id]
        : [];
    if (!selectedIds.length) return;
    await Promise.all(selectedIds.map((id) => mailService.moveEmail(id, targetFolderId)));
    const view = get().selectedView;
    const specialAccountId = get().selectedSpecialAccountId;
    const countScopeAccountId = resolveCountScopeAccountId(get());
    const [emails, folders, mailCounts] = await Promise.all([
      view === "folder"
        ? fetchEmails(get().selectedFolderId, get().query, undefined, get().selectedAccountId, get().searchFilters)
        : fetchEmails(undefined, get().query, resolveBackendView(view), specialAccountId, get().searchFilters),
      mailService.getFolders(),
      mailService.getMailCounts(countScopeAccountId)
    ]);
    set({ selectedEmail: undefined, selectedEmailIds: [], emails, folders, mailCounts, mailCountsAccountId: countScopeAccountId });
  },
  async toggleFavoriteSelected() {
    const selectedIds = get().selectedEmailIds.length
      ? get().selectedEmailIds
      : get().selectedEmail
        ? [get().selectedEmail!.id]
        : [];
    if (!selectedIds.length) return;
    const opened = get().selectedEmail;
    if (opened && selectedIds.includes(opened.id)) set({ selectedEmail: { ...opened, isFavorite: !opened.isFavorite } });
    set((state) => ({ emails: state.emails.map((email) => (selectedIds.includes(email.id) ? { ...email, isFavorite: !email.isFavorite } : email)) }));
    await Promise.all(selectedIds.map((id) => mailService.toggleFavorite(id)));
    const view = get().selectedView;
    const specialAccountId = get().selectedSpecialAccountId;
    const countScopeAccountId = resolveCountScopeAccountId(get());
    const [mailCounts, emails] = await Promise.all([
      mailService.getMailCounts(countScopeAccountId),
      view === "folder"
        ? fetchEmails(get().selectedFolderId, get().query, undefined, get().selectedAccountId, get().searchFilters)
        : fetchEmails(undefined, get().query, resolveBackendView(view), specialAccountId, get().searchFilters)
    ]);
    set({ mailCounts, emails, selectedEmailIds: [], mailCountsAccountId: countScopeAccountId });
  },
  async toggleImportantSelected() {
    const selectedIds = get().selectedEmailIds.length
      ? get().selectedEmailIds
      : get().selectedEmail
        ? [get().selectedEmail!.id]
        : [];
    if (!selectedIds.length) return;
    const opened = get().selectedEmail;
    if (opened && selectedIds.includes(opened.id)) set({ selectedEmail: { ...opened, isImportant: !opened.isImportant } });
    set((state) => ({ emails: state.emails.map((email) => (selectedIds.includes(email.id) ? { ...email, isImportant: !email.isImportant } : email)) }));
    await Promise.all(selectedIds.map((id) => mailService.toggleImportant(id)));
    const view = get().selectedView;
    const specialAccountId = get().selectedSpecialAccountId;
    const countScopeAccountId = resolveCountScopeAccountId(get());
    const [mailCounts, emails] = await Promise.all([
      mailService.getMailCounts(countScopeAccountId),
      view === "folder"
        ? fetchEmails(get().selectedFolderId, get().query, undefined, get().selectedAccountId, get().searchFilters)
        : fetchEmails(undefined, get().query, resolveBackendView(view), specialAccountId, get().searchFilters)
    ]);
    set({ mailCounts, emails, selectedEmailIds: [], mailCountsAccountId: countScopeAccountId });
  },
  replyToSelected() {
    const selected = get().selectedEmail;
    if (!selected) return;
    set({
      composer: {
        accountId: selected.accountId,
        to: selected.sender,
        subject: replySubject(selected.subject),
        body: `${get().settings.signatureAuto ? signatureBlock(get().settings) : ""}\n\n${quoteBody(selected)}`,
        attachments: [],
        ...replyThreading(selected)
      }
    });
    void get().loadDrafts(selected.accountId);
  },
  replyAllToSelected() {
    const selected = get().selectedEmail;
    if (!selected) return;
    const own = ownAddresses(get());
    const seen = new Set<string>();
    const unique = (list: string[]) => list.filter((entry) => {
      const address = bareAddress(entry);
      if (!address || own.has(address) || seen.has(address)) return false;
      seen.add(address);
      return true;
    });
    const to = unique([selected.sender, ...splitAddresses(selected.recipients)]);
    const cc = unique(splitAddresses(selected.cc));
    set({
      composer: {
        accountId: selected.accountId,
        to: (to.length ? to : [selected.sender]).join(", "),
        cc: cc.join(", "),
        subject: replySubject(selected.subject),
        body: `${get().settings.signatureAuto ? signatureBlock(get().settings) : ""}\n\n${quoteBody(selected)}`,
        attachments: [],
        ...replyThreading(selected)
      }
    });
    void get().loadDrafts(selected.accountId);
  },
  async quickReply(text) {
    const selected = get().selectedEmail;
    if (!selected || !text.trim()) return;
    const draft: Draft = {
      accountId: selected.accountId,
      to: selected.sender,
      subject: replySubject(selected.subject),
      body: `${text.trim()}${get().settings.signatureAuto ? signatureBlock(get().settings) : ""}\n\n${quoteBody(selected)}`,
      attachments: [],
      ...replyThreading(selected)
    };
    await get().sendComposer(draft);
  },
  forwardSelected() {
    const selected = get().selectedEmail;
    if (!selected) return;
    const receivedAt = new Date(selected.receivedAt).toLocaleString("de-DE");
    const forwardBody = [
      get().settings.signatureAuto ? signatureBlock(get().settings) : "",
      "",
      "---------- Weitergeleitete Nachricht ----------",
      `Von: ${selected.sender}`,
      `Datum: ${receivedAt}`,
      `Betreff: ${selected.subject}`,
      `An: ${selected.recipients}`,
      "",
      selected.bodyText || selected.preview || ""
    ].join("\n");
    set({
      composer: {
        accountId: selected.accountId,
        to: "",
        subject: /^(fwd?|wg):/i.test(selected.subject.trim()) ? selected.subject : `Fwd: ${selected.subject}`,
        body: forwardBody,
        attachments: []
      }
    });
    void get().loadDrafts(selected.accountId);
  },
  async updateSettings(settings) {
    await mailService.saveSettings(settings);
    const previous = get().settings;
    if (previous && previous.theme !== settings.theme) {
      transitionTheme(settings.theme, () => set({ settings }));
    } else {
      set({ settings });
    }
  },
  async loadTags() {
    const tags = await mailService.getTags();
    set({ tags });
  },
  async loadRules(accountId) {
    const rules = await mailService.getRules(accountId ?? get().selectedAccountId);
    set({ rules });
  },
  async saveRule(rule) {
    await mailService.saveRule(rule);
    const rules = await mailService.getRules(get().selectedAccountId);
    set({ rules });
  },
  async deleteRule(id) {
    await mailService.deleteRule(id);
    const rules = await mailService.getRules(get().selectedAccountId);
    set({ rules });
  },
  async loadContacts(query) {
    const contacts = await mailService.getContacts(query);
    set({ contacts });
  },
  async saveContact(contact) {
    await mailService.saveContact(contact);
    const contacts = await mailService.getContacts();
    set({ contacts });
  },
  async deleteContact(id) {
    await mailService.deleteContact(id);
    const contacts = await mailService.getContacts();
    set({ contacts });
  },
  async createTag(name, color) {
    await mailService.createTag(name, color);
    const tags = await mailService.getTags();
    set({ tags });
  },
  async saveTag(tag) {
    await mailService.saveTag(tag);
    const tags = await mailService.getTags();
    set({ tags });
  },
  async deleteTag(id) {
    await mailService.deleteTag(id);
    const tags = await mailService.getTags();
    set({ tags });
  },
  async setEmailTags(emailId, tagIds) {
    await mailService.setEmailTags(emailId, tagIds);
    const view = get().selectedView;
    const specialAccountId = get().selectedSpecialAccountId;
    const emails = view === "folder"
      ? await fetchEmails(get().selectedFolderId, get().query, undefined, get().selectedAccountId, get().searchFilters)
      : await fetchEmails(undefined, get().query, resolveBackendView(view), specialAccountId, get().searchFilters);
    const selectedEmail = get().selectedEmail?.id === emailId
      ? await mailService.getEmail(emailId)
      : get().selectedEmail;
    set({ emails, selectedEmail });
  },
  async setSelectedEmailTags(tagIds) {
    const emailIds = get().selectedEmailIds;
    if (!emailIds.length) return;
    await mailService.setEmailsTags(emailIds, tagIds);
    await get().refreshCurrentView();
  },
  async quickAction(emailId, action) {
    const email = get().emails.find((item) => item.id === emailId);
    if (!email) return;
    if (action === "read") {
      patchReadState(set, [emailId], !email.isRead);
      void mailService.markRead(emailId, !email.isRead);
      return;
    }
    if (action === "favorite" || action === "important") {
      const key = action === "favorite" ? "isFavorite" : "isImportant";
      set((state) => ({ emails: state.emails.map((item) => (item.id === emailId ? { ...item, [key]: !item[key] } : item)) }));
      await (action === "favorite" ? mailService.toggleFavorite(emailId) : mailService.toggleImportant(emailId));
      await refreshVisibleEmails(get, set);
      return;
    }
    if (action === "snooze") {
      await get().snoozeSelected(snoozePresets()[0].until, [emailId]);
      return;
    }
    // Löschen und Archivieren laufen über dieselben Wege wie die Toolbar, inklusive „Rückgängig“.
    const previousSelection = get().selectedEmailIds;
    set({ selectedEmailIds: [emailId] });
    if (action === "delete") await get().deleteSelected();
    else await get().archiveSelected();
    if (get().selectedEmailIds.length === 0 && previousSelection.length > 0) {
      set({ selectedEmailIds: previousSelection.filter((id) => id !== emailId) });
    }
  }
}));
