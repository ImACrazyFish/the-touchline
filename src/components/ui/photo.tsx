"use client";
import { useState } from "react";

// Free stock football photography (Unsplash licence). If an image cannot load,
// we fall back to a pitch texture so layouts never break.
export const PHOTOS = {
  stadium: "https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1600&q=70",
  floodlights: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&w=1600&q=70",
  ball: "https://images.unsplash.com/photo-1579952363873-27f3bade9f55?auto=format&fit=crop&w=1200&q=70",
  crowd: "https://images.unsplash.com/photo-1489944440615-453fc2b6a9a9?auto=format&fit=crop&w=1600&q=70",
  pitch: "https://images.unsplash.com/photo-1556056504-5c7696c4c28d?auto=format&fit=crop&w=1600&q=70",
  boots: "https://images.unsplash.com/photo-1551958219-acbc608c6377?auto=format&fit=crop&w=1200&q=70",
} as const;

export type PhotoKey = keyof typeof PHOTOS;

export function Photo({ name, className = "", alt = "" }: { name: PhotoKey; className?: string; alt?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <div className={`pitch-texture ${className}`} aria-hidden />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={PHOTOS[name]} alt={alt} loading="lazy" onError={() => setFailed(true)} className={`object-cover ${className}`} />
  );
}

export function photoForCategory(category: string, seed = 0): PhotoKey {
  const map: Record<string, PhotoKey[]> = {
    "Match Report": ["stadium", "floodlights", "crowd"],
    "Transfer News": ["boots", "ball"],
    Analysis: ["pitch", "floodlights"],
    "Injury Update": ["pitch"],
  };
  const list = map[category] ?? ["stadium", "crowd", "ball"];
  return list[Math.abs(seed) % list.length];
}
