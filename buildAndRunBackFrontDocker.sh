#!/bin/bash
echo "Веб-интерфейс запускается"
cd front/
bash ./buildAndRunDocker.sh >> 1
echo "Веб-интерфейс запущен"
echo "Бэкенд запускается"
cd ../back/
bash ./buildAndRunDocker.sh >> 1
echo "Бэкенд запущен"
