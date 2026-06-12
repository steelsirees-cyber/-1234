/**
 * Маппинг attraction_id → ачивка (звание + локация).
 */
const ACHIEVEMENTS_MAP = {
  1:  { title: 'Искатель Оазисов',           location: 'Каньон Капамсай' },
  2:  { title: 'Слушатель Камня',             location: 'Подземная мечеть Шакпак-Ата' },
  3:  { title: 'Хранитель Сфер',              location: 'Долина шаров Торыш' },
  4:  { title: 'Львиное Сердце',              location: 'Гора Шеркала' },
  5:  { title: 'Палитра Эпох',                location: 'Урочище Кок-Кала' },
  6:  { title: 'Хранитель Водопада',           location: 'Ущелье Самал' },
  7:  { title: 'Страж Призрачных Замков',      location: 'Долина замков Айракты' },
  8:  { title: 'Прошедший Путь',               location: 'Мечеть Бекет-Ата' },
  9:  { title: 'Гурман Пустыни',               location: 'Урочище Кызылкуп' },
  10: { title: 'Ловец Отражений',              location: 'Солончак Тузбаир' },
}

/**
 * Принимает массив посещённых attraction_id и возвращает массив ачивок.
 */
export function getAchievements(visitedAttractionIds) {
  return visitedAttractionIds
    .filter(id => ACHIEVEMENTS_MAP[id])
    .map(id => {
      const achievement = ACHIEVEMENTS_MAP[id]
      return {
        attractionId: id,
        title: achievement.title,
        location: achievement.location,
        tooltip: `Получено за посещение ${achievement.location}`
      }
    })
}

export { ACHIEVEMENTS_MAP }
