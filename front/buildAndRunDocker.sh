#!/bin/bash
docker stop front && docker rm front

echo "Сборка образа"
docker build . --file Dockerfile --tag frontend:latest -q

echo "Запуск образа"
docker run -d -p 80:8080 --name front frontend:latest
