import { getCountryCallingCode, getCountries, parsePhoneNumberFromString } from 'libphonenumber-js/max';

const TYPES = new Set(['text', 'select', 'number', 'date', 'phone', 'consent']);
const COUNTRIES = new Set(getCountries());
const fail = message => { throw Object.assign(new Error(message), { status: 400 }); };

export function normalizeCustomFieldDefinitions(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 8) fail('Add no more than 8 custom candidate fields.');
  const keys = new Set();
  return value.map((field, index) => {
    const key = typeof (field?.id ?? field?.key) === 'string' ? String(field.id ?? field.key).trim() : '';
    const label = typeof field?.label === 'string' ? field.label.trim() : '';
    const labelHi = typeof field?.label_hi === 'string' ? field.label_hi.trim() : '';
    const type = typeof field?.type === 'string' ? field.type : '';
    const placeholder = typeof field?.placeholder === 'string' ? field.placeholder.trim() : '';
    const placeholderHi = typeof field?.placeholder_hi === 'string' ? field.placeholder_hi.trim() : '';
    if (field?.width !== undefined && !['half', 'full'].includes(field.width)) fail(`Custom field ${index + 1} width must be half or full.`);
    const width = field?.width === 'half' ? 'half' : 'full';
    if (!/^[a-z][a-z0-9_-]{0,39}$/.test(key) || keys.has(key)) fail(`Custom field ${index + 1} needs a unique stable ID using lowercase letters, numbers, hyphens, or underscores.`);
    if (!label || label.length > 40) fail(`Custom field ${index + 1} label must be 1 to 40 characters.`);
    if (labelHi.length > 40) fail(`Custom field ${index + 1} Hindi label must be 40 characters or fewer.`);
    if (!TYPES.has(type)) fail(`Custom field ${index + 1} has an unsupported data type.`);
    if (placeholder.length > 100 || placeholderHi.length > 100) fail(`Custom field ${index + 1} placeholders must be 100 characters or fewer.`);
    keys.add(key);
    let options = [];
    let optionsHi = [];
    if (type === 'select' || type === 'multiselect') {
      if (!Array.isArray(field.options)) fail(`Custom field "${label}" needs a list of choices.`);
      options = field.options.map(option => typeof option === 'string' ? option.trim() : '');
      if (options.length < 1 || options.length > 20 || options.some(option => !option || option.length > 120) || new Set(options).size !== options.length) {
        fail(`Custom field "${label}" needs 1 to 20 unique, non-empty choices (120 characters max each).`);
      }
      if (field.options_hi !== undefined && !Array.isArray(field.options_hi)) fail(`Custom field "${label}" Hindi choices must be a list.`);
      if (Array.isArray(field.options_hi) && field.options_hi.length > 0) {
        if (field.options_hi.length !== options.length || field.options_hi.some(option => typeof option !== 'string' || option.length > 120)) fail(`Custom field "${label}" Hindi choices must match the English choices.`);
        optionsHi = field.options_hi.map(option => option.trim());
      }
    }
    if (type === 'phone' && field.defaultCountry !== undefined && !COUNTRIES.has(field.defaultCountry)) fail(`Custom field "${label}" has an unsupported default country.`);
    const phoneControl = type === 'phone';
    const defaultCountry = COUNTRIES.has(field?.defaultCountry) ? field.defaultCountry : 'IN';
    return { id: key, key, label, label_hi: labelHi, type, required: field.required === true, placeholder, placeholder_hi: placeholderHi, options, options_hi: optionsHi, width, defaultCountry, phoneControl };
  });
}

function normalizedPhone(field, value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !COUNTRIES.has(value.country) || typeof value.number !== 'string') return null;
  const dial = `+${getCountryCallingCode(value.country)}`;
  if (value.dial !== dial || !value.number.trim()) return null;
  const parsed = parsePhoneNumberFromString(value.number, value.country);
  if (!parsed?.isValid() || parsed.country !== value.country || parsed.countryCallingCode !== dial.slice(1)) return null;
  return { country: value.country, dial, number: parsed.nationalNumber, e164: parsed.number };
}

export function validateCustomFieldValues(definitions, values) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) return null;
  const allowed = new Set(definitions.map(field => field.key));
  if (Object.keys(values).some(key => !allowed.has(key))) return null;
  const cleaned = {};
  for (const field of definitions) {
    const value = values[field.key];
    if (field.type === 'consent') {
      if (field.required && value !== true) return null;
      if (value !== undefined && typeof value !== 'boolean') return null;
      if (value !== undefined) cleaned[field.key] = value;
      continue;
    }
    if (field.type === 'phone' && field.phoneControl) {
      if ((value === undefined || value === null || value === '') && !field.required) continue;
      const phone = normalizedPhone(field, value);
      if (!phone) return null;
      cleaned[field.key] = phone;
      continue;
    }
    if ((value === undefined || value === null || value === '') && !field.required) continue;
    if (field.type === 'multiselect') {
      if (!Array.isArray(value) || value.length > field.options.length || new Set(value).size !== value.length || value.some(item => typeof item !== 'string' || !field.options.includes(item))) return null;
      if (field.required && !value.length) return null;
      cleaned[field.key] = value;
      continue;
    }
    if (typeof value !== 'string' || value.length > 2000 || (field.required && !value.trim())) return null;
    if (value === '') continue;
    if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return null;
    if (field.type === 'number' && (!Number.isFinite(Number(value)) || value.trim() === '')) return null;
    if (field.type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value)) return null;
    if (field.type === 'select' && !field.options.includes(value)) return null;
    cleaned[field.key] = value.trim();
  }
  return cleaned;
}
