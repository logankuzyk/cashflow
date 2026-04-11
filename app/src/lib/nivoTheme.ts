export const cashflowNivoTheme = {
  background: 'transparent',
  text: { fill: '#A0A0A0', fontSize: 12, fontFamily: 'Inter' },
  axis: {
    ticks: { text: { fill: '#A0A0A0' } },
    legend: { text: { fill: '#F5F5F5' } },
  },
  grid: { line: { stroke: '#333333', strokeWidth: 1 } },
  tooltip: {
    container: {
      background: '#2E2E2E',
      color: '#F5F5F5',
      borderRadius: '8px',
      border: '1px solid #333333',
      fontSize: '13px',
      fontFamily: 'Inter',
    },
  },
  crosshair: { line: { stroke: '#03D47C', strokeWidth: 1 } },
};

export const CHART_COLORS = {
  income: '#03D47C',
  expense: '#FF6B6B',
  accent: '#03D47C',
  accentMuted: 'rgba(3, 212, 124, 0.3)',
  danger: '#FF6B6B',
  dangerMuted: 'rgba(255, 107, 107, 0.3)',
  warning: '#FFB347',
  categories: [
    '#03D47C',
    '#4ECDC4',
    '#45B7D1',
    '#96CEB4',
    '#FFEAA7',
    '#DDA0DD',
    '#FF6B6B',
    '#FFB347',
  ],
};
