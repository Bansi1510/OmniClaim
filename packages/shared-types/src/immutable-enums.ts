/**
 * Immutable Numeric Reference Enums & Static Option Sets
 *
 * Uses compact, unchanging numeric codes (1, 2, 3...) for universal reference
 * values (Gender, MaritalStatus, RelationshipType, IdDocumentType, etc.)
 * that never change at runtime.
 *
 * Shared across @omniclaim/api, @omniclaim/web, and @omniclaim/mobile.
 */

export interface NumericEnumOption<T extends number = number> {
  readonly value: T;
  readonly key: string;
  readonly label: string;
}

export function buildNumericEnumOptions<T extends Record<string, number>>(
  enumObj: T,
  labels?: Partial<Record<T[keyof T], string>>,
): ReadonlyArray<NumericEnumOption<T[keyof T]>> {
  const entries = (Object.entries(enumObj) as Array<[string, T[keyof T]]>).sort(
    (a, b) => a[1] - b[1],
  );

  return Object.freeze(
    entries.map(([key, value]) =>
      Object.freeze({
        value,
        key,
        label:
          labels?.[value] ??
          key
            .toLowerCase()
            .split('_')
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' '),
      }),
    ),
  );
}

// ==========================================
// 1. PERSONAL & IDENTITY NUMERIC ENUMS
// ==========================================

export const Gender = Object.freeze({
  MALE: 1,
  FEMALE: 2,
  NON_BINARY: 3,
  OTHER: 4,
  PREFER_NOT_TO_SAY: 5,
} as const);
export type Gender = (typeof Gender)[keyof typeof Gender];
export const GENDER_OPTIONS = buildNumericEnumOptions(Gender, {
  [Gender.PREFER_NOT_TO_SAY]: 'Prefer not to say',
});

export const MaritalStatus = Object.freeze({
  SINGLE: 1,
  MARRIED: 2,
  DIVORCED: 3,
  WIDOWED: 4,
  SEPARATED: 5,
} as const);
export type MaritalStatus = (typeof MaritalStatus)[keyof typeof MaritalStatus];
export const MARITAL_STATUS_OPTIONS = buildNumericEnumOptions(MaritalStatus);

export const RelationshipType = Object.freeze({
  SELF: 1,
  SPOUSE: 2,
  CHILD: 3,
  PARENT: 4,
  SIBLING: 5,
  BUSINESS_PARTNER: 6,
  OTHER: 7,
} as const);
export type RelationshipType = (typeof RelationshipType)[keyof typeof RelationshipType];
export const RELATIONSHIP_OPTIONS = buildNumericEnumOptions(RelationshipType);

export const IdDocumentType = Object.freeze({
  NATIONAL_ID: 1,
  PASSPORT: 2,
  DRIVING_LICENSE: 3,
  TAX_ID: 4,
  VEHICLE_RC: 5,
  BUSINESS_REGISTRATION: 6,
} as const);
export type IdDocumentType = (typeof IdDocumentType)[keyof typeof IdDocumentType];
export const ID_DOCUMENT_TYPE_OPTIONS = buildNumericEnumOptions(IdDocumentType, {
  [IdDocumentType.NATIONAL_ID]: 'National ID',
  [IdDocumentType.TAX_ID]: 'Tax ID / SSN / PAN',
  [IdDocumentType.VEHICLE_RC]: 'Vehicle Registration Certificate (RC)',
});

// ==========================================
// 2. CONTACT, ADDRESS & PLATFORM NUMERIC ENUMS
// ==========================================

export const AddressType = Object.freeze({
  RESIDENTIAL: 1,
  OFFICE: 2,
  BILLING: 3,
  GARAGE: 4,
} as const);
export type AddressType = (typeof AddressType)[keyof typeof AddressType];
export const ADDRESS_TYPE_OPTIONS = buildNumericEnumOptions(AddressType);

export const ContactPreference = Object.freeze({
  EMAIL: 1,
  SMS: 2,
  PUSH: 3,
  PHONE: 4,
} as const);
export type ContactPreference = (typeof ContactPreference)[keyof typeof ContactPreference];
export const CONTACT_PREFERENCE_OPTIONS = buildNumericEnumOptions(ContactPreference);

export const PlatformType = Object.freeze({
  WEB: 1,
  MOBILE: 2,
  API: 3,
} as const);
export type PlatformType = (typeof PlatformType)[keyof typeof PlatformType];
export const PLATFORM_TYPE_OPTIONS = buildNumericEnumOptions(PlatformType);

// ==========================================
// 3. CALENDAR, CURRENCY & UNIVERSAL NUMERIC ENUMS
// ==========================================

export const DayOfWeek = Object.freeze({
  MONDAY: 1,
  TUESDAY: 2,
  WEDNESDAY: 3,
  THURSDAY: 4,
  FRIDAY: 5,
  SATURDAY: 6,
  SUNDAY: 7,
} as const);
export type DayOfWeek = (typeof DayOfWeek)[keyof typeof DayOfWeek];
export const DAY_OF_WEEK_OPTIONS = buildNumericEnumOptions(DayOfWeek);

export const CurrencyCode = Object.freeze({
  USD: 1,
  EUR: 2,
  GBP: 3,
  INR: 4,
  CAD: 5,
  AUD: 6,
} as const);
export type CurrencyCode = (typeof CurrencyCode)[keyof typeof CurrencyCode];
export const CURRENCY_CODE_OPTIONS = buildNumericEnumOptions(CurrencyCode, {
  [CurrencyCode.USD]: 'USD ($)',
  [CurrencyCode.EUR]: 'EUR (€)',
  [CurrencyCode.GBP]: 'GBP (£)',
  [CurrencyCode.INR]: 'INR (₹)',
  [CurrencyCode.CAD]: 'CAD ($)',
  [CurrencyCode.AUD]: 'AUD ($)',
});

export const YesNo = Object.freeze({
  NO: 0,
  YES: 1,
} as const);
export type YesNo = (typeof YesNo)[keyof typeof YesNo];
export const YES_NO_OPTIONS = buildNumericEnumOptions(YesNo);

export const MeasurementUnit = Object.freeze({
  KM: 1,
  MI: 2,
  KG: 3,
  LB: 4,
  CM: 5,
  INCH: 6,
} as const);
export type MeasurementUnit = (typeof MeasurementUnit)[keyof typeof MeasurementUnit];
export const MEASUREMENT_UNIT_OPTIONS = buildNumericEnumOptions(MeasurementUnit);
