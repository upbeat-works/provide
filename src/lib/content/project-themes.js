export const PROJECT_THEMES = {
  provide: {
    header: { bg: 'bg-sky-800', border: 'border-petrol-400', menuText: 'text-sky-800' },
    heroBg: 'bg-sky-800',
    highlightNumberColor: 'text-[#1B2F5E]',
  },
  sparccle: {
    header: { bg: 'bg-[#5A0F6B]', border: 'border-[#A66FB5]', menuText: 'text-[#5A0F6B]' },
    heroBg: 'bg-[#5A0F6B]',
    highlightNumberColor: 'text-[#1B2F5E]',
  },
  rescue: {
    header: { bg: 'bg-[#205B4E]', border: 'border-white/40', menuText: 'text-[#205B4E]' },
    heroBg: 'bg-[#205B4E]',
    highlightNumberColor: 'text-[#164A39]',
  },
  default: {
    header: { bg: 'bg-sky-700', border: 'border-petrol-400', menuText: 'text-sky-700' },
    heroBg: 'bg-sky-700',
    highlightNumberColor: 'text-theme-800',
  },
};

export function getProjectTheme(preset) {
  return PROJECT_THEMES[preset] ?? PROJECT_THEMES.default;
}
