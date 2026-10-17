'use client';

import { ChefHat } from 'lucide-react';
import { useAuthImage } from '@/lib/authImage';
import type { Recipe } from '@/lib/types';

// Photo d'une recette (chargée avec le token) ; sans photo, un aplat avec la toque.
export default function RecipePhoto({ recipe, className = '' }: { recipe: Pick<Recipe, 'id' | 'name' | 'photoUpdatedAt'>; className?: string }) {
  const src = useAuthImage(`/api/recipes/${recipe.id}/photo`, recipe.photoUpdatedAt);
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={recipe.name} className={`object-cover ${className}`} />;
  }
  return (
    <div className={`bg-emerald-500/10 flex items-center justify-center ${className}`} aria-hidden>
      <ChefHat className="w-1/3 h-1/3 max-w-12 max-h-12 text-emerald-400/60" />
    </div>
  );
}
