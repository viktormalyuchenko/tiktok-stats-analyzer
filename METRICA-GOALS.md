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
- open_support — открыл выбор способов поддержки.
- support_method — выбрал способ: provider=yoomoney/cloudtips,
  action=show_button/open_provider.

show_button означает показ официальной кнопки ЮMoney, не клик внутри iframe.
open_provider означает переход на сайт провайдера. Ни одно событие не подтверждает донат.

## Переход в Instagram

`open_instagram` — клик по заметному блоку итогов Instagram. Параметр source: home или report. Ссылки содержат utm_source=tiktok, utm_medium=cross_promo, utm_campaign=wrapped_2026. Личные данные не передаются.

## Инструкция для телефона и компьютера

guide_device — переключил инструкцию; параметр device: phone/desktop.
data_request_marked — нажал «Запросил, жду файл»; это отметка пользователя, не подтверждение запроса TikTok.
data_download_marked — нажал «ZIP скачан — дальше»; это отметка пользователя, не подтверждение скачивания.
request_tiktok_data — переход на веб-страницу запроса из компьютерной инструкции.

