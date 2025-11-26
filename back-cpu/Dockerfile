# ---------- Базовый образ ----------
FROM python:3.8-slim

# ---------- Системные зависимости ----------
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        git \
        build-essential \
        python3-dev \
        cmake \
        ninja-build \
        libgl1 \
        libglib2.0-0 \
        ffmpeg \
        libsm6 \
        libxext6 \
        libxrender-dev \
    && apt-get clean && rm -rf /var/lib/apt/lists/*

# ---------- Установка PyTorch CPU ----------
RUN pip install --no-cache-dir \
    torch==1.9.0+cpu \
    torchvision==0.10.0+cpu \
    torchaudio==0.9.0 \
    -f https://download.pytorch.org/whl/torch_stable.html

# ---------- Установка OpenMMLab стека ----------
RUN pip install --no-cache-dir openmim && \
    mim install "mmengine>=0.6.0" && \
    mim install "mmcv==2.1.0" && \
    mim install "mmdet==3.3.0"

# ---------- Установка mmdetection3d (без CUDA) ----------
ENV MMCV_WITH_OPS=0
RUN git clone -b dev-1.x https://github.com/open-mmlab/mmdetection3d.git /mmdetection3d && \
    cd /mmdetection3d && \
    pip install --no-cache-dir -e .

# ---------- Рабочая директория ----------
WORKDIR /app

# ---------- Копирование и установка зависимостей проекта ----------
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# ---------- Отключение CUDA ----------
ENV CUDA_VISIBLE_DEVICES=""
ENV USE_CUDA=0
ENV FORCE_CUDA=0

# ---------- Проверка на этапе сборки ----------
RUN python -c "import torch; print('CUDA available:', torch.cuda.is_available())"

# ---------- Команда запуска ----------
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
