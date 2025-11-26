# Analyzer API (FastAPI + MMDetection3D)

Проект для анализа 3D данных с использованием MMDetection3D и FastAPI.
Позволяет загружать `.pcd` файлы и получать результаты инференса модели.

---

## 📂 Структура проекта

```
analyzer/
├─ Dockerfile
├─ docker-compose.yml
├─ requirements.txt
├─ main.py
├─ mmdetection3d/        # репозиторий mmdetection3d
├─ hv_pointpillars_secfpn_6x8_160e_kitti_3d_car_20220331_134606_d42d15ed.pth
└─ pointpillars_hv_secfpn_8xb6-160e_kitti-3d-car.py
```

---

## 🐳 Docker

### Сборка контейнера

```bash
docker build -t analyzer .
```

### Запуск контейнера (с GPU)

```bash
docker run --gpus all --rm -p 8000:8000 analyzer
```

API будет доступно на `http://localhost:8000`.

---

## 📦 Docker Compose

### docker-compose.yml

```yaml
version: "3.9"

services:
  analyzer:
    build: .
    container_name: analyzer
    ports:
      - "8000:8000"
    deploy:
      resources:
        reservations:
          devices:
            - driver: nvidia
              count: all
              capabilities: [gpu]
```

### Запуск через Compose

```bash
docker compose up --build
```

---

## 📝 Python зависимости

* numpy
* open3d
* fastapi
* uvicorn
* pydantic

> Остальные зависимости `mmdetection3d` и OpenMMLab подтягиваются автоматически при сборке Dockerfile.

---

## 🚀 Использование API

Пример запуска сервера:

```bash
uvicorn main:app --host 0.0.0.0 --port 8000
```

Пример запроса (с curl):

```bash
curl -X POST "http://localhost:8000/upload" -F "file=@chunk_7.pcd"
```

---

## ⚡ Советы

* Если проект требует других `.pth` моделей — кладите их в папку проекта и монтируйте через `volumes` в Docker Compose.
* Для быстрой сборки можно сначала закешировать зависимости Python перед копированием всего проекта.
* Убедитесь, что на хосте установлен NVIDIA Container Toolkit для использования GPU.
