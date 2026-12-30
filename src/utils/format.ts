/**
 * Display formatting helpers for monetary amounts & percentages.
 * All pipeline calculations stay in canonical INR; formatting happens only at the UI edge.
 */

import type { DisplayUnit } from '../pipeline/types';

export function getDisplayDivisor(unit: DisplayUnit): number {
  return unit === 'crores' ? 10_000_000 : 100_000;
}

export function getUnitShortLabel(unit: DisplayUnit): string {
  return unit === 'crores' ? 'Cr' : 'L';
}

export function getUnitFullLabel(unit: DisplayUnit): string {
  return unit === 'crores' ? '₹ Crores' : '₹ Lakhs';
}

/** Converts canonical INR into a plain number in the selected display unit (for charts). */
export function inrToDisplayNumber(
  valueInr: number | null,
  unit: DisplayUnit,
): number | null {
  if (valueInr === null || !Number.isFinite(valueInr)) return null;
  const raw = valueInr / getDisplayDivisor(unit);
  return Math.round(raw * 100) / 100;
}

/** Formats canonical INR in the selected display unit, e.g. "₹1,124.60 L" or "₹11.25 Cr". */
export function formatInrInUnit(
  valueInr: number | null,
  unit: DisplayUnit,
  options?: { decimals?: number; includeUnit?: boolean },
): string {
  if (valueInr === null || !Number.isFinite(valueInr)) return '—';
  const decimals = options?.decimals ?? 2;
  const includeUnit = options?.includeUnit ?? true;
  const sign = valueInr < 0 ? '−' : '';
  const scaled = Math.abs(valueInr) / getDisplayDivisor(unit);
  const formatted = scaled.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return includeUnit ? `${sign}₹${formatted} ${getUnitShortLabel(unit)}` : `${sign}₹${formatted}`;
}

/** Formats signed change, e.g. "+₹10.00 L" or "−₹1.70 L". */
export function formatSignedInrInUnit(
  deltaInr: number | null,
  unit: DisplayUnit,
): string {
  if (deltaInr === null || !Number.isFinite(deltaInr)) return '—';
  if (deltaInr === 0) return `₹0.00 ${getUnitShortLabel(unit)}`;
  const prefix = deltaInr > 0 ? '+' : '';
  return `${prefix}${formatInrInUnit(deltaInr, unit)}`;
}

/** Compact chart axis tick formatter, e.g. "₹400L" or "₹8Cr". */
export function formatAxisTick(value: number, unit: DisplayUnit): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  const digits = abs >= 100 || Number.isInteger(abs) ? 0 : abs >= 10 ? 1 : 2;
  return `${sign}₹${abs.toFixed(digits)}${getUnitShortLabel(unit)}`;
}

/** Formats a percentage safely, e.g. "8.6%" or "−16.8%". */
export function formatPercent(value: number | null, decimals = 1): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '−' : '';
  return `${sign}${Math.abs(value).toFixed(decimals)}%`;
}

/** Formats INR cleanly for capital/loan amounts (auto Cr vs L vs rupees). */
export function formatInrSmart(valueInr: number | null): string {
  if (valueInr === null || !Number.isFinite(valueInr)) return '—';
  const sign = valueInr < 0 ? '−' : '';
  const abs = Math.abs(valueInr);
  if (abs >= 10_000_000) {
    return `${sign}₹${(abs / 10_000_000).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} Cr`;
  }
  if (abs >= 100_000) {
    return `${sign}₹${(abs / 100_000).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} L`;
  }
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}
