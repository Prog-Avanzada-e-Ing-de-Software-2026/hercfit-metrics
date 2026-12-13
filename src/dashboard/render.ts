import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { calendar, ROOT, settings } from '../config.js';
import type { WeekWindow } from '../config.js';
import type { ReportInput } from '../report/markdown.js';

export interface DashboardReport extends ReportInput {
  name: string;
}

export interface DashboardData {
  project: string;
  generatedAt: string;
  current: DashboardReport;
  history: DashboardReport[];
  weeks: WeekWindow[];
}

export const DASHBOARD_PATH = resolve(ROOT, 'dashboard', 'index.html');
const TEMPLATE_PATH = resolve(ROOT, 'src', 'dashboard', 'template.html');

function readReports(reportsDir: string): DashboardReport[] {
  const files = readdirSync(reportsDir)
    .filter((name) => /^W\d{2}\.json$/.test(name))
    .sort();

  const reports: DashboardReport[] = [];
  for (const file of files) {
    const report = JSON.parse(readFileSync(resolve(reportsDir, file), 'utf8')) as ReportInput;
    if (!report.week || typeof report.week.n !== 'number') continue;
    reports.push({ ...report, name: file.replace(/\.json$/, '') });
  }

  return reports.sort((a, b) => (a.week?.n ?? 0) - (b.week?.n ?? 0));
}

export function buildDashboardData(reportsDir = settings.paths.reports): DashboardData {
  const reports = readReports(reportsDir);
  const current = reports[reports.length - 1];
  if (!current) {
    throw new Error(`No hay reportes Wnn.json en ${reportsDir}.`);
  }

  return {
    project: 'HercFit MVP',
    generatedAt: new Date().toISOString(),
    current,
    history: reports,
    weeks: calendar.semanas,
  };
}

/**
 * Renders the self-contained dashboard from the committed weekly reports. The
 * data is inlined so the file works from disk and from GitHub Pages.
 */
export function writeDashboard(
  outFile = DASHBOARD_PATH,
  reportsDir = settings.paths.reports,
): string {
  const data = buildDashboardData(reportsDir);
  const template = readFileSync(TEMPLATE_PATH, 'utf8');
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  const html = template.replace('/*__DATA__*/ null', json);
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, html, 'utf8');
  return outFile;
}
