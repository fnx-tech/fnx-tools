import type { AnchorHTMLAttributes } from 'react';
import { RouteLink } from './RouteLink';
import { hrefOf } from './routes';

export interface TestLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'id'> {
  /** The test to open, or `null` for the home page. */
  id: string | null;
}

/** A link to `/device-tests/<id>`. */
export function TestLink({ id, ...props }: TestLinkProps) {
  return <RouteLink href={hrefOf(id)} {...props} />;
}
