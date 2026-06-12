import { addCoins } from './coins';

const XP_PER_VISIT = 150
const XP_PER_LEVEL = 300
const MAX_LEVEL = 10

const RANK_TITLES = [
  'Исследователь',
  'Странник степей',
  'Идущий за горизонт',
  'Знаток каньонов',
  'Следопыт Устюрта',
  'Ловец миражей',
  'Хранитель тайн',
  'Легенда Каспия',
  'Дух кочевника',
  'Покоривший Мангистау'
]

/**
 * Вычисляет данные уровня на основе experience_points.
 */
export function calculateLevel(xp) {
  const totalXp = Math.max(0, xp || 0)
  const rawLevel = Math.floor(totalXp / XP_PER_LEVEL) + 1
  const level = Math.min(rawLevel, MAX_LEVEL)
  const isMaxLevel = level >= MAX_LEVEL
  const title = RANK_TITLES[level - 1]
  const xpAtLevelStart = (level - 1) * XP_PER_LEVEL
  const currentXp = totalXp - xpAtLevelStart

  let progressPercent, xpRemaining
  if (isMaxLevel) {
    progressPercent = 100
    xpRemaining = 0
  } else {
    progressPercent = Math.min(Math.round((currentXp / XP_PER_LEVEL) * 100), 100)
    xpRemaining = XP_PER_LEVEL - currentXp
  }

  return {
    level,
    title,
    currentXp,
    xpForNextLevel: XP_PER_LEVEL,
    xpRemaining,
    progressPercent,
    totalXp,
    isMaxLevel
  }
}

/**
 * Проверяет, произошел ли переход на новый уровень, и если да, начисляет 50 монет.
 */
export async function checkAndRewardLevelUp(supabase, touristId, oldXp, newXp) {
  const oldLevel = Math.min(Math.floor((oldXp || 0) / XP_PER_LEVEL) + 1, MAX_LEVEL);
  const newLevel = Math.min(Math.floor((newXp || 0) / XP_PER_LEVEL) + 1, MAX_LEVEL);

  if (newLevel > oldLevel) {
    addCoins(50);
    return true;
  }
  return false;
}

export { XP_PER_VISIT, XP_PER_LEVEL, MAX_LEVEL, RANK_TITLES }
