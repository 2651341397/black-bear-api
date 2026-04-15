# 部署说明 - Render + MongoDB Atlas + Cloudinary

## 概述

本项目已改造为使用免费的云服务部署，不再需要购买云服务器：

| 服务 | 用途 | 免费额度 |
|------|------|----------|
| **Render** | 后端API托管 | 750小时/月（休眠后不计） |
| **MongoDB Atlas** | 数据库 | 512MB存储 |
| **Cloudinary** | 图片存储 | 25GB带宽/月 |

---

## 第一步：注册账号

### 1. Render（后端托管）
1. 访问 https://render.com
2. 使用 GitHub 账号登录（如果没有先注册GitHub）
3. 免费注册后即可使用

### 2. MongoDB Atlas（数据库）
1. 访问 https://www.mongodb.com/atlas
2. 点击 "Try Free" 注册账号
3. 使用 Google 账号或邮箱注册

### 3. Cloudinary（图片存储）
1. 访问 https://cloudinary.com
2. 点击 "Sign Up Free" 注册账号
3. 选择 "Free" 计划

---

## 第二步：配置MongoDB Atlas

### 创建免费集群

1. 登录 MongoDB Atlas
2. 点击 "Build a Database"
3. 选择 **M0 Sandbox**（免费）
4. 选择区域：推荐 `Singapore`（亚太地区较快）
5. 点击 "Create"

### 创建数据库用户

1. 在 "Security" → "Database Access"
2. 点击 "Add New Database User"
3. 设置用户名和密码（记住这个密码）
4. 权限选择 "Read and write to any database"

### 获取连接字符串

1. 在 "Security" → "Network Access"
2. 点击 "Add IP Address"
3. 选择 "Allow Access from Anywhere"（0.0.0.0/0）

4. 返回 "Deployment" → 点击你的集群
5. 点击 "Connect"
6. 选择 "Connect your application"
7. 复制连接字符串，类似：

```
mongodb+srv://用户名:密码@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
```

---

## 第三步：配置Cloudinary

1. 登录 Cloudinary
2. 进入 Dashboard
3. 找到并复制以下信息：
   - **Cloud Name**: 在页面顶部显示
   - **API Key**: 在 Settings → API Keys 中
   - **API Secret**: 同上（需要点击才能看到）

---

## 第四步：部署到Render

### 方式一：使用GitHub自动部署（推荐）

1. 将你的代码上传到 GitHub
   - 在 https://github.com 新建仓库
   - 把 `black_bear/server` 文件夹的内容上传

2. 连接 Render
   - 登录 https://render.com
   - 点击 "New" → "Blueprint"
   - 连接你的 GitHub 仓库
   - Render 会自动识别 `render.yaml` 配置

3. 设置环境变量
   在 Render 控制台设置以下环境变量：

   | 变量名 | 值 |
   |--------|-----|
   | `MONGODB_URI` | 你的MongoDB连接字符串 |
   | `CLOUDINARY_CLOUD_NAME` | Cloudinary的Cloud Name |
   | `CLOUDINARY_API_KEY` | Cloudinary的API Key |
   | `CLOUDINARY_API_SECRET` | Cloudinary的API Secret |

4. 点击 "Apply"
5. 等待部署完成（约2-3分钟）

### 方式二：手动部署

1. 登录 Render
2. 点击 "New" → "Web Service"
3. 连接 GitHub 仓库
4. 设置：
   - **Root Directory**: `server`（如果server是单独文件夹）
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
5. 设置环境变量（同上）
6. 点击 "Create Web Service"

---

## 第五步：获取API地址

部署成功后，Render会给你一个URL，类似：

```
https://black-bear-api.onrender.com
```

这就是你的API地址。

---

## 第六步：修改小程序配置

修改 `miniprogram/app.js` 中的API地址：

```javascript
// 将这行：
API_BASE_URL: 'http://localhost:3000/api',

// 改为（注意是https）：
API_BASE_URL: 'https://你的render地址.onrender.com/api',
```

---

## 第七步：配置微信小程序域名

1. 登录微信公众平台：https://mp.weixin.qq.com
2. 进入「开发」→「开发管理」→「开发设置」
3. 在「服务器域名」中添加：
   - `request合法域名`：https://你的render地址.onrender.com
   - `uploadFile合法域名`：https://你的render地址.onrender.com
   - `downloadFile合法域名`：https://你的render地址.onrender.com

---

## 常见问题

### Q: Render免费版休眠怎么办？
A: Render免费版如果15分钟没请求会休眠，首次访问会冷启动（约30秒）。这是正常的，不影响使用。

### Q: MongoDB Atlas连接失败？
A: 检查：
1. 网络访问是否设置为 0.0.0.0/0
2. 用户名密码是否正确
3. 连接字符串是否以 `mongodb+srv://` 开头

### Q: 图片上传失败？
A: 检查：
1. Cloudinary的环境变量是否正确设置
2. Cloudinary账户是否还有额度

### Q: 小程序请求不到数据？
A: 检查：
1. 微信公众平台是否已添加合法域名
2. 小程序是否使用https（http不行）
3. 控制台是否有错误信息

---

## 费用总结

| 项目 | 月费用 | 说明 |
|------|--------|------|
| 后端服务 | 0元 | Render免费版 |
| 数据库 | 0元 | MongoDB Atlas M0免费 |
| 图片存储 | 0元 | Cloudinary免费额度25GB |
| 域名 | 0元 | 可用Render提供的免费子域名 |
| **总计** | **0元** | 完全可以免费使用！ |

---

## 重要提醒

1. **Render休眠**：免费版会休眠，但不影响使用，只是首次加载稍慢
2. **MongoDB额度**：512MB足够个人项目使用
3. **Cloudinary额度**：25GB带宽/月，一般够用
4. **数据备份**：Cloudinary和MongoDB Atlas都有自动备份
