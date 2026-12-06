export const colors = {
  bg: '#0f2a1b',
  bgDeep: '#06120c',
  panel: 'rgba(4, 18, 10, 0.72)',
  panelBorder: 'rgba(255, 255, 255, 0.14)',
  grassA: '#2f8f46',
  grassB: '#29823f',
  stands: '#14301f',
  line: 'rgba(255, 255, 255, 0.82)',
  accent: '#ffd23f',
  accentDark: '#b38800',
  text: '#ffffff',
  textDim: 'rgba(255, 255, 255, 0.68)',
  dark: '#10261a',
  /** Ring colours for team 0 (left, home) and team 1 (right, away). */
  team: ['#2f7df6', '#ef3e4a'] as const,
};

export const TEAM_LABELS = ['HOME', 'AWAY'] as const;
