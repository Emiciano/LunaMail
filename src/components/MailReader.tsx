import DOMPurify from "dompurify";
import { AlarmClock, Archive, Ban, MailX, Check, ChevronDown, ChevronUp, Download, Forward, Mail, Maximize2, MoreHorizontal, Paperclip, Reply, ReplyAll, Send, ShieldAlert, ShieldCheck, Star, Trash2, UserPlus, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { desktopDialog, openExternalLink } from "../services/desktop";
import { cn } from "../lib/cn";
import { mailService } from "../services/mailService";
import { useMailStore } from "../stores/mailStore";
import { useShallow } from "zustand/react/shallow";
import { SenderAvatar } from "./SenderAvatar";
import { SnoozeMenu } from "./SnoozeMenu";
import { ConfirmDialog } from "./ConfirmDialog";
import type { Email, UnsubscribeInfo } from "../types";

const MAX_HTML_LENGTH = 150_000;
const SAFE_LINK_SCHEME = /^(https:|mailto:|tel:)/i;

export function MailReader() {
  const {
    selectedEmail: currentEmail, emails, settings, contacts, closeEmail, replyToSelected, replyAllToSelected, forwardSelected, archiveSelected, deleteSelected,
    saveContact, updateSettings, toggleFavoriteSelected, markUnreadSelected, snoozeSelected, unsnoozeEmail, openAdjacentEmail, quickReply, openComposer, blockSender, unsubscribeEmail, markNotSpam, markAsSpam
  } = useMailStore(useShallow((state) => ({
    selectedEmail: state.selectedEmail,
    emails: state.emails,
    replyAllToSelected: state.replyAllToSelected,
    toggleFavoriteSelected: state.toggleFavoriteSelected,
    markUnreadSelected: state.markUnreadSelected,
    snoozeSelected: state.snoozeSelected,
    unsnoozeEmail: state.unsnoozeEmail,
    openAdjacentEmail: state.openAdjacentEmail,
    quickReply: state.quickReply,
    blockSender: state.blockSender,
    markNotSpam: state.markNotSpam,
    markAsSpam: state.markAsSpam,
    unsubscribeEmail: state.unsubscribeEmail,
    openComposer: state.openComposer,
    settings: state.settings,
    contacts: state.contacts,
    closeEmail: state.closeEmail,
    replyToSelected: state.replyToSelected,
    forwardSelected: state.forwardSelected,
    archiveSelected: state.archiveSelected,
    deleteSelected: state.deleteSelected,
    saveContact: state.saveContact,
    updateSettings: state.updateSettings
  })));
  // Beim Schließen bleibt die Mail kurz stehen, damit das Modal sichtbar ausblenden kann.
  const [shownEmail, setShownEmail] = useState(currentEmail);
  useEffect(() => {
    if (currentEmail) {
      setShownEmail(currentEmail);
      return;
    }
    const timer = window.setTimeout(() => setShownEmail(undefined), 170);
    return () => window.clearTimeout(timer);
  }, [currentEmail]);
  const selectedEmail = currentEmail ?? shownEmail;
  const closing = !currentEmail;

  // Externe Bilder nur nach ausdrücklichem Klick, und dann nur für diese eine Mail.
  const [imagesAllowedFor, setImagesAllowedFor] = useState<number>();
  // Bei Spam-Verdacht bleiben Bilder und Links immer gesperrt.
  const isSpam = Boolean(selectedEmail?.spam);
  const imagesAllowed = !isSpam && (settings.externalImages === "always" || (selectedEmail !== undefined && imagesAllowedFor === selectedEmail.id));
  const htmlView = useMemo(() => {
    if (!selectedEmail?.bodyHtml || selectedEmail.bodyHtml.length > MAX_HTML_LENGTH) return undefined;
    return sanitizeEmailHtml(selectedEmail.bodyHtml, imagesAllowed, isSpam);
  }, [selectedEmail?.bodyHtml, imagesAllowed, isSpam]);


  const [confirmBlock, setConfirmBlock] = useState(false);
  const position = selectedEmail ? emails.findIndex((email) => email.id === selectedEmail.id) : -1;
  // Richtung fürs Blättern: nächste Mail kommt von unten, vorherige von oben.
  const lastPosition = useRef({ id: selectedEmail?.id, position, direction: 1 });
  if (selectedEmail && lastPosition.current.id !== selectedEmail.id) {
    lastPosition.current = { id: selectedEmail.id, position, direction: position >= lastPosition.current.position ? 1 : -1 };
  }
  const direction = lastPosition.current.direction;

  if (!selectedEmail) return null;

  const bodyFallback = selectedEmail.bodyText || selectedEmail.preview || "";
  const senderContact = parseSender(selectedEmail.sender);
  const senderSaved = Boolean(senderContact.email && contacts.some((contact) => contact.email.toLowerCase() === senderContact.email.toLowerCase()));

  async function openMailLink(url: string) {
    if (!SAFE_LINK_SCHEME.test(url)) return;
    if (url.startsWith("mailto:") || url.startsWith("tel:")) {
      window.location.href = url;
      return;
    }
    try {
      await openExternalLink(url);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }

  const hasHtmlBody = Boolean(htmlView?.document);
  const snoozedUntil = selectedEmail.snoozedUntil && new Date(selectedEmail.snoozedUntil).getTime() > Date.now() ? new Date(selectedEmail.snoozedUntil) : undefined;
  const attachmentCount = selectedEmail.attachments.length;

  return (
    <div className={cn("mail-reader-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-scrim/30 p-4 backdrop-blur-[6px] sm:p-7", closing && "is-closing pointer-events-none")} onClick={closeEmail}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={selectedEmail.subject || "E-Mail"}
        className="mail-reader-panel flex h-full max-h-full w-[min(1480px,max(1080px,80vw),100%)] flex-col overflow-hidden rounded-[20px] bg-sheet shadow-float"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="reader-toolbar flex h-[60px] shrink-0 items-center gap-1 px-4 lg:px-5">
          <div className="flex items-center gap-0.5">
            <button className="reader-icon-button" title="Vorherige Mail (K)" aria-label="Vorherige Mail" disabled={position <= 0} onClick={() => void openAdjacentEmail(-1)}><ChevronUp size={18} /></button>
            <button className="reader-icon-button" title="Nächste Mail (J)" aria-label="Nächste Mail" disabled={position < 0 || position >= emails.length - 1} onClick={() => void openAdjacentEmail(1)}><ChevronDown size={18} /></button>
            {position >= 0 ? <span className="ml-1.5 mr-3 overflow-hidden whitespace-nowrap text-[12px] font-medium tabular-nums text-label-3"><span key={position} className="count-tick">{position + 1}</span> von {emails.length}</span> : null}
          </div>
          <div className="flex min-w-0 items-center gap-1.5">
            <button className="hero-card pressable inline-flex h-9 shrink-0 items-center gap-2 rounded-[10px] px-3.5 text-[13px] font-semibold" title="Antworten (R)" onClick={replyToSelected}><Reply size={15} /> Antworten</button>
            <button className="pressable inline-flex h-9 shrink-0 items-center gap-2 rounded-[10px] bg-card px-3 text-[13px] font-semibold shadow-card hover:shadow-lift" title="Allen antworten (A)" onClick={replyAllToSelected}><ReplyAll size={15} /> Allen</button>
            <button className="pressable inline-flex h-9 shrink-0 items-center gap-2 rounded-[10px] bg-card px-3 text-[13px] font-semibold shadow-card hover:shadow-lift" title="Weiterleiten (F)" onClick={forwardSelected}><Forward size={15} /> Weiterleiten</button>
          </div>
          <div className="ml-auto flex items-center gap-0.5">
            <SnoozeMenu onSnooze={(until) => void snoozeSelected(until)} />
            <button className={cn("reader-icon-button", selectedEmail.isFavorite && "text-flag hover:text-flag")} title={selectedEmail.isFavorite ? "Favorit entfernen (S)" : "Favorit (S)"} aria-label="Favorit" onClick={() => void toggleFavoriteSelected()}>
              <Star key={String(selectedEmail.isFavorite)} size={18} className={selectedEmail.isFavorite ? "pop-in fill-current" : undefined} />
            </button>
            <button className="reader-icon-button" title="Archivieren (E)" aria-label="Archivieren" onClick={() => void archiveSelected()}><Archive size={18} /></button>
            <button className="reader-icon-button reader-icon-danger" title="Löschen (Entf)" aria-label="Löschen" onClick={() => void deleteSelected()}><Trash2 size={18} /></button>
            <MoreMenu
              items={[
                { label: "Als ungelesen markieren", hint: "U", icon: <Mail size={15} />, onSelect: () => void markUnreadSelected() },
                ...(selectedEmail.spam ? [] : [{ label: "Als Spam melden", icon: <ShieldAlert size={15} />, onSelect: () => void markAsSpam(selectedEmail) }]),
                { label: "Absender blockieren", icon: <Ban size={15} />, danger: true, onSelect: () => setConfirmBlock(true) }
              ]}
            />
            <span className="mx-1.5 h-5 w-px bg-line" />
            <button className="reader-icon-button" title="Schließen (Esc)" aria-label="Schließen" onClick={closeEmail}><X size={19} /></button>
          </div>
        </div>

        <article key={selectedEmail.id} data-direction={direction} className="reader-swap flex min-h-0 w-full flex-1 flex-col">
          <header className="shrink-0 px-5 pb-3.5 pt-1 lg:px-6">
            <div className="flex items-center gap-3.5">
              <SenderAvatar address={selectedEmail.sender} name={senderContact.name || selectedEmail.sender} className="h-10 w-10 shrink-0 text-[14px]" />
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-display text-[21px] font-extrabold leading-[26px]" title={selectedEmail.subject || undefined}>{selectedEmail.subject || "(Kein Betreff)"}</h2>
                <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] text-label-2">
                  <span className="shrink-0 font-semibold text-ink">{senderContact.name || senderContact.email || selectedEmail.sender || "Unbekannter Absender"}</span>
                  {senderContact.email ? (
                    <button
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-label-2 transition hover:bg-ink/[0.06] hover:text-ink disabled:cursor-default disabled:text-ink"
                      disabled={senderSaved}
                      title={senderSaved ? "Kontakt ist gespeichert" : "Als Kontakt speichern"}
                      aria-label={senderSaved ? "Kontakt ist gespeichert" : "Als Kontakt speichern"}
                      onClick={() => void saveContact({ name: senderContact.name, email: senderContact.email, isFavorite: false })}
                    >
                      {senderSaved ? <Check size={12} /> : <UserPlus size={12} />}
                    </button>
                  ) : null}
                  <span className="min-w-0 truncate">{senderContact.email && senderContact.name ? `${senderContact.email} · ` : ""}an {selectedEmail.recipients || "mich"}</span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                {selectedEmail.tags.slice(0, 3).map((tag) => (
                  <span key={tag.id} className="hidden items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-[12px] font-medium text-label-2 shadow-card xl:inline-flex">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tag.color }} />
                    {tag.name}
                  </span>
                ))}
                {attachmentCount > 0 ? (
                  <a href="#mail-attachments" className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-[12px] font-semibold text-label-2 shadow-card hover:text-ink">
                    <Paperclip size={13} /> {attachmentCount === 1 ? "1 Anhang" : `${attachmentCount} Anhänge`}
                  </a>
                ) : null}
                <time className="whitespace-nowrap text-[13px] font-medium tabular-nums text-label-2" title={new Date(selectedEmail.receivedAt).toLocaleString("de-DE", { dateStyle: "full", timeStyle: "short" })}>
                  {new Date(selectedEmail.receivedAt).toLocaleString("de-DE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                </time>
              </div>
            </div>
            {snoozedUntil ? (
              <div className="mt-3 flex items-center gap-3 rounded-[10px] bg-card px-3.5 py-2 text-[13px] font-medium text-label-2 shadow-card">
                <AlarmClock size={15} className="shrink-0" />
                <span className="min-w-0 flex-1">Erinnerung am {snoozedUntil.toLocaleString("de-DE", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</span>
                <button className="pressable rounded-[8px] px-2.5 py-1 font-semibold text-ink hover:bg-surface" onClick={() => { void unsnoozeEmail(selectedEmail.id); closeEmail(); }}>Jetzt zurückholen</button>
              </div>
            ) : null}
            {selectedEmail.spam ? (
              <SpamBar
                key={`spam-${selectedEmail.id}`}
                reasons={selectedEmail.spam.reasons}
                onNotSpam={() => void markNotSpam(selectedEmail)}
                onBlock={() => setConfirmBlock(true)}
              />
            ) : null}
            <UnsubscribeBar key={`unsubscribe-${selectedEmail.id}`} email={selectedEmail} senderName={senderContact.name || senderContact.email} onUnsubscribe={unsubscribeEmail} onBlock={blockSender} />
            {selectedEmail.bodyHtml && selectedEmail.bodyHtml.length > MAX_HTML_LENGTH ? (
              <Notice>Sehr große HTML-Mail wird aus Performance-Gründen als Text angezeigt.</Notice>
            ) : null}
            {htmlView?.blockedRemoteImages ? (
              <div className="mt-3 flex flex-wrap items-center gap-3 rounded-[10px] bg-card px-3.5 py-1.5 text-[13px] font-medium text-label-2 shadow-card">
                <span className="min-w-0 flex-1">
                  {htmlView.blockedRemoteImages === 1 ? "1 externes Bild wurde" : `${htmlView.blockedRemoteImages} externe Bilder wurden`} zum Schutz vor Tracking blockiert.
                </span>
                <button className="pressable rounded-[8px] bg-ink px-3 py-1 text-[13px] font-bold text-canvas hover:opacity-90" onClick={() => setImagesAllowedFor(selectedEmail.id)}>
                  Bilder laden
                </button>
                <button className="pressable rounded-[8px] px-2.5 py-1 text-[13px] font-semibold text-ink hover:bg-surface" onClick={() => void updateSettings({ ...settings, externalImages: "always" })}>
                  Immer laden
                </button>
              </div>
            ) : null}
          </header>

          <section className="mx-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[14px] bg-white shadow-card lg:mx-5">
            {hasHtmlBody ? (
              <iframe
                className="h-full min-h-0 w-full flex-1 bg-white"
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                srcDoc={htmlView?.document}
                title={`E-Mail: ${selectedEmail.subject || "Ohne Betreff"}`}
                onLoad={(event) => {
                  const doc = event.currentTarget.contentDocument;
                  if (!doc) return;
                  doc.addEventListener("click", (clickEvent) => {
                    const target = clickEvent.target as HTMLElement | null;
                    const link = target?.closest?.("a[href]") as HTMLAnchorElement | null;
                    const href = link?.href;
                    if (!href) return;
                    clickEvent.preventDefault();
                    void openMailLink(href);
                  });
                }}
              />
            ) : (
              <div className="mail-scroll min-h-0 flex-1 overflow-y-auto bg-card px-7 py-6">
                <pre className="mx-auto max-w-[760px] whitespace-pre-wrap font-sans text-[16px] leading-[26px] text-ink">{bodyFallback}</pre>
              </div>
            )}
          </section>

          {attachmentCount > 0 ? (
            <section id="mail-attachments" className="scrollbar-hidden flex shrink-0 gap-2 overflow-x-auto px-4 pt-3 lg:px-5" aria-label="Anhänge">
              {selectedEmail.attachments.map((attachment) => (
                <button
                  key={attachment.id}
                  className="pressable flex h-11 max-w-[280px] shrink-0 items-center gap-2.5 rounded-[10px] bg-card pl-1.5 pr-3 text-left shadow-card hover:shadow-lift"
                  onClick={() => void downloadAttachment(attachment.id, attachment.fileName)}
                  title={`${attachment.fileName} speichern`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] bg-ink/[0.06] text-[9px] font-extrabold uppercase tracking-wide text-ink/70">
                    {fileExtension(attachment.fileName) || <Paperclip size={14} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold leading-4">{attachment.fileName}</span>
                    <span className="block text-[11px] leading-4 text-label-2">{formatBytes(attachment.size)}</span>
                  </span>
                  <Download size={14} className="shrink-0 text-label-2" />
                </button>
              ))}
            </section>
          ) : null}

          <div className="shrink-0 px-4 pb-4 pt-3 lg:px-5">
            {selectedEmail.spam ? null : (
              <QuickReply
                key={`reply-${selectedEmail.id}`}
                recipient={senderContact.name || senderContact.email || selectedEmail.sender}
                onSend={(text) => quickReply(text)}
                onExpand={(text) => {
                  replyToSelected();
                  const composer = useMailStore.getState().composer;
                  if (composer && text.trim()) openComposer({ ...composer, body: `${text.trim()}${composer.body ?? ""}` });
                }}
              />
            )}
          </div>
        </article>
      </aside>
      {confirmBlock ? (
        <ConfirmDialog
          danger
          icon={<Ban size={20} />}
          title={`${senderContact.name || senderContact.email || "Absender"} blockieren?`}
          message={<>Neue Mails von <strong className="text-ink">{senderContact.email || selectedEmail.sender}</strong> landen direkt im Papierkorb, ohne Benachrichtigung. Vorhandene Mails aus dem Posteingang werden ebenfalls verschoben. Aufheben kannst du das unter Einstellungen → Spam & Blockiert.</>}
          confirmLabel="Blockieren"
          option={senderDomain(senderContact.email || selectedEmail.sender) ? { label: `Ganze Domain blockieren (@${senderDomain(senderContact.email || selectedEmail.sender)})`, defaultChecked: Boolean(selectedEmail.spam) } : undefined}
          onCancel={() => setConfirmBlock(false)}
          onConfirm={(wholeDomain) => {
            setConfirmBlock(false);
            void blockSender(selectedEmail.sender, wholeDomain ? "domain" : "address");
          }}
        />
      ) : null}
    </div>
  );
}

type MoreItem = { label: string; icon: ReactNode; hint?: string; danger?: boolean; onSelect: () => void };

/** „…“-Menü für seltene Aktionen, damit die Leiste ruhig bleibt. */
function MoreMenu({ items }: { items: MoreItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopImmediatePropagation();
        setOpen(false);
      }
    }
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button type="button" className="reader-icon-button" title="Weitere Aktionen" aria-label="Weitere Aktionen" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <MoreHorizontal size={18} />
      </button>
      {open ? (
        <div role="menu" className="menu-enter absolute right-0 top-full z-[80] mt-2 w-[248px] whitespace-nowrap rounded-[12px] border border-line bg-canvas p-1.5 shadow-float">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={cn("pressable flex h-9 w-full items-center gap-2.5 rounded-[8px] px-2.5 text-left text-[14px] font-medium transition-colors", item.danger ? "text-danger hover:bg-danger/10" : "hover:bg-surface")}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.icon}
              <span className="min-w-0 flex-1">{item.label}</span>
              {item.hint ? <span className="text-[12px] text-label-3">{item.hint}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return <div className="mt-3 rounded-[10px] bg-card px-3.5 py-2 text-[13px] font-medium text-label-2 shadow-card">{children}</div>;
}

/** Hinweis wie bei Gmail/Apple Mail: „Newsletter abbestellen“, wenn der Absender eine Abmeldung anbietet. */
function UnsubscribeBar({ email, senderName, onUnsubscribe, onBlock }: {
  email: Email;
  senderName: string;
  onUnsubscribe: (email: Email) => Promise<boolean>;
  onBlock: (sender: string) => Promise<void>;
}) {
  const [info, setInfo] = useState<UnsubscribeInfo>();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void mailService.getUnsubscribeInfo(email.id).then((next) => {
      if (active) setInfo(next);
    }).catch(() => undefined);
    return () => {
      active = false;
    };
  }, [email.id]);

  if (!info || info.method === "none") return null;
  const done = Boolean(email.unsubscribedAt || info.unsubscribedAt);

  return (
    <>
      <div className="mt-3 flex items-center gap-3 rounded-[10px] bg-card px-3.5 py-1.5 text-[13px] font-medium text-label-2 shadow-card">
        <MailX size={15} className="shrink-0" />
        <span className="min-w-0 flex-1">
          {done
            ? `Von diesem Newsletter abgemeldet am ${new Date(email.unsubscribedAt || info.unsubscribedAt || "").toLocaleDateString("de-DE", { day: "numeric", month: "long" })}.`
            : `Diese Mail ist Teil eines Newsletters${info.host ? ` von ${info.host}` : ""}.`}
        </span>
        {done ? null : (
          <button disabled={busy} className="pressable shrink-0 rounded-[8px] bg-ink px-3 py-1 text-[13px] font-bold text-canvas hover:opacity-90 disabled:opacity-50" onClick={() => setConfirming(true)}>
            {busy ? "Melde ab …" : "Abmelden"}
          </button>
        )}
      </div>
      {confirming ? (
        <ConfirmDialog
          icon={<MailX size={20} />}
          title="Newsletter abbestellen?"
          message={info.method === "website"
            ? <>{senderName || "Der Absender"} bietet die Abmeldung nur auf der eigenen Website an. LunaMail öffnet die Seite{info.host ? <> von <strong className="text-ink">{info.host}</strong></> : null} im Browser.</>
            : <>LunaMail meldet dich direkt bei {senderName || "dem Absender"} ab{info.method === "mailto" ? " (per Abmelde-Mail)" : ""}. Du musst dafür keine Website öffnen.</>}
          confirmLabel={info.method === "website" ? "Seite öffnen" : "Abmelden"}
          option={{ label: "Absender zusätzlich blockieren" }}
          onCancel={() => setConfirming(false)}
          onConfirm={(alsoBlock) => {
            setConfirming(false);
            setBusy(true);
            void onUnsubscribe(email)
              .then(() => (alsoBlock ? onBlock(email.sender) : undefined))
              .finally(() => setBusy(false));
          }}
        />
      ) : null}
    </>
  );
}

/** Schnellantwort direkt unter der Mail; Strg+Enter sendet, mit „Senden rückgängig“. */
function QuickReply({ recipient, onSend, onExpand }: { recipient: string; onSend: (text: string) => Promise<void>; onExpand: (text: string) => void }) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const expanded = focused || text.length > 0;

  async function send() {
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      await onSend(text);
      setText("");
      ref.current?.blur();
    } finally {
      setSending(false);
    }
  }

  return (
    <section className={cn("rounded-[14px] bg-card transition-shadow", expanded ? "shadow-lift ring-1 ring-ink/10" : "shadow-card")}>
      <textarea
        ref={ref}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            void send();
          } else if (event.key === "Escape") {
            event.currentTarget.blur();
          }
        }}
        rows={expanded ? 3 : 1}
        placeholder={`Antwort an ${recipient} …`}
        className="block w-full resize-none bg-transparent px-4 py-2.5 text-[14px] leading-6 text-ink outline-none focus-visible:outline-none placeholder:text-label-3"
      />
      {expanded ? (
        <div className="flex items-center justify-between gap-3 px-3 pb-3">
          <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] font-semibold text-label-2 hover:bg-surface hover:text-ink" onMouseDown={(event) => event.preventDefault()} onClick={() => onExpand(text)}>
            <Maximize2 size={14} /> Im Editor öffnen
          </button>
          <div className="flex items-center gap-2">
            <span className="hidden text-[12px] text-label-3 sm:inline">Strg + Enter</span>
            <button type="button" disabled={!text.trim() || sending} className="accent-primary pressable inline-flex h-9 items-center gap-2 rounded-[10px] px-4 text-[14px] font-bold disabled:opacity-30" onMouseDown={(event) => event.preventDefault()} onClick={() => void send()}>
              <Send size={15} /> Senden
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function fileExtension(name: string) {
  const ext = name.includes(".") ? name.split(".").pop() ?? "" : "";
  return ext.length > 0 && ext.length <= 4 ? ext : "";
}

async function downloadAttachment(attachmentId: number, fileName: string) {
  const destinationPath = await desktopDialog.save({ defaultPath: fileName });
  if (!destinationPath) return;
  await mailService.downloadAttachment(attachmentId, destinationPath);
}

/** Registrierbare Domain des Absenders, z. B. „s.sellluna.com“ → „sellluna.com“. */
function senderDomain(sender: string) {
  const address = sender.match(/<([^<>\s]+@[^<>\s]+)>/)?.[1] ?? sender.match(/[^\s<>"',;]+@[^\s<>"',;]+/)?.[0] ?? "";
  const labels = (address.split("@")[1] ?? "").toLowerCase().split(".").filter(Boolean);
  if (labels.length < 2) return "";
  const take = labels.length > 2 && labels[labels.length - 1].length === 2 && ["co", "com", "net", "org", "gov", "ac", "edu", "or", "ne", "go"].includes(labels[labels.length - 2]) ? 3 : 2;
  return labels.slice(-take).join(".");
}

function SpamBar({ reasons, onNotSpam, onBlock }: { reasons: string[]; onNotSpam: () => void; onBlock: () => void }) {
  return (
    <div className="view-enter mt-3 flex items-start gap-3 rounded-[12px] border border-danger/25 bg-danger/[0.06] px-4 py-2.5">
      <span className="pop-in mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-danger/10 text-danger"><ShieldAlert size={17} /></span>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold text-ink">Vom Spam-Schutz aussortiert</div>
        <div className="mt-0.5 text-[13px] leading-5 text-label-2">
          {reasons.length ? `${reasons.join(" · ")}.` : "Diese Mail wirkt verdächtig."} Links und Bilder sind zu deinem Schutz gesperrt.
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button className="pressable inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-canvas px-3 text-[13px] font-semibold text-ink shadow-[0_0_0_1px_rgb(var(--line))] hover:bg-surface" onClick={onNotSpam}>
          <ShieldCheck size={15} /> Kein Spam
        </button>
        <button className="pressable inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-danger px-3 text-[13px] font-semibold text-white hover:bg-danger/90" onClick={onBlock}>
          <Ban size={14} /> Blockieren
        </button>
      </div>
    </div>
  );
}

function sanitizeEmailHtml(rawHtml: string, allowExternalImages: boolean, disableLinks = false): { document: string; blockedRemoteImages: number } {
  const clean = DOMPurify.sanitize(rawHtml, {
    WHOLE_DOCUMENT: true,
    FORBID_TAGS: ["script", "iframe", "object", "embed", "form", "link", "meta", "base"],
    FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover", "srcdoc"],
    ADD_ATTR: ["target", "rel"]
  });
  const doc = new DOMParser().parseFromString(clean, "text/html");
  let blockedRemoteImages = 0;

  for (const link of doc.querySelectorAll("a[href]")) {
    const href = (link.getAttribute("href") ?? "").trim();
    if (disableLinks || !SAFE_LINK_SCHEME.test(href)) {
      link.removeAttribute("href");
      continue;
    }
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener noreferrer");
  }

  for (const element of doc.body.querySelectorAll("*")) {
    for (const attribute of [...element.attributes]) {
      if (/^on/i.test(attribute.name)) element.removeAttribute(attribute.name);
    }
  }

  if (!allowExternalImages) {
    const remoteCssUrl = /url\(\s*(['"]?)https?:\/\/.*?\1\s*\)/gi;
    for (const element of doc.body.querySelectorAll("*")) {
      for (const attr of ["src", "srcset", "poster", "background", "data", "xlink:href"]) {
        const value = element.getAttribute(attr);
        if (!value) continue;
        if (/https?:\/\//i.test(value)) {
          element.removeAttribute(attr);
          blockedRemoteImages += 1;
        }
      }
      const inlineStyle = element.getAttribute("style");
      if (inlineStyle && remoteCssUrl.test(inlineStyle)) {
        element.setAttribute("style", inlineStyle.replace(remoteCssUrl, "none"));
        blockedRemoteImages += 1;
      }
      remoteCssUrl.lastIndex = 0;
    }
    for (const style of doc.querySelectorAll("style")) {
      const css = style.textContent ?? "";
      const matches = css.match(remoteCssUrl);
      if (matches?.length) {
        style.textContent = css.replace(remoteCssUrl, "none");
        blockedRemoteImages += matches.length;
      }
      remoteCssUrl.lastIndex = 0;
    }
  }

  const safetyStyle = doc.createElement("style");
  safetyStyle.textContent = `
    html { color-scheme: light only !important; background: #fff; }
    * { scrollbar-width: none; -ms-overflow-style: none; }
    *::-webkit-scrollbar { display: none; }
    body {
      box-sizing: border-box;
      margin: 0 auto;
      min-height: 100%;
      max-width: 920px;
      padding: clamp(18px, 3vw, 34px);
      overflow-wrap: anywhere;
      background: #fff;
      color: #17202a;
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 16px;
      line-height: 1.65;
    }
    a { color: #0b63ce; text-decoration-thickness: 1px; text-underline-offset: 2px; }
    img { max-width: 100%; height: auto; }
    table { max-width: 100%; }
    p { margin-block: 0.75em; }
    @media (max-width: 640px) {
      body { padding: 16px; font-size: 15px; }
      table { width: 100% !important; }
    }
  `;
  doc.head.appendChild(safetyStyle);

  return { document: `<!doctype html>${doc.documentElement.outerHTML}`, blockedRemoteImages };
}

function parseSender(value: string): { name: string; email: string } {
  const match = value.match(/^(.*?)\s*<([^<>@\s]+@[^<>@\s]+)>$/);
  if (match) {
    return {
      name: match[1].trim().replace(/^["']|["']$/g, ""),
      email: match[2].trim()
    };
  }
  const email = value.match(/[^\s<>]+@[^\s<>]+/)?.[0] ?? "";
  return { name: email ? value.replace(email, "").replace(/[<>"']/g, "").trim() : "", email };
}

function formatBytes(value: number): string {
  if (value <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let current = value;
  let unit = 0;
  while (current >= 1024 && unit < units.length - 1) {
    current /= 1024;
    unit += 1;
  }
  return `${current.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}
