"use client";

import { TravelImage } from "@/components/travel-image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CirclePlus,
  ClipboardList,
  Compass,
  Hotel,
  Minus,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import type { Destination, Proposal } from "@/lib/types";

import {
  currencies,
  fields,
  renumber,
  sumMoney,
  toggleDays,
  canEdit,
} from "@/lib/proposals";
type PricingItem = { name: string; amount: number };
type AgendaItem = {
  day: number;
  title: string;
  description: string;
  destinationName: string;
};

const steps = [
  { title: "Client details", icon: UserRound },
  { title: "Destinations", icon: Compass },
  { title: "Daily itinerary", icon: ClipboardList },
  { title: "Accommodation & pricing", icon: Hotel },
  { title: "Notes & terms", icon: Send },
];

const inputClass =
  "mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[12px] text-slate-800 outline-none transition placeholder:text-slate-500 focus:border-[#c1874b] focus:ring-2 focus:ring-[#c1874b]/10";
const labelClass = "text-[12px] font-medium text-slate-600";

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      {children}
    </label>
  );
}

export default function BuilderPage() {
  const [step, setStep] = useState(0);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [editId, setEditId] = useState("");
  const [editLoaded, setEditLoaded] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [agenda, setAgenda] = useState<AgendaItem[]>([]);
  const [pricing, setPricing] = useState<PricingItem[]>([
    { name: "Return international flights", amount: 0 },
    { name: "Accommodation & breakfast", amount: 0 },
    { name: "Private transfers & experiences", amount: 0 },
  ]);
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [budget, setBudget] = useState("");
  const [passengers, setPassengers] = useState("2");
  const [consultantNotes, setConsultantNotes] = useState("");
  const [paymentTerms, setPaymentTerms] = useState(
    "A 30% deposit secures your booking. The balance is due 45 days before departure.",
  );
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const [currency, setCurrency] = useState("USD");
  const [supplierCost, setSupplierCost] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [details, setDetails] = useState<Record<string, string>>({});
  const [draftKey, setDraftKey] = useState("");
  const [restored, setRestored] = useState(false);
  const [drag, setDrag] = useState(-1);
  const [preview, setPreview] = useState(false);
  const tripDays =
    startDate && endDate
      ? 1 + (Date.parse(endDate) - Date.parse(startDate)) / 86400000
      : 0;
  useEffect(() => {
    if (new URLSearchParams(location.search).has("edit")) return;
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then(({ user }) => {
        if (!user) return;
        const key = "chaptech-draft-" + user.id;
        const saved = sessionStorage.getItem(key);
        const lead = sessionStorage.getItem("chaptech-lead");
        if (lead) {
          const contact = JSON.parse(lead);
          setClientName(contact.name);
          setClientEmail(contact.email);
          setClientPhone(contact.phone || "");
          if (!saved) setDraftKey(key);
          sessionStorage.removeItem("chaptech-lead");
          return;
        }
        if (saved && JSON.parse(saved).clientName) {
          const d = JSON.parse(saved);
          setClientName(d.clientName);
          setClientEmail(d.clientEmail);
          setClientPhone(d.clientPhone);
          setStartDate(d.startDate);
          setEndDate(d.endDate);
          setBudget(d.budget);
          setPassengers(d.passengers);
          setSelectedIds(d.selectedIds);
          setAgenda(d.agenda);
          setPricing(d.pricing);
          setCurrency(d.currency);
          setSupplierCost(d.supplierCost);
          setDetails(d.details);
          setExpiresOn(d.expiresOn);
          setConsultantNotes(d.consultantNotes);
          setPaymentTerms(d.paymentTerms);
          setRestored(true);
        }
        setDraftKey(key);
      })
      .catch(() => setError("Local draft recovery unavailable."));
  }, []);
  useEffect(() => {
    if (!draftKey || saving) return;
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          clientName,
          clientEmail,
          clientPhone,
          startDate,
          endDate,
          budget,
          passengers,
          selectedIds,
          agenda,
          pricing,
          currency,
          supplierCost,
          details,
          expiresOn,
          consultantNotes,
          paymentTerms,
        }),
      );
    } catch {
      setError("Local draft storage unavailable. Save before leaving.");
    }
  }, [
    draftKey,
    saving,
    clientName,
    clientEmail,
    clientPhone,
    startDate,
    endDate,
    budget,
    passengers,
    selectedIds,
    agenda,
    pricing,
    currency,
    supplierCost,
    details,
    expiresOn,
    consultantNotes,
    paymentTerms,
  ]);
  const [error, setError] = useState("");

  useEffect(() => {
    const proposalId = new URLSearchParams(window.location.search).get("edit");
    if (proposalId) setEditId(proposalId);
    fetch("/api/destinations")
      .then((response) => {
        if (!response.ok)
          throw new Error("Unable to load destination library.");
        return response.json() as Promise<Destination[]>;
      })
      .then(setDestinations)
      .catch((reason: Error) => setError(reason.message));
  }, []);

  useEffect(() => {
    if (!editId) return;
    fetch(`/api/proposals/${encodeURIComponent(editId)}/manage`)
      .then(async (response) => {
        const body = (await response.json()) as Proposal | { error?: string };
        if (!response.ok) {
          throw new Error(
            "error" in body ? body.error : "Unable to load proposal.",
          );
        }
        return body as Proposal;
      })
      .then((proposal) => {
        setClientName(proposal.clientName);
        setClientEmail(proposal.clientEmail);
        setClientPhone(proposal.clientPhone ?? "");
        setStartDate(proposal.startDate);
        setEndDate(proposal.endDate);
        setBudget(proposal.budget === undefined ? "" : String(proposal.budget));
        setPassengers(String(proposal.passengers));
        setSelectedIds(
          proposal.destinations.map((destination) => destination.id),
        );
        setAgenda(proposal.customAgenda);
        setPricing(
          proposal.pricingItems?.length
            ? proposal.pricingItems
            : [{ name: "Journey", amount: proposal.totalPrice }],
        );
        setConsultantNotes(proposal.consultantNotes);
        setPaymentTerms(proposal.paymentTerms ?? "");
        if (!canEdit(proposal))
          throw new Error("Duplicate this proposal before making changes.");
        setRevision(proposal.revision ?? 0);
        setCurrency(proposal.currency);
        setSupplierCost(proposal.supplierCost?.toString() ?? "");
        setDetails(proposal.details ?? {});
        setExpiresOn(proposal.expiresOn ?? "");
        setEditLoaded(true);
      })
      .catch((reason: Error) => setError(reason.message));
  }, [editId]);

  const selectedDestinations = useMemo(
    () => selectedIds.flatMap((id) => destinations.filter((d) => d.id === id)),
    [destinations, selectedIds],
  );
  const total = sumMoney(pricing);
  function toggleDestination(destination: Destination) {
    const remove = selectedIds.includes(destination.id);
    if (
      remove &&
      agenda.some((d) => d.destinationName === destination.name) &&
      !confirm("Remove this destination and its planned days?")
    )
      return;
    setSelectedIds(
      remove
        ? selectedIds.filter((id) => id !== destination.id)
        : [...selectedIds, destination.id],
    );
    setAgenda(toggleDays(agenda, destination, remove));
  }
  function move(from: number, to: number) {
    if (from < 0 || to < 0 || to >= agenda.length || from >= agenda.length)
      return;
    const next = [...agenda];
    next.splice(to, 0, ...next.splice(from, 1));
    setAgenda(renumber(next));
    setDrag(-1);
  }

  function updateAgenda(index: number, patch: Partial<AgendaItem>) {
    setAgenda((current) =>
      current.map((item, position) =>
        position === index ? { ...item, ...patch } : item,
      ),
    );
  }

  function addAgendaDay() {
    setAgenda((current) => [
      ...current,
      {
        day: current.length + 1,
        title: "",
        description: "",
        destinationName: selectedDestinations[0]?.name ?? "",
      },
    ]);
  }

  function goNext() {
    setError("");
    if (
      step === 0 &&
      (!clientName.trim() || !clientEmail.trim() || !startDate || !endDate)
    ) {
      setError(
        "Please add the client name, email, and travel dates before continuing.",
      );
      return;
    }
    if (
      step === 0 &&
      (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail.trim()) ||
        tripDays < 1 ||
        !Number.isInteger(+passengers) ||
        +passengers < 1 ||
        +budget < 0 ||
        (expiresOn && expiresOn > startDate))
    ) {
      setError(
        "Check email, passenger count, budget and dates. Expiry must be on or before departure.",
      );
      return;
    }
    if (step === 2 && agenda.some((d) => !d.title.trim())) {
      setError("Name each activity or remove the empty day.");
      return;
    }
    if (
      step === 3 &&
      (pricing.some((i) => i.amount < 0 || !i.name.trim()) || +supplierCost < 0)
    ) {
      setError("Enter a description and non-negative amounts.");
      return;
    }
    if (step === 1 && selectedIds.length === 0) {
      setError("Select at least one destination to continue.");
      return;
    }
    if (step < steps.length - 1) setStep((current) => current + 1);
  }

  async function createProposal() {
    setError("");
    if (selectedDestinations.length === 0) {
      setError(
        "Select at least one destination before creating your proposal.",
      );
      setStep(1);
      return;
    }
    setSaving(true);
    try {
      if (editId && !editLoaded) {
        throw new Error("The existing proposal is still loading.");
      }
      const response = await fetch(
        editId
          ? `/api/proposals/${encodeURIComponent(editId)}/manage`
          : "/api/proposals",
        {
          method: editId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientName,
            clientEmail,
            clientPhone,
            startDate,
            endDate,
            budget: budget ? Number(budget) : undefined,
            passengers: Number(passengers) || 1,
            totalPrice: total,
            currency,
            details,
            revision,
            expiresOn: expiresOn || undefined,
            supplierCost: supplierCost ? Number(supplierCost) : undefined,
            destinations: selectedDestinations,
            customAgenda: agenda,
            pricingItems: pricing,
            consultantNotes,
            paymentTerms,
          }),
        },
      );
      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        throw new Error(body.error || "Could not create the proposal.");
      }
      if (draftKey) sessionStorage.removeItem(draftKey);
      window.location.assign(`/proposals`);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not create the proposal.",
      );
      setSaving(false);
    }
  }

  return (
    <AppShell
      title={editId ? "Edit a journey" : "Build a journey"}
      subtitle={
        editId
          ? "Update the details of this client proposal."
          : "A bespoke proposal, thoughtfully brought together in a few simple steps."
      }
    >
      <div className="mx-auto max-w-[970px]">
        <div className="mb-6 rounded-xl border border-slate-200/80 bg-white px-4 py-5 md:px-7">
          <div className="flex items-start">
            {steps.map(({ title, icon: Icon }, index) => {
              const complete = index < step;
              const active = index === step;
              return (
                <div
                  key={title}
                  className="relative flex min-w-0 flex-1 flex-col items-center"
                >
                  {index !== 0 && (
                    <div
                      className={`absolute right-[50%] top-[16px] h-px w-full ${index <= step ? "bg-[#d19a61]" : "bg-slate-200"}`}
                    />
                  )}
                  <button
                    onClick={() => index < step && setStep(index)}
                    disabled={index >= step}
                    className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border transition ${
                      complete
                        ? "border-[#b87c3d] bg-[#b87c3d] text-white"
                        : active
                          ? "border-[#b87c3d] bg-[#fbf5ef] text-[#9b612b] ring-4 ring-[#f7ede2]"
                          : "border-slate-200 bg-white text-slate-500"
                    }`}
                    aria-label={`Step ${index + 1}: ${title}`}
                  >
                    {complete ? <Check size={14} /> : <Icon size={14} />}
                  </button>
                  <span
                    className={`mt-2 hidden text-center text-[11px] sm:block ${active ? "font-semibold text-slate-800" : "text-slate-500"}`}
                  >
                    {title}
                  </span>
                  <span
                    className={`mt-2 text-[11px] sm:hidden ${active ? "font-semibold text-slate-800" : "text-slate-500"}`}
                  >
                    {index + 1} / 5
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white">
          <div className="border-b border-slate-100 px-5 py-5 md:px-7">
            <div className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#ac7037]">
              STEP {String(step + 1).padStart(2, "0")} OF 05
            </div>
            <h2 className="serif mt-1.5 text-[22px] font-medium text-[#142039]">
              {steps[step].title}
            </h2>
            <p className="mt-1 text-[13px] text-slate-500">
              {
                [
                  "Let’s start with who you’re planning this journey for.",
                  "Choose one or more destinations to shape your itinerary.",
                  "Make each day your own. The suggested plan is ready to edit.",
                  "Build a clear, considered investment for the journey.",
                  "Add a personal note and the details your client needs.",
                ][step]
              }
            </p>
          </div>

          <div className="min-h-[350px] px-5 py-6 md:px-7 md:py-7">
            {step === 0 && (
              <div className="grid gap-x-5 gap-y-5 md:grid-cols-2">
                {restored && (
                  <div className="md:col-span-2 text-sm text-teal-800">
                    Recovered a draft from this tab.{" "}
                    <button
                      className="tool"
                      onClick={() => {
                        if (confirm("Discard this local draft?")) {
                          sessionStorage.removeItem(draftKey);
                          location.reload();
                        }
                      }}
                    >
                      Start fresh
                    </button>
                  </div>
                )}
                <Field label="Client name *">
                  <input
                    className={inputClass}
                    placeholder="e.g. Alex Morgan"
                    value={clientName}
                    onChange={(event) => setClientName(event.target.value)}
                  />
                </Field>
                <Field label="Email address *">
                  <input
                    type="email"
                    className={inputClass}
                    placeholder="alex@example.com"
                    value={clientEmail}
                    onChange={(event) => setClientEmail(event.target.value)}
                  />
                </Field>
                <Field label="Phone number">
                  <input
                    type="tel"
                    className={inputClass}
                    placeholder="+1 (555) 000-0000"
                    value={clientPhone}
                    onChange={(event) => setClientPhone(event.target.value)}
                  />
                </Field>
                <Field label="Number of travelers">
                  <input
                    type="number"
                    min="1"
                    className={inputClass}
                    value={passengers}
                    onChange={(event) => setPassengers(event.target.value)}
                  />
                </Field>
                <Field label="Departure date *">
                  <input
                    type="date"
                    className={inputClass}
                    value={startDate}
                    onChange={(event) => setStartDate(event.target.value)}
                  />
                </Field>
                <Field label="Return date *">
                  <input
                    type="date"
                    min={startDate}
                    className={inputClass}
                    value={endDate}
                    onChange={(event) => setEndDate(event.target.value)}
                  />
                </Field>
                <Field label="Quote currency">
                  <select
                    className={inputClass}
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                  >
                    {currencies.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Offer valid through (UTC)">
                  <input
                    className={inputClass}
                    type="date"
                    max={startDate}
                    value={expiresOn}
                    onChange={(e) => setExpiresOn(e.target.value)}
                  />
                </Field>
                <Field label={"Approximate budget (" + currency + ")"}>
                  <div className="relative">
                    <span className="absolute left-3 top-[18px] text-[12px] text-slate-500"></span>
                    <input
                      type="number"
                      min="0"
                      className={`${inputClass} pl-7`}
                      placeholder="e.g. 8500"
                      value={budget}
                      onChange={(event) => setBudget(event.target.value)}
                    />
                  </div>
                </Field>
              </div>
            )}

            {step === 1 && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {destinations.map((destination) => {
                  const selected = selectedIds.includes(destination.id);
                  return (
                    <button
                      type="button"
                      key={destination.id}
                      onClick={() => toggleDestination(destination)}
                      className={`group overflow-hidden rounded-xl border text-left transition ${
                        selected
                          ? "border-[#bd8750] ring-2 ring-[#bd8750]/15"
                          : "border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="relative h-[130px] overflow-hidden">
                        <TravelImage
                          src={destination.heroImage}
                          alt={destination.name}
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                        <span
                          className={`absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full ${selected ? "bg-[#c58d52] text-white" : "border border-white/80 bg-black/10 text-transparent"}`}
                        >
                          <Check size={13} />
                        </span>
                        <span className="absolute bottom-3 left-3 text-[12px] font-medium text-white">
                          {destination.country}
                        </span>
                      </div>
                      <div className="p-3.5">
                        <div className="text-[12px] font-semibold text-slate-800">
                          {destination.name}
                        </div>
                        <div className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-slate-500">
                          {destination.summary}
                        </div>
                        <div className="mt-3 text-[11px] text-slate-500">
                          {destination.defaultItinerary.length} suggested days ·{" "}
                          {destination.accommodations.length} stays
                        </div>
                      </div>
                    </button>
                  );
                })}
                {destinations.length === 0 && (
                  <div className="col-span-full rounded-lg border border-dashed border-slate-200 px-5 py-12 text-center text-[13px] text-slate-500">
                    No destinations in your library yet.{" "}
                    <Link
                      href="/admin/destinations"
                      className="font-medium text-[#a66a2c] underline"
                    >
                      Add a destination
                    </Link>
                    .
                  </div>
                )}
              </div>
            )}

            {step === 2 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    {agenda.length} planned · {tripDays} travel days
                  </span>
                  {tripDays > agenda.length && tripDays <= 366 && (
                    <button
                      className="tool"
                      onClick={() =>
                        setAgenda(
                          renumber([
                            ...agenda,
                            ...Array.from(
                              { length: tripDays - agenda.length },
                              () => ({
                                day: 0,
                                title: "Day at leisure",
                                description: "",
                                destinationName:
                                  selectedDestinations.at(-1)?.name ?? "",
                              }),
                            ),
                          ]),
                        )
                      }
                    >
                      Fill remaining days
                    </button>
                  )}
                </div>
                {agenda.map((item, index) => (
                  <div
                    draggable
                    onDragStart={() => setDrag(index)}
                    onDragEnd={() => setDrag(-1)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => move(drag, index)}
                    key={index}
                    className="rounded-lg border border-slate-200 p-4"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#f7efe6] px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#9a612c]">
                          DAY {item.day}
                        </span>
                        <select
                          aria-label={"Destination for day " + item.day}
                          className="max-w-28 text-xs"
                          value={item.destinationName}
                          onChange={(e) =>
                            updateAgenda(index, {
                              destinationName: e.target.value,
                            })
                          }
                        >
                          {selectedDestinations.map((d) => (
                            <option key={d.id}>{d.name}</option>
                          ))}
                        </select>
                        <button
                          className="tool"
                          aria-label="Move earlier"
                          disabled={!index}
                          onClick={() => move(index, index - 1)}
                        >
                          ↑
                        </button>
                        <button
                          className="tool"
                          aria-label="Move later"
                          disabled={index === agenda.length - 1}
                          onClick={() => move(index, index + 1)}
                        >
                          ↓
                        </button>
                      </div>
                      <button
                        onClick={() =>
                          setAgenda((current) =>
                            current
                              .filter((_, position) => position !== index)
                              .map((day, position) => ({
                                ...day,
                                day: position + 1,
                              })),
                          )
                        }
                        className="rounded-md p-1.5 text-slate-300 hover:bg-red-50 hover:text-red-500"
                        aria-label={`Remove day ${item.day}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <input
                      className="w-full border-0 p-0 text-[12px] font-medium text-slate-800 outline-none placeholder:text-slate-300"
                      value={item.title}
                      placeholder="Activity title"
                      onChange={(event) =>
                        updateAgenda(index, { title: event.target.value })
                      }
                    />
                    <textarea
                      className="mt-2 min-h-[54px] w-full resize-y border-0 p-0 text-[12px] leading-[1.7] text-slate-500 outline-none placeholder:text-slate-300"
                      value={item.description}
                      placeholder="Describe this day's experiences..."
                      onChange={(event) =>
                        updateAgenda(index, { description: event.target.value })
                      }
                    />
                  </div>
                ))}
                <button
                  onClick={addAgendaDay}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-200 py-3 text-[12px] font-medium text-slate-500 transition hover:border-[#c38e55] hover:text-[#a66a2c]"
                >
                  <CirclePlus size={14} /> Add another day
                </button>
              </div>
            )}

            {step === 3 && (
              <div>
                <div className="mb-5 grid gap-3 sm:grid-cols-2">
                  {selectedDestinations.map(
                    (d) =>
                      d.accommodations.length > 0 && (
                        <Field key={d.id} label={"Add a stay in " + d.name}>
                          <select
                            className={inputClass}
                            value=""
                            onChange={(e) => {
                              if (e.target.value)
                                setDetails({
                                  ...details,
                                  [fields[0]]: [
                                    details[fields[0]],
                                    d.name + " · " + e.target.value,
                                  ]
                                    .filter(Boolean)
                                    .join("\n"),
                                });
                            }}
                          >
                            <option value="">Select accommodation</option>
                            {d.accommodations.map((a) => (
                              <option key={a.name}>{a.name}</option>
                            ))}
                          </select>
                        </Field>
                      ),
                  )}
                </div>
                {details[fields[0]] && (
                  <p className="mb-4 whitespace-pre-line text-sm">
                    {details[fields[0]]}
                  </p>
                )}
                <div className="mb-4 grid grid-cols-[1fr_125px_34px] gap-3 px-1 text-[11px] font-medium uppercase tracking-wide text-slate-500 sm:grid-cols-[1fr_160px_34px]">
                  <span>Item description</span>
                  <span className="text-right">Amount ({currency})</span>
                  <span />
                </div>
                <div className="space-y-2.5">
                  {pricing.map((item, index) => (
                    <div
                      key={index}
                      className="grid grid-cols-[1fr_125px_34px] items-center gap-3 sm:grid-cols-[1fr_160px_34px]"
                    >
                      <input
                        className="h-10 min-w-0 rounded-lg border border-slate-200 px-3 text-[13px] outline-none focus:border-[#c1874b]"
                        value={item.name}
                        placeholder="Line item"
                        onChange={(event) =>
                          setPricing((current) =>
                            current.map((row, position) =>
                              position === index
                                ? { ...row, name: event.target.value }
                                : row,
                            ),
                          )
                        }
                      />
                      <div className="relative">
                        <input
                          type="number"
                          min="0"
                          className="h-10 w-full rounded-lg border border-slate-200 pl-7 pr-2 text-right text-[13px] outline-none focus:border-[#c1874b]"
                          aria-label={"Price for " + item.name}
                          step="0.01"
                          value={item.amount}
                          onChange={(event) =>
                            setPricing((current) =>
                              current.map((row, position) =>
                                position === index
                                  ? {
                                      ...row,
                                      amount: Number(event.target.value),
                                    }
                                  : row,
                              ),
                            )
                          }
                        />
                      </div>
                      <button
                        onClick={() =>
                          setPricing((current) =>
                            current.filter((_, position) => position !== index),
                          )
                        }
                        aria-label={`Remove ${item.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-red-50 hover:text-red-500"
                      >
                        <Minus size={14} />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  onClick={() =>
                    setPricing((current) => [
                      ...current,
                      { name: "", amount: 0 },
                    ])
                  }
                  className="mt-4 flex items-center gap-1.5 text-[12px] font-medium text-[#a66a2c] hover:underline"
                >
                  <Plus size={13} /> Add a line item
                </button>
                <div className="mt-7 flex items-end justify-between border-t border-slate-100 pt-4">
                  <div>
                    <div className="text-[12px] font-medium text-slate-500">
                      Total trip investment
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      For {passengers || 1} traveler
                      {Number(passengers) === 1 ? "" : "s"} · {currency}
                    </div>
                  </div>
                  <div className="text-right text-[23px] font-semibold tracking-tight text-[#172238]">
                    {total.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                    })}
                  </div>
                </div>
                <div className="mt-5 grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                  <Field label="Supplier cost · staff only">
                    <input
                      className={inputClass}
                      type="number"
                      step="0.01"
                      min="0"
                      value={supplierCost}
                      onChange={(e) => setSupplierCost(e.target.value)}
                    />
                  </Field>
                  <p className="self-center text-sm">
                    Gross profit ·{" "}
                    {supplierCost
                      ? currency +
                        " " +
                        (total - Number(supplierCost)).toFixed(2)
                      : "—"}
                    <br />
                    Margin ·{" "}
                    {supplierCost && total
                      ? (
                          ((total - Number(supplierCost)) / total) *
                          100
                        ).toFixed(1) + "%"
                      : "—"}
                  </p>
                </div>
                <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
                  <ShieldAlert size={13} className="mt-px shrink-0" />
                  Final pricing is subject to availability and confirmation at
                  the time of booking.
                </p>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-5">
                <div className="rounded-lg border border-[#f0dfc9] bg-[#fdf9f4] p-4">
                  <div className="flex items-center gap-2 text-[12px] font-semibold text-[#92602f]">
                    <Sparkles size={13} /> A personal welcome
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[#9a8066]">
                    This note will appear near the beginning of{" "}
                    {clientName ? `${clientName}’s` : "your client’s"} proposal.
                  </p>
                </div>
                <Field label="Message to your client">
                  <textarea
                    className="mt-1.5 min-h-[115px] w-full resize-y rounded-lg border border-slate-200 p-3 text-[13px] leading-[1.7] outline-none focus:border-[#c1874b]"
                    placeholder="Dear client, I’m delighted to share this journey with you..."
                    value={consultantNotes}
                    onChange={(event) => setConsultantNotes(event.target.value)}
                  />
                </Field>
                <div className="grid gap-4 md:grid-cols-2">
                  {fields.map((field) => (
                    <Field key={field} label={field}>
                      <textarea
                        className={inputClass + " min-h-24 py-2"}
                        value={details[field] ?? ""}
                        onChange={(e) =>
                          setDetails({ ...details, [field]: e.target.value })
                        }
                      />
                    </Field>
                  ))}
                </div>
                <button className="tool" onClick={() => setPreview(!preview)}>
                  {preview ? "Hide summary" : "Preview journey"}
                </button>
                {preview && (
                  <article className="rounded-xl bg-slate-50 p-5 text-sm space-y-3">
                    <h3 className="serif text-2xl">
                      {clientName} · {startDate} — {endDate}
                    </h3>
                    <p>{consultantNotes}</p>
                    {agenda.map((d) => (
                      <p key={d.day}>
                        <strong>
                          {d.day}. {d.destinationName} · {d.title}
                        </strong>
                        <br />
                        {d.description}
                      </p>
                    ))}
                    {Object.entries(details).map(
                      ([k, v]) =>
                        v && (
                          <p key={k}>
                            <strong>{k}</strong> {v}
                          </p>
                        ),
                    )}
                    <p>
                      {currency} {total.toFixed(2)} · {paymentTerms}
                    </p>
                  </article>
                )}
                <Field label="Payment terms & booking conditions">
                  <textarea
                    className="mt-1.5 min-h-[88px] w-full resize-y rounded-lg border border-slate-200 p-3 text-[13px] leading-[1.7] outline-none focus:border-[#c1874b]"
                    value={paymentTerms}
                    onChange={(event) => setPaymentTerms(event.target.value)}
                  />
                </Field>
                <div className="rounded-lg border border-amber-100 bg-amber-50/60 p-4">
                  <div className="flex items-center gap-2 text-[12px] font-semibold text-amber-800">
                    <ShieldAlert size={13} /> Visa &amp; entry reminder
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-amber-800/70">
                    Destination entry guidance will be included automatically.
                    Remind your client that requirements can change and should
                    be confirmed with official authorities before travel.
                  </p>
                </div>
                <div className="rounded-lg bg-slate-50 p-4 text-[12px] text-slate-600">
                  Proposal for{" "}
                  <span className="font-semibold">
                    {clientName || "your client"}
                  </span>{" "}
                  ·{" "}
                  {selectedDestinations
                    .map((destination) => destination.name)
                    .join(" + ") || "Select destination"}{" "}
                  · {agenda.length} planned days ·{" "}
                  <span className="font-semibold">
                    {total.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                    })}{" "}
                    {currency}
                  </span>
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[12px] text-red-700"
              >
                {error}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-5 py-4 md:px-7">
            <Link
              href={step === 0 ? "/" : "#"}
              onClick={
                step > 0
                  ? (event) => {
                      event.preventDefault();
                      setStep((current) => current - 1);
                      setError("");
                    }
                  : undefined
              }
              className={`flex h-9 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium text-slate-500 transition hover:bg-slate-100 ${step === 0 ? "" : ""}`}
            >
              <ArrowLeft size={14} /> {step === 0 ? "Save and exit" : "Back"}
            </Link>
            {step < steps.length - 1 ? (
              <button
                onClick={goNext}
                className="flex h-9 items-center gap-2 rounded-lg bg-[#111c31] px-4 text-[12px] font-medium text-white transition hover:bg-[#243551]"
              >
                Continue <ArrowRight size={14} />
              </button>
            ) : (
              <button
                disabled={saving || (Boolean(editId) && !editLoaded)}
                onClick={createProposal}
                className="flex h-9 items-center gap-2 rounded-lg bg-[#b57738] px-4 text-[12px] font-semibold text-white transition hover:bg-[#9d652e] disabled:cursor-wait disabled:opacity-60"
              >
                <CheckCircle2 size={14} />{" "}
                {saving
                  ? "Saving proposal..."
                  : editId
                    ? "Save changes"
                    : "Save as draft"}
              </button>
            )}
          </div>
        </div>
        <p className="mt-4 text-center text-[11px] text-slate-500">
          Your proposal is saved securely when you create it. You can share or
          print it anytime.
        </p>
      </div>
    </AppShell>
  );
}
