/**
 * 黑熊信息采集小程序 - MongoDB数据库模块
 * 用于Render等云平台的云数据库
 */

const { MongoClient, ObjectId } = require('mongodb');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017';
const DB_NAME = 'blackbear';

let db = null;
let client = null;

/**
 * 初始化数据库连接
 */
async function initDatabase() {
    try {
        client = new MongoClient(MONGODB_URI, {
            maxPoolSize: 10,
            minPoolSize: 1,
            serverSelectionTimeoutMS: 5000,
            socketTimeoutMS: 45000,
        });
        
        await client.connect();
        db = client.db(DB_NAME);
        
        // 创建索引
        await createIndexes();
        
        console.log('MongoDB数据库连接成功');
        return db;
    } catch (error) {
        console.error('MongoDB连接失败:', error);
        throw error;
    }
}

/**
 * 创建索引
 */
async function createIndexes() {
    try {
        // 用户表索引
        await db.collection('users').createIndex({ openid: 1 }, { unique: true });
        
        // 黑熊表索引
        await db.collection('bears').createIndex({ uuid: 1 }, { unique: true });
        await db.collection('bears').createIndex({ user_id: 1 });
        await db.collection('bears').createIndex({ created_at: -1 });
        await db.collection('bears').createIndex({ status: 1 });
        
        // 离线记录表索引
        await db.collection('offline_records').createIndex({ uuid: 1 }, { unique: true });
        await db.collection('offline_records').createIndex({ status: 1 });
        
        // 设置表索引
        await db.collection('settings').createIndex({ key: 1 }, { unique: true });
        
        console.log('索引创建完成');
    } catch (error) {
        console.error('创建索引失败:', error);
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
    async findOrCreateUser(openid) {
        const collection = db.collection('users');
        let user = await collection.findOne({ openid });
        
        if (!user) {
            const result = await collection.insertOne({
                openid,
                nickname: null,
                phone: null,
                farm_name: null,
                farm_address: null,
                role: 'caretaker',
                created_at: new Date(),
                updated_at: new Date()
            });
            user = { _id: result.insertedId, openid, role: 'caretaker' };
        }
        
        return user;
    },
    
    async updateUser(openid, data) {
        const collection = db.collection('users');
        const updateData = { updated_at: new Date() };
        
        if (data.nickname) updateData.nickname = data.nickname;
        if (data.phone) updateData.phone = data.phone;
        if (data.farm_name) updateData.farm_name = data.farm_name;
        if (data.farm_address) updateData.farm_address = data.farm_address;
        
        await collection.updateOne({ openid }, { $set: updateData });
        return this.getUserByOpenid(openid);
    },
    
    async getUserByOpenid(openid) {
        return db.collection('users').findOne({ openid });
    }
};

/**
 * 黑熊信息操作
 */
const bearOperations = {
    async createBear(data) {
        const collection = db.collection('bears');
        const uuid = generateUUID();
        
        const bearData = {
            uuid,
            user_id: data.user_id ? new ObjectId(data.user_id) : null,
            farm_name: data.farm_name || null,
            capture_time: data.capture_time ? new Date(data.capture_time) : null,
            image_path: data.image_path || null,
            image_filename: data.image_filename || null,
            selection_x: data.selection_x || null,
            selection_y: data.selection_y || null,
            selection_width: data.selection_width || null,
            selection_height: data.selection_height || null,
            gender: data.gender || null,
            age: data.age || null,
            age_unit: data.age_unit || '岁',
            behaviors: data.behaviors || [],
            behavior_desc: data.behavior_desc || null,
            weight: data.weight || null,
            health_status: data.health_status || null,
            notes: data.notes || null,
            location_lat: data.location_lat || null,
            location_lng: data.location_lng || null,
            location_address: data.location_address || null,
            status: data.status || 'uploaded',
            created_at: new Date(),
            updated_at: new Date()
        };
        
        const result = await collection.insertOne(bearData);
        return { lastInsertRowid: result.insertedId.toString(), uuid };
    },
    
    async getBears(userId, page = 1, pageSize = 20) {
        const collection = db.collection('bears');
        const skip = (page - 1) * pageSize;
        
        const query = userId ? { $or: [{ user_id: new ObjectId(userId) }, { user_id: null }] } : {};
        
        const [list, total] = await Promise.all([
            collection.find(query)
                .sort({ created_at: -1 })
                .skip(skip)
                .limit(pageSize)
                .toArray(),
            collection.countDocuments(query)
        ]);
        
        return { list, total };
    },
    
    async getBearByUuid(uuid) {
        return db.collection('bears').findOne({ uuid });
    },
    
    async updateBear(uuid, data) {
        const collection = db.collection('bears');
        const updateData = { updated_at: new Date() };
        
        Object.keys(data).forEach(key => {
            if (key !== 'uuid' && key !== 'id' && key !== '_id') {
                if (key === 'behaviors' && Array.isArray(data[key])) {
                    updateData[key] = data[key];
                } else if (key === 'user_id' && data[key]) {
                    updateData[key] = new ObjectId(data[key]);
                } else {
                    updateData[key] = data[key];
                }
            }
        });
        
        await collection.updateOne({ uuid }, { $set: updateData });
        return this.getBearByUuid(uuid);
    },
    
    async deleteBear(uuid) {
        const result = await db.collection('bears').deleteOne({ uuid });
        return { changes: result.deletedCount };
    },
    
    async getStatistics(userId) {
        const collection = db.collection('bears');
        const query = userId ? { $or: [{ user_id: new ObjectId(userId) }, { user_id: null }] } : {};
        
        const stats = await collection.aggregate([
            { $match: query },
            {
                $group: {
                    _id: null,
                    total_count: { $sum: 1 },
                    male_count: { $sum: { $cond: [{ $eq: ['$gender', 'male'] }, 1, 0] } },
                    female_count: { $sum: { $cond: [{ $eq: ['$gender', 'female'] }, 1, 0] } },
                    healthy_count: { $sum: { $cond: [{ $eq: ['$health_status', 'good'] }, 1, 0] } },
                    sick_count: { $sum: { $cond: [{ $eq: ['$health_status', 'sick'] }, 1, 0] } },
                    avg_age: { $avg: '$age' },
                    avg_weight: { $avg: '$weight' }
                }
            }
        ]).toArray();
        
        if (stats.length === 0) {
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
        
        return stats[0];
    }
};

/**
 * 离线记录操作
 */
const offlineOperations = {
    async saveOfflineRecord(data) {
        const collection = db.collection('offline_records');
        const uuid = generateUUID();
        
        const result = await collection.insertOne({
            uuid,
            data: data.data || data,
            image_base64: data.image_base64 || null,
            status: 'pending',
            created_at: new Date(),
            uploaded_at: null
        });
        
        return { lastInsertRowid: result.insertedId.toString(), uuid };
    },
    
    async getPendingOfflineRecords() {
        return db.collection('offline_records')
            .find({ status: 'pending' })
            .sort({ created_at: 1 })
            .toArray();
    },
    
    async updateOfflineRecordStatus(uuid, status) {
        await db.collection('offline_records').updateOne(
            { uuid },
            { $set: { status, uploaded_at: new Date() } }
        );
    },
    
    async deleteOfflineRecord(uuid) {
        await db.collection('offline_records').deleteOne({ uuid });
    }
};

/**
 * 系统配置操作
 */
const settingsOperations = {
    async get(key) {
        const setting = await db.collection('settings').findOne({ key });
        return setting ? setting.value : null;
    },
    
    async set(key, value) {
        await db.collection('settings').updateOne(
            { key },
            { $set: { value, updated_at: new Date() } },
            { upsert: true }
        );
    }
};

/**
 * 关闭数据库连接
 */
async function closeDatabase() {
    if (client) {
        await client.close();
        console.log('MongoDB连接已关闭');
    }
}

// 导出模块
module.exports = {
    initDatabase,
    closeDatabase,
    users: userOperations,
    bears: bearOperations,
    offline: offlineOperations,
    settings: settingsOperations
};
