/**
 * 黑熊信息采集小程序 - Cloudinary图片上传模块
 * 用于Render等云平台的图片存储
 */

const cloudinary = require('cloudinary').v2;
const fs = require('fs');
const path = require('path');

// Cloudinary配置
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

/**
 * 上传图片文件
 * @param {string} filePath - 本地文件路径
 * @param {object} options - 上传选项
 * @returns {Promise<object>} - 上传结果
 */
async function uploadImage(filePath, options = {}) {
    try {
        const result = await cloudinary.uploader.upload(filePath, {
            folder: 'black_bear',
            resource_type: 'auto',
            transformation: [
                { quality: 'auto:good', fetch_format: 'auto' }
            ],
            ...options
        });
        
        return {
            success: true,
            url: result.secure_url,
            public_id: result.public_id,
            format: result.format,
            width: result.width,
            height: result.height,
            bytes: result.bytes
        };
    } catch (error) {
        console.error('Cloudinary上传失败:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * 上传Base64图片
 * @param {string} base64Data - Base64图片数据
 * @param {string} filename - 文件名
 * @param {object} options - 上传选项
 * @returns {Promise<object>} - 上传结果
 */
async function uploadBase64Image(base64Data, filename = 'image.jpg', options = {}) {
    try {
        // 移除data URL前缀
        const base64Str = base64Data.replace(/^data:image\/\w+;base64,/, '');
        const buffer = Buffer.from(base64Str, 'base64');
        
        // 创建临时文件
        const tempPath = path.join(__dirname, 'temp_upload', `${Date.now()}_${filename}`);
        const tempDir = path.dirname(tempPath);
        
        if (!fs.existsSync(tempDir)) {
            fs.mkdirSync(tempDir, { recursive: true });
        }
        
        fs.writeFileSync(tempPath, buffer);
        
        const result = await uploadImage(tempPath, options);
        
        // 删除临时文件
        fs.unlinkSync(tempPath);
        
        return result;
    } catch (error) {
        console.error('Base64图片上传失败:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * 删除图片
 * @param {string} publicId - Cloudinary公共ID
 * @returns {Promise<object>} - 删除结果
 */
async function deleteImage(publicId) {
    try {
        const result = await cloudinary.uploader.destroy(publicId);
        return {
            success: result.result === 'ok',
            result: result.result
        };
    } catch (error) {
        console.error('Cloudinary删除失败:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * 从URL删除图片
 * @param {string} imageUrl - 图片URL
 * @returns {Promise<object>} - 删除结果
 */
async function deleteImageByUrl(imageUrl) {
    try {
        // 从URL提取public_id
        const urlParts = imageUrl.split('/');
        const uploadIndex = urlParts.indexOf('upload');
        if (uploadIndex === -1) {
            return { success: false, error: '无效的Cloudinary URL' };
        }
        
        // 提取public_id（移除版本号和后缀）
        let publicId = urlParts.slice(uploadIndex + 2).join('/');
        // 移除文件扩展名
        publicId = publicId.replace(/\.[^.]+$/, '');
        // URL编码���斜杠需要转换回来
        publicId = publicId.replace(/%2F/g, '/');
        
        return await deleteImage(publicId);
    } catch (error) {
        console.error('从URL删除图片失败:', error);
        return {
            success: false,
            error: error.message
        };
    }
}

/**
 * 生成缩略图URL
 * @param {string} imageUrl - 原图URL
 * @param {number} width - 缩略图宽度
 * @param {number} height - 缩略图高度
 * @returns {string} - 缩略图URL
 */
function getThumbnailUrl(imageUrl, width = 200, height = 200) {
    if (!imageUrl || !imageUrl.includes('cloudinary.com')) {
        return imageUrl;
    }
    
    // 在upload后面插入转换参数
    const parts = imageUrl.split('/upload/');
    return `${parts[0]}/upload/c_thumb,w_${width},h_${height},c_fill/${parts[1]}`;
}

module.exports = {
    cloudinary,
    uploadImage,
    uploadBase64Image,
    deleteImage,
    deleteImageByUrl,
    getThumbnailUrl
};