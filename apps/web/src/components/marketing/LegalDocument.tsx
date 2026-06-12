import { LEGAL } from "@/lib/legal";

export function LegalDocument({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <article className="legal-doc">
      <header className="mb-10 pb-8 border-b border-[var(--color-border)]">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-[var(--color-foreground)]">
          {title}
        </h1>
        <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">
          {LEGAL.companyName} · {LEGAL.productName} · Last updated {LEGAL.lastUpdated}
        </p>
      </header>
      <div className="legal-prose space-y-6 text-[15px] text-[var(--color-foreground)] leading-relaxed">
        {children}
      </div>
      <footer className="mt-12 pt-8 border-t border-[var(--color-border)] text-sm text-[var(--color-muted-foreground)]">
        <p>
          Questions? Contact{" "}
          <a
            href={`mailto:${LEGAL.contactEmail}`}
            className="text-[var(--color-accent)] font-medium hover:underline"
          >
            {LEGAL.contactEmail}
          </a>
          .
        </p>
      </footer>
    </article>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="text-lg font-semibold text-[var(--color-foreground)] mb-3">{title}</h2>
      <div className="space-y-3 text-[var(--color-muted-foreground)] [&_strong]:text-[var(--color-foreground)] [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-2 [&_li]:text-[var(--color-muted-foreground)]">
        {children}
      </div>
    </section>
  );
}
