import { useColorScheme } from 'react-native';

// Colours by role, from docs/mockups/foody-dossier-dev/SPEC.md.
const light = {
  ink: '#24163A',
  secondary: '#6A607C',
  background: '#F3F1F8',
  surface: '#FFFFFF',
  line: '#DDD7E8',
  action: '#4A2470',
  onAction: '#FFFFFF',
  soft: '#E6DCF5',
  lunch: '#FFD651',
  onLunch: '#24163A',
  veil: '#24163A',
};
const dark: typeof light = {
  ink: '#F3EEFA',
  secondary: '#B3A8C6',
  background: '#15101D',
  surface: '#241C31',
  line: '#3A2F4C',
  action: '#CDB0F5',
  onAction: '#1E1230',
  soft: '#3D2C57',
  lunch: '#FFD651',
  onLunch: '#24163A',
  veil: '#000000',
};

export type Color = keyof typeof light;
export const useColors = () => (useColorScheme() === 'dark' ? dark : light);

export const text = {
  title: { fontFamily: 'Gabarito', fontSize: 30, lineHeight: 34 },
  section: { fontFamily: 'Gabarito', fontSize: 18, lineHeight: 24 },
  strong: { fontFamily: 'FigtreeSemiBold', fontSize: 16, lineHeight: 21 },
  label: { fontFamily: 'FigtreeSemiBold', fontSize: 13, lineHeight: 16 },
  tab: { fontFamily: 'FigtreeSemiBold', fontSize: 12, lineHeight: 16 },
  body: { fontFamily: 'Figtree', fontSize: 16, lineHeight: 22 },
  detail: { fontFamily: 'Figtree', fontSize: 13, lineHeight: 18 },
};
