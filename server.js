/**
 * 黑熊信息采集小程序 - 后端服务
 * 使用Express + MongoDB + Cloudinary实现云端数据存储
 */

const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const bodyParser = require('body-parser');
const database = require('./database-mongo');
const cloudinaryUpload = require('./upload-cloudinary');

const app = express();
const PORT = process.env.PORT || 3000;

// 临时上传目录（用于处理上传文件）
const tempUploadsDir = path.join(__dirname, 'temp_uploads');
if (!fs.existsSync(tempUploadsDir)) {
    fs.mkdirSync(tempUploadsDir, { recursive: true });
}

// 配置multer存储（用于本地临时文件）
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, tempUploadsDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, `bear-${uniqueSuffix}${ext}`);
    }
});

const upload = multer({ 
    storage,
    limits: { fileSize: 10 * 1024 * 1024 }
});

// 中间件
app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));

// 通用响应函数
const sendResponse = (res, success, data = null, message = '') => {
    res.json({ success, data, message });
};

// ==================== 用户相关接口 ====================

// 静默登录
app.post('/api/user/login', async (req, res) => {
    try {
        const { openid, nickname, phone, farm_name, farm_address } = req.body;
        
        if (!openid) {
            return sendResponse(res, false, null, '缺少openid参数');
        }

        let user = await database.users.findOrCreateUser(openid);
        if (nickname || phone || farm_name || farm_address) {
            user = await database.users.updateUser(openid, { nickname, phone, farm_name, farm_address });
        }
        sendResponse(res, true, user, '登录成功');
    } catch (error) {
        console.error('登录错误:', error);
        sendResponse(res, false, null, '服务器错误');
    }
});

// 获取用户信息
app.get('/api/user/info', async (req, res) => {
    try {
        const openid = req.headers['x-openid'];
        if (!openid) return sendResponse(res, false, null, '缺少用户标识');
        const user = await database.users.getUserByOpenid(openid);
        if (!user) return sendResponse(res, false, null, '用户不存在');
        sendResponse(res, true, user, '获取成功');
    } catch (error) {
        sendResponse(res, false, null, '服务器错误');
    }
});

// 更新用户信息
app.post('/api/user/update', async (req, res) => {
    try {
        const openid = req.headers['x-openid'];
        if (!openid) return sendResponse(res, false, null, '缺少用户标识');
        const { nickname, phone, farm_name, farm_address } = req.body;
        await database.users.updateUser(openid, { nickname, phone, farm_name, farm_address });
        const user = await database.users.getUserByOpenid(openid);
        sendResponse(res, true, user, '更新成功');
    } catch (error) {
        sendResponse(res, false, null, '服务器错误');
    }
});

// ==================== 黑熊信息相关接口 ====================

// 上传黑熊信息（支持文件上传和Base64）
app.post('/api/bears/create', async (req, res) => {
    try {
        const openid = req.headers['x-openid'];
        const user = openid ? await database.users.findOrCreateUser(openid) : null;
        const user_id = user ? user._id.toString() : null;

        const {
            capture_time, selection_x, selection_y, selection_width, selection_height,
            gender, age, age_unit, behaviors, behavior_desc, weight,
            health_status, notes, location_lat, location_lng, location_address, farm_name,
            image_base64, image_filename
        } = req.body;

        // 处理图片上传
        let image_path = null;
        
        // 如果有Base64图片，直接上传到Cloudinary
        if (image_base64) {
            const uploadResult = await cloudinaryUpload.uploadBase64Image(
                image_base64,
                image_filename || 'bear.jpg'
            );
            if (uploadResult.success) {
                image_path = uploadResult.url;
            }
        }

        let behaviorsData = [];
        if (behaviors) {
            try {
                behaviorsData = typeof behaviors === 'string' ? JSON.parse(behaviors) : behaviors;
            } catch (e) {
                behaviorsData = [behaviors];
            }
        }

        const result = await database.bears.createBear({
            user_id, farm_name, capture_time, image_path, image_filename,
            selection_x: parseFloat(selection_x) || null,
            selection_y: parseFloat(selection_y) || null,
            selection_width: parseFloat(selection_width) || null,
            selection_height: parseFloat(selection_height) || null,
            gender, age: parseInt(age) || null, age_unit,
            behaviors: behaviorsData, behavior_desc,
            weight: parseFloat(weight) || null, health_status, notes,
            location_lat: parseFloat(location_lat) || null,
            location_lng: parseFloat(location_lng) || null,
            location_address, status: 'uploaded'
        });

        sendResponse(res, true, { id: result.lastInsertRowid, uuid: result.uuid }, '上传成功');
    } catch (error) {
        console.error('上传黑熊信息错误:', error);
        sendResponse(res, false, null, '服务器错误');
    }
});

// 获取黑熊列表
app.get('/api/bears/list', async (req, res) => {
    try {
        const openid = req.headers['x-openid'];
        const user = openid ? await database.users.findOrCreateUser(openid) : null;
        const user_id = user ? user._id.toString() : null;
        const page = parseInt(req.query.page) || 1;
        const pageSize = parseInt(req.query.pageSize) || 20;

        const result = await database.bears.getBears(user_id, page, pageSize);
        
        sendResponse(res, true, result, '获取成功');
    } catch (error) {
        console.error('获取列表错误:', error);
        sendResponse(res, false, null, '服务器错误');
    }
});

// 获取黑熊详情
app.get('/api/bears/detail/:uuid', async (req, res) => {
    try {
        const bear = await database.bears.getBearByUuid(req.params.uuid);
        if (!bear) return sendResponse(res, false, null, '记录不存在');
        sendResponse(res, true, bear, '获取成功');
    } catch (error) {
        sendResponse(res, false, null, '服务器错误');
    }
});

// 更新黑熊记录
app.post('/api/bears/update', async (req, res) => {
    try {
        const { uuid, ...data } = req.body;
        if (!uuid) return sendResponse(res, false, null, '缺少记录ID');
        
        // 如果有新图片，更新图片
        if (data.image_base64) {
            const uploadResult = await cloudinaryUpload.uploadBase64Image(
                data.image_base64,
                data.image_filename || 'bear.jpg'
            );
            if (uploadResult.success) {
                data.image_path = uploadResult.url;
            }
            delete data.image_base64;
        }
        
        const bear = await database.bears.updateBear(uuid, data);
        sendResponse(res, true, bear, '更新成功');
    } catch (error) {
        console.error('更新黑熊记录错误:', error);
        sendResponse(res, false, null, '服务器错误');
    }
});

// 删除黑熊记录
app.delete('/api/bears/delete/:uuid', async (req, res) => {
    try {
        const bear = await database.bears.getBearByUuid(req.params.uuid);
        if (!bear) return sendResponse(res, false, null, '记录不存在');
        
        // 删除云端图片
        if (bear.image_path) {
            await cloudinaryUpload.deleteImageByUrl(bear.image_path);
        }
        
        await database.bears.deleteBear(req.params.uuid);
        sendResponse(res, true, null, '删除成功');
    } catch (error) {
        console.error('删除黑熊记录错误:', error);
        sendResponse(res, false, null, '服务器错误');
    }
});

// 获取统计数据
app.get('/api/bears/statistics', async (req, res) => {
    try {
        const openid = req.headers['x-openid'];
        const user = openid ? await database.users.findOrCreateUser(openid) : null;
        const user_id = user ? user._id.toString() : null;
        const stats = await database.bears.getStatistics(user_id);
        sendResponse(res, true, stats, '获取成功');
    } catch (error) {
        sendResponse(res, false, null, '服务器错误');
    }
});

// ==================== 离线数据相关接口 ====================

// 同步离线数据
app.post('/api/offline/sync', async (req, res) => {
    try {
        const { records } = req.body;
        if (!Array.isArray(records) || records.length === 0) {
            return sendResponse(res, false, null, '没有需要同步的数据');
        }
        
        const results = [];
        for (const record of records) {
            const result = await database.offline.saveOfflineRecord({
                data: record,
                image_base64: record.image_base64 || null
            });
            
            // 如果有Base64图片，上传到Cloudinary并更新记录
            if (record.image_base64) {
                const uploadResult = await cloudinaryUpload.uploadBase64Image(
                    record.image_base64,
                    'bear.jpg'
                );
                if (uploadResult.success) {
                    await database.bears.createBear({
                        ...record,
                        image_path: uploadResult.url,
                        image_base64: undefined
                    });
                }
            } else {
                // 如果是离线保存的记录，需要解析并创建
                const bearData = typeof record.data === 'string' ? JSON.parse(record.data) : record.data;
                await database.bears.createBear(bearData);
            }
            
            results.push({ uuid: result.uuid, status: 'success' });
        }
        
        sendResponse(res, true, results, `成功同步${results.length}条记录`);
    } catch (error) {
        console.error('同步离线数据错误:', error);
        sendResponse(res, false, null, '服务器错误');
    }
});

// 获取离线状态
app.get('/api/offline/status', async (req, res) => {
    try {
        const pending = await database.offline.getPendingOfflineRecords();
        sendResponse(res, true, { pending_count: pending.length }, '获取成功');
    } catch (error) {
        sendResponse(res, false, null, '服务器错误');
    }
});

// ==================== 系统接口 ====================

// 健康检查
app.get('/api/health', (req, res) => {
    res.json({ success: true, message: '服务运行正常', timestamp: new Date().toISOString() });
});

// 获取服务器信息
app.get('/api/server/info', (req, res) => {
    sendResponse(res, true, { 
        version: '1.0.0', 
        database: 'MongoDB Atlas', 
        storage: 'Cloudinary',
        mode: 'cloud'
    }, '获取成功');
});

// ==================== 启动服务器 ====================

async function startServer() {
    try {
        await database.initDatabase();
        console.log('数据库初始化成功');
        
        app.listen(PORT, () => {
            console.log(`黑熊信息采集服务已启动，端口: ${PORT}`);
            console.log(`数据库: MongoDB Atlas`);
            console.log(`图片存储: Cloudinary`);
        });
    } catch (error) {
        console.error('启动服务器失败:', error);
        process.exit(1);
    }
}

// 错误处理
process.on('uncaughtException', (err) => console.error('未捕获异常:', err));
process.on('unhandledRejection', (reason, promise) => console.error('未处理拒绝:', reason));

startServer();

module.exports = app;
