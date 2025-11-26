export class IndexedDBHelper {
    constructor(dbName = 'PCDFileStorage', version = 1) {
        this.dbName = dbName;
        this.version = version;
        this.storeName = 'pcdFiles';
    }

    // Открытие базы данных
    async openDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.version);
            
            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result);
            
            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                if (!db.objectStoreNames.contains(this.storeName)) {
                    db.createObjectStore(this.storeName, { keyPath: 'id' });
                }
            };
        });
    }

    // Сохранение файла
    async saveFile(fileData, fileName) {
        try {
            const db = await this.openDB();
            const transaction = db.transaction([this.storeName], 'readwrite');
            const store = transaction.objectStore(this.storeName);
            
            const fileRecord = {
                id: 'currentPCDFile',
                data: fileData,
                name: fileName,
                timestamp: Date.now()
            };
            
            await new Promise((resolve, reject) => {
                const request = store.put(fileRecord);
                request.onsuccess = () => resolve();
                request.onerror = () => reject(request.error);
            });
            
            db.close();
            console.log('Файл сохранен в IndexedDB:', fileName);
        } catch (error) {
            console.error('Ошибка сохранения файла в IndexedDB:', error);
            throw error;
        }
    }

    // Получение файла
    async getFile() {
        try {
            const db = await this.openDB();
            const transaction = db.transaction([this.storeName], 'readonly');
            const store = transaction.objectStore(this.storeName);
            
            const fileRecord = await new Promise((resolve, reject) => {
                const request = store.get('currentPCDFile');
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
            
            db.close();
            return fileRecord || null;
        } catch (error) {
            console.error('Ошибка получения файла из IndexedDB:', error);
            throw error;
        }
    }

    // Удаление файла
    async deleteFile() {
        try {
            const db = await this.openDB();
            const transaction = db.transaction([this.storeName], 'readwrite');
            const store = transaction.objectStore(this.storeName);
            
            await new Promise((resolve, reject) => {
                const request = store.delete('currentPCDFile');
                request.onsuccess = () => resolve();
                request.onerror = () => reject(request.error);
            });
            
            db.close();
            console.log('Файл удален из IndexedDB');
        } catch (error) {
            console.error('Ошибка удаления файла из IndexedDB:', error);
            throw error;
        }
    }

    // Проверка наличия файла
    async hasFile() {
        try {
            const fileRecord = await this.getFile();
            return fileRecord !== null;
        } catch (error) {
            console.error('Ошибка проверки наличия файла:', error);
            return false;
        }
    }
}