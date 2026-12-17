import type { ReactNode } from 'react';
import { LeagueLogo } from '../../features/siteSettings/LeagueLogo';
import type { LeagueLogoKey } from '../../../shared/siteSettings';
import { cn } from '../../utils/cn';

interface PageHeroProps {
  title: string;
  league?: LeagueLogoKey;
  subtitle?: string;
  highlightWord?: string;
  children?: ReactNode;
  variant?: 'dark' | 'light' | 'all-stars';
  className?: string;
}

/** Public interior-page title band. The homepage uses its photo-led magazine cover. */
export function PageHero({
  title, league, subtitle, highlightWord, children,
  variant = 'dark', className,
}: PageHeroProps) {
  const tone = variant === 'all-stars' ? 'purple' : variant === 'light' ? 'editorial' : 'kids';
  const at = highlightWord ? title.indexOf(highlightWord) : -1;
  return (
    <section className={cn('cs-mag-page-hero', 'cs-mag-page-hero--' + tone, className)}>
      <div className="container cs-mag-page-hero-inner">
        <div className="cs-mag-page-hero-heading">
          {league && <LeagueLogo league={league} decorative className="cs-mag-page-hero-logo"/>}
          <div className="cs-mag-page-hero-copy">
            <h1>
              {at >= 0 && highlightWord ? <>{title.slice(0,at)}<span className="cs-mag-page-hero-accent">{highlightWord}</span>{title.slice(at+highlightWord.length)}</> : title}
            </h1>
            {subtitle && <p className="cs-mag-page-hero-subtitle">{subtitle}</p>}
            {children && <div className="cs-mag-page-hero-extra">{children}</div>}
          </div>
        </div>
        <div className="cs-mag-page-hero-decoration" aria-hidden="true">
          <span className="cs-mag-page-hero-dots"/>
          <svg viewBox="0 0 100 100" fill="none" focusable="false">
            {tone === 'purple' ? <path d="M50 6 62 35 94 38 70 58 77 90 50 73 23 90 30 58 6 38 38 35Z" fill="currentColor"/> : tone === 'kids' ? <path d="M58 4 12 59H43L32 96 89 40H56L72 4Z" fill="currentColor"/> : <><path d="M27 11 77 19 65 91 15 83Z" stroke="currentColor" strokeWidth="5"/><path d="M44 8 92 29 62 96" stroke="currentColor" strokeWidth="5"/><path d="M47 32 52 45 67 50 53 56 48 70 42 56 28 50 42 45Z" fill="currentColor"/></>}
          </svg>
        </div>
      </div>
    </section>
  );
}
export default PageHero;
