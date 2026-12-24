import {
  getEmailConfig,
  getAuditReportSchedule,
  getAuditEmailReportById,
  saveAuditEmailReport,
  saveAuditReportSchedule,
  addAuditLog,
  AuditReportScheduleConfig,
} from './db';
import { createMailTransport } from './emailService';
import { getVamReportData } from './visitorDb';
import { getIncReportData } from './incidentDb';
import { getPrkReportData } from './parkingDb';
import { getMovReportData } from './movementDb';
import { getPatReportData } from './patrolDb';
import { getKeyReportData } from './keyDb';
import { getEmgReportData } from './emergencyDb';

export interface AuditReportDataPayload {
  config?: Partial<AuditReportScheduleConfig>;
  portalLogs?: any[];
  commandLogs?: any[];
  serverCommandLogs?: any[];
  isEn?: boolean;
  generatedBy?: string;
}

export interface GeneratedAuditReport {
  html: string;
  csv: string;
  subject: string;
  summary: {
    totalPortalEvents: number;
    totalCommands: number;
    criticalCount: number;
    highRiskCount: number;
    deniedCount: number;
    uniqueUsers: number;
    uniqueDevices: number;
    categoryBreakdown: Record<string, number>;
  };
}

export interface DispatchReportResult {
  success: boolean;
  messageId?: string;
  recipients: string[];
  error?: string;
  latencyMs: number;
  subject: string;
  sentAt: string;
  reportType?: string;
  stats?: GeneratedAuditReport['summary'];
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvCell(raw: unknown): string {
  const s = String(raw ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

export async function generateAuditReportBundle(
  config: Partial<AuditReportScheduleConfig>,
  payload: AuditReportDataPayload = {}
): Promise<GeneratedAuditReport> {
  const isEn = (config.reportLanguage || (payload.isEn ? 'en' : 'fa')) === 'en';
  const dir = isEn ? 'ltr' : 'rtl';
  const timeframeHours = Number(config.timeframeHours || 24);
  const cutoff = Date.now() - timeframeHours * 3600 * 1000;
  const selectedCats = Array.isArray(config.selectedCategories)
    ? config.selectedCategories
    : [];

  const reportType = config.reportType || 'audit_fleet';
  if (
    reportType.startsWith('vam_') ||
    reportType.startsWith('inc_') ||
    reportType.startsWith('prk_') ||
    reportType.startsWith('mov_') ||
    reportType.startsWith('pat_') ||
    reportType.startsWith('key_') ||
    reportType.startsWith('emg_')
  ) {
    const isInc = reportType.startsWith('inc_');
    const isPrk = reportType.startsWith('prk_');
    const isMov = reportType.startsWith('mov_');
    const isPat = reportType.startsWith('pat_');
    const isKey = reportType.startsWith('key_');
    const isEmg = reportType.startsWith('emg_');
    const moduleRows = (
      isEmg
        ? getEmgReportData(reportType)
        : isPat
          ? getPatReportData(reportType)
          : isKey
            ? getKeyReportData(reportType)
            : isPrk
              ? getPrkReportData(reportType)
              : isMov
                ? getMovReportData(reportType)
                : isInc
                  ? getIncReportData(reportType)
                  : getVamReportData(reportType)
    ) as any[];
    const categoryKey = isEmg
      ? 'emergency_management'
      : isPat
        ? 'patrol_management'
        : isKey
          ? 'key_management'
          : isPrk
            ? 'parking_management'
            : isMov
              ? 'material_movement'
              : isInc
                ? 'incident_management'
                : 'visitor_access';
    const title =
      config.reportTitle ||
      (isPat
        ? (isEn ? `NEXORA Patrol Report (${reportType})` : `گزارش مدیریت گشت NEXORA (${reportType})`)
        : isKey
          ? (isEn ? `NEXORA Key Management Report (${reportType})` : `گزارش مدیریت کلیدها NEXORA (${reportType})`)
          : isPrk
            ? (isEn ? `NEXORA Parking Report (${reportType})` : `گزارش مدیریت پارکینگ NEXORA (${reportType})`)
            : isMov
              ? (isEn ? `NEXORA Material Movement Report (${reportType})` : `گزارش جابجایی کالا NEXORA (${reportType})`)
              : isInc
                ? (isEn ? `NEXORA Incident Report (${reportType})` : `گزارش مدیریت حوادث NEXORA (${reportType})`)
                : (isEn ? `NEXORA Visitor Report (${reportType})` : `گزارش مدیریت مراجعان NEXORA (${reportType})`));
    const rowsHtml = moduleRows.slice(0, 150).map((row: any) => {
      const col1 = row.ref || row.referenceCode || row.id || '-';
      const col2 = row.person || row.personName || row.fullName || row.title || '-';
      const col3 = row.scope || row.buildingName || '-';
      const col4 = row.status || row.result || row.eventType || '-';
      const col5 = row.timestamp || row.visitDate || row.createdAt || row.startDate || '';
      return `<tr>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-family:monospace;font-size:12px;">${escapeHtml(col1)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px;">${escapeHtml(col2)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px;">${escapeHtml(col3)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px;">${escapeHtml(col4)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-family:monospace;font-size:12px;">${escapeHtml(col5)}</td>
      </tr>`;
    }).join('');
    const html = `<!doctype html><html lang="${isEn ? 'en' : 'fa'}" dir="${dir}"><head><meta charset="utf-8" /><title>${escapeHtml(title)}</title></head><body style="font-family:Tahoma,Arial,sans-serif;background:#f8fafc;color:#0f172a;padding:24px;"><div style="max-width:900px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;"><div style="background:linear-gradient(135deg,#0f172a,#0284c7);color:#fff;padding:20px;"><h1 style="margin:0;font-size:18px;">${escapeHtml(title)}</h1><p style="margin:6px 0 0;font-size:12px;opacity:.85;">${isEn ? 'Records' : 'تعداد رکوردها'}: ${moduleRows.length} · ${escapeHtml(new Date().toISOString())}</p></div><div style="padding:20px;"><table style="width:100%;border-collapse:collapse;"><thead><tr style="background:#f1f5f9;"><th style="padding:8px;font-size:12px;text-align:${isEn ? 'left' : 'right'};">${isEn ? 'Ref/ID' : 'شناسه'}</th><th style="padding:8px;font-size:12px;text-align:${isEn ? 'left' : 'right'};">${isEn ? 'Person' : 'شخص'}</th><th style="padding:8px;font-size:12px;text-align:${isEn ? 'left' : 'right'};">${isEn ? 'Building/Scope' : 'ساختمان/محدوده'}</th><th style="padding:8px;font-size:12px;text-align:${isEn ? 'left' : 'right'};">${isEn ? 'Status' : 'وضعیت'}</th><th style="padding:8px;font-size:12px;text-align:${isEn ? 'left' : 'right'};">${isEn ? 'Date/Time' : 'تاریخ/زمان'}</th></tr></thead><tbody>${rowsHtml || `<tr><td colspan="5" style="padding:20px;text-align:center;color:#64748b;font-size:12px;">${isEn ? 'No records found.' : 'موردی یافت نشد.'}</td></tr>`}</tbody></table></div></div></body></html>`;
    const csvLines = [
      'reference_or_id,person,building_or_scope,status_or_result,timestamp',
      ...moduleRows.map((row: any) =>
        [
          csvCell(row.ref || row.referenceCode || row.id || ''),
          csvCell(row.person || row.personName || row.fullName || row.title || ''),
          csvCell(row.scope || row.buildingName || ''),
          csvCell(row.status || row.result || row.eventType || ''),
          csvCell(row.timestamp || row.visitDate || row.createdAt || row.startDate || ''),
        ].join(',')
      ),
    ];
    return {
      html,
      csv: csvLines.join('\n'),
      subject: title,
      summary: {
        totalPortalEvents: moduleRows.length,
        totalCommands: 0,
        criticalCount: moduleRows.filter((r: any) => r.result === 'denied' || r.status === 'active' || r.status === 'open').length,
        highRiskCount: 0,
        deniedCount: moduleRows.filter((r: any) => r.result === 'denied').length,
        uniqueUsers: new Set(moduleRows.map((r: any) => r.personId || r.person || r.id).filter(Boolean)).size,
        uniqueDevices: 0,
        categoryBreakdown: { [categoryKey]: moduleRows.length },
      },
    };
  }

  const logs = (Array.isArray(payload.portalLogs) ? payload.portalLogs : []).filter((log: any) => {
    const ts = new Date(log?.timestamp || log?.created_at || 0).getTime();
    if (ts && ts < cutoff) return false;
    if (selectedCats.length > 0 && log?.category && !selectedCats.includes(log.category)) {
      return false;
    }
    return true;
  });

  const categoryBreakdown: Record<string, number> = {};
  const usersSet = new Set<string>();
  let criticalCount = 0;
  let deniedCount = 0;

  for (const l of logs) {
    const cat = String(l?.category || 'system');
    categoryBreakdown[cat] = (categoryBreakdown[cat] || 0) + 1;
    const uname = l?.actor?.username || l?.username;
    if (uname) usersSet.add(String(uname));
    if (l?.severity === 'critical') criticalCount++;
    if (String(l?.action || '').toUpperCase().includes('DENIED') || String(l?.action || '').toUpperCase().includes('BLOCK')) {
      deniedCount++;
    }
  }

  const title =
    config.reportTitle ||
    (isEn ? 'BasePanel Security & Audit Report' : 'گزارش امنیتی و ممیزی BasePanel');

  const rowsHtml = logs.slice(0, 100).map((l: any) => {
    const ts = l?.timestamp || l?.created_at || '';
    const actor = l?.actor?.username || l?.username || '-';
    const action = l?.action || '-';
    const sev = l?.severity || 'info';
    const detail = isEn ? l?.title_en || l?.title || l?.details_en || '' : l?.title || l?.details || '';
    return `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-family:monospace;font-size:12px;">${escapeHtml(ts)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px;">${escapeHtml(actor)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px;">${escapeHtml(action)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px;">${escapeHtml(sev)}</td>
        <td style="padding:8px;border-bottom:1px solid #e2e8f0;font-size:12px;">${escapeHtml(detail)}</td>
      </tr>
    `;
  }).join('');

  const html = `<!doctype html>
<html lang="${isEn ? 'en' : 'fa'}" dir="${dir}">
<head><meta charset="utf-8" /><title>${escapeHtml(title)}</title></head>
<body style="font-family:Tahoma,Arial,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:24px;">
  <div style="max-width:900px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
    <div style="background:linear-gradient(135deg,#312e81,#0284c7);color:#ffffff;padding:24px;">
      <h1 style="margin:0;font-size:20px;">${escapeHtml(title)}</h1>
      <p style="margin:6px 0 0;font-size:12px;opacity:0.9;">
        ${isEn ? `Window: Last ${timeframeHours} hours` : `بازه زمانی: ${timeframeHours} ساعت گذشته`} · ${escapeHtml(new Date().toISOString())}
      </p>
    </div>
    <div style="padding:20px;display:flex;gap:12px;flex-wrap:wrap;">
      <div style="flex:1;min-width:140px;background:#f1f5f9;padding:12px;border-radius:10px;">
        <div style="font-size:11px;color:#475569;">${isEn ? 'Total Events' : 'کل رویدادها'}</div>
        <div style="font-size:22px;font-weight:bold;">${logs.length}</div>
      </div>
      <div style="flex:1;min-width:140px;background:#fef2f2;padding:12px;border-radius:10px;">
        <div style="font-size:11px;color:#991b1b;">${isEn ? 'Critical' : 'بحرانی'}</div>
        <div style="font-size:22px;font-weight:bold;color:#b91c1c;">${criticalCount}</div>
      </div>
      <div style="flex:1;min-width:140px;background:#eff6ff;padding:12px;border-radius:10px;">
        <div style="font-size:11px;color:#1e40af;">${isEn ? 'Unique Users' : 'کاربران یکتا'}</div>
        <div style="font-size:22px;font-weight:bold;color:#1d4ed8;">${usersSet.size}</div>
      </div>
    </div>
    <div style="padding:0 20px 24px;">
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="padding:8px;text-align:${isEn ? 'left' : 'right'};font-size:12px;">${isEn ? 'Time' : 'زمان'}</th>
            <th style="padding:8px;text-align:${isEn ? 'left' : 'right'};font-size:12px;">${isEn ? 'User' : 'کاربر'}</th>
            <th style="padding:8px;text-align:${isEn ? 'left' : 'right'};font-size:12px;">${isEn ? 'Action' : 'عملیات'}</th>
            <th style="padding:8px;text-align:${isEn ? 'left' : 'right'};font-size:12px;">${isEn ? 'Severity' : 'سطح'}</th>
            <th style="padding:8px;text-align:${isEn ? 'left' : 'right'};font-size:12px;">${isEn ? 'Summary' : 'شرح'}</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || `<tr><td colspan="5" style="padding:24px;text-align:center;color:#64748b;font-size:12px;">${isEn ? 'No events recorded in this timeframe.' : 'رویدادی در این بازه زمانی ثبت نشده است.'}</td></tr>`}
        </tbody>
      </table>
    </div>
  </div>
</body>
</html>`;

  const csvHeader = ['timestamp', 'username', 'category', 'action', 'severity', 'title'].join(',');
  const csvLines = logs.map((l: any) =>
    [
      csvCell(l?.timestamp || l?.created_at || ''),
      csvCell(l?.actor?.username || l?.username || ''),
      csvCell(l?.category || ''),
      csvCell(l?.action || ''),
      csvCell(l?.severity || ''),
      csvCell(l?.title || l?.title_en || ''),
    ].join(',')
  );

  return {
    html,
    csv: [csvHeader, ...csvLines].join('\n'),
    subject: title,
    summary: {
      totalPortalEvents: logs.length,
      totalCommands: 0,
      criticalCount,
      highRiskCount: 0,
      deniedCount,
      uniqueUsers: usersSet.size,
      uniqueDevices: 0,
      categoryBreakdown,
    },
  };
}

export async function dispatchAuditReportEmail(
  configOverride?: Partial<AuditReportScheduleConfig> | null,
  payload: AuditReportDataPayload = {},
  reportId?: string
): Promise<DispatchReportResult> {
  const startMs = Date.now();
  const sentAt = new Date().toISOString();

  let baseConfig: AuditReportScheduleConfig | null = null;
  if (reportId) {
    baseConfig = await getAuditEmailReportById(reportId);
  }
  if (!baseConfig) {
    baseConfig = await getAuditReportSchedule();
  }

  const resolvedType = configOverride?.reportType || baseConfig?.reportType || 'audit_fleet';
  const effectiveConfig: Partial<AuditReportScheduleConfig> = {
    ...(baseConfig || {}),
    ...(configOverride || {}),
    reportType: resolvedType,
  };

  const validRecipients = (Array.isArray(effectiveConfig.recipients) ? effectiveConfig.recipients : [])
    .map((e) => String(e || '').trim())
    .filter((e) => e.includes('@'));

  if (validRecipients.length === 0) {
    return {
      success: false,
      recipients: [],
      error: 'No valid recipient email addresses configured.',
      latencyMs: Date.now() - startMs,
      subject: effectiveConfig.reportTitle || 'BasePanel Audit Report',
      sentAt,
      reportType: 'audit_fleet',
    };
  }

  const emailConfig = await getEmailConfig();
  if (!emailConfig || !emailConfig.smtp_host) {
    return {
      success: false,
      recipients: validRecipients,
      error: 'SMTP gateway is not configured.',
      latencyMs: Date.now() - startMs,
      subject: effectiveConfig.reportTitle || 'BasePanel Audit Report',
      sentAt,
      reportType: 'audit_fleet',
    };
  }

  try {
    const bundle = await generateAuditReportBundle(effectiveConfig, payload);
    const transport = createMailTransport(emailConfig);
    const attachments: any[] = [];
    if (effectiveConfig.attachCsv) {
      attachments.push({
        filename: `audit_report_${new Date().toISOString().slice(0, 10)}.csv`,
        content: Buffer.from(bundle.csv, 'utf8'),
        contentType: 'text/csv; charset=utf-8',
      });
    }

    const info = await transport.sendMail({
      from: emailConfig.from_name
        ? `"${emailConfig.from_name}" <${emailConfig.from_email || emailConfig.smtp_user}>`
        : emailConfig.from_email || emailConfig.smtp_user,
      to: validRecipients.join(', '),
      subject: bundle.subject,
      html: bundle.html,
      attachments,
    });

    const updated: Partial<AuditReportScheduleConfig> = {
      ...effectiveConfig,
      lastSentAt: sentAt,
      lastSendStatus: 'success',
      lastSendError: undefined,
    };
    if (reportId) {
      await saveAuditEmailReport({ ...(updated as AuditReportScheduleConfig), id: reportId });
    } else if (baseConfig?.id) {
      await saveAuditReportSchedule({ ...(updated as AuditReportScheduleConfig), id: baseConfig.id });
    }

    await addAuditLog({
      username: payload.generatedBy || 'system',
      action: 'AUDIT_REPORT_SENT',
      details: `Audit email report dispatched to ${validRecipients.length} recipients (${bundle.summary.totalPortalEvents} events).`,
    }).catch(() => {});

    return {
      success: true,
      messageId: info.messageId,
      recipients: validRecipients,
      latencyMs: Date.now() - startMs,
      subject: bundle.subject,
      sentAt,
      reportType: 'audit_fleet',
      stats: bundle.summary,
    };
  } catch (err: any) {
    return {
      success: false,
      recipients: validRecipients,
      error: err?.message || 'SMTP dispatch failed.',
      latencyMs: Date.now() - startMs,
      subject: effectiveConfig.reportTitle || 'BasePanel Audit Report',
      sentAt,
      reportType: 'audit_fleet',
    };
  }
}
