import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import { goTo } from './routes';

export interface RouteLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
}

/** A link to an address inside the app: a plain click changes the page without reloading; a modified click opens it as the browser would. */
export function RouteLink({ href, onClick, ...props }: RouteLinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (props.target && props.target !== '_self') return;
    event.preventDefault();
    goTo(href);
  };
  return <a href={href} onClick={handleClick} {...props} />;
}
