/**
 * Legal Documents API service (Privacy Policy & Terms and Conditions).
 * Fetches HTML/structured content from API and parses it for native cards,
 * falling back cleanly to bundled defaults if offline.
 */

import { ENDPOINTS } from '../config/api';
import {
  DEFAULT_CONTACT,
  DEFAULT_PRIVACY_POLICY,
  DEFAULT_TERMS_CONDITIONS,
} from '../constants/legalDefaults';
import { apiClient } from './apiClient';

function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html = '') {
  return decodeHtmlEntities(String(html).replace(/<[^>]+>/g, ' '));
}

function pickSectionIcon(title = '', fallback = 'document-text-outline') {
  const t = title.toLowerCase();
  if (t.includes('overview') || t.includes('acceptance') || t.includes('liability')) {
    return 'shield-checkmark-outline';
  }
  if (t.includes('collect') || t.includes('purpose')) return 'folder-open-outline';
  if (t.includes('use your') || t.includes('usage')) return 'analytics-outline';
  if (t.includes('payment') || t.includes('razorpay')) return 'card-outline';
  if (t.includes('security') || t.includes('storage')) return 'lock-closed-outline';
  if (t.includes('delet') || t.includes('suspension')) return 'trash-outline';
  if (t.includes('trial') || t.includes('subscription') || t.includes('plan')) return 'pricetags-outline';
  if (t.includes('account') || t.includes('otp')) return 'person-circle-outline';
  if (t.includes('invoice') || t.includes('tax')) return 'document-text-outline';
  if (t.includes('acceptable') || t.includes('restrict')) return 'ban-outline';
  if (t.includes('law') || t.includes('govern')) return 'business-outline';
  if (t.includes('contact')) return 'mail-outline';
  if (t.includes('update') || t.includes('change')) return 'refresh-circle-outline';
  return fallback;
}

export function parseHtmlToSections(html = '', defaultIcon = 'document-text-outline') {
  const source = String(html || '').trim();
  if (!source) return [];

  // Split by <h2>...</h2> blocks
  const h2Regex = /<h2[^>]*>([\s\S]*?)<\/h2>/gi;
  const matches = [...source.matchAll(h2Regex)];

  if (matches.length === 0) {
    // Plain paragraphs without headings
    const paragraphs = [...source.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => stripTags(m[1]))
      .filter(Boolean);
    if (paragraphs.length > 0) {
      return [
        {
          id: 'sec-1',
          icon: defaultIcon,
          title: 'Policy Details',
          body: paragraphs.join('\n\n'),
          bullets: [],
        },
      ];
    }
    const plain = stripTags(source);
    return plain
      ? [{ id: 'sec-1', icon: defaultIcon, title: 'Policy Details', body: plain, bullets: [] }]
      : [];
  }

  return matches.map((match, idx) => {
    const rawHeading = stripTags(match[1]);
    const cleanTitle = rawHeading.replace(/^\d+\.\s*/, '').trim() || `Section ${idx + 1}`;
    const bodyStart = (match.index || 0) + match[0].length;
    const bodyEnd = idx + 1 < matches.length ? matches[idx + 1].index : source.length;
    const blockHtml = source.slice(bodyStart, bodyEnd);

    const paragraphs = [...blockHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
      .map((m) => stripTags(m[1]))
      .filter(Boolean);

    const bullets = [...blockHtml.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)]
      .map((m) => stripTags(m[1]))
      .filter(Boolean);

    let body = paragraphs.join('\n\n');
    if (!body && bullets.length === 0) {
      body = stripTags(blockHtml);
    }

    return {
      id: `sec-${idx + 1}`,
      icon: pickSectionIcon(cleanTitle, defaultIcon),
      title: cleanTitle,
      body,
      bullets,
    };
  });
}

function normalizeDocument(raw, fallback) {
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }

  const defaultIcon =
    fallback.slug === 'privacy-policy' ? 'shield-checkmark-outline' : 'document-text-outline';

  let sections = Array.isArray(raw.sections) ? raw.sections : [];
  if (sections.length === 0 && typeof raw.content === 'string' && raw.content.trim()) {
    sections = parseHtmlToSections(raw.content, defaultIcon);
  }

  const contact =
    raw.contact && typeof raw.contact === 'object'
      ? {
          email: raw.contact.email || raw.contact_email || DEFAULT_CONTACT.email,
          phone: raw.contact.phone || DEFAULT_CONTACT.phone,
          website: raw.contact.website || DEFAULT_CONTACT.website,
        }
      : {
          email: raw.contact_email || fallback.contact?.email || DEFAULT_CONTACT.email,
          phone: fallback.contact?.phone || DEFAULT_CONTACT.phone,
          website: fallback.contact?.website || DEFAULT_CONTACT.website,
        };

  return {
    slug: raw.slug || fallback.slug,
    title: raw.title || fallback.title,
    subtitle: raw.subtitle || fallback.subtitle,
    version: raw.version || fallback.version || '1.0',
    last_updated: raw.last_updated || raw.effective_date || fallback.last_updated,
    company_name: raw.company_name || fallback.company_name || 'Vision Technolabs',
    app_name: raw.app_name || fallback.app_name || 'billbook24',
    contact,
    summary: raw.summary || fallback.summary || '',
    sections: sections.length > 0 ? sections : fallback.sections,
  };
}

async function fetchDocument(endpoint, fallback, options = {}) {
  try {
    const res = await apiClient.get(endpoint, {}, { cacheTTL: 120000, ...options });
    const payload = res?.data && typeof res.data === 'object' ? res.data : res;
    if (res?.status && payload && (payload.content || payload.sections || payload.title)) {
      return {
        doc: normalizeDocument(payload, fallback),
        source: 'api',
        error: null,
      };
    }
    return {
      doc: fallback,
      source: 'default',
      error: res?.message || null,
    };
  } catch (err) {
    return {
      doc: fallback,
      source: 'default',
      error: err?.message || 'Unable to sync from server',
    };
  }
}

export const legalService = {
  getPrivacyPolicy: async (options = {}) =>
    fetchDocument(ENDPOINTS.GET_PRIVACY_POLICY, DEFAULT_PRIVACY_POLICY, options),

  getTermsConditions: async (options = {}) =>
    fetchDocument(ENDPOINTS.GET_TERMS_CONDITIONS, DEFAULT_TERMS_CONDITIONS, options),
};

export default legalService;
