"use client";

import { useEffect } from "react";
import { noteArrival } from "@/lib/source";

/** Keeps and counts the tag on the link this page was opened by (?source=instagram), on every page (src/lib/source.ts). */
export function SourceNote() {
  useEffect(() => noteArrival(), []);
  return null;
}
