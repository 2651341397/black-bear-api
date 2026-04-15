/**
 * 黑熊信息采集小程序 - 数据库模块
 * 使用sql.js作为本地离线数据库（纯JavaScript，无需编译）
 */

const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

// 数据目录和文件路径
const dataDir = path.join(__dirname, 'data');
const dbFilePath = path.join(dataDir, 'blackbear.db');

// 上传目录
const uploadsDir = path.join(__dirname, 'uploads');

// 确保目录存在
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

let db = null;

/**
 * 初始化数据库
 */
async function initDatabase() {
    const SQL = await initSqlJs();
    
    // 尝试读取已有数据库
    if (fs.existsSync(dbFilePath)) {
        const buffer = fs.readFileSync(dbFilePath);
        db = new SQL.Database(buffer);
    } else {
        db = new SQL.Database();
    }
    
    // 创建表
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            openid TEXT UNIQUE NOT NULL,
            nickname TEXT,
            phone TEXT,
            farm_name TEXT,
            farm_address TEXT,
            role TEXT DEFAULT 'caretaker',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);
    
    db.run(`
        CREATE TABLE IF NOT EXISTS bears (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            uuid TEXT UNIQUE NOT NULL,
            user_id INTEGER,
            farm_name TEXT,
            capture_time DATETIME,
            image_path TEXT,
            image_filename TEXT,
            selection_x REAL,
            selection_y REAL,
            selection_width REAL,
            selection_height REAL,
            gender TEXT,
            age INTEGER,
            age_unit TEXT DEFAULT '岁',
            behaviors TEXT,
            behavior_desc TEXT,
            weight REAL,
            health_status TEXT,
            notes TEXT,
            location_lat REAL,
            location_lng REAL,
            location_address TEXT,
            status TEXT DEFAULT 'pending',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    `);
    
    db.run(`
        CREATE TABLE IF NOT EXISTS offline_records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            uuid TEXT UNIQUE NOT NULL,
            data TEXT NOT NULL,
            image_base64 TEXT,
            status TEXT DEFAULT 'pending',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            uploaded_at DATETIME
        )
    `);
    
    db.run(`
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);
    
    // 创建索引
    try {
        db.run(`CREATE INDEX idx_bears_user_id ON bears(user_id)`);
        db.run(`CREATE INDEX idx_bears_capture_time ON bears(capture_time)`);
        db.run(`CREATE INDEX idx_bears_status ON bears(status)`);
        db.run(`CREATE INDEX idx_offline_records_status ON offline_records(status)`);
    } catch (e) {
        // 索引可能已存在
    }
    
    saveDatabase();
    console.log('数据库初始化完成');
}

/**
 * 保存数据库到文件
 */
function saveDatabase() {
    if (db) {
        const data = db.export();
        const buffer = Buffer.from(data);
        fs.writeFileSync(dbFilePath, buffer);
    }
}

/**
 * 生成UUID
 */
function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

/**
 * 用户操作
 */
const userOperations = {
    findOrCreateUser(openid) {
        // 检查是否存在
        const stmt = db.prepare('SELECT * FROM users WHERE openid = ?');
        stmt.bind([openid]);
        
        if (stmt.step()) {
            const row = stmt.getAsObject();
            stmt.free();
            return row;
        }
        stmt.free();
        
        // 创建新用户
        db.run('INSERT INTO users (openid) VALUES (?)', [openid]);
        saveDatabase();
        
        const newStmt = db.prepare('SELECT * FROM users WHERE openid = ?');
        newStmt.bind([openid]);
        newStmt.step();
        const newUser = newStmt.getAsObject();
        newStmt.free();
        return newUser;
    },
    
    updateUser(openid, data) {
        const fields = [];
        const values = [];
        
        if (data.nickname) { fields.push('nickname = ?'); values.push(data.nickname); }
        if (data.phone) { fields.push('phone = ?'); values.push(data.phone); }
        if (data.farm_name) { fields.push('farm_name = ?'); values.push(data.farm_name); }
        if (data.farm_address) { fields.push('farm_address = ?'); values.push(data.farm_address); }
        
        if (fields.length === 0) return null;
        
        fields.push("updated_at = datetime('now')");
        values.push(openid);
        
        db.run(`UPDATE users SET ${fields.join(', ')} WHERE openid = ?`, values);
        saveDatabase();
        
        return this.getUserByOpenid(openid);
    },
    
    getUserByOpenid(openid) {
        const stmt = db.prepare('SELECT * FROM users WHERE openid = ?');
        stmt.bind([openid]);
        
        if (stmt.step()) {
            const row = stmt.getAsObject();
            stmt.free();
            return row;
        }
        stmt.free();
        return null;
    }
};

/**
 * 黑熊信息操作
 */
const bearOperations = {
    createBear(data) {
        const uuid = generateUUID();
        
        db.run(`
            INSERT INTO bears (
                uuid, user_id, farm_name, capture_time, image_path, image_filename,
                selection_x, selection_y, selection_width, selection_height,
                gender, age, age_unit, behaviors, behavior_desc, weight,
                health_status, notes, location_lat, location_lng, location_address, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            uuid,
            data.user_id || null,
            data.farm_name || null,
            data.capture_time || null,
            data.image_path || null,
            data.image_filename || null,
            data.selection_x || null,
            data.selection_y || null,
            data.selection_width || null,
            data.selection_height || null,
            data.gender || null,
            data.age || null,
            data.age_unit || '岁',
            JSON.stringify(data.behaviors || []),
            data.behavior_desc || null,
            data.weight || null,
            data.health_status || null,
            data.notes || null,
            data.location_lat || null,
            data.location_lng || null,
            data.location_address || null,
            data.status || 'uploaded'
        ]);
        
        saveDatabase();
        
        return { lastInsertRowid: db.exec('SELECT last_insert_rowid()')[0].values[0][0], uuid };
    },
    
    getBears(userId, page = 1, pageSize = 20) {
        const offset = (page - 1) * pageSize;
        
        const listStmt = db.prepare(`
            SELECT * FROM bears 
            WHERE user_id = ? OR user_id IS NULL
            ORDER BY created_at DESC 
            LIMIT ? OFFSET ?
        `);
        listStmt.bind([userId, pageSize, offset]);
        
        const list = [];
        while (listStmt.step()) {
            list.push(listStmt.getAsObject());
        }
        listStmt.free();
        
        const countStmt = db.prepare('SELECT COUNT(*) as total FROM bears WHERE user_id = ? OR user_id IS NULL');
        countStmt.bind([userId]);
        countStmt.step();
        const total = countStmt.getAsObject().total;
        countStmt.free();
        
        return { list, total };
    },
    
    getBearByUuid(uuid) {
        const stmt = db.prepare('SELECT * FROM bears WHERE uuid = ?');
        stmt.bind([uuid]);
        
        if (stmt.step()) {
            const row = stmt.getAsObject();
            stmt.free();
            return row;
        }
        stmt.free();
        return null;
    },
    
    updateBear(uuid, data) {
        const fields = [];
        const values = [];
        
        Object.keys(data).forEach(key => {
            if (key !== 'uuid' && key !== 'id') {
                fields.push(`${key} = ?`);
                if (key === 'behaviors' && Array.isArray(data[key])) {
                    values.push(JSON.stringify(data[key]));
                } else {
                    values.push(data[key]);
                }
            }
        });
        
        if (fields.length === 0) return null;
        
        fields.push("updated_at = datetime('now')");
        values.push(uuid);
        
        db.run(`UPDATE bears SET ${fields.join(', ')} WHERE uuid = ?`, values);
        saveDatabase();
        
        return this.getBearByUuid(uuid);
    },
    
    deleteBear(uuid) {
        db.run('DELETE FROM bears WHERE uuid = ?', [uuid]);
        saveDatabase();
        return { changes: 1 };
    },
    
    getStatistics(userId) {
        const stmt = db.prepare(`
            SELECT 
                COUNT(*) as total_count,
                SUM(CASE WHEN gender = 'male' THEN 1 ELSE 0 END) as male_count,
                SUM(CASE WHEN gender = 'female' THEN 1 ELSE 0 END) as female_count,
                SUM(CASE WHEN health_status = 'good' THEN 1 ELSE 0 END) as healthy_count,
                SUM(CASE WHEN health_status = 'sick' THEN 1 ELSE 0 END) as sick_count,
                AVG(age) as avg_age,
                AVG(weight) as avg_weight
            FROM bears 
            WHERE user_id = ? OR user_id IS NULL
        `);
        stmt.bind([userId]);
        
        if (stmt.step()) {
            const row = stmt.getAsObject();
            stmt.free();
            return row;
        }
        stmt.free();
        
        return {
            total_count: 0,
            male_count: 0,
            female_count: 0,
            healthy_count: 0,
            sick_count: 0,
            avg_age: null,
            avg_weight: null
        };
    }
};

/**
 * 离线记录操作
 */
const offlineOperations = {
    saveOfflineRecord(data) {
        const uuid = generateUUID();
        db.run(`
            INSERT INTO offline_records (uuid, data, image_base64) VALUES (?, ?, ?)
        `, [uuid, JSON.stringify(data.data), data.image_base64 || null]);
        saveDatabase();
        return { lastInsertRowid: db.exec('SELECT last_insert_rowid()')[0].values[0][0], uuid };
    },
    
    getPendingOfflineRecords() {
        const stmt = db.prepare("SELECT * FROM offline_records WHERE status = 'pending' ORDER BY created_at ASC");
        const records = [];
        while (stmt.step()) {
            records.push(stmt.getAsObject());
        }
        stmt.free();
        return records;
    },
    
    updateOfflineRecordStatus(uuid, status) {
        db.run("UPDATE offline_records SET status = ?, uploaded_at = datetime('now') WHERE uuid = ?", [status, uuid]);
        saveDatabase();
    },
    
    deleteOfflineRecord(uuid) {
        db.run('DELETE FROM offline_records WHERE uuid = ?', [uuid]);
        saveDatabase();
    }
};

/**
 * 系统配置操作
 */
const settingsOperations = {
    get(key) {
        const stmt = db.prepare('SELECT value FROM settings WHERE key = ?');
        stmt.bind([key]);
        
        if (stmt.step()) {
            const row = stmt.getAsObject();
            stmt.free();
            return row.value;
        }
        stmt.free();
        return null;
    },
    
    set(key, value) {
        db.run(`
            INSERT INTO settings (key, value) VALUES (?, ?)
            ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = datetime('now')
        `, [key, value, value]);
        saveDatabase();
    }
};

// 导出模块
module.exports = {
    initDatabase,
    saveDatabase,
    users: userOperations,
    bears: bearOperations,
    offline: offlineOperations,
    settings: settingsOperations
};
