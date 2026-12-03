"""General hiring requirements for a Game Designer, separate from job tasks."""
import json
from pathlib import Path

CATALOG_VERSION = 'game-designer-hiring-v10'
ROLE = 'Game Designer'
PROJECT = 'Мобильная RTS'
RATING_OPTIONS = [
    ('dealbreaker', 'Без этого не рассматриваем'),
    ('nice_to_have', 'Желательно'),
    ('strong_plus', 'Сильный плюс'),
    ('irrelevant', 'Не важно'),
]


def section(key, title, description, kind, *criteria):
    return {'id': key, 'title': title, 'description': description, 'kind': kind,
            'groups': [{'title': title, 'items': [
                {'id': key, 'label': label, 'description': detail}
                for key, label, detail in criteria
            ]}]}


SECTIONS = [
    section('general', 'Общие навыки ГД',
        'Навыки можно показать на коммерческих, учебных или собственных работах. Важность выбирает нанимающий.', 'general',
        ('gd_systems', 'Проектирование игровых систем', 'Может описать правила и связи систем на примере своей, учебной или разобранной игры.'),
        ('gd_design_docs', 'Написание и поддержка GDD', 'Может показать структурированное описание игровой системы, в том числе для учебного или пет-проекта.'),
        ('gd_specifications', 'Постановка задач команде', 'Может показать спецификации, требования и критерии приёмки. Практика может быть учебной; это отдельный навык, а не условие для всех джунов.'),
        ('gd_player_motivation', 'Проектирование игровых целей и мотивации', 'Может обосновать цели, награды и стимулы с учётом поведения игроков на примере игры или своего проекта.'),
        ('gd_prototyping', 'Формулирование и проверка гипотез', 'Формулирует проверяемые предположения и выбирает подходящий способ их проверить.'),
    ),
    section('analytical', 'Математика и аналитика',
        'Общие способности к расчётам, моделированию и работе с данными. Укажите, что входит в минимальный порог.', 'analytical',
        ('gd_math', 'Прикладная математика', 'Уверенно работает с формулами, пропорциями, зависимостями и кривыми роста.'),
        ('gd_probability', 'Статистика и теория вероятностей', 'Понимает вероятность, средние значения, разброс и ограничения выводов по данным.'),
        ('gd_spreadsheets', 'Математическое моделирование', 'Может показать проверяемую модель с формулами и допущениями, включая самостоятельно сделанный разбор баланса.'),
        ('gd_analytics', 'Работа с продуктовыми и игровыми метриками', 'Читает данные, интерпретирует метрики и обосновывает выводы, в том числе на учебных данных.'),
        ('gd_ab_tests', 'Работа с экспериментами и A/B-тестами', 'Понимает устройство экспериментов и умеет оценивать их результаты.'),
    ),
    section('specialization', 'Специализация',
        'Предметные знания и практика. Их можно подтвердить собственными проектами, разборами или коммерческой работой.', 'specialization',
        ('gd_meta_design', 'Мета-дизайн', 'Разбирается во взаимосвязанных системах вне основного игрового действия и может объяснить их устройство.'),
        ('gd_economy', 'Дизайн игровой экономики', 'Может объяснить ресурсную модель и обосновать её баланс на примере игры, разбора или своего проекта.'),
        ('gd_balance', 'Баланс игровых систем', 'Может численно настроить и проверить игровую систему, в том числе в учебной модели.'),
        ('gd_progression', 'Дизайн прогрессии', 'Понимает принципы развития игрока и может обосновать модель долгосрочной прогрессии.'),
        ('gd_hero_progression', 'Прогрессия героев и коллекционных систем', 'Разбирается в развитии персонажей, коллекциях и связях между этими системами.'),
        ('gd_retention', 'Удержание игроков', 'Понимает причины возвращения и ухода игроков и может обосновать гипотезу об удержании.'),
        ('gd_liveops', 'LiveOps и события', 'Понимает устройство игровых событий и их связь с основной игрой; может показать разбор или своё решение.'),
        ('gd_monetization', 'Дизайн монетизации', 'Понимает устройство платных систем и может объяснить их влияние на игровой опыт.'),
        ('gd_social_design', 'Социальные и соревновательные системы', 'Разбирается в принципах социального взаимодействия и соревновательной меты.'),
    ),
    section('experience', 'Практика и опыт',
        'Коммерческий опыт оценивается отдельно. Пет-проекты, прототипы и геймджемы позволяют показать практику до первой работы.', 'experience',
        ('gd_pet_projects', 'Пет-проекты и учебные проекты', 'Может показать собственную работу и объяснить свой вклад и дизайн-решения.'),
        ('gd_prototype_practice', 'Практика создания игровых прототипов', 'Создавал и проверял игровые прототипы: цифровые, бумажные или настольные.'),
        ('gd_jam_experience', 'Геймджемы и командные учебные проекты', 'Есть практика участия в коротком или учебном проекте с понятным личным вкладом.'),
        ('gd_commercial_exp', 'Коммерческий опыт в геймдеве', 'Работал над игрой в рамках оплачиваемой профессиональной деятельности.'),
        ('gd_genre_work_exp', 'Опыт работы в релевантном жанре', 'Работал над RTS или другим жанром, который нанимающий считает релевантным.'),
        ('gd_mobile_f2p', 'Опыт мобильных F2P-проектов', 'Знаком с особенностями мобильной аудитории и моделью free-to-play на практике.'),
        ('gd_launch_experience', 'Опыт выпущенных проектов', 'Участвовал в проектах или крупных фичах, дошедших до игроков.'),
        ('gd_live_changes', 'Опыт развития работающей игры', 'Работал с обновлениями действующего продукта и существующей аудиторией.'),
        ('gd_meta_ownership', 'Опыт работы с метой целиком', 'Работал с несколькими взаимосвязанными метасистемами; может обозначить масштаб своего участия.'),
    ),
    section('research', 'Насмотренность и развитие',
        'Глубина знакомства с играми и способность превращать внешний опыт в профессиональные знания.', 'research',
        ('gd_genre_experience', 'Наигранность в релевантных играх', 'Глубоко знаком с играми нужных жанров и понимает их опыт на разных этапах.'),
        ('gd_game_deconstruction', 'Деконстракты и анализ чужих игр', 'Может показать собственные разборы игровых систем с наблюдениями, расчётами и обоснованными выводами.'),
        ('gd_knowledge_application', 'Применение профессиональных знаний', 'Объясняет идеи из литературы, докладов и исследований и может применить их к примеру или собственному проекту.'),
    ),
    section('tools', 'Инструменты',
        'Конкретные инструменты, которыми кандидату нужно владеть. Способность моделировать оценивается отдельно.', 'tools',
        ('gd_tools_spreadsheets', 'Excel / Google Sheets', 'Уверенно использует таблицы, формулы и средства анализа данных.'),
        ('gd_tools_sql', 'SQL', 'Может самостоятельно получать и проверять данные запросами.'),
        ('gd_tools_scripting', 'Python или другой язык для расчётов', 'Использует код для вычислений, автоматизации или симуляций.'),
        ('gd_configs', 'Игровые конфиги и редакторы', 'Умеет работать с данными игры и проверять их настройку в рабочих инструментах.'),
        ('gd_tools_llm', 'LLM в рабочих задачах', 'Осмысленно использует LLM и самостоятельно проверяет полученные результаты.'),
    ),
]

PREVIOUS_CRITERIA = json.loads(Path(__file__).with_name('previous-catalog.json').read_text(encoding='utf-8'))
PREVIOUS_SOURCE_CATALOG = [
    {'id': 'schell-lenses', 'title': 'The Art of Game Design: A Book of Lenses', 'author': 'Jesse Schell', 'type': 'book', 'url': 'https://schellgames.com/art-of-game-design'},
    {'id': 'koster-fun', 'title': 'A Theory of Fun for Game Design', 'author': 'Raph Koster', 'type': 'book', 'url': 'https://www.theoryoffun.com/'},
    {'id': 'fullerton-workshop', 'title': 'Game Design Workshop', 'author': 'Tracy Fullerton', 'type': 'book', 'url': 'https://www.gamedesignworkshop.com/'},
    {'id': 'schreiber-romero-balance', 'title': 'Game Balance', 'author': 'Ian Schreiber, Brenda Romero', 'type': 'book', 'url': 'https://www.routledge.com/Game-Balance/Romero-Schreiber/p/book/9781498799577'},
    {'id': 'adams-dormans-mechanics', 'title': 'Game Mechanics: Advanced Game Design', 'author': 'Ernest Adams, Joris Dormans', 'type': 'book', 'url': 'https://designersnotebook.com/Books/Game_Mechanics/game_mechanics.htm'},
    {'id': 'mda-framework', 'title': 'MDA: A Formal Approach to Game Design and Game Research', 'author': 'Robin Hunicke, Marc LeBlanc, Robert Zubek', 'type': 'article', 'url': 'https://users.cs.northwestern.edu/~hunicke/pubs/MDA.pdf'},
    {'id': 'schreiber-concepts', 'title': 'Game Design Concepts', 'author': 'Ian Schreiber', 'type': 'course', 'url': 'https://gamedesignconcepts.wordpress.com/2009/06/29/level-1-overview-what-is-a-game/'},
    {'id': 'joas-battlepass', 'title': 'Clash of Clans: Bigger, Better, Battle Pass', 'author': 'Eino Joas · GDC 2020', 'type': 'video', 'url': 'https://www.gdcvault.com/play/1026741/'},
]
SOURCE_LOCALIZATION = {
    'schell-lenses': {'title': 'Геймдизайн. Как создать игру, в которую будут играть все', 'author': 'Джесси Шелл', 'titleKind': 'russian_edition', 'url': 'https://alpinabook.ru/catalog/book-geymdizayn/'},
    'koster-fun': {'title': 'Разработка игр и теория развлечений', 'author': 'Рэф Костер', 'titleKind': 'russian_edition', 'url': 'https://www.dmkpress.com/catalog/computer/games/978-5-93700-131-3/'},
    'fullerton-workshop': {'title': 'Мастерская гейм-дизайна. Основы разработки захватывающих видеоигр', 'author': 'Трейси Фуллертон', 'titleKind': 'russian_edition', 'url': 'https://eksmo.ru/book/masterskaya-geym-dizayna-osnovy-razrabotki-zakhvatyvayushchikh-videoigr-5-e-izdanie-ITD1464302/'},
    'schreiber-romero-balance': {'title': 'Игровой баланс. Точная наука геймдизайна', 'author': 'Ян Шрайбер, Бренда Ромеро', 'titleKind': 'russian_edition', 'url': 'https://www.piter.com/collection/kompyutery-i-internet/product/igrovoy-balans-tochnaya-nauka-geymdizayna-elektronnaya'},
    'adams-dormans-mechanics': {'title': 'Игровые механики: продвинутый геймдизайн', 'author': 'Эрнест Адамс, Йорис Дорманс', 'titleKind': 'translation'},
    'mda-framework': {'title': 'MDA: формальный подход к геймдизайну и исследованию игр', 'author': 'Робин Ханике, Марк Леблан, Роберт Зубек', 'titleKind': 'translation'},
    'schreiber-concepts': {'title': 'Основы геймдизайна', 'author': 'Ян Шрайбер', 'titleKind': 'translation'},
    'joas-battlepass': {'title': 'Clash of Clans: как улучшили боевой пропуск', 'author': 'Эйно Йоас · GDC 2020', 'titleKind': 'translation'},
}
SOURCE_CATALOG = [dict(source, originalTitle=source['title'], originalUrl=source['url'], **SOURCE_LOCALIZATION[source['id']]) for source in PREVIOUS_SOURCE_CATALOG]
SOURCE_CATALOG.extend([
    {'id': 'gdcuffs', 'title': 'Манжеты гейм-дизайнера', 'author': 'Сообщество разработчиков игр', 'type': 'website', 'url': 'https://gdcuffs.com/'},
    {'id': 'deconstructor-of-fun', 'title': 'Deconstructor of Fun — разборы игр и игровой бизнес', 'originalTitle': 'Deconstructor of Fun', 'author': 'Deconstructor of Fun', 'type': 'website', 'url': 'https://www.deconstructoroffun.com/'},
    {'id': 'gamerefinery', 'title': 'GameRefinery — аналитика мобильных игр', 'originalTitle': 'GameRefinery', 'author': 'GameRefinery', 'type': 'website', 'url': 'https://www.gamerefinery.com/blog/'},
    {'id': 'game-developer', 'title': 'Game Developer — раздел о геймдизайне', 'originalTitle': 'Game Developer: Design', 'author': 'Game Developer', 'type': 'website', 'url': 'https://www.gamedeveloper.com/design'},
    {'id': 'mobile-free-to-play', 'title': 'Mobile Free To Play — мобильный F2P', 'originalTitle': 'Mobile Free To Play', 'author': 'Mobile Free To Play', 'type': 'website', 'url': 'https://mobilefreetoplay.com/'},
    {'id': 'gdcuffs-balance-series', 'title': 'Баланс с нуля: цикл статей', 'author': 'Илья Туменко · Манжеты гейм-дизайнера', 'type': 'article', 'url': 'https://gdcuffs.com/tag/series-startgamebalace/'},
    {'id': 'gdcuffs-probability', 'title': 'Основы теории вероятностей для геймдизайнеров. Часть 2', 'author': 'Лев Кобелев · Манжеты гейм-дизайнера', 'type': 'article', 'url': 'https://gdcuffs.com/probability-part-2/'},
])
PUBLIC_CONFIG = {'catalogVersion': CATALOG_VERSION, 'role': ROLE, 'project': PROJECT,
                 'sections': SECTIONS, 'ratingOptions': RATING_OPTIONS,
                 'previousCriteria': PREVIOUS_CRITERIA, 'sourceCatalog': SOURCE_CATALOG,
                 'previousSourceCatalog': PREVIOUS_SOURCE_CATALOG}
