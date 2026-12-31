import { Image, Pressable, View } from 'react-native';

import { formatDuration, type Recipe } from '@/recipes';
import { useColors } from '@/theme';
import { Icon, Txt } from '@/ui';

/** Photo filling its container, or the recipe icon without one. */
export function RecipePhoto({ url, iconSize = 32 }: { url: string | null; iconSize?: number }) {
  const colors = useColors();
  return (
    <View style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft }}>
      {url ? <Image source={{ uri: url }} style={{ width: '100%', height: '100%' }} alt="" /> : <Icon name="recipes" size={iconSize} color={colors.action} />}
    </View>
  );
}

/** For grids of two columns. With `ticked`, it is a checkbox. */
export function RecipeCard({ recipe, onPress, ticked }: { recipe: Recipe; onPress: () => void; ticked?: boolean }) {
  const colors = useColors();
  return (
    // Half the width, even alone on the last row.
    <Pressable
      accessibilityRole={ticked === undefined ? 'button' : 'checkbox'}
      accessibilityLabel={recipe.name}
      aria-checked={ticked}
      onPress={onPress}
      style={{ flex: 1, maxWidth: '50%', borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface }}>
      <View style={{ height: 112 }}>
        <RecipePhoto url={recipe.photoUrl} />
      </View>
      <View style={{ padding: 12, paddingTop: 8 }}>
        <Txt variant="strong">{recipe.name}</Txt>
        {recipe.durationMin && (
          <Txt variant="detail" color="secondary">
            {formatDuration(recipe.durationMin)}
          </Txt>
        )}
      </View>
      {ticked !== undefined && (
        <View style={{ position: 'absolute', top: 8, right: 8, width: 30, height: 30, borderRadius: 15, borderWidth: ticked ? 0 : 1, borderColor: colors.secondary, alignItems: 'center', justifyContent: 'center', backgroundColor: ticked ? colors.action : colors.surface }}>
          {ticked && <Icon name="check" size={18} color={colors.onAction} />}
        </View>
      )}
      {ticked && <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 16, borderWidth: 3, borderColor: colors.action, pointerEvents: 'none' }} />}
    </Pressable>
  );
}
