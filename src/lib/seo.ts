import { SITE } from '../config/site';
import { LINKS, confirmedSocials } from '../config/links';

export function absolute(path: string, site: URL | undefined): string {
  return new URL(path, site ?? 'https://marketbreakoutlive.example').toString().replace(/\/$/, '') || '/';
}

export function organizationLd(site: URL | undefined) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${absolute('/', site)}#organization`,
    name: SITE.name,
    alternateName: SITE.shortName,
    url: absolute('/', site),
    logo: absolute('/favicon.svg', site),
    sameAs: [LINKS.youtube, ...confirmedSocials().filter((s) => s.id !== 'youtube').map((s) => s.href)],
    founder: SITE.founders.map((name) => ({ '@type': 'Person', name })),
  };
}

export function websiteLd(site: URL | undefined) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${absolute('/', site)}#website`,
    name: SITE.name,
    alternateName: SITE.shortName,
    url: absolute('/', site),
    inLanguage: SITE.lang,
    publisher: { '@id': `${absolute('/', site)}#organization` },
  };
}

export function breadcrumbLd(items: { name: string; path: string }[], site: URL | undefined) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: absolute(it.path, site),
    })),
  };
}

export function faqLd(faqs: { q: string; a: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}
