from collections import defaultdict
import numpy as np
import open3d as o3d
from mmdet3d.apis import init_model, inference_detector
import os
import tempfile
from typing import Optional
from fastapi import FastAPI, File, UploadFile, HTTPException
from pydantic import BaseModel
import uuid
from datetime import datetime
from fastapi.middleware.cors import CORSMiddleware
from concurrent.futures import ThreadPoolExecutor
import threading
import logging
import asyncio
import traceback
import torch
from sklearn.cluster import DBSCAN

# ---------------- Конфиги ----------------
CONFIG_FILE = './pointpillars_hv_secfpn_8xb6-160e_kitti-3d-car.py'
CHECKPOINT_FILE = './hv_pointpillars_secfpn_6x8_160e_kitti_3d_car_20220331_134606_d42d15ed.pth'

KITTI_RANGE = np.array([0, -40, -3, 70.4, 40, 1], dtype=np.float32)

# --- Кластеризация / обработка объектов ---
CHUNK_SIZE = 10.0                 # размер чанка (м)
CHUNK_OVERLAP = 0.3              # перекрытие чанков (30%)
CLUSTER_RADIUS = 0.8             # радиус поиска соседей в метрах (DBSCAN eps)
MIN_CLUSTER_POINTS = 30          # минимальное количество точек в кластере
GLOBAL_SEARCH_RADIUS = 8.0       # радиус поиска точек вокруг центроида в глобальной карте (м)

# ---------------- Логирование ----------------
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(name)s: %(message)s'
)
logger = logging.getLogger("processing")

# ---------------- FastAPI ----------------
app = FastAPI(title="Point Cloud Sequential API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------- Глобальные ----------------
executor = ThreadPoolExecutor(max_workers=4)
model = None
processing_tasks = {}
tasks_lock = threading.Lock()
model_lock = threading.Lock()

# ---------------- Pydantic ----------------
class ProcessingStatus(BaseModel):
    task_id: str
    status: str
    total_chunks: Optional[int] = None
    processed_chunks: Optional[int] = None
    error_message: Optional[str] = None

# ---------------- Startup ----------------
@app.on_event("startup")
def startup_event():
    global model
    logger.info("Загрузка модели...")
    try:
        model = init_model(CONFIG_FILE, CHECKPOINT_FILE, device=get_device())
        logger.info("Модель успешно загружена")
    except Exception as e:
        logger.exception(f"Ошибка загрузки модели: {e}")
        model = None

# ---------------- Вспомогательные ----------------
def get_device():
    if torch.cuda.is_available():
        device = "cuda:0"
        logger.info(f"✓ Используется GPU: {torch.cuda.get_device_name(0)}")
    else:
        device = "cpu"
        logger.info("⚠ GPU недоступен, используется CPU")
    return device


def chunk_pointcloud(points: np.ndarray, size: float = CHUNK_SIZE, overlap_ratio: float = CHUNK_OVERLAP, min_points: int = 100):
    """
    Разбивает облако точек на чанки с перекрытием.
    
    Args:
        points: массив точек (N, 3+)
        size: размер чанка в метрах
        overlap_ratio: процент перекрытия (0.3 = 30%)
        min_points: минимальное количество точек в чанке
    """
    min_xyz = points.min(axis=0)
    max_xyz = points.max(axis=0)

    overlap = size * overlap_ratio
    step = size - overlap

    x_bins = np.arange(min_xyz[0], max_xyz[0] + step, step)
    y_bins = np.arange(min_xyz[1], max_xyz[1] + step, step)

    x_idx = np.digitize(points[:, 0], x_bins) - 1
    y_idx = np.digitize(points[:, 1], y_bins) - 1

    groups = defaultdict(list)
    for i, (xi, yi) in enumerate(zip(x_idx, y_idx)):
        if 0 <= xi < len(x_bins) and 0 <= yi < len(y_bins):
            groups[(xi, yi)].append(i)

    chunks, chunk_info = [], []
    for (xi, yi), idxs in groups.items():
        if len(idxs) < min_points:
            continue
        sub_points = points[idxs]
        chunks.append(sub_points)
        chunk_info.append({
            "x_min": x_bins[xi],
            "y_min": y_bins[yi],
            "x_max": x_bins[xi] + size,
            "y_max": y_bins[yi] + size,
            "indices": np.array(idxs, dtype=np.int64),
            "z_range": (sub_points[:, 2].min(), sub_points[:, 2].max())
        })

    return chunks, chunk_info


# ---------------- Алгоритм удаления пола ----------------
def remove_ground_histogram(points, bin_size=0.01, floor_thickness=0.25, max_bins=1000):
    """
    Удаляет точки пола с помощью гистограммы по оси Z (вверх).
    """
    if len(points) < 5:
        return points, np.array([], dtype=int), np.ones(len(points), dtype=bool)

    z_values = points[:, 2]
    z_min, z_max = z_values.min(), z_values.max()

    bin_count = min(int(np.ceil((z_max - z_min) / bin_size)), max_bins)
    if bin_count <= 0:
        return points, np.array([], dtype=int), np.ones(len(points), dtype=bool)

    hist, bin_edges = np.histogram(z_values, bins=bin_count, range=(z_min, z_max))
    peak_idx = np.argmax(hist)
    z_peak = (bin_edges[peak_idx] + bin_edges[peak_idx + 1]) / 2.0

    z_min_floor = z_min
    z_max_floor = z_peak + floor_thickness

    object_mask = (z_values < z_min_floor) | (z_values > z_max_floor)
    ground_indices = np.where(~object_mask)[0]
    filtered_points = points[object_mask]

    return filtered_points, ground_indices, object_mask


# ---------------- Кластеризация вокруг центроида ----------------
def cluster_points_around_centroid(points, centroid, radius, min_pts):
    """
    Запускает кластеризацию (DBSCAN) вокруг центроида.
    Возвращает точки ближайшего к центроиду кластера.
    
    Args:
        points: массив точек для кластеризации
        centroid: центроид объекта от нейросети
        radius: радиус поиска соседей (eps для DBSCAN)
        min_pts: минимальное количество точек в кластере
    
    Returns:
        numpy array с точками ближайшего кластера или пустой массив
    """
    if len(points) < min_pts:
        return np.array([])

    db = DBSCAN(eps=radius, min_samples=min_pts).fit(points)
    labels = db.labels_

    if len(np.unique(labels)) <= 1:
        return np.array([])

    # Найти кластер, чей центроид ближе всего к заданному центроиду
    cluster_ids = np.unique(labels[labels >= 0])
    best_cluster = None
    min_dist = float("inf")

    for cid in cluster_ids:
        cluster_points = points[labels == cid]
        cluster_center = cluster_points.mean(axis=0)
        dist = np.linalg.norm(cluster_center - centroid)
        if dist < min_dist:
            min_dist = dist
            best_cluster = cluster_points

    return best_cluster if best_cluster is not None else np.array([])


def shift_chunk_to_kitti_range(chunk):
    chunk_center = chunk.mean(axis=0)
    chunk_centered = chunk - chunk_center
    min_corner = chunk_centered.min(axis=0)
    max_corner = chunk_centered.max(axis=0)
    kitti_center = (KITTI_RANGE[:3] + KITTI_RANGE[3:]) / 2
    shift = np.zeros(3)
    for i in range(3):
        chunk_size = max_corner[i] - min_corner[i]
        kitti_size = KITTI_RANGE[i + 3] - KITTI_RANGE[i]
        if chunk_size > kitti_size:
            shift[i] = kitti_center[i]
        else:
            desired_center = kitti_center[i]
            if desired_center + max_corner[i] > KITTI_RANGE[i + 3]:
                desired_center = KITTI_RANGE[i + 3] - max_corner[i]
            if desired_center + min_corner[i] < KITTI_RANGE[i]:
                desired_center = KITTI_RANGE[i] - min_corner[i]
            shift[i] = desired_center
    return chunk_centered + shift, chunk_center, shift


def transform_bbox_to_original(bbox_kitti, original_center, shift_applied):
    x, y, z, dx, dy, dz, yaw = bbox_kitti[:7]
    kitti_center = np.array([x, y, z])
    chunk_centered_center = kitti_center - shift_applied
    original_bbox_center = chunk_centered_center + original_center
    return np.array([
        original_bbox_center[0], original_bbox_center[1],
        original_bbox_center[2], dx, dy, dz, yaw
    ])

# ---------------- Обработка одного чанка ----------------
def process_chunk(chunk, chunk_info, chunk_id, task_id):
    logger.debug(f"[{task_id}] process_chunk start chunk_id={chunk_id}, pts={len(chunk)}")
    logger.info(
        f"[{task_id}] Chunk {chunk_id} bounds before ground removal: "
        f"X=[{chunk[:,0].min():.2f}, {chunk[:,0].max():.2f}], "
        f"Y=[{chunk[:,1].min():.2f}, {chunk[:,1].max():.2f}], "
        f"Z=[{chunk[:,2].min():.2f}, {chunk[:,2].max():.2f}]"
    )

    if len(chunk) == 0:
        return []

    chunk_original_indices = chunk_info["indices"]

    # Удаление пола
    objects_only, ground_indices_local, object_mask = remove_ground_histogram(chunk.copy())

    if len(objects_only) == 0:
        logger.debug(f"[{task_id}] chunk {chunk_id} after ground removal is empty")
        return []

    objects_shifted, original_center, shift_applied = shift_chunk_to_kitti_range(objects_only)
    logger.info(
        f"[{task_id}] Chunk {chunk_id} bounds after shift: "
        f"X=[{objects_shifted[:,0].min():.2f}, {objects_shifted[:,0].max():.2f}], "
        f"Y=[{objects_shifted[:,1].min():.2f}, {objects_shifted[:,1].max():.2f}], "
        f"Z=[{objects_shifted[:,2].min():.2f}, {objects_shifted[:,2].max():.2f}]"
    )
    
    intensity = np.zeros((objects_shifted.shape[0], 1), dtype=np.float32)
    chunk_to_model = np.hstack([objects_shifted.astype(np.float32), intensity])

    with tempfile.NamedTemporaryFile(suffix=".bin", delete=False) as tmp_file:
        tmp_bin = tmp_file.name
        chunk_to_model.tofile(tmp_bin)

    objects_out = []
    try:
        with model_lock:
            det_sample, _ = inference_detector(model, tmp_bin)

        pred_instances_3d = getattr(det_sample, "pred_instances_3d", None)
        if pred_instances_3d and len(getattr(pred_instances_3d, "bboxes_3d", [])) > 0:
            boxes = pred_instances_3d.bboxes_3d.tensor.cpu().numpy()
            scores = pred_instances_3d.scores_3d.cpu().numpy()
            valid_mask = scores > 0.3
            
            for obj_id, (box, score) in enumerate(zip(boxes[valid_mask], scores[valid_mask])):
                original_bbox = transform_bbox_to_original(box, original_center, shift_applied)
                inside_shifted = (
                    (abs(objects_shifted[:, 0] - box[0]) <= box[3] / 2) &
                    (abs(objects_shifted[:, 1] - box[1]) <= box[4] / 2) &
                    (abs(objects_shifted[:, 2] - box[2]) <= box[5] / 2)
                )
                object_indices = np.where(object_mask)[0]
                original_indices_in_chunk = object_indices[inside_shifted]
                global_indices = chunk_original_indices[original_indices_in_chunk]
                
                if len(global_indices) < 30:
                    continue
                
                # Добавляем оригинальный результат от нейросети
                objects_out.append({
                    "id": f"{chunk_id}_{obj_id}",
                    "indices": global_indices.tolist(),
                    "bbox": original_bbox.tolist(),
                    "score": float(score),
                    "center": [float(original_bbox[0]), float(original_bbox[1]), float(original_bbox[2])],
                    "size": [float(original_bbox[3]), float(original_bbox[4]), float(original_bbox[5])],
                    "yaw": float(original_bbox[6])
                })
                
                # ШАГ 4: Кластеризация вокруг центроида
                centroid = np.array([original_bbox[0], original_bbox[1], original_bbox[2]])
                local_points = objects_only  # все точки этого чанка без пола
                
                cluster = cluster_points_around_centroid(
                    local_points, 
                    centroid, 
                    CLUSTER_RADIUS, 
                    MIN_CLUSTER_POINTS
                )
                
                if len(cluster) > 0:
                    cluster_center = cluster.mean(axis=0)
                    cluster_bbox_min = cluster.min(axis=0)
                    cluster_bbox_max = cluster.max(axis=0)
                    cluster_size = cluster_bbox_max - cluster_bbox_min
                    
                    # Найти индексы точек кластера в исходном чанке
                    # Создаём маску для точек, которые есть в кластере
                    cluster_mask = np.zeros(len(objects_only), dtype=bool)
                    for cluster_pt in cluster:
                        # Находим точки, совпадающие с точками кластера
                        matches = np.all(np.isclose(objects_only, cluster_pt, atol=1e-6), axis=1)
                        cluster_mask |= matches
                    
                    # Получаем локальные индексы в objects_only
                    cluster_local_indices = np.where(cluster_mask)[0]
                    
                    # Преобразуем в индексы в исходном чанке (учитывая object_mask)
                    object_indices = np.where(object_mask)[0]
                    cluster_indices_in_chunk = object_indices[cluster_local_indices]
                    
                    # Преобразуем в глобальные индексы
                    cluster_global_indices = chunk_original_indices[cluster_indices_in_chunk]
                    
                    logger.info(
                        f"[{task_id}] Clustered object {chunk_id}_{obj_id}: "
                        f"{len(cluster)} pts, bbox={cluster_bbox_min.round(2)}–{cluster_bbox_max.round(2)}, "
                        f"global_indices={len(cluster_global_indices)}"
                    )
                    
                    objects_out.append({
                        "id": f"{chunk_id}_{obj_id}_cluster",
                        "indices": cluster_global_indices.tolist(),
                        "bbox": [
                            float(cluster_center[0]), float(cluster_center[1]), float(cluster_center[2]),
                            float(cluster_size[0]), float(cluster_size[1]), float(cluster_size[2]), 0.0
                        ],
                        "score": float(score),
                        "center": cluster_center.tolist(),
                        "size": cluster_size.tolist(),
                        "yaw": 0.0,
                        "cluster_points": len(cluster)
                    })
                    
    except Exception as e:
        logger.exception(f"[{task_id}] Ошибка при inference/chunk {chunk_id}: {e}")
    finally:
        try:
            if os.path.exists(tmp_bin):
                os.remove(tmp_bin)
        except Exception:
            logger.exception(f"[{task_id}] Не удалось удалить временный файл {tmp_bin}")

    logger.debug(f"[{task_id}] process_chunk end chunk_id={chunk_id}, found={len(objects_out)}")
    return objects_out


# ---------------- Обработка всей задачи ----------------
def process_task(task_id):
    logger.info(f"[{task_id}] Фоновая задача запущена")
    with tasks_lock:
        task = processing_tasks.get(task_id)
        if not task:
            logger.error(f"[{task_id}] Задача не найдена при старте")
            return
        task["status"] = "processing"
        task["started_at"] = datetime.now()
        task["last_update"] = datetime.now()

    try:
        points = task["points"]
        chunks, chunks_info = chunk_pointcloud(points, CHUNK_SIZE, CHUNK_OVERLAP)
        total_chunks = len(chunks)
        with tasks_lock:
            task["total_chunks"] = total_chunks
        logger.info(f"[{task_id}] Total chunks: {total_chunks}")

        for i, (chunk, info) in enumerate(zip(chunks, chunks_info)):
            with tasks_lock:
                if task["canceled"]:
                    logger.info(f"[{task_id}] Task canceled at chunk {i}")
                    task["status"] = "canceled"
                    task["last_update"] = datetime.now()
                    break

            logger.info(f"[{task_id}] Processing chunk {i+1}/{total_chunks} (pts={len(chunk)})")
            objects = process_chunk(chunk, info, i, task_id)
            with tasks_lock:
                task["results"].extend(objects)
                task["processed_chunks"] = i + 1
                task["last_update"] = datetime.now()
            logger.info(f"[{task_id}] Chunk {i+1} done, found {len(objects)} objects")

        with tasks_lock:
            if task["status"] != "canceled":
                task["status"] = "completed"
            task["last_update"] = datetime.now()
        logger.info(f"[{task_id}] Task finished with status {processing_tasks[task_id]['status']}")
    except Exception as e:
        tb = traceback.format_exc()
        logger.exception(f"[{task_id}] Task failed: {e}\n{tb}")
        with tasks_lock:
            task["status"] = "error"
            task["error_message"] = str(e)
            task["last_update"] = datetime.now()

# ---------------- Endpoints ----------------
@app.post("/upload-pcd/")
async def upload_pcd(file: UploadFile = File(...)):
    if model is None:
        raise HTTPException(status_code=500, detail="Модель не загружена")
    if not file.filename.endswith(".pcd"):
        raise HTTPException(status_code=400, detail="Файл должен быть .pcd")

    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Пустой файл")

    with tempfile.NamedTemporaryFile(suffix=".pcd", delete=False) as tmp_file:
        tmp_file.write(content)
        tmp_file_path = tmp_file.name

    try:
        pcd = o3d.io.read_point_cloud(tmp_file_path)
        points = np.asarray(pcd.points)
    except Exception as e:
        logger.exception(f"Ошибка чтения pcd: {e}")
        if os.path.exists(tmp_file_path):
            os.unlink(tmp_file_path)
        raise HTTPException(status_code=400, detail=f"Ошибка чтения .pcd: {e}")

    try:
        os.unlink(tmp_file_path)
    except Exception:
        logger.warning(f"Не удалось удалить временный файл {tmp_file_path}")

    if len(points) == 0:
        raise HTTPException(status_code=400, detail="Пустое облако точек")
    
    min_xyz = points.min(axis=0)
    max_xyz = points.max(axis=0)
    logger.info(f"[DEBUG] PCD Scene Bounds: "
                f"X=[{min_xyz[0]:.2f}, {max_xyz[0]:.2f}], "
                f"Y=[{min_xyz[1]:.2f}, {max_xyz[1]:.2f}], "
                f"Z=[{min_xyz[2]:.2f}, {max_xyz[2]:.2f}]")
    
    task_id = str(uuid.uuid4())
    with tasks_lock:
        processing_tasks[task_id] = {
            "status": "queued",
            "points": points,
            "results": [],
            "processed_chunks": 0,
            "total_chunks": None,
            "canceled": False,
            "created_at": datetime.now(),
            "started_at": None,
            "last_update": datetime.now(),
            "error_message": None
        }

    loop = asyncio.get_event_loop()
    loop.run_in_executor(executor, process_task, task_id)

    logger.info(f"[{task_id}] Task queued, total_points={len(points)}")
    return {"task_id": task_id, "message": "Файл принят, обработка запущена в фоне", "total_points": len(points)}


@app.get("/poll/{task_id}")
def poll_results(task_id: str):
    with tasks_lock:
        if task_id not in processing_tasks:
            raise HTTPException(status_code=404, detail="Задача не найдена")
        task = processing_tasks[task_id]
        results = task["results"].copy()
        task["results"].clear()
        status = task["status"]
        processed_chunks = task.get("processed_chunks")
        total_chunks = task.get("total_chunks")
    logger.debug(f"[{task_id}] Poll called, returning {len(results)} new objects, status={status}")
    return {
        "task_id": task_id,
        "status": status,
        "processed_chunks": processed_chunks,
        "total_chunks": total_chunks,
        "new_objects": results
    }


@app.get("/status/{task_id}")
def get_status(task_id: str):
    with tasks_lock:
        if task_id not in processing_tasks:
            raise HTTPException(status_code=404, detail="Задача не найдена")
        task = processing_tasks[task_id]
        resp = ProcessingStatus(
            task_id=task_id,
            status=task["status"],
            total_chunks=task.get("total_chunks"),
            processed_chunks=task.get("processed_chunks", 0),
            error_message=task.get("error_message")
        )
    return resp


@app.post("/cancel/{task_id}")
def cancel_task(task_id: str):
    with tasks_lock:
        if task_id in processing_tasks:
            processing_tasks[task_id]["canceled"] = True
            processing_tasks[task_id]["last_update"] = datetime.now()
            logger.info(f"[{task_id}] Cancel requested")
            return {"message": "Задача отменена"}
    raise HTTPException(status_code=404, detail="Задача не найдена")


@app.delete("/task/{task_id}")
def cleanup_task(task_id: str):
    with tasks_lock:
        if task_id in processing_tasks:
            del processing_tasks[task_id]
            logger.info(f"[{task_id}] Task deleted from memory")
            return {"message": "Задача удалена"}
    raise HTTPException(status_code=404, detail="Задача не найдена")


@app.get("/tasks")
def list_tasks():
    with tasks_lock:
        tasks_snapshot = [
            {
                "task_id": tid,
                "status": info["status"],
                "created_at": info["created_at"].isoformat(),
                "started_at": info["started_at"].isoformat() if info["started_at"] else None,
                "processed_chunks": info.get("processed_chunks", 0),
                "total_chunks": info.get("total_chunks")
            }
            for tid, info in processing_tasks.items()
        ]
    return {"tasks": tasks_snapshot}


@app.get("/health")
def health_check():
    with tasks_lock:
        active = len(processing_tasks)
    return {
        "status": "healthy",
        "model_loaded": model is not None,
        "active_tasks": active
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
