/** Public tracking configuration; invalid or absent IDs disable their tag. */
export function analyticsId(value: string | undefined, kind: 'meta' | 'ga4'): string | undefined {
  const id = value?.trim();
  if (!id) return undefined;
  if (kind === 'meta') return /^\d+$/.test(id) ? id : undefined;
  return /^G-[A-Z0-9]+$/.test(id) && id !== 'G-XXXXXXXXXX' ? id : undefined;
}

/** Keep Next route paths and SDK page metadata on the same absolute URL. */
export function pageViewProperties(url: string | undefined, location: string) {
  const page = new URL(url || location, location);
  if (page.protocol !== 'http:' && page.protocol !== 'https:') {
    throw new Error('Pageviews require an HTTP URL');
  }
  return {
    $current_url: page.href,
    $pathname: page.pathname,
    measurement_definition: 'blanklogo.pageview.v2',
  };
}
