// @ts-check

/**
 * A titled block on a page. The page title (PageHeader) is an h3, so section titles are h4.
 * @param {{title: string, id: string, children: React.ReactNode}} props
 */
export default function Section({ title, id, children }) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-2">
      <h4 id={id} className="text-base font-semibold">
        {title}
      </h4>
      {children}
    </section>
  );
}
