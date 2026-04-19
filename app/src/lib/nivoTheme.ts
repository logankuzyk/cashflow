export const cashflowNivoTheme = {
  axis: {
    legend: { text: { fill: '#F5F5F5' } },
    ticks: { text: { fill: '#A0A0A0' } },
  },
  background: 'transparent',
  crosshair: { line: { stroke: '#03D47C', strokeWidth: 1 } },
  grid: { line: { stroke: '#333333', strokeWidth: 1 } },
  text: { fill: '#A0A0A0', fontFamily: 'Inter', fontSize: 12 },
  tooltip: {
    container: {
      background: '#2E2E2E',
      border: '1px solid #333333',
      borderRadius: '8px',
      color: '#F5F5F5',
      fontFamily: 'Inter',
      fontSize: '13px',
    },
  },
};

export const CHART_COLORS = {
  accent: '#03D47C',
  accentMuted: 'rgba(3, 212, 124, 0.3)',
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
  danger: '#FF6B6B',
  dangerMuted: 'rgba(255, 107, 107, 0.3)',
  expense: '#FF6B6B',
  income: '#03D47C',
  warning: '#FFB347',
};
