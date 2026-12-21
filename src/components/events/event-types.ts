import type { EventType } from "@/lib/types";

export const EVENT_TYPES: { type: EventType; label: string; group: "Matches" | "Transfers" | "Club" | "Players" }[] = [
  { type: "match_result", label: "Match result", group: "Matches" },
  { type: "trophy", label: "Won a trophy", group: "Matches" },
  { type: "knocked_out", label: "Knocked out of a competition", group: "Matches" },
  { type: "promotion", label: "Promotion", group: "Matches" },
  { type: "relegation", label: "Relegation", group: "Matches" },
  { type: "signing", label: "Signed a player", group: "Transfers" },
  { type: "sale", label: "Sold a player", group: "Transfers" },
  { type: "transfer_rumour", label: "Transfer rumour or bid", group: "Transfers" },
  { type: "injury", label: "Player injury", group: "Players" },
  { type: "player_unhappy", label: "Player unhappy", group: "Players" },
  { type: "contract_dispute", label: "Contract dispute", group: "Players" },
  { type: "dressing_room", label: "Dressing room conflict", group: "Club" },
  { type: "manager_sacked", label: "Manager sacked", group: "Club" },
  { type: "milestone", label: "Club record or milestone", group: "Club" },
  { type: "appointment", label: "Manager appointment", group: "Club" },
];

// Created by other features rather than typed in by hand.
const SYSTEM_TYPES: { type: EventType; label: string }[] = [
  { type: "press_conference", label: "Press conference" },
  { type: "documentary", label: "Documentary" },
];

export const TRANSFER_TYPES: EventType[] = ["signing", "sale", "transfer_rumour"];

export const labelFor = (t: EventType) => [...EVENT_TYPES, ...SYSTEM_TYPES].find((x) => x.type === t)?.label ?? t;
