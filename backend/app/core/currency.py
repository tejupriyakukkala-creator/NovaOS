from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class CountryCurrencyInfo:
    country_code: str
    country_name: str
    currency: str
    symbol: str
    locale: str
    rate_from_usd: float
    decimals: int = 2


SUPPORTED_COUNTRIES: tuple[CountryCurrencyInfo, ...] = (
    CountryCurrencyInfo("US", "United States", "USD", "$", "en-US", 1.0, 2),
    CountryCurrencyInfo("IN", "India", "INR", "₹", "en-IN", 84.5, 2),
    CountryCurrencyInfo("GB", "United Kingdom", "GBP", "£", "en-GB", 0.79, 2),
    CountryCurrencyInfo("DE", "Germany (EU)", "EUR", "€", "de-DE", 0.92, 2),
    CountryCurrencyInfo("FR", "France (EU)", "EUR", "€", "fr-FR", 0.92, 2),
    CountryCurrencyInfo("CA", "Canada", "CAD", "CA$", "en-CA", 1.40, 2),
    CountryCurrencyInfo("AU", "Australia", "AUD", "A$", "en-AU", 1.54, 2),
    CountryCurrencyInfo("JP", "Japan", "JPY", "¥", "ja-JP", 154.0, 0),
    CountryCurrencyInfo("SG", "Singapore", "SGD", "S$", "en-SG", 1.34, 2),
    CountryCurrencyInfo("AE", "United Arab Emirates", "AED", "AED ", "en-AE", 3.67, 2),
    CountryCurrencyInfo("CH", "Switzerland", "CHF", "CHF ", "de-CH", 0.88, 2),
    CountryCurrencyInfo("KR", "South Korea", "KRW", "₩", "ko-KR", 1390.0, 0),
    CountryCurrencyInfo("BR", "Brazil", "BRL", "R$", "pt-BR", 5.80, 2),
    CountryCurrencyInfo("MX", "Mexico", "MXN", "MX$", "es-MX", 20.2, 2),
    CountryCurrencyInfo("ZA", "South Africa", "ZAR", "R", "en-ZA", 18.1, 2),
)

COUNTRY_BY_CODE: dict[str, CountryCurrencyInfo] = {c.country_code: c for c in SUPPORTED_COUNTRIES}
CURRENCY_BY_CODE: dict[str, CountryCurrencyInfo] = {}
for _c in SUPPORTED_COUNTRIES:
    if _c.currency not in CURRENCY_BY_CODE:
        CURRENCY_BY_CODE[_c.currency] = _c


def get_country_info(country_code: str | None) -> CountryCurrencyInfo:
    code = (country_code or "US").strip().upper()
    return COUNTRY_BY_CODE.get(code, COUNTRY_BY_CODE["US"])


def get_currency_info(currency_code: str | None) -> CountryCurrencyInfo:
    code = (currency_code or "USD").strip().upper()
    return CURRENCY_BY_CODE.get(code, COUNTRY_BY_CODE["US"])


def convert_amount(amount: float, from_currency: str | None, to_currency: str | None) -> float:
    src = get_currency_info(from_currency)
    dst = get_currency_info(to_currency)
    if src.currency == dst.currency:
        return round(float(amount), dst.decimals)
    usd_value = float(amount) / src.rate_from_usd
    converted = usd_value * dst.rate_from_usd
    return round(converted, dst.decimals)


def format_money(amount: float, currency_code: str | None) -> str:
    info = get_currency_info(currency_code)
    if info.decimals == 0:
        return f"{info.symbol}{round(amount):,}"
    return f"{info.symbol}{amount:,.2f}"


def list_supported_countries() -> list[dict[str, Any]]:
    return [
        {
            "country_code": c.country_code,
            "country_name": c.country_name,
            "currency": c.currency,
            "symbol": c.symbol,
            "locale": c.locale,
            "rate_from_usd": c.rate_from_usd,
            "decimals": c.decimals,
        }
        for c in SUPPORTED_COUNTRIES
    ]

