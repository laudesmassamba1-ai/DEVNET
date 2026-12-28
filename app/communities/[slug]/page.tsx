"use client";

import { use } from "react";
import { Community } from "@/components/communities/Community";

/** `?panneau=file` vient d'une notification : la file de l'équipe s'ouvre tout de suite. */
export default function CommunityPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = use(params);
  const { panneau } = use(searchParams);
  return <Community key={slug} slug={slug} panel={typeof panneau === "string" ? panneau : ""} />;
}
