// Иконки Lucide (локальный бандл без зависимости от CDN)
import { createIcons, icons } from 'lucide';

export function refreshIcons() {
  createIcons({ icons });
}

// Сохраняем обратную совместимость с вызовами window.lucide.createIcons()
globalThis.lucide = {
  createIcons: () => createIcons({ icons }),
};
