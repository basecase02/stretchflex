import Image from "next/image";
import type { ReactNode } from "react";
import { THERAPISTS, type TherapistId } from "@/content/site";

/** Who the visitor is matched with: their photo and name, and whatever goes beside them. */
export function TherapistCard({ id, children }: { id: TherapistId; children?: ReactNode }) {
  const { name, photo } = THERAPISTS[id];

  return (
    <div className="with">
      {/* The name is right beside it, so a screen reader needn't hear it twice. */}
      <Image className="with__photo" src={photo} alt="" width={96} height={96} loading="eager" />
      <p className="with__who">
        <span className="booking__label">Your therapist</span>
        <strong className="with__name">{name}</strong>
      </p>
      {children ? <div className="with__actions">{children}</div> : null}
    </div>
  );
}
