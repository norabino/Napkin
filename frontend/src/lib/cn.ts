import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Concatène des classes Tailwind (les dernières l'emportent en cas de conflit)
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
