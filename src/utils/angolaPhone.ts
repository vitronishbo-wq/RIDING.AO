/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * RIDING.ao — Helper único de normalização e contacto direto (Angola +244)
 */

export interface NativeContactLinks {
  digits244: string;
  e164: string;
  telHref: string;
  whatsappHref: string;
}

/**
 * Normaliza um número angolano para `2449XXXXXXXX` (12 dígitos).
 * Aceita formatos como:
 * - "923456789" / "923 456 789"
 * - "+244 923 456 789" / "244923456789" / "00244923456789"
 * Retorna `null` se não corresponder a um telemóvel angolano válido.
 */
export function normalizeAngolaPhone(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  let digits = raw.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith('00244')) {
    digits = digits.slice(2);
  }
  if (/^9\d{8}$/.test(digits)) {
    return `244${digits}`;
  }
  if (/^2449\d{8}$/.test(digits)) {
    return digits;
  }
  return null;
}

export function formatAngolaE164(raw?: string | null): string | null {
  const normalized = normalizeAngolaPhone(raw);
  return normalized ? `+${normalized}` : null;
}

export function isValidAngolaPhone(raw?: string | null): boolean {
  return normalizeAngolaPhone(raw) !== null;
}

export function buildNativeContactLinks(
  rawPhone?: string | null,
  prefillText?: string
): NativeContactLinks | null {
  const digits244 = normalizeAngolaPhone(rawPhone);
  if (!digits244) return null;

  const e164 = `+${digits244}`;
  const encodedText = prefillText ? `?text=${encodeURIComponent(prefillText)}` : '';

  return {
    digits244,
    e164,
    telHref: `tel:${e164}`,
    whatsappHref: `https://wa.me/${digits244}${encodedText}`
  };
}
