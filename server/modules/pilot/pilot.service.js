import { dayMs, utcDate } from './pilot.validation.js';
import { maxExportRows } from './pilot.repository.js';

const maxExportBytes = 2 * 1024 * 1024;

function csvText(value) {
  if (value == null) return '';
  const text = String(value);
  const prefix = /^[\s\p{Cc}\p{Cf}]*[=+@-]/u.test(text) || /^[\t\r\n]/.test(text) ? "'" : '';
  return '"' + prefix + text.replaceAll('"', '""') + '"';
}

export function pilotCsv(rows) {
  if (rows.length > maxExportRows) return null;
  const lines = ['utc_date,event_type,guide_id,guide_title,resource_id,resource_title,event_count'];
  for (const row of rows) {
    lines.push([csvText(row.utcDate), csvText(row.eventType), csvText(row.guideId), csvText(row.guideTitle),
      csvText(row.resourceId), csvText(row.resourceTitle), String(row.eventCount)].join(','));
  }
  const csv = lines.join('\r\n') + '\r\n';
  return Buffer.byteLength(csv) > maxExportBytes ? null : csv;
}

const counts = row => ({ guideViews: Number(row?.guideViews ?? 0), resourceOpens: Number(row?.resourceOpens ?? 0) });

export function createPilotService(repository) {
  return {
    record(input) { return repository.record(input); },
    async summary(input) {
      const result = await repository.summary(input);
      const byDate = new Map(result.daily.map(row => [row.utcDate, row]));
      const daily = [];
      const totals = counts();
      const end = Date.parse(input.endExclusive + 'T00:00:00Z');
      for (let time = input.start; time < end; time += dayMs) {
        const date = utcDate(time);
        const day = counts(byDate.get(date));
        daily.push({ date, ...day });
        totals.guideViews += day.guideViews;
        totals.resourceOpens += day.resourceOpens;
      }
      const { from, to, guideId = null, eventType = null, page, pageSize } = input;
      function pagination(total) {
        return { page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
      }
      return { timezone: 'UTC', unit: 'reported_events', filters: { from, to, guideId, eventType }, totals, daily,
        guides: { rows: result.guides.map(({ guideId, title, status, ...row }) =>
          ({ guideId, title, status, ...counts(row) })), pagination: pagination(result.totalGuides) },
        resources: { rows: result.resources.map(({ guideId, resourceId, title, resourceOpens }) =>
          ({ guideId, resourceId, title, resourceOpens: Number(resourceOpens) })), pagination: pagination(result.totalResources) }
      };
    },
    async export(input) { return pilotCsv(await repository.exportRows(input)); }
  };
}
