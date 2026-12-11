// @ts-check
import { cn } from '@alexjv89/lib-ui/lib/utils';

/**
 * The content area under the breadcrumb bar (design-standards PageLayout). Blocks inside it
 * are spaced by its gap, not by their own margins. min-w-0 lets a wide table scroll inside
 * itself instead of widening the page.
 *
 * The local mirror's shell lets the document scroll. With `scroll_area`, for a shell that holds
 * the page to the viewport (the cloud's), the area under the breadcrumb bar scrolls instead.
 * @param {{children: React.ReactNode, className?: string, scroll_area?: boolean}} props
 */
export default function MainContainer({ children, className, scroll_area = false }) {
  const content = <div className={cn('m-3 my-2 flex min-w-0 flex-col gap-4 pb-6', className)}>{children}</div>;
  if (!scroll_area) return content;
  return <div className="@container/main flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-auto-hide">{content}</div>;
}
