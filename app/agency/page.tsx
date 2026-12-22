"use client";
import { useState, useEffect, FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { sumMoney, expired } from "@/lib/proposals";
import type { Proposal } from "@/lib/types";
import Link from "next/link";

const tabs = [
  "Inquiries",
  "Clients",
  "Bookings",
  "Suppliers",
  "Reminders",
  "Reports",
];
type Contact = {
  name: string;
  email: string;
  phone?: string;
  message?: string;
  destination?: string;
  due?: string;
};
type Entry = { id: string; kind: string; data: Contact; created_at: string };
async function api(path: string, method = "GET", data?: unknown) {
  const response = await fetch(path, {
    method,
    body: JSON.stringify(data),
    headers: { "Content-Type": "application/json" },
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || "Unable to complete this action.");
  return result;
}
const today = () => new Date().toISOString().slice(0, 10);
export default function Agency() {
  const [tab, setTab] = useState(tabs[0]);
  const [records, setRecords] = useState<Entry[]>([]);
  const [quotes, setQuotes] = useState<Proposal[]>([]);
  const [warning, setWarning] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [query, setQuery] = useState("");
  async function load() {
    const [data, proposals] = await Promise.all([
      api("/api/agency"),
      api("/api/proposals"),
    ]);
    setRecords(data.records);
    setQuotes(proposals);
    setWarning(
      [
        !data.emailReady && "Proposal and recovery emails need configuration.",
        !data.inboxReady && "Inquiries are stored here without email alerts.",
      ]
        .filter(Boolean)
        .join(" "),
    );
  }
  useEffect(() => {
    const requested = new URLSearchParams(location.search).get("tab");
    if (requested && tabs.includes(requested)) setTab(requested);
    load()
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  }, []);
  async function save(event: FormEvent<HTMLFormElement>, p?: Proposal) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError("");
    try {
      if (p)
        await api("/api/proposals/" + p.id + "/manage", "PATCH", {
          revision: p.revision ?? 0,
          action: p.booking ? "payment" : "book",
          payment: { ...data, amount: Number(data.amount) },
        });
      else
        await api("/api/agency", "POST", { kind: tab.slice(0, -1), ...data });
      form.reset();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed.");
    } finally {
      setBusy(false);
    }
  }
  const clients = new Map<string, Contact>();
  for (const p of [...quotes].reverse())
    clients.set(p.clientEmail.toLowerCase(), {
      name: p.clientName,
      email: p.clientEmail,
      phone: p.clientPhone,
    });
  for (const r of [...records].reverse())
    if (r.kind === "Client") clients.set(r.data.email.toLowerCase(), r.data);
  const contacts =
    tab === "Clients"
      ? Array.from(clients.values())
      : records
          .filter(
            (r) =>
              r.kind === (tab === "Inquiries" ? "Inquiry" : tab.slice(0, -1)),
          )
          .map((r) => ({ ...r.data, received: r.created_at }));
  const visible = contacts
    .filter((c) =>
      [c.name, c.email, c.destination, c.phone, c.message]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .sort((a, b) => (a.due ?? "").localeCompare(b.due ?? ""));
  const approved = quotes.filter((p) => p.status === "Approved");
  const bookings = approved.filter((p) => p.booking);
  const sent = quotes.filter((p) => p.status !== "Draft");
  return (
    <AppShell
      title="Agency desk"
      subtitle="Manage your client relationships, confirmed trips and payments."
    >
      <div className="desk">
        <nav className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              className={
                "rounded-lg px-4 py-2 " +
                (tab === t ? "bg-slate-900 text-white" : "border bg-white")
              }
              onClick={() => {
                setTab(t);
                setQuery("");
                setError("");
              }}
            >
              {t}
            </button>
          ))}
        </nav>
        {warning && (
          <p className="rounded-lg bg-amber-50 p-3 text-amber-900">{warning}</p>
        )}
        {busy && <p role="status">Updating workspace…</p>}
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        {["Clients", "Suppliers", "Reminders"].includes(tab) && (
          <article>
            <h2>Add {tab.slice(0, -1).toLowerCase()}</h2>
            <form key={tab} onSubmit={(e) => save(e)}>
              <input
                name="name"
                placeholder={tab === "Reminders" ? "Task" : "Name"}
                aria-label="Name or task"
                required
              />
              <input
                name="email"
                type="email"
                aria-label="Email"
                placeholder="Email"
                required={tab !== "Reminders"}
              />
              <input name="phone" aria-label="Phone" placeholder="Phone" />
              <input
                name="message"
                aria-label="Internal notes"
                placeholder="Internal notes"
              />
              <input
                name="due"
                type="date"
                aria-label="Due date"
                hidden={tab !== "Reminders"}
                required={tab === "Reminders"}
              />
              <button type="submit" disabled={busy}>
                Save
              </button>
            </form>
          </article>
        )}
        {tab === "Reminders" && (
          <article>
            <h2>Follow up</h2>
            {quotes
              .filter(
                (p) => p.status === "Sent" || p.status === "Changes Requested",
              )
              .map((p) => (
                <p key={p.id}>
                  <Link
                    className="underline"
                    href={"/proposals?q=" + encodeURIComponent(p.clientEmail)}
                  >
                    {p.clientName}
                  </Link>{" "}
                  · {expired(p) ? "Expired" : p.status}{" "}
                  {p.expiresOn && " · " + p.expiresOn}
                </p>
              ))}
          </article>
        )}
        {tab !== "Reports" && tab !== "Bookings" && (
          <>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={"Search " + tab.toLowerCase()}
              aria-label="Search records"
            />
            {!busy && !visible.length && (
              <article>No matching {tab.toLowerCase()} yet.</article>
            )}
            <div className="grid gap-4 xl:grid-cols-2">
              {visible.map((c, i) => (
                <article key={i}>
                  <h2>
                    {c.name} {c.destination && " · " + c.destination}
                  </h2>
                  {c.due && (
                    <p className={c.due <= today() ? "text-amber-800" : ""}>
                      Due {c.due}
                    </p>
                  )}
                  {"received" in c && (
                    <p className="text-xs text-slate-500">
                      {String(c.received).slice(0, 10)}
                    </p>
                  )}
                  <a className="underline" href={"mailto:" + c.email}>
                    {c.email}
                  </a>{" "}
                  {c.phone}
                  <p className="my-3 whitespace-pre-line">{c.message}</p>
                  {["Clients", "Inquiries"].includes(tab) && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        className="tool"
                        onClick={() => {
                          sessionStorage.setItem(
                            "chaptech-lead",
                            JSON.stringify(c),
                          );
                          location.assign("/builder");
                        }}
                      >
                        Create proposal
                      </button>
                      <Link
                        className="tool"
                        href={"/proposals?q=" + encodeURIComponent(c.email)}
                      >
                        Travel history
                      </Link>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </>
        )}
        {tab === "Bookings" && (
          <>
            {!busy && !approved.length && (
              <article>
                Approved proposals will appear here for booking.
              </article>
            )}
            {approved.map((p) => {
              const paid = sumMoney(p.booking?.payments ?? []);
              const balance = Number((p.totalPrice - paid).toFixed(2));
              return (
                <article key={p.id}>
                  <h2>
                    {p.clientName} ·{" "}
                    {p.destinations.map((d) => d.name).join(", ")}
                  </h2>
                  <p>
                    {p.startDate} — {p.endDate} · {p.currency}{" "}
                    {p.totalPrice.toFixed(2)}
                  </p>
                  {p.booking && (
                    <>
                      <p className="my-3 font-semibold">
                        Paid {paid.toFixed(2)} · Outstanding{" "}
                        {balance.toFixed(2)}
                      </p>
                      {p.booking.payments.map((entry) => (
                        <p key={entry.reference}>
                          {entry.date} · {entry.reference} ·{" "}
                          {entry.amount.toFixed(2)}
                        </p>
                      ))}
                      <a
                        className="tool my-3"
                        href={"/api/proposals/" + p.id + "/pdf?invoice"}
                      >
                        Download invoice
                      </a>
                    </>
                  )}
                  {(!p.booking || balance > 0) && (
                    <form onSubmit={(e) => save(e, p)}>
                      {p.booking && (
                        <>
                          <input
                            name="date"
                            aria-label="Payment date"
                            type="date"
                            required
                            defaultValue={today()}
                            max={today()}
                          />
                          <input
                            name="reference"
                            required
                            aria-label="Payment reference"
                            placeholder="Unique reference"
                          />
                          <input
                            type="number"
                            min=".01"
                            max={balance}
                            step=".01"
                            name="amount"
                            required
                            placeholder="Amount"
                            aria-label="Payment amount"
                          />
                        </>
                      )}
                      <button type="submit" disabled={busy}>
                        {p.booking ? "Record payment" : "Confirm booking"}
                      </button>
                    </form>
                  )}
                </article>
              );
            })}
          </>
        )}
        {tab === "Reports" && (
          <>
            <article>
              <h2>Proposal conversion</h2>
              {approved.length} approvals from {sent.length} shared proposals ·{" "}
              {sent.length
                ? Math.round((approved.length * 100) / sent.length) + "%"
                : "—"}{" "}
              · {bookings.length} bookings
            </article>
            {Array.from(new Set(bookings.map((p) => p.currency))).map(
              (code) => {
                const group = bookings.filter((p) => p.currency === code);
                const total = group.reduce((s, p) => s + p.totalPrice, 0);
                const paid = sumMoney(
                  group.flatMap((p) => p.booking!.payments),
                );
                return (
                  <article key={code}>
                    <h2>
                      {code} · {group.length} bookings
                    </h2>
                    <p>
                      Booked {total.toFixed(2)} · Received {paid.toFixed(2)} ·
                      Outstanding {(total - paid).toFixed(2)}
                    </p>
                    <p>
                      Gross profit{" "}
                      {group.every((p) => p.supplierCost !== undefined)
                        ? (
                            total -
                            group.reduce((s, p) => s + p.supplierCost!, 0)
                          ).toFixed(2)
                        : "unavailable until all costs are provided"}
                    </p>
                  </article>
                );
              },
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
