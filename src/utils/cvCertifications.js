export const CERTIFICATION_BULLET = '• ';

const BULLET_PREFIX_RE = /^[\s]*[•●▪◦‣·\-*]+\s*/;

export const emptyCertification = () => ({ heading: '', details: '' });

export const stripCertificationBullet = (line) =>
  String(line || '').replace(BULLET_PREFIX_RE, '');

export const certificationDetailLines = (details) =>
  String(details || '')
    .split(/\r?\n/)
    .map((line) => stripCertificationBullet(line).trim())
    .filter(Boolean);

export const formatCertificationDetailsForInput = (details) => {
  const text = String(details || '');
  if (!text) return '';
  const endsWithNewline = /\r?\n$/.test(text);
  const lines = text.split(/\r?\n/);
  return lines
    .map((line, index) => {
      const isTrailingEmpty = endsWithNewline && index === lines.length - 1 && line === '';
      if (!line.trim()) {
        return isTrailingEmpty || line.includes('•') ? CERTIFICATION_BULLET : line;
      }
      const stripped = stripCertificationBullet(line);
      return stripped ? `${CERTIFICATION_BULLET}${stripped}` : CERTIFICATION_BULLET;
    })
    .join('\n');
};

export const toCertificationFormEntry = (entry) => {
  if (typeof entry === 'string') {
    return { heading: entry, details: '' };
  }
  if (!entry || typeof entry !== 'object') return emptyCertification();
  return {
    heading: String(
      entry.heading ||
        entry.title ||
        entry.name ||
        entry.certification ||
        entry.course ||
        ''
    ),
    details: Array.isArray(entry.details)
      ? entry.details.join('\n')
      : String(entry.details || entry.description || entry.detail || ''),
  };
};

export const ensureCertificationDetailBullets = (rawValue) => {
  const value = String(rawValue || '');
  if (!value) return '';
  return value
    .split('\n')
    .map((line) => {
      if (!line) return '';
      if (line === '•' || line === '• ') return CERTIFICATION_BULLET;
      if (line.startsWith(CERTIFICATION_BULLET)) return line;
      const stripped = stripCertificationBullet(line);
      return stripped ? `${CERTIFICATION_BULLET}${stripped}` : CERTIFICATION_BULLET;
    })
    .join('\n');
};

export const normalizeCertification = (entry) => {
  if (entry == null) return null;
  if (typeof entry === 'string') {
    const heading = entry.trim();
    return heading ? { heading, details: '' } : null;
  }
  if (typeof entry !== 'object') return null;

  const heading = String(
    entry.heading ||
      entry.Heading ||
      entry.title ||
      entry.Title ||
      entry.name ||
      entry.Name ||
      entry.certification ||
      entry.Certification ||
      entry.course ||
      entry.Course ||
      ''
  ).trim();

  const detailsSource =
    entry.details ||
    entry.Details ||
    entry.description ||
    entry.Description ||
    entry.detail ||
    '';
  const details = Array.isArray(detailsSource)
    ? detailsSource.map((line) => stripCertificationBullet(line).trim()).filter(Boolean).join('\n')
    : certificationDetailLines(detailsSource).join('\n');

  if (!heading && !details) return null;
  return { heading, details };
};

export const normalizeCertifications = (source) => {
  if (source == null) return [];
  const list = Array.isArray(source) ? source : [source];
  return list.map(normalizeCertification).filter(Boolean);
};

export const certificationHasContent = (entry) => Boolean(normalizeCertification(entry));

export const captureCertificationsFromDOM = () => {
  if (typeof document === 'undefined') return [];

  const groups = document.querySelectorAll('.certification-group');
  if (groups.length > 0) {
    return Array.from(groups)
      .map((group) =>
        normalizeCertification({
          heading: group.querySelector('.certification-heading-input')?.value || '',
          details: group.querySelector('.certification-details-textarea')?.value || '',
        })
      )
      .filter(Boolean);
  }

  const certInputs = document.querySelectorAll('.certifications-section input[type="text"]');
  return Array.from(certInputs)
    .map((input) => normalizeCertification(input.value))
    .filter(Boolean);
};

export const handleCertificationDetailsKeyDown = (event, onValueChange) => {
  if (event.key !== 'Enter' || event.shiftKey) return;

  event.preventDefault();
  const textarea = event.target;
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? start;
  const nextValue = `${textarea.value.slice(0, start)}\n${CERTIFICATION_BULLET}${textarea.value.slice(end)}`;
  onValueChange(nextValue);

  const cursor = start + 1 + CERTIFICATION_BULLET.length;
  requestAnimationFrame(() => {
    try {
      textarea.setSelectionRange(cursor, cursor);
    } catch {
      // Ignore if the textarea unmounted.
    }
  });
};
