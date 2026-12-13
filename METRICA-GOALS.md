# Метрика: цели версии 2026-v3

Счётчик 99841001. Это инструкция настройки, а не подтверждение создания целей в кабинете.

## Существующие цели сохранить

start_analysis — началось чтение выбранного файла.
analysis_success — успешно построен личный отчёт.
analysis_error — ошибка чтения или анализа.
view_demo — построен демо-отчёт.
play_recap — запуск или повтор своих сторис.
download_slides — ZIP создан, скачивание инициировано.
share_results — сохранение PNG (прежняя цель; не означает публикацию).
reset_analysis — нажатие «Загрузить другие файлы» в личном отчёте.

## Добавить JavaScript-цели в кабинете

| Идентификатор | Название / условие |
| --- | --- |
| open_upload | Открыл окно загрузки |
| view_guide | Перешёл к инструкции |
| request_tiktok_data | Нажал ссылку запроса файла в TikTok (сам запрос не подтверждён) |
| demo_to_upload | Перешёл из демо к своему файлу |
| recap_final | Показана финальная карточка своих сторис, один раз за запуск |
| open_share | Открыл предпросмотр картинки, до окончания генерации |
| save_image | PNG подготовлен, скачивание инициировано |
| native_share_success | Системное меню «Поделиться» успешно завершилось |
| copy_service_link | Ссылка сервиса записана в буфер обмена |
| open_export | Открыл выбор слайдов |

Действия в демо отделены: demo_play, demo_recap_final, demo_open_share,
demo_save_image, demo_save (совместимость), demo_native_share_success,
demo_copy_service_link, demo_open_export, demo_download. Эти цели добавлять
при необходимости подробной аналитики демо.

События содержат ui_version=2026-v3. Для загрузки передаются source (фиксированный
ID кнопки) и from_demo, для предпросмотра — card: summary/slide. Ники, поиски,
имена файлов, тексты и содержимое архива не передаются.

## Воронки

Основная: open_upload → start_analysis → analysis_success → play_recap → recap_final.
Сохранение — отдельная ветка после analysis_success: общую карточку можно сохранить
без запуска сторис. Демо: view_demo → demo_to_upload → start_analysis → analysis_success.
Получение файла: view_guide → request_tiktok_data. Возврат с готовым файлом может
случиться в другом визите.

recap_final фиксирует достижение финала, включая переход вручную, а не просмотр
каждого слайда. Скачивание и успешное системное меню не доказывают публикацию.

## Поддержка автора

Добавить JavaScript-цели:
- open_support — клик по ссылке поддержки.
- support_method — переход в ЮMoney, provider=yoomoney, action=open_provider. Обе цели фиксируют клик, а не оплату.

## Переход в Instagram

`open_instagram` — клик по заметному блоку итогов Instagram. Параметр source: home или report. Ссылки содержат utm_source=tiktok, utm_medium=cross_promo, utm_campaign=wrapped_2026. Личные данные не передаются.

## Инструкция для телефона и компьютера

guide_device — переключил инструкцию; параметр device: phone/desktop.
data_request_marked — нажал «Запросил, жду файл»; это отметка пользователя, не подтверждение запроса TikTok.
data_download_marked — нажал «ZIP скачан — дальше»; это отметка пользователя, не подтверждение скачивания.
request_tiktok_data — переход на веб-страницу запроса из компьютерной инструкции.

## Секретные достижения
- secrets_view — блок попал в область просмотра (не менее 15%); один раз на открытый отчёт. Параметры unlocked, count.
- secret_share_action — действие из окна открытия секретов; method: save_image, native_share, copy_link. Не подтверждает доставку другу.
- secret_share_start — открыл подготовку карточки для открытия секретов.
- secrets_unlocked — пользователь подтвердил отправку; confirmation=self_reported. Это не доказательство публикации или доставки.
- secret_tiktok_open — перешёл к видео на TikTok; параметр secret — технический тип находки.
Для демо используется префикс demo_. В события не передаются имена, ссылки на видео или содержимое архива.

В Метрике: тип цели «JavaScript-событие», идентификатор точно как в списке. Демо-цели можно не создавать.

## Причины ошибок TikTok
Общая цель analysis_error получает параметр reason. Одновременно отправляется одна отдельная цель без имени файла и содержимого архива.
- analysis_error_format — Неподдерживаемый формат файла
- analysis_error_too_large — Файл больше 250 МБ
- analysis_error_missing_json — В ZIP не найден JSON TikTok
- analysis_error_zip — Не удалось распаковать ZIP
- analysis_error_invalid_json — Ошибка разбора JSON
- analysis_error_schema — Не распознана структура выгрузки TikTok
- analysis_error_no_activity — Нет активности за выбранный год
- analysis_error_merge — Несовместимые архивы
- analysis_error_library — Не загрузилась библиотека ZIP
- analysis_error_read — Браузер не смог прочитать файл
- analysis_error_other — Прочая ошибка анализа

## Диагностика analysis_error
- file_type — zip, json, txt, mp4, mov, rar, 7z, html, other или multiple для общей ошибки нескольких выгрузок.
- size_mb — 0-1, 1-10, 10-50, 50-250, 250-500, 500+ (граница включена справа).
- zip_txt — yes/no, есть ли TXT.
- zip_json — tiktok_name (подходящее имя), other (только другие имена JSON), none.
- zip_instagram — yes/no, найдены ли характерные папки Instagram.
- unknown — ZIP не проверен. Для multiple параметры отдельного файла не передаются.
Имена файлов и содержимое не передаются. Один визит может содержать несколько попыток.
