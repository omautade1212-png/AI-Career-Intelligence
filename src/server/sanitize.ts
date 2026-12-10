export interface SanitizeResult {
  sanitizedText: string;
  redactedItemsCount: number;
}

/**
 * Removes unnecessary personal contact details (emails, phone numbers,
 * street addresses) before sending resume content to the AI model.
 * Preserves academic institutions, technical skills, projects, and work history.
 */
export function sanitizeResumeText(rawText: string): SanitizeResult {
  let text = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  let redactedItemsCount = 0;

  // Redact email addresses
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
  text = text.replace(emailRegex, () => {
    redactedItemsCount += 1;
    return '[EMAIL_REDACTED]';
  });

  // Redact international and domestic phone numbers while avoiding years/GPA/dates
  const phoneRegex =
    /(?:(?:\+?\d{1,3}[-.\s]?)?(?:\(\d{2,4}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}\b)/g;
  text = text.replace(phoneRegex, (match) => {
    // Skip short numeric ranges like 2022-2026
    const digitsOnly = match.replace(/\D/g, '');
    if (digitsOnly.length < 10) {
      return match;
    }
    redactedItemsCount += 1;
    return '[PHONE_REDACTED]';
  });

  // Redact common street address lines (e.g., "1234 Elm Street, Apt 4B")
  const streetAddressRegex =
    /\b\d{1,5}\s+[A-Za-z0-9.\s]{2,35}\b(?:Street|St|Avenue|Ave|Boulevard|Blvd|Road|Rd|Lane|Ln|Drive|Dr|Court|Ct|Way|Parkway|Pkwy)\b\.?(?:\s*,?\s*(?:Apt|Suite|Unit|#)\s*[A-Za-z0-9-]+)?/gi;
  text = text.replace(streetAddressRegex, () => {
    redactedItemsCount += 1;
    return '[ADDRESS_REDACTED]';
  });

  // Collapse excessive blank lines
  text = text.replace(/\n{3,}/g, '\n\n').trim();

  return {
    sanitizedText: text,
    redactedItemsCount,
  };
}
