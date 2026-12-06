import { Task } from '../types/rewind';

function formatIcsDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

export function buildTaskIcsContent(task: Task): string {
  const start = task.dueAt ? new Date(task.dueAt) : new Date(Date.now() + 24 * 3600 * 1000);
  if (Number.isNaN(start.getTime())) {
    start.setTime(Date.now() + 24 * 3600 * 1000);
  }
  const end = new Date(start.getTime() + task.estimateMin * 60 * 1000);

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//REWIND//Eisenhower Planner//EN',
    'BEGIN:VEVENT',
    `UID:${task.id}@rewind.app`,
    `DTSTAMP:${formatIcsDate(new Date())}`,
    `DTSTART:${formatIcsDate(start)}`,
    `DTEND:${formatIcsDate(end)}`,
    `SUMMARY:${escapeIcsText(`[${task.quadrant}] ${task.title}`)}`,
    `DESCRIPTION:${escapeIcsText(task.notes || 'Scheduled Q2 deep-work block via REWIND.')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function downloadTaskIcs(task: Task): void {
  const ics = buildTaskIcsContent(task);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${task.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'rewind-task'}.ics`;
  link.click();
  URL.revokeObjectURL(url);
}
