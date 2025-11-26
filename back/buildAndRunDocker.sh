#!/bin/bash
docker stop back && docker rm back
echo "Сборка образа"
docker build . --file Dockerfile --tag backend:latest -q
echo "Запуск образа"
docker run -d -p 8000:8000 --name back backend:latest
