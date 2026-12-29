"use client";
import { displayOwner } from "@/lib/desk";
import { DatePicker } from "@/components/ui/DatePicker";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { History, X } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { type Account } from "@/lib/accounts";
import { stateOf, ticketStatus, type Chat } from "@/lib/desk";
import { canRestore } from "@/lib/creditRestoration";
import {checkRef,errorMessage} from "@/lib/desk";
import { act, useDesk } from "@/lib/deskClient";
import { topics } from "@/lib/supportTopics";
import { useTickets, type ThreadMsg } from "@/lib/ticketsStore";
import {
  transactionTime,
  useAccountRecords,
  useTransactions,
} from "@/lib/transactionsStore";
import { accountId, opened, stamp, useClock } from "@/lib/workspace";
import { MaintenanceSummary } from "./AccountContext";

function Messages({ messages }: { messages: ThreadMsg[] }) {
  return (
    <details>
      <summary className="text-link cursor-pointer">
        Messages ({messages.length})
      </summary>
      {messages.map((m) => (
        <div key={m.id} className="mt-2 rounded-xl bg-white p-3">
          <small>
            {m.sender === "agent" ? displayOwner(m.author) : m.author} · {m.at ? stamp(m.at) : m.time}
          </small>
          <p className="whitespace-pre-wrap">{m.text}</p>
          {m.attachment && (
            <div className="mt-1 stack gap-1">
              {m.attachment.url.startsWith("data:image/") && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={m.attachment.url}
                  alt={m.attachment.originalName || m.attachment.name}
                  className="max-h-36 max-w-full rounded-lg border border-[#e6edf4] object-contain"
                />
              )}
              {m.attachment.url.startsWith("data:application/pdf") && (
                <details>
                  <summary className="text-link cursor-pointer">
                    Preview PDF
                  </summary>
                  <iframe
                    src={m.attachment.url}
                    title={m.attachment.originalName || m.attachment.name}
                    className="mt-1 h-64 w-full rounded-lg border border-[#e6edf4] bg-white"
                  />
                </details>
              )}
              <a
                className="text-link"
                download={m.attachment.originalName || m.attachment.name}
                href={m.attachment.url}
              >
                Download · {m.attachment.originalName || m.attachment.name}
              </a>
            </div>
          )}
        </div>
      ))}
    </details>
  );
}

export function AccountHistory({
  account,
  current,caseId,
}: {
  account: Account;
  current?: Chat;caseId?:string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="text-link inline-flex items-center gap-1"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <History size={15} aria-hidden /> View history
      </button>
      {open && (
        <HistoryDialog
          account={account}
          current={current} caseId={caseId}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function HistoryDialog({
  account,
  current,
  caseId,
  close,
}: {
  account: Account;
  current?: Chat;
  caseId?: string;
  close: () => void;
}) {
  const desk = useDesk(),
    now = useClock();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const backUrl = encodeURIComponent(
    pathname + (searchParams.toString() ? "?" + searchParams.toString() : ""),
  );
  const [query,search]=useState(""),[period,periodSet]=useState(""),[from,setFrom]=useState(""),[to,setTo]=useState(""),[message,status]=useState("");
  const match=(...values:unknown[])=>values.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const within=(at:number)=>period==="custom"?(!from||at>=Date.parse(from+"T00:00:00+05:30"))&&(!to||at<=Date.parse(to+"T23:59:59+05:30")):!period||at>=now-Number(period)*86400000;
  const chats = desk.chats
    .filter((c) => c.account === account.id)
    .sort(
      (a, b) =>
        (b.messages.at(-1)?.at || b.opened) -
        (a.messages.at(-1)?.at || a.opened),
    );
  const allTickets = useTickets()
    .filter((t) => accountId(t) === account.id)
    .sort((a, b) => (b.updated || opened(b)) - (a.updated || opened(a)));
  const tickets=allTickets.filter(t=>within(t.updated||opened(t))&&match(t.issue,t.id,t.reference,t.status,t.outcome,t.investigation,t.txnId));
  const ledger=useTransactions().filter(t=>t.userId===account.id);
  const accountRecords = useAccountRecords().filter(r => r.account === account.id);
  const entries = ledger
    .map(t => ({
      ...t,
      records: accountRecords.filter(r =>
        [r.id, ...(r.refs || [])].some(ref => ref === t.txnId || (t.utr && ref === t.utr))
      ),
    }));
  const linkedRecords = new Set(entries.flatMap(t => t.records));
  const standalone = accountRecords.filter(r => !linkedRecords.has(r) &&
    match(r.title, r.id, topics[r.topic].label, ...r.details, ...(r.refs || [])));
  const transactions = entries
    .filter(t => within(t.restoration?.at || transactionTime(t)))
    .filter(t => match(
      t.txnId, t.utr, t.notes, t.creditsAmount, t.type, t.restoration?.reference,
      t.restoration?.reason,
      ...t.records.flatMap(r => [r.title, r.id, ...r.details, ...(r.refs || [])]),
    ));
  const threads=chats.filter(c=>within(c.messages.at(-1)?.at||c.opened)&&match(c.id,c.reference,topics[c.topic].label,...c.messages.map(m=>m.text)));
  const timeline=[
    ...threads.map(c=>({at:c.opened,title:"Chat · "+topics[c.topic].label,detail:c.messages[0]?.text,href:"/conversations?id="+encodeURIComponent(c.id)})),
    ...tickets.map(t=>({at:t.updated||opened(t),title:t.id+" · "+t.status,detail:t.issue,href:"/tickets/"+encodeURIComponent(t.id)+"?back="+backUrl})),
    ...transactions.map(t=>({at:transactionTime(t),title:t.txnId+" · "+t.amount,detail:t.type+" · "+t.status,href:"/transactions/"+encodeURIComponent(t.txnId)+"?back="+backUrl})),
    ...transactions.flatMap(t=>t.restoration?[{at:t.restoration.at,title:t.txnId+" · Credits restored",detail:t.restoration.reason,href:"/transactions/"+encodeURIComponent(t.txnId)+"?back="+backUrl}]:[])
  ].filter(x=>within(x.at)).sort((a,b)=>b.at-a.at);
  function linkEvidence(reference:string){
    if(!current||current.closed||allTickets.some(t=>t.chatId===current.id)||checkRef(account.id,current.topic,reference,desk.version===-1))return null;
    return <button type="button" className="text-link text-left" disabled={current.reference===reference} onClick={async()=>{
      try{await act("attach",current.id,{reference});status(reference+" linked to the chat.")}catch(e){status(errorMessage(e))}
    }}>{current.reference===reference?"Linked to chat":"Link to current chat"}</button>
  }
  const openCount = allTickets.filter(t => t.stage !== "closed").length;
  const grantCount = ledger.filter(canRestore).length;
  const tabs = {
    Chats: threads.length, Timeline:timeline.length,
    Tickets: tickets.length,
    Transactions: transactions.length,
  };
  const [expandedTxn, setExpandedTxn] = useState<string | null>(null);
  const [tab, select] = useState<keyof typeof tabs>("Chats");
  return (
    <Modal
      open
      title="Account history"
      onClose={close}
      maxWidthClass={tab === "Transactions" ? "history-wide" : "max-w-[700px]"}
    >
      <div className="flex max-h-[90dvh] flex-col max-sm:overflow-y-auto text-sm [overflow-wrap:anywhere]">
        <header className="grid gap-3 border-b border-[#e6edf4] p-5">
          <div className="row between">
            <h2>Account history</h2>
            <button
              className="secondary"
              type="button"
              onClick={close}
              aria-label="Close history"
            >
              <X size={17} />
            </button>
          </div>
          <div>
            <strong>
              {account.name} · {account.role}
            </strong>
            <p>
              {openCount} open {openCount === 1 ? "ticket" : "tickets"} ·{" "}
              {grantCount} eligible {grantCount === 1 ? "grant" : "grants"}
              {chats[0] && " · Last contact " + stamp(chats[0].messages.at(-1)?.at || chats[0].opened)}
            </p>
            <p className="muted">
              {account.id} · KYC {account.kyc}
            </p>
          </div>
          <div className="row" role="group" aria-label="History sections">
            {(Object.keys(tabs) as (keyof typeof tabs)[]).map((label) => (
              <button
                type="button"
                key={label}
                className={
                  (tab === label ? "primary" : "secondary") + " btn-compact"
                }
                aria-pressed={tab === label}
                onClick={() => select(label)}
              >
                {label} ({tabs[label]})
              </button>
            ))}
          </div>
        </header>
        <section
          className="stack overflow-y-auto p-5"
          key={tab}
          aria-label={tab}
        >
          <div className="row history-filters"><input className="control" aria-label="Search account history" placeholder="Search account history" value={query} onChange={e=>search(e.target.value)}/>
          <select className="control" aria-label="History period" value={period} onChange={e=>periodSet(e.target.value)}><option value="">All dates</option>{[7,30,90].map(n=><option key={n} value={n}>Last {n} days</option>)}<option value="custom">Custom range</option></select>
          {period === "custom" && <>
            <DatePicker label="From" max={to} value={from} onChange={setFrom} />
            <DatePicker label="To" min={from} value={to} onChange={setTo} />
          </>}
          </div>
          {message&&<p role="status">{message}</p>}
          {tab==="Timeline" && timeline.map((x,i)=>(
            <Link href={x.href} className="detail detail-link" key={i}>
              <small>{stamp(x.at)}</small>
              <strong>{x.title} ↗</strong>
              <span>{x.detail}</span>
            </Link>
          ))}
          {desk.error && <p role="alert">{desk.error}</p>}
          <small>
            {desk.version === -1
              ? "Sample history · changes stay in this tab"
              : "Account records and wallet entries use sample data"}
          </small>
          {!tabs[tab] && (
            <p>No {tab.toLowerCase()} match this view.</p>
          )}
          {tab === "Chats" &&
            threads.map((c) => {
              const ticket = tickets.find((t) => t.chatId === c.id);
              return (
                <article className="detail" key={c.id}>
                  <div className="row between">
                    <strong>{topics[c.topic].label}</strong>
                    <span className="tag">{stateOf(c, ticket)}</span>
                  </div>
                  <small>
                    {stamp(c.opened)} · {displayOwner(c.owner)} ·{" "}
                    {c.id === current?.id ? "Current chat" : c.id}
                  </small>
                  <p>{c.messages[0]?.text}</p>
                  {c.history?.map((h, i) => (
                    <p key={i}>
                      {stamp(h.closed)} · {displayOwner(h.agent)} ·{" "}
                      {h.resolution || h.outcome}
                    </p>
                  ))}
                  {c.outcome && <p>{c.outcome}</p>}
                  <Messages messages={c.messages} />
                  {c.id !== current?.id && (
                    <Link
                      className="text-link"
                      href={"/conversations?id=" + encodeURIComponent(c.id)}
                    >
                      Open chat ↗
                    </Link>
                  )}
                </article>
              );
            })}
          {tab === "Tickets" &&
            tickets.map((t) => (
              <article className="detail" key={t.id}>
                <div className="row between">
                  <Link
                    className="text-link"
                    href={"/tickets/" + t.id + "?back=" + backUrl}
                  >
                    {t.id} ↗
                  </Link>
                  <span className="tag">
                    {ticketStatus(
                      t,
                      chats.find((c) => c.id === t.chatId),
                    )}
                  </span>
                </div>
                <strong>{t.issue}</strong>
                <small>
                  {t.opened ? stamp(t.opened) : t.createdAt} ·{" "}
                  {displayOwner(t.owner)}
                </small>
                {t.reference && <p>Reference · {t.reference}</p>}
                {t.investigation && <p>{t.investigation}</p>}
                {t.outcome && <p>{t.outcome}</p>}
                {t.messages.length > 0 && <Messages messages={t.messages} />}
              </article>
            ))}
          {tab === "Transactions" && transactions.length > 0 && (
            <div className="overflow-x-auto shrink-0 rounded-xl border border-[#e4ecf4]" tabIndex={0} role="region" aria-label="Transaction history">
              <table className="history-transactions" aria-label="Account transactions">
                <thead>
                  <tr>
                    <th scope="col">Transaction &amp; date</th>
                    <th scope="col">Type &amp; amount</th>
                    <th scope="col">Status &amp; credits</th>
                    <th scope="col">Transaction reason</th>
                    <th scope="col">Linked record</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map(t => (
                    <tr key={t.txnId} className={expandedTxn === t.txnId ? "expanded" : undefined}>
                      <th scope="row">
                        <Link className="text-link" href={"/transactions/" + encodeURIComponent(t.txnId) + "?back=" + backUrl + ((caseId || current?.id) ? "&case=" + encodeURIComponent(caseId || current!.id) : "")}>
                          {t.txnId} ↗
                        </Link>
                        <small>{t.timestamp}</small>
                        <button type="button" className="txn-toggle text-link"
                          aria-expanded={expandedTxn === t.txnId}
                          aria-label={`Details for ${t.txnId}`}
                          onClick={() => setExpandedTxn(expandedTxn === t.txnId ? null : t.txnId)}>
                          {expandedTxn === t.txnId ? "Hide details ↑" : "View details ↓"}
                        </button>
                        <div className="txn-extra">{linkEvidence(t.txnId)}</div>
                      </th>
                      <td>
                        {t.type}
                        <strong className="block mt-1 tabular-nums">{t.amount}</strong>
                      </td>
                      <td>
                        <span className={`tag inline-block ${t.status === "Successful" ? "ok" : t.status === "Failed" ? "urgent" : "warn"}`}>
                          {t.status}
                        </span>
                        {t.creditsStatus !== "N/A" && (
                          <small>{t.creditsAmount} credits · {t.creditsStatus}</small>
                        )}
                      </td>
                      <td className="txn-extra"><strong className="txn-label">Transaction reason</strong>{t.notes || t.type}</td>
                      <td className="txn-extra">
                        <strong className="txn-label">Linked record</strong>
                        {!t.records.length && <span className="muted">—</span>}
                        {t.records.map(r => (
                          <details key={r.id}>
                            <summary className="text-link">{r.id}
                              {r.title !== t.notes && <small>{r.title}</small>}
                            </summary>
                            <div className="grid gap-1 py-2">
                              {r.details.map(line => <p key={line}>{line}</p>)}
                              {r.refs?.filter(ref => ref !== t.txnId).map(ref => (
                                <small key={ref}>{ref}</small>
                              ))}
                              {r.payment && <MaintenanceSummary record={r} link={false} />}
                              {r.id !== t.txnId && linkEvidence(r.id)}
                            </div>
                          </details>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {tab === "Transactions" && standalone.length > 0 && (
            <details className="detail" open={!!query.trim()}>
              <summary className="text-link">Records without a linked transaction ({standalone.length})</summary>
              {period && <small>These records have no transaction date. Only the search filter applies.</small>}
              {standalone.map(r => (
                <article key={r.id} className="grid gap-1 border-t border-[#e4ecf4] py-3">
                  <small>{topics[r.topic].label} · {r.id}</small>
                  <strong>{r.title}</strong>
                  {r.details.map(line => <p key={line}>{line}</p>)}
                  {!!r.refs?.length && <small>{r.refs.join(" · ")}</small>}
                  {linkEvidence(r.id)}
                </article>
              ))}
            </details>
          )}
        </section>
      </div>
    </Modal>
  );
}
