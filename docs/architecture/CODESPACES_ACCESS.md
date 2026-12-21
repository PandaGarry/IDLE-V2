# GitHub Codespaces — доступ и совместная работа

Дата проверки: 2026-12-21.

## Короткий вывод

Ссылка на Codespace не передаёт доступ другому пользователю. GitHub указывает, что существующий Codespace может открыть только его владелец; для другого человека ссылка вернёт 404. Отправить ChatGPT URL Codespace недостаточно.

## Что поддерживает GitHub

### Открытие своего Codespace
Открывать собственные среды можно на https://github.com/codespaces. Ссылка полезна владельцу для повторного открытия, но не выдаёт доступ постороннему.

Источник: https://docs.github.com/en/codespaces/developing-in-a-codespace/opening-an-existing-codespace

### Live Share
Visual Studio Live Share позволяет приглашённым людям совместно редактировать и отлаживать среду. Это не означает, что ChatGPT может присоединиться к Live Share как интерактивный участник.

Источник: https://docs.github.com/en/enterprise-cloud@latest/codespaces/developing-in-a-codespace/working-collaboratively-in-a-codespace

### Forwarded ports
Вкладка PORTS позволяет открыть порт как Private или Public. Public URL позволяет любому, кто знает адрес, открыть запущенное приложение. Это доступ к приложению, а не к терминалу или файловой системе. Не публиковать админ-панели и сервисы с секретами.

Источник: https://docs.github.com/en/codespaces/developing-in-a-codespace/forwarding-ports-in-your-codespace

### Доступ Codespaces к дополнительным репозиториям
В .devcontainer/devcontainer.json можно запросить дополнительные права для конкретных репозиториев через customizations.codespaces.repositories. Пользователь должен явно авторизовать права. Настройки действуют для новых Codespaces после коммита конфигурации и не меняют уже созданную среду. Не запрашивать write-all без необходимости.

Источник: https://docs.github.com/en/codespaces/managing-your-codespaces/managing-repository-access-for-your-codespaces

## Рекомендуемый workflow с ChatGPT

1. Codespace принадлежит владельцу и используется для запуска, ручного тестирования, UI-проверок и воспроизводимости.
2. ChatGPT работает с репозиторием через GitHub-интеграцию: читает файлы, создаёт отдельную ветку, коммитит изменения и открывает PR.
3. Владелец открывает ветку/PR в Codespaces, запускает команды и проверяет игру.
4. Логи, скриншоты и результаты тестов прикладываются к PR или сохраняются в репозитории.
5. Не передавать PAT, GITHUB_TOKEN, пароли или секреты в чат.

## Следующий шаг

Когда структура приложения будет утверждена, добавим .devcontainer/devcontainer.json с Node.js LTS, pnpm, установкой зависимостей, рекомендуемыми VS Code extensions, командами запуска/test/typecheck и минимальными разрешениями. Пока не нужно присылать Codespace URL или токены.
