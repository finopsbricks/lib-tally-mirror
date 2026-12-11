// @ts-check

import Link from 'next/link';
import { cn } from '@alexjv89/lib-ui/lib/utils';

/**
 * A reference to another page (a company, a ledger, a voucher), shown in the text colour
 * and turning primary on hover, as the Ledger app's links do. Keyboard focus shows lib-ui's
 * focus ring. Buttons that link (`Button asChild`) and the sidebar don't use this.
 *
 * This app's link style (Alex, 2026-11-27) overrides design-standards' `text-primary` links
 * for tally-sync only; see tally-sync docs/architecture/local-mirror.md, The UI.
 * @param {React.ComponentProps<typeof Link>} props
 */
export default function TextLink({ className, ...props }) {
  return (
    <Link
      className={cn('rounded-sm outline-none transition-colors hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50', className)}
      {...props}
    />
  );
}
