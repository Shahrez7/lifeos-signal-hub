import type { Metadata } from "next";
import { requireSession } from "@/lib/auth/session";
import { db } from "@/lib/db/client";
import { userInterests } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { InterestsForm } from "./InterestsForm";

export const metadata: Metadata = { title: "Interests Settings" };
export const dynamic = "force-dynamic";

export default async function InterestsSettingsPage() {
  const session = await requireSession();
  const userId = session.user.id;
  const interests = await db.select().from(userInterests).where(eq(userInterests.userId, userId));

  const categories = interests.filter((i) => i.kind === "category").map((i) => i.value);
  const keywords   = interests.filter((i) => i.kind === "keyword").map((i) => i.value);

  return (
    <>
      <h2 className="font-mono text-[10px] text-[var(--color-muted-foreground)] tracking-widest">INTERESTS & TRACKING</h2>
      <InterestsForm initialCategories={categories} initialKeywords={keywords} />
    </>
  );
}
