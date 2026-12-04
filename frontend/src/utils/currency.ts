export const DEFAULT_COUNTRIES = [
  { country_code: "US", country_name: "United States", currency: "USD", symbol: "$", locale: "en-US" },
  { country_code: "IN", country_name: "India", currency: "INR", symbol: "₹", locale: "en-IN" },
  { country_code: "GB", country_name: "United Kingdom", currency: "GBP", symbol: "£", locale: "en-GB" },
  { country_code: "DE", country_name: "Germany (EU)", currency: "EUR", symbol: "€", locale: "de-DE" },
  { country_code: "FR", country_name: "France (EU)", currency: "EUR", symbol: "€", locale: "fr-FR" },
  { country_code: "CA", country_name: "Canada", currency: "CAD", symbol: "CA$", locale: "en-CA" },
  { country_code: "AU", country_name: "Australia", currency: "AUD", symbol: "A$", locale: "en-AU" },
  { country_code: "JP", country_name: "Japan", currency: "JPY", symbol: "¥", locale: "ja-JP" },
  { country_code: "SG", country_name: "Singapore", currency: "SGD", symbol: "S$", locale: "en-SG" },
  { country_code: "AE", country_name: "United Arab Emirates", currency: "AED", symbol: "AED ", locale: "en-AE" },
  { country_code: "CH", country_name: "Switzerland", currency: "CHF", symbol: "CHF ", locale: "de-CH" },
  { country_code: "KR", country_name: "South Korea", currency: "KRW", symbol: "₩", locale: "ko-KR" },
  { country_code: "BR", country_name: "Brazil", currency: "BRL", symbol: "R$", locale: "pt-BR" },
  { country_code: "MX", country_name: "Mexico", currency: "MXN", symbol: "MX$", locale: "es-MX" },
  { country_code: "ZA", country_name: "South Africa", currency: "ZAR", symbol: "R", locale: "en-ZA" },
];

export function formatLocalizedMoney(
  amount: number,
  currency = "USD",
  locale = "en-US",
  decimals = 2
): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(decimals)}`;
  }
}

