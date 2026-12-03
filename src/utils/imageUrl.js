/**
 * Resolves relative server paths and bare filenames into full production URLs.
 */

import { BASE_URL } from '../config/api';

export const API_BASE_URL = BASE_URL.replace(/\/+$/, '');

export const resolveImageUrl = (imageUrl, type = 'product') => {
  if (!imageUrl || typeof imageUrl !== 'string') return null;
  const trimmed = imageUrl.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;

  const base = API_BASE_URL;

  if (trimmed.includes('localhost/kaushik/billbook')) {
    return trimmed.replace(/https?:\/\/localhost\/kaushik\/billbook\/?/i, `${base}/`);
  }

  if (/^(https?:|\/\/|data:image|file:|content:|ph:|assets-library:)/i.test(trimmed)) {
    return trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  }

  if (trimmed.startsWith('uploads/') || trimmed.startsWith('assets/')) {
    return `${base}/${trimmed}`;
  }

  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/')) {
    return `${base}${trimmed}`;
  }

  let folder = 'uploads/products';
  if (type === 'profile') folder = 'uploads/profile';
  if (type === 'signature') folder = 'uploads/signatures';

  return `${base}/${folder}/${trimmed.replace(/^\/+/, '')}`;
};

export const resolveProfileImageUrl = (imageUrl) => resolveImageUrl(imageUrl, 'profile');
export const resolveProductImageUrl = (imageUrl) => resolveImageUrl(imageUrl, 'product');
export const resolveSignatureUrl = (imageUrl) => resolveImageUrl(imageUrl, 'signature');

export default resolveImageUrl;
