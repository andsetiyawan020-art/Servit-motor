/**
 * Single source of truth for all service target calculations.
 *
 * Every page and component that shows status, progress, remaining KM,
 * or next service date MUST import from here — never inline its own logic.
 */

import { ServiceSchedule, AppSettings } from './storage';
import { differenceInDays, parseISO } from 'date-fns';

export type ServiceStatus = 'due' | 'urgent' | 'warning' | 'ok';

export interface ServiceStatusResult {
  /** lastServiceOdometer + intervalKm */
  nextOdo: number;
  /** nextOdo - currentOdometer  (negative → overdue) */
  odoDiff: number;
  /** lastServiceDate + intervalDays */
  nextDate: Date;
  /** differenceInDays(nextDate, today)  (negative → overdue) */
  daysDiff: number;
  /** 0–100 % of the interval consumed */
  progress: number;
  /** Canonical status used by every UI element */
  status: ServiceStatus;
}

type Thresholds = Pick<
  AppSettings,
  'urgentThresholdKm' | 'warningThresholdKm' | 'urgentThresholdDays' | 'warningThresholdDays'
>;

/**
 * Compute the full status of a single service schedule.
 *
 * Status priority (highest → lowest):
 *   due     – odometer or date already passed
 *   urgent  – within urgentThresholdKm OR urgentThresholdDays
 *   warning – within warningThresholdKm OR warningThresholdDays
 *   ok      – otherwise
 */
export function calcServiceStatus(
  schedule: ServiceSchedule,
  currentOdometer: number,
  settings: Thresholds,
): ServiceStatusResult {
  const nextOdo = schedule.lastServiceOdometer + schedule.intervalKm;
  const odoDiff = nextOdo - currentOdometer;

  const lastDate = parseISO(schedule.lastServiceDate);
  const nextDate = new Date(
    lastDate.getTime() + schedule.intervalDays * 24 * 60 * 60 * 1000,
  );
  const daysDiff = differenceInDays(nextDate, new Date());

  const progress =
    schedule.intervalKm > 0
      ? Math.min(
          100,
          Math.max(
            0,
            ((currentOdometer - schedule.lastServiceOdometer) / schedule.intervalKm) * 100,
          ),
        )
      : 0;

  // Only apply date-based checks when the schedule actually has a day interval.
  // When intervalDays = 0, nextDate == lastServiceDate (a past date), so
  // daysDiff would be negative and incorrectly fire 'due' even when plenty
  // of km remain.
  const useDays = schedule.intervalDays > 0;

  let status: ServiceStatus = 'ok';
  if (odoDiff <= 0 || (useDays && daysDiff <= 0)) {
    status = 'due';
  } else if (
    odoDiff <= settings.urgentThresholdKm ||
    (useDays && daysDiff <= settings.urgentThresholdDays)
  ) {
    status = 'urgent';
  } else if (
    odoDiff <= settings.warningThresholdKm ||
    (useDays && daysDiff <= settings.warningThresholdDays)
  ) {
    status = 'warning';
  }

  return { nextOdo, odoDiff, nextDate, daysDiff, progress, status };
}

/**
 * Count urgent / warning schedules for a vehicle.
 * "due" schedules are counted as urgent (they need service now).
 */
export function calcVehicleUrgency(
  schedules: ServiceSchedule[],
  currentOdometer: number,
  settings: Thresholds,
): { urgent: number; warning: number } {
  let urgent = 0;
  let warning = 0;
  schedules.forEach(s => {
    const { status } = calcServiceStatus(s, currentOdometer, settings);
    if (status === 'due' || status === 'urgent') urgent++;
    else if (status === 'warning') warning++;
  });
  return { urgent, warning };
}

/** CSS helpers — maps status to Tailwind color tokens used across the app. */
export const STATUS_COLORS: Record<
  ServiceStatus,
  { bg: string; text: string; border: string; gradient: string }
> = {
  due:     { bg: 'bg-destructive', text: 'text-destructive', border: 'border-destructive/50',  gradient: 'from-destructive/10' },
  urgent:  { bg: 'bg-destructive', text: 'text-destructive', border: 'border-destructive/50',  gradient: 'from-destructive/10' },
  warning: { bg: 'bg-warning',     text: 'text-warning',     border: 'border-warning/40',      gradient: 'from-warning/10'     },
  ok:      { bg: 'bg-success',     text: 'text-success',     border: 'border-border',           gradient: 'from-success/5'      },
};
