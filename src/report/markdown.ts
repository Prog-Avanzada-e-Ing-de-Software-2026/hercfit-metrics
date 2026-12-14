import { settings } from '../config.js';
import type { WeekWindow } from '../config.js';
import type {
  CycleTimeResult,
  LeadTimeResult,
  ReviewRateResult,
  RuleCoverageResult,
  SpComplianceResult,
  ThroughputResult,
} from '../types.js';

export interface ReportInput {
  week: WeekWindow | null;
  generatedAt: string;
  cycleTime: CycleTimeResult;
  throughput: ThroughputResult;
  leadTime: LeadTimeResult;
  spCompliance: SpComplianceResult;
  reviewRate: ReviewRateResult | null;
  ruleCoverage: RuleCoverageResult | null;
  warnings: string[];
}

function mark(ok: boolean | null): string {
  if (ok === null) return 'sin datos';
  return ok ? 'OK' : 'ALERTA';
}

function number(value: number | null, suffix = ''): string {
  return value === null ? 'sin datos' : `${value}${suffix}`;
}

function reviewValue(review: ReviewRateResult | null): string {
  if (!review) return 'sin datos';
  if (review.rate === null && review.project.rate === null) return 'sin datos';
  return `${number(review.rate, ' %')} (semana) / ${number(review.project.rate, ' %')} (proyecto)`;
}

function reviewOk(review: ReviewRateResult | null): boolean | null {
  if (!review) return null;
  const checks = [
    review.rate !== null ? review.meetsTarget : null,
    review.project.rate !== null ? review.project.meetsTarget : null,
  ].filter((value): value is boolean => value !== null);
  return checks.length === 0 ? null : checks.every(Boolean);
}

function cycleState(cycle: CycleTimeResult): string {
  if (cycle.averageDays === null) return 'sin datos';
  if (cycle.averageDays > settings.thresholds.cycleTime.large) return 'ALERTA';
  if (cycle.items.some((item) => item.exceeded) || cycle.openOverdue.length > 0) return 'ATENCIÓN';
  return 'OK';
}

function spValue(sp: SpComplianceResult): string {
  if (!sp.evaluated) return 'sin datos';
  const weeks = sp.weeks.map((week) => `S${week.n} ${number(week.percentage, ' %')}`).join(' / ');
  return `${number(sp.total.percentage, ' %')} total (${weeks})`;
}

export function renderMarkdown(input: ReportInput): string {
  const { week, thresholds } = { week: input.week, thresholds: settings.thresholds };
  const lines: string[] = [];

  lines.push(`# Reporte de metricas HercFit`);
  lines.push('');
  lines.push(`Generado: ${input.generatedAt}`);
  lines.push(
    week
      ? `Semana ${week.n}: ${week.desde} a ${week.hasta}${week.activa ? '' : ' (pausa programada)'}`
      : 'Fuera del cronograma del proyecto',
  );
  if (week?.foco) lines.push('');
  if (week?.foco) lines.push(`Foco: ${week.foco}`);
  lines.push('');

  lines.push('## Resumen');
  lines.push('');
  lines.push('| Metrica | Valor | Umbral | Estado |');
  lines.push('| --- | --- | --- | --- |');
  lines.push(
    `| 1.1 Cycle Time | ${number(input.cycleTime.averageDays, ' d')} | ≤ 4 d (≤ 3 SP) · ≤ 7 d (≥ 5 SP) | ${cycleState(
      input.cycleTime,
    )} |`,
  );
  lines.push(
    `| 1.2 Revision de PRs | ${reviewValue(input.reviewRate)} | >= ${thresholds.reviewRate} % | ${mark(
      reviewOk(input.reviewRate),
    )} |`,
  );
  lines.push(
    `| 2.1 Cobertura de reglas | ${
      input.ruleCoverage ? `${input.ruleCoverage.covered}/${input.ruleCoverage.total} (${input.ruleCoverage.percentage} %)` : 'sin datos'
    } | 100 % | ${mark(
      input.ruleCoverage ? input.ruleCoverage.percentage >= thresholds.ruleCoverage : null,
    )} |`,
  );
  lines.push(
    `| 3.1 Throughput | ${number(input.throughput.average, ' HUs/semana')} | > ${thresholds.throughput.min} HUs/semana | ${
      input.throughput.evaluated ? mark(input.throughput.meetsTarget) : 'sin semanas cerradas'
    } |`,
  );
  lines.push(
    `| 3.2 Lead Time | ${number(input.leadTime.averageActiveDays, ' d activos')} | < ${thresholds.leadTime} d activos | ${mark(
      input.leadTime.averageActiveDays === null
        ? null
        : input.leadTime.averageActiveDays < thresholds.leadTime,
    )} |`,
  );
  lines.push(
    `| 3.3 Cumplimiento de SP | ${spValue(input.spCompliance)} | >= ${thresholds.spCompliance} % | ${mark(
      input.spCompliance.evaluated ? input.spCompliance.meetsTarget : null,
    )} |`,
  );
  lines.push('');

  lines.push('## 1.1 Cycle Time');
  lines.push('');
  if (input.cycleTime.sample === 0) {
    lines.push('Sin historias completadas con inicio registrado. El snapshot diario arranca el historial desde la primera ejecucion.');
  } else {
    lines.push('| HU | SP | Dias | Umbral | Estado |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const item of input.cycleTime.items) {
      lines.push(
        `| ${item.name} | ${item.points ?? '-'} | ${item.days} | ${item.threshold} | ${item.exceeded ? 'excede' : 'OK'} |`,
      );
    }
  }
  if (input.cycleTime.openOverdue.length > 0) {
    lines.push('');
    lines.push('**En curso por encima del umbral:**');
    lines.push('');
    for (const item of input.cycleTime.openOverdue) {
      lines.push(`- ${item.name}: ${item.days} d en progreso (umbral ${item.threshold} d)`);
    }
  }
  lines.push('');

  lines.push('## 1.2 Tasa de revision de Pull Requests');
  lines.push('');
  if (!input.reviewRate) {
    lines.push('No se ejecuto: falta GH_PAT.');
  } else if (input.reviewRate.merged === 0 && input.reviewRate.project.merged === 0) {
    lines.push('Sin Pull Requests mergeadas en el periodo. El indicador queda sin datos.');
  } else {
    const weekLabel = input.week ? `Semana ${input.week.n}` : 'Semana';
    lines.push(`${weekLabel}: ${number(input.reviewRate.rate, ' %')} (${input.reviewRate.reviewed}/${input.reviewRate.merged}).`);
    lines.push(
      `Proyecto (acumulado hasta el cierre): ${number(input.reviewRate.project.rate, ' %')} (${input.reviewRate.project.reviewed}/${input.reviewRate.project.merged}).`,
    );
    lines.push(
      `Totales: ${input.reviewRate.totals.closed} PRs cerradas, ${input.reviewRate.totals.merged} mergeadas, ${input.reviewRate.totals.mergedToBranch} a develop y ${input.reviewRate.totals.unmerged} sin merge.`,
    );
    lines.push('');
    lines.push('| Repositorio | Semana: mergeadas | Semana: >= 2 | Proyecto: mergeadas | Proyecto: >= 2 |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const repo of input.reviewRate.repositories) {
      lines.push(
        `| ${repo.repo} | ${repo.week.merged} | ${repo.week.reviewed} | ${repo.project.merged} | ${repo.project.reviewed} |`,
      );
    }
  }
  lines.push('');

  lines.push('## 2.1 Cobertura de reglas de negocio');
  lines.push('');
  if (!input.ruleCoverage) {
    lines.push('No se ejecuto: falta el reporte JSON de Vitest.');
  } else {
    lines.push(`${input.ruleCoverage.covered} de ${input.ruleCoverage.total} reglas verificadas por un test que pasa.`);
    if (input.ruleCoverage.missing.length > 0) {
      lines.push('');
      lines.push(`Sin test: ${input.ruleCoverage.missing.join(', ')}`);
    }
  }
  lines.push('');

  lines.push('## 3.1 Throughput');
  lines.push('');
  lines.push('Promedio de HUs completadas por semana de desarrollo. No incluye semanas de planificacion ni las semanas sin actividad.');
  lines.push('');
  if (!input.throughput.evaluated) {
    lines.push('Sin semanas de desarrollo cerradas todavia: el promedio se calcula al terminar la primera.');
  } else {
    lines.push('| Semana | Rango | HUs completadas |');
    lines.push('| --- | --- | --- |');
    for (const week of input.throughput.weeks) {
      lines.push(`| ${week.n} | ${week.start} a ${week.end} | ${week.count} |`);
    }
    lines.push('');
    lines.push(`Promedio: ${input.throughput.average} HUs por semana.`);
  }
  if (input.throughput.current) {
    const current = input.throughput.current;
    lines.push('');
    lines.push(
      `Semana en curso (${current.start} a ${current.end}): ${current.count} HUs${
        current.development ? '' : ' — sin foco de desarrollo'
      }.`,
    );
  }
  lines.push('');

  lines.push('## 3.2 Lead Time');
  lines.push('');
  lines.push('Dias activos entre el pase a "Ready to do" y la integracion en develop. Las semanas sin actividad del cronograma no cuentan.');
  lines.push('');
  if (input.leadTime.sample === 0) {
    lines.push('Sin historias medibles todavia: hace falta un PR mergeado a develop que declare "HU: <n>".');
  } else {
    lines.push('| HU | Ready to do | Integrada en develop | Dias activos |');
    lines.push('| --- | --- | --- | --- |');
    for (const item of input.leadTime.items) {
      lines.push(
        `| ${item.name} | ${item.readyAt ?? '-'} | ${item.integratedAt ?? '-'} | ${item.activeDays ?? '-'} |`,
      );
    }
  }
  if (input.leadTime.exceeded.length > 0) {
    lines.push('');
    lines.push('**Por encima de 14 dias activos (requiere refinamiento y revision del WIP):**');
    lines.push('');
    for (const item of input.leadTime.exceeded) {
      lines.push(`- ${item.name}: ${item.activeDays} d`);
    }
  }
  lines.push('');

  lines.push('## 3.3 Cumplimiento de SP');
  lines.push('');
  lines.push(
    'SP planificados segun las HU esperadas por semana contra los SP de las HUs completadas en esa semana. Solo cuenta semanas de desarrollo cerradas.',
  );
  lines.push('');
  if (!input.spCompliance.evaluated) {
    lines.push('Sin datos: falta config/hu-plan.json o no hay semanas de desarrollo cerradas.');
  } else {
    lines.push('| Semana | HU esperadas | SP planificados | HU completadas | SP completados | Cumplimiento | Estado |');
    lines.push('| --- | --- | --- | --- | --- | --- | --- |');
    for (const week of input.spCompliance.weeks) {
      lines.push(
        `| ${week.n} | ${week.expectedHus} | ${week.plannedSp} | ${week.completedHus} | ${week.completedSp} | ${number(
          week.percentage,
          ' %',
        )} | ${mark(week.meetsTarget)} |`,
      );
    }
    lines.push('');
    lines.push(
      `Total: ${input.spCompliance.total.completedSp} de ${input.spCompliance.total.plannedSp} SP (${number(
        input.spCompliance.total.percentage,
        ' %',
      )}). ${input.spCompliance.total.deliveredSp} SP entregados; ${input.spCompliance.total.lateSp} SP fuera de su semana; ${input.spCompliance.total.pendingSp} SP pendientes.`,
    );
  }
  lines.push('');

  if (input.warnings.length > 0) {
    lines.push('## Limitaciones de la corrida');
    lines.push('');
    for (const warning of input.warnings) lines.push(`- ${warning}`);
    lines.push('');
  }

  return `${lines.join('\n')}\n`;
}
