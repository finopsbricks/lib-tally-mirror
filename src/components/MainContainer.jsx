// @ts-check
import { cn } from '@fob/lib-ui/lib/utils';

/**
 * The content area under the breadcrumb bar (design-standards PageLayout). Blocks inside it
 * are spaced by its gap, not by their own margins. min-w-0 lets a wide table scroll inside
 * itself instead of widening the page.
 * @param {{children: React.ReactNode, className?: string}} props
 */
export default function MainContainer({ children, className }) {
  return <div className={cn('m-3 my-2 flex min-w-0 flex-col gap-4 pb-6', className)}>{children}</div>;
}
