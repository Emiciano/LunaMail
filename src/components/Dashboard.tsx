import { AlarmClock, AlertCircle, ArrowRight, CalendarClock, Inbox, Paperclip, RefreshCw, Search, SquarePen, Star } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useShallow } from "zustand/react/shallow";
import { accountColor } from "../lib/accountColors";
import { cn } from "../lib/cn";
import { mailService } from "../services/mailService";
import { useMailStore } from "../stores/mailStore";
import type { Account, Email, MailCounts } from "../types";
import { SenderAvatar } from "./SenderAvatar";
import { useCountUp } from "../hooks/useCountUp";

const TIMELINE_COUNT = 4;

/**
 * Startseite im Aufbau von Entwurf A (Canvas „Dashboard neu“): Ungelesen-Karte mit Kartenstapel,
 * vier Kacheln, ungelesene Mails als Zeitleiste, Konten und Erinnerungen.
 */
export function Dashboard() {
  const {
    accounts, folders, mailCounts, healthStatus, lastSyncAt, syncing, accountAppearance,
    sync, selectEmail, openUnifiedInbox, selectSpecialView, openSnoozed, openComposer
  } = useMailStore(useShallow((state) => ({
    accounts: state.accounts,
    folders: state.folders,
    mailCounts: state.mailCounts,
    healthStatus: state.healthStatus,
    lastSyncAt: state.lastSyncAt,
    syncing: state.syncing,
    accountAppearance: state.settings.accountAppearance,
    sync: state.sync,
    selectEmail: state.selectEmail,
    openUnifiedInbox: state.openUnifiedInbox,
    selectSpecialView: state.selectSpecialView,
    openSnoozed: state.openSnoozed,
    openComposer: state.openComposer
  })));
  const [snoozed, setSnoozed] = useState<Email[]>([]);
  const [counts, setCounts] = useState<MailCounts>(mailCounts);
  const [unreadMails, setUnreadMails] = useState<Email[]>([]);

  // Zahlen und Liste über alle Konten, unabhängig vom zuletzt gewählten Konto.
  useEffect(() => {
    let active = true;
    void Promise.all([
      mailService.getMailCounts(undefined),
      mailService.getEmails(undefined, undefined, "unified_inbox", undefined, { unreadOnly: true }),
      mailService.getEmails(undefined, undefined, "snoozed")
    ]).then(([nextCounts, emails, snoozedEmails]) => {
      if (!active) return;
      setSnoozed(snoozedEmails);
      setCounts(nextCounts);
      setUnreadMails(emails);
    }).catch(() => undefined);
    return () => {
      active = false;
    };
  }, [accounts.length, folders, lastSyncAt]);

  const unreadByAccount = useMemo(() => {
    const totals = new Map<number, number>();
    for (const folder of folders) totals.set(folder.accountId, (totals.get(folder.accountId) ?? 0) + folder.unreadCount);
    return totals;
  }, [folders]);
  const runtimeByAccount = useMemo(
    () => new Map((healthStatus?.sync.accounts ?? []).map((status) => [status.accountId, status])),
    [healthStatus]
  );
  const accountById = useMemo(() => new Map(accounts.map((account) => [account.id, account])), [accounts]);
  const colorOf = (accountId: number) => {
    const index = accounts.findIndex((account) => account.id === accountId);
    return accountColor(index, accountAppearance?.[String(accountId)]?.color);
  };

  const firstAccountId = accounts[0]?.id ?? 0;
  const firstName = (accounts.find((account) => account.isDefault) ?? accounts[0])?.displayName.split(" ")[0];
  const accountsWithUnread = [...unreadByAccount.values()].filter((count) => count > 0).length;
  const unreadToday = unreadMails.filter((email) => dayGroup(email.receivedAt) === "Heute").length;
  const timeline = unreadMails.slice(0, TIMELINE_COUNT);
  const groups = groupByDay(timeline);
  const topMail = unreadMails[0];
  const snoozedCount = counts.snoozed ?? snoozed.length;

  return (
    <section className="mail-scroll h-full min-h-0 overflow-y-auto bg-sheet">
      <div className="flex min-h-full flex-col gap-5 px-6 pb-8 pt-7 lg:px-10">
        <header className="rise-in grid grid-cols-1 items-end gap-5 xl:grid-cols-12">
          <div className="min-w-0 xl:col-span-7">
            <p className="text-[13px] font-semibold text-label-2">{new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}</p>
            <h1 className="mt-1 font-display text-[40px] font-extrabold leading-[44px] tracking-[-0.025em]">{greeting()}{firstName ? `, ${firstName}` : ""}</h1>
            <p className="mt-1.5 text-[15px] text-label-2">
              {accounts.length === 0
                ? "Verbinde in den Einstellungen ein E-Mail-Konto, um loszulegen."
                : counts.unread > 0
                  ? `Du hast ${counts.unread} ungelesene ${counts.unread === 1 ? "Mail" : "Mails"}${accountsWithUnread > 1 ? ` in ${accountsWithUnread} Konten` : ""}.`
                  : "Alles gelesen. Schönen Feierabend!"}
            </p>
          </div>
          <div className="flex items-center gap-3 xl:col-span-5">
            <button
              className="pressable flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-xl bg-card px-3.5 text-[14px] text-label-2 shadow-card hover:text-ink"
              onClick={() => window.dispatchEvent(new Event("lunamail:open-palette"))}
            >
              <Search size={16} />
              <span className="flex-1 truncate text-left">Suchen …</span>
              <kbd className="rounded-md bg-surface px-1.5 py-0.5 font-sans text-[12px] font-semibold">Strg K</kbd>
            </button>
            <button
              className="pressable inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-card shadow-card disabled:opacity-40"
              disabled={accounts.length === 0 || syncing}
              onClick={() => void sync(true)}
              title={syncing ? "Synchronisiere …" : "Synchronisieren"}
              aria-label={syncing ? "Synchronisiere …" : "Synchronisieren"}
            >
              <RefreshCw size={16} className={syncing ? "animate-spin" : undefined} />
            </button>
            <button
              className="hero-card pressable inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold !shadow-lift transition hover:-translate-y-0.5 disabled:opacity-40"
              disabled={accounts.length === 0}
              onClick={() => openComposer()}
            >
              <SquarePen size={16} />
              Neue Mail
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-5 xl:h-[204px] xl:grid-cols-12">
          <section className="hero-card rise-in relative min-h-[204px] overflow-hidden rounded-[22px] px-7 py-5 xl:col-span-7" style={{ "--i": 1 } as CSSProperties}>
            <div className="flex h-full flex-col justify-between">
              <div className="flex items-center gap-2 text-[14px] font-semibold"><Inbox size={17} />Ungelesen</div>
              <div>
                <UnreadNumber value={counts.unread} />
                <div className="mt-1.5 text-[14px] opacity-70">
                  {counts.unread === 0 ? "Keine neuen Mails" : `${unreadToday} neu seit heute Morgen${accountsWithUnread > 0 ? ` · in ${accountsWithUnread} ${accountsWithUnread === 1 ? "Konto" : "Konten"}` : ""}`}
                </div>
              </div>
              <button
                className="pressable inline-flex h-[38px] items-center gap-2 self-start rounded-full bg-[rgb(var(--hero-ink))] px-4 text-[14px] font-bold text-ink shadow-[0_6px_16px_rgb(0_0_0/0.25)] transition hover:-translate-y-0.5"
                onClick={() => void openUnifiedInbox()}
              >
                Jetzt lesen
                <ArrowRight size={15} />
              </button>
            </div>
            {topMail ? (
              <div className="absolute right-[26px] top-[46px] hidden w-[300px] lg:block">
                {unreadMails.length > 2 ? <div className="absolute inset-x-6 top-0 h-20 rounded-2xl bg-card opacity-45 shadow-lift" /> : null}
                {unreadMails.length > 1 ? <div className="absolute inset-x-3 top-3.5 h-20 rounded-2xl bg-card opacity-75 shadow-lift" /> : null}
                <button
                  className="relative mt-[30px] flex w-full flex-col gap-1.5 rounded-2xl bg-card px-4 py-3.5 text-left text-ink shadow-hero transition hover:-translate-y-0.5"
                  onClick={() => void selectEmail(topMail)}
                >
                  <span className="flex w-full items-center gap-2.5">
                    <SenderAvatar address={topMail.sender} name={senderName(topMail.sender)} className="h-8 w-8 text-[12px]" />
                    <span className="min-w-0 flex-1 truncate text-[14px] font-bold">{senderName(topMail.sender)}</span>
                    <time className="shrink-0 text-[12px] font-semibold text-label-2">{formatShortTime(topMail.receivedAt)}</time>
                  </span>
                  <span className="w-full truncate text-[13px] font-semibold">{topMail.subject || "(Kein Betreff)"}</span>
                  <span className="w-full truncate text-[12px] text-label-2">{topMail.preview}</span>
                </button>
              </div>
            ) : null}
          </section>

          <div className="grid grid-cols-2 gap-5 xl:col-span-5">
            <StatTile index={2} label="Heute" value={counts.today} hint="Neue Mails" icon={<CalendarClock size={16} />} tone="petrol" onClick={() => void openUnifiedInbox()} />
            <StatTile index={3} label="Favoriten" value={counts.favorites} hint="Anzeigen" icon={<Star size={16} />} tone="orange" onClick={() => void selectSpecialView("favorites", firstAccountId)} />
            <StatTile index={4} label="Wichtig" value={counts.important} hint="Anzeigen" icon={<AlertCircle size={16} />} tone="coral" onClick={() => void selectSpecialView("important", firstAccountId)} />
            <StatTile index={5} label="Erinnerungen" value={snoozedCount} hint="Als Nächstes" icon={<AlarmClock size={16} />} tone="neutral" onClick={() => void openSnoozed()} />
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          <section className="rise-in flex min-w-0 flex-col gap-2.5 pt-5 xl:col-span-7" style={{ "--i": 6 } as CSSProperties}>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[20px] font-extrabold tracking-[-0.025em]">Neu für dich</h2>
              <button className="text-[13px] font-semibold text-label-2 hover:text-ink" onClick={() => void openUnifiedInbox()}>Alle Posteingänge</button>
            </div>
            {timeline.length === 0 ? (
              <p className="rounded-2xl bg-card py-8 text-center text-[14px] text-label-2 shadow-card">Keine ungelesenen Mails.</p>
            ) : (
              <div className="relative flex flex-col gap-4">
                <span className="absolute bottom-5 left-[74px] top-[30px] w-0.5 rounded-full bg-line" aria-hidden="true" />
                {groups.map((group) => (
                  <div key={group.label} className="flex flex-col gap-4">
                    <div className="ml-16 flex items-center gap-2.5">
                      <span className="font-display text-[16px] font-extrabold">{group.label}</span>
                      <span className="h-px flex-1 bg-line" />
                    </div>
                    {group.emails.map((email) => (
                      <TimelineItem
                        key={email.id}
                        email={email}
                        elevated={email.id === timeline[0]?.id}
                        color={colorOf(email.accountId)}
                        account={accountById.get(email.accountId)}
                        onOpen={() => void selectEmail(email)}
                      />
                    ))}
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="flex min-w-0 flex-col gap-5 xl:col-span-5">
            <section className="rise-in rounded-[18px] bg-card px-5 py-[18px] shadow-card" style={{ "--i": 7 } as CSSProperties}>
              <h2 className="mb-2 font-display text-[20px] font-extrabold tracking-[-0.025em]">Konten</h2>
              {accounts.length === 0 ? <p className="py-2 text-[14px] text-label-2">Noch kein Konto verbunden.</p> : null}
              {accounts.map((account) => {
                const runtime = runtimeByAccount.get(account.id);
                const failed = Boolean(runtime?.lastSyncError);
                const status = failed ? "Fehler bei der Synchronisierung" : runtime?.idleActive ? "Verbunden · Push aktiv" : "Verbunden";
                return (
                  <div key={account.id} className="flex items-center gap-3 py-[9px]">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[14px] font-extrabold text-white shadow-[0_2px_6px_rgb(0_0_0/0.15)]"
                      style={{ backgroundColor: colorOf(account.id) }}
                    >
                      {(account.displayName || account.email).charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">{account.email}</span>
                      <span className="flex items-center gap-1.5 text-[12px] text-label-2">
                        <span className={cn("h-[7px] w-[7px] rounded-full", failed ? "bg-danger" : "bg-[#16A34A]")} />
                        {status}
                      </span>
                    </span>
                    <span className="min-w-7 rounded-full bg-surface px-2 py-0.5 text-center text-[12px] font-extrabold">{unreadByAccount.get(account.id) ?? 0}</span>
                  </div>
                );
              })}
            </section>
            <section className="rise-in rounded-[18px] bg-card px-5 py-[18px] shadow-card" style={{ "--i": 8 } as CSSProperties}>
              <div className="mb-1 flex items-center justify-between">
                <h2 className="font-display text-[20px] font-extrabold tracking-[-0.025em]">Als Nächstes</h2>
                <button className="text-[13px] font-semibold text-label-2 hover:text-ink" onClick={() => void openSnoozed()}>Erinnerungen</button>
              </div>
              {snoozed.length === 0 ? <p className="py-2 text-[14px] text-label-2">Keine Erinnerungen geplant.</p> : null}
              {snoozed.slice(0, 3).map((email) => (
                <button key={email.id} className="flex w-full items-center gap-3 rounded-[10px] py-2 text-left hover:bg-ink/[0.03]" onClick={() => void selectEmail(email)}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-surface text-label-2 shadow-[inset_0_0_0_1px_rgb(var(--line))]"><AlarmClock size={16} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{email.subject || "(Kein Betreff)"}</span>
                    <span className="block truncate text-[12px] text-label-2">{senderName(email.sender)}</span>
                  </span>
                  <span className="shrink-0 text-[12px] font-semibold tabular-nums text-label-2">
                    {email.snoozedUntil ? new Date(email.snoozedUntil).toLocaleString("de-DE", { weekday: "short", hour: "2-digit", minute: "2-digit" }) : ""}
                  </span>
                </button>
              ))}
            </section>
          </div>
        </div>
      </div>
    </section>
  );
}

function UnreadNumber({ value }: { value: number }) {
  const shown = useCountUp(value);
  return <div className="font-display text-[76px] font-extrabold leading-[0.9] tracking-[-0.03em] tabular-nums">{shown}</div>;
}

const TONES = {
  petrol: "bg-[#568A99]/[0.14] text-[#3D6E7D] dark:bg-[#568A99]/25 dark:text-[#8CC3D3]",
  orange: "bg-[#FF914D]/[0.16] text-[#B85A17] dark:bg-[#FF914D]/20 dark:text-[#FFB07F]",
  coral: "bg-[#E85E5E]/[0.14] text-[#B83C3C] dark:bg-[#E85E5E]/[0.22] dark:text-[#FF8C8C]",
  neutral: "bg-ink/[0.06] text-ink"
} as const;

function StatTile({ index, label, value, hint, icon, tone, onClick }: { index: number; label: string; value: number; hint: string; icon: ReactNode; tone: keyof typeof TONES; onClick: () => void }) {
  const shown = useCountUp(value);
  return (
    <button
      className="pressable rise-in flex min-h-[92px] flex-col justify-between rounded-[18px] bg-card px-[18px] py-4 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
      style={{ "--i": index } as CSSProperties}
      onClick={onClick}
    >
      <span className="flex w-full items-center justify-between text-[14px] font-semibold">
        {label}
        <span className={cn("inline-flex h-[30px] w-[30px] items-center justify-center rounded-[9px]", TONES[tone])}>{icon}</span>
      </span>
      <span className="flex w-full items-end justify-between">
        <span className="font-display text-[36px] font-extrabold leading-none tracking-[-0.025em] tabular-nums">{shown}</span>
        <span className="text-[12px] font-semibold text-label-2">{hint}</span>
      </span>
    </button>
  );
}

function TimelineItem({ email, elevated, color, account, onOpen }: { email: Email; elevated: boolean; color: string; account?: Account; onOpen: () => void }) {
  return (
    <div className="flex items-start">
      <div className="w-16 shrink-0 pr-3.5 pt-4 text-right text-[12px] font-bold tabular-nums text-label-2">{formatShortTime(email.receivedAt)}</div>
      <div className="relative w-[22px] shrink-0 self-stretch">
        <span className="absolute left-1.5 top-[18px] h-2.5 w-2.5 rounded-full shadow-[0_0_0_4px_rgb(var(--sheet))]" style={{ backgroundColor: elevated ? color : "rgb(var(--label-3))" }} />
      </div>
      <button
        className={cn(
          "flex min-w-0 flex-1 items-center gap-3 rounded-2xl bg-card px-[18px] py-3 text-left transition hover:-translate-y-0.5",
          elevated ? "translate-x-1.5 shadow-hero hover:translate-x-1.5" : "shadow-card hover:shadow-lift"
        )}
        onClick={onOpen}
      >
        <SenderAvatar address={email.sender} name={senderName(email.sender)} className="h-[38px] w-[38px] text-[13px]" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[14px] font-bold">{senderName(email.sender)}</span>
            {email.hasAttachments ? <Paperclip size={13} className="shrink-0 text-label-2" /> : null}
            {account ? (
              <span className="shrink-0 rounded-full px-[7px] py-px text-[11px] font-bold text-ink/80" style={{ backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)` }}>
                {accountLabel(account)}
              </span>
            ) : null}
          </span>
          <span className="block truncate text-[13px] font-semibold">{email.subject || "(Kein Betreff)"}</span>
          <span className="block truncate text-[12px] text-label-2">{email.preview}</span>
        </span>
      </button>
    </div>
  );
}

function accountLabel(account: Account) {
  const name = account.displayName?.trim();
  if (name && name.toLowerCase() !== account.email.toLowerCase()) return name.split(/\s+/).slice(0, 2).join(" ");
  const domain = account.email.split("@")[1] ?? account.email;
  const base = domain.split(".")[0] ?? domain;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function dayGroup(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Heute";
  if (date.toDateString() === yesterday.toDateString()) return "Gestern";
  return "Früher";
}

function groupByDay(emails: Email[]) {
  const groups: { label: string; emails: Email[] }[] = [];
  for (const email of emails) {
    const label = dayGroup(email.receivedAt);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.emails.push(email);
    else groups.push({ label, emails: [email] });
  }
  return groups;
}

function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 11) return "Guten Morgen";
  if (hour < 18) return "Guten Tag";
  return "Guten Abend";
}

function senderName(sender: string) {
  const name = sender.replace(/<[^>]*>/g, "").replace(/["']/g, "").trim();
  return name || sender.match(/<([^>]+)>/)?.[1] || sender || "Unbekannter Absender";
}

function formatShortTime(value: string) {
  const date = new Date(value);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
}
