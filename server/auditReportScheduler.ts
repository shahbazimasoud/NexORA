import { getAllAuditEmailReports, getAuditLogs } from './db';
import { dispatchAuditReportEmail } from './auditReportService';

let schedulerTimer: NodeJS.Timeout | null = null;
let isExecuting = false;

/**
 * Checks if the scheduled report should trigger at the current moment
 */
function shouldTriggerReport(schedule: any, now: Date): boolean {
  if (!schedule.enabled) return false;
  if (!schedule.recipients || schedule.recipients.length === 0) return false;

  const lastSentTime = schedule.lastSentAt ? new Date(schedule.lastSentAt).getTime() : 0;
  const nowTime = now.getTime();
  const timeSinceLastSentMs = nowTime - lastSentTime;

  switch (schedule.frequency) {
    case 'hourly':
      return timeSinceLastSentMs >= 50 * 60 * 1000;

    case 'daily': {
      const targetTime = schedule.timeOfDay || '08:00';
      const [targetH, targetM] = targetTime.split(':').map((x: string) => parseInt(x, 10));
      const isTargetMinute = now.getHours() === targetH && Math.abs(now.getMinutes() - targetM) <= 2;
      const atLeast20HoursAgo = timeSinceLastSentMs >= 20 * 60 * 60 * 1000;
      return isTargetMinute && atLeast20HoursAgo;
    }

    case 'weekly': {
      const targetDay = schedule.dayOfWeek !== undefined ? Number(schedule.dayOfWeek) : 1;
      const isTargetDay = now.getDay() === targetDay;
      const targetTime = schedule.timeOfDay || '08:00';
      const [targetH, targetM] = targetTime.split(':').map((x: string) => parseInt(x, 10));
      const isTargetMinute = now.getHours() === targetH && Math.abs(now.getMinutes() - targetM) <= 2;
      const atLeast6DaysAgo = timeSinceLastSentMs >= 6 * 24 * 60 * 60 * 1000;
      return isTargetDay && isTargetMinute && atLeast6DaysAgo;
    }

    case 'monthly': {
      const targetDate = schedule.dayOfMonth !== undefined ? Number(schedule.dayOfMonth) : 1;
      const isTargetDate = now.getDate() === targetDate;
      const targetTime = schedule.timeOfDay || '08:00';
      const [targetH, targetM] = targetTime.split(':').map((x: string) => parseInt(x, 10));
      const isTargetMinute = now.getHours() === targetH && Math.abs(now.getMinutes() - targetM) <= 2;
      const atLeast25DaysAgo = timeSinceLastSentMs >= 25 * 24 * 60 * 60 * 1000;
      return isTargetDate && isTargetMinute && atLeast25DaysAgo;
    }

    default:
      return false;
  }
}

/**
 * Executes scheduled audit report check
 */
export async function runAuditReportSchedulerCycle(): Promise<void> {
  if (isExecuting) return;
  isExecuting = true;

  try {
    const schedules = await getAllAuditEmailReports();
    const now = new Date();

    for (const schedule of schedules) {
      const allowedTypes = new Set([
        'audit_fleet',
        'vam_daily_visitors',
        'vam_people_inside',
        'vam_entry_exit',
        'vam_unscheduled',
        'vam_restrictions',
        'vam_failed_access',
        'vam_exceptions',
        'inc_daily_summary',
        'inc_critical_high',
        'inc_open_overdue',
        'inc_by_building',
        'inc_by_category',
        'inc_resolution_perf',
        'inc_actions_status',
        'inc_daily_logbook',
        'inc_shift_handover',
      ]);
      if (schedule.reportType && !allowedTypes.has(schedule.reportType)) {
        continue;
      }

      if (shouldTriggerReport(schedule, now)) {
        const resolvedIsEn = schedule.reportLanguage === 'en';
        console.log(
          `[Audit Scheduler] Triggering automated audit report '${schedule.reportTitle || schedule.id}' (${schedule.frequency}) to: ${schedule.recipients?.join(', ')}`
        );

        const rawLogs = await getAuditLogs(300);
        const portalLogs = rawLogs.map((l: any) => ({
          id: l.id,
          timestamp: l.timestamp,
          category: l.category || 'auth',
          action: l.action || 'EVENT',
          title: l.action || 'Event',
          title_en: l.action || 'Event',
          actor: { username: l.user_name || 'system', role: 'System', ipAddress: l.ip_address },
          target: { type: 'system', name: l.target || 'BasePanel' },
          severity: l.status === 'failed' ? 'critical' : 'info',
          status: l.status || 'success',
          details: l.details || '',
          details_en: l.details || '',
        }));

        const result = await dispatchAuditReportEmail(
          schedule,
          {
            portalLogs,
            commandLogs: [],
            serverCommandLogs: [],
            isEn: resolvedIsEn,
            generatedBy: 'Automated Scheduler',
          },
          schedule.id
        );

        if (result.success) {
          console.log(`[Audit Scheduler] Report '${schedule.reportTitle || schedule.id}' sent successfully! MessageId: ${result.messageId}`);
        } else {
          console.warn(`[Audit Scheduler] Report '${schedule.reportTitle || schedule.id}' failed: ${result.error}`);
        }
      }
    }
  } catch (err) {
    console.error('[Audit Scheduler] Error running scheduler cycle:', err);
  } finally {
    isExecuting = false;
  }
}

/**
 * Starts the audit report scheduler background daemon
 */
export function startAuditReportSchedulerDaemon(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
  }

  schedulerTimer = setInterval(() => {
    runAuditReportSchedulerCycle().catch((err) => {
      console.error('[Audit Scheduler Daemon Error]', err);
    });
  }, 60 * 1000);

  console.log('[Audit Scheduler] Daemon initialized and running (check interval: 60s).');
}
