import type { RouteResult } from '../types/geo';
import { COPY } from './copy';
import { formatDuration, formatMetres } from './format';

export interface RouteTableProps {
  readonly shortest: RouteResult;
  readonly cool: RouteResult;
}

export function RouteTable({ shortest, cool }: RouteTableProps) {
  const rows = [
    {
      label: COPY.tableRows.walkingTime,
      shortest: formatDuration(shortest.durationSec),
      cool: formatDuration(cool.durationSec),
      emphasizeCool: false,
    },
    {
      label: COPY.tableRows.distance,
      shortest: formatMetres(shortest.lengthM),
      cool: formatMetres(cool.lengthM),
      emphasizeCool: false,
    },
    {
      label: COPY.tableRows.sunTime,
      shortest: formatDuration(shortest.sunSec),
      cool: formatDuration(cool.sunSec),
      emphasizeCool: false,
    },
    {
      label: COPY.tableRows.longestSun,
      shortest: formatDuration(shortest.longestSunSec),
      cool: formatDuration(cool.longestSunSec),
      emphasizeCool: true,
    },
  ];

  return (
    <table className="w-full border-collapse text-xs leading-4">
      <thead>
        <tr className="border-b border-line text-muted">
          <th className="py-1.5 pr-1.5 text-left font-normal" scope="col">
            <span className="sr-only">Metric</span>
          </th>
          <th className="px-1.5 py-1.5 text-right font-medium" scope="col">
            {COPY.tableColumns.shortest}
          </th>
          <th className="py-1.5 pl-1.5 text-right font-semibold text-ink" scope="col">
            {COPY.tableColumns.cool}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className="border-b border-line/70 last:border-b-0">
            <th className="py-2 pr-1.5 text-left font-normal text-muted whitespace-nowrap" scope="row">
              {row.label}
            </th>
            <td className="px-1.5 py-2 text-right font-mono text-muted tabular-nums whitespace-nowrap">
              {row.shortest}
            </td>
            <td
              className={[
                'py-2 pl-1.5 text-right font-mono tabular-nums whitespace-nowrap',
                row.emphasizeCool ? 'font-semibold text-ink' : 'font-medium text-ink',
              ].join(' ')}
            >
              {row.cool}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
