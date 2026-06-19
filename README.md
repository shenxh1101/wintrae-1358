# 校园社团活动报名与签到后端服务

基于 Node.js + Express + MongoDB 构建的校园社团活动管理后端服务，提供社团、活动、报名、候补、签到和通知六组完整接口。

## 技术栈

- **运行环境**: Node.js
- **框架**: Express.js
- **数据库**: MongoDB (Mongoose ODM)
- **认证**: JWT (jsonwebtoken)
- **密码加密**: bcryptjs
- **二维码生成**: qrcode
- **安全中间件**: helmet, cors
- **日志**: morgan

## 项目结构

```
├── src/
│   ├── app.js                 # 应用入口
│   ├── config/
│   │   └── db.js              # 数据库连接配置
│   ├── middleware/
│   │   ├── auth.js            # 认证与授权中间件
│   │   └── errorHandler.js    # 全局错误处理
│   ├── models/                # 数据模型
│   │   ├── User.js            # 用户模型
│   │   ├── Club.js            # 社团模型
│   │   ├── Event.js           # 活动模型
│   │   ├── Registration.js    # 报名模型
│   │   ├── Waitlist.js        # 候补模型
│   │   ├── CheckIn.js         # 签到模型
│   │   └── Notification.js    # 通知模型
│   ├── controllers/           # 业务控制器
│   │   ├── authController.js
│   │   ├── clubController.js
│   │   ├── eventController.js
│   │   ├── registrationController.js
│   │   ├── waitlistController.js
│   │   ├── checkInController.js
│   │   └── notificationController.js
│   └── routes/                # 路由定义
│       ├── auth.js
│       ├── clubs.js
│       ├── events.js
│       ├── registrations.js
│       ├── waitlists.js
│       ├── checkins.js
│       └── notifications.js
├── package.json
├── .env.example
└── .env
```

## 快速开始

### 环境要求

- Node.js >= 14
- MongoDB >= 4.0

### 安装依赖

```bash
npm install
```

### 环境配置

复制 `.env.example` 为 `.env` 并修改配置：

```bash
cp .env.example .env
```

配置项说明：

| 变量 | 说明 | 默认值 |
|------|------|--------|
| PORT | 服务端口 | 3000 |
| NODE_ENV | 运行环境 | development |
| MONGODB_URI | MongoDB 连接地址 | mongodb://localhost:27017/campus_club |
| JWT_SECRET | JWT 密钥 | - |
| JWT_EXPIRES_IN | Token 有效期 | 7d |

### 启动服务

开发模式（带热重载）：
```bash
npm run dev
```

生产模式：
```bash
npm start
```

服务启动后访问：`http://localhost:3000/api/health` 检查健康状态。

## API 接口总览

所有接口均以 `/api` 为前缀，需在请求头携带认证 Token：
```
Authorization: Bearer <token>
```

### 一、认证接口 (`/api/auth`)

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | /register | 用户注册 | 公开 |
| POST | /login | 用户登录 | 公开 |
| GET | /me | 获取当前用户信息 | 已登录 |
| PUT | /profile | 更新个人资料 | 已登录 |

### 二、社团接口 (`/api/clubs`)

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | / | 获取社团列表（支持分页、分类、关键词搜索） | 已登录 |
| GET | /:id | 获取社团详情 | 已登录 |
| POST | / | 创建社团 | 社团管理员/系统管理员 |
| PUT | /:id | 更新社团信息 | 社团管理员/系统管理员 |
| DELETE | /:id | 删除社团 | 系统管理员 |
| POST | /:id/members | 添加社团成员 | 社团管理员 |
| DELETE | /:id/members | 移除社团成员 | 社团管理员 |

### 三、活动接口 (`/api/events`)

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | / | 获取活动列表（支持分页、社团筛选、状态、时间范围、关键词） | 已登录 |
| GET | /:id | 获取活动详情 | 已登录 |
| POST | / | 创建活动（设置时间、地点、人数上限、报名问题、取消规则） | 社团管理员 |
| PUT | /:id | 更新活动 | 组织者/社团管理员 |
| DELETE | /:id | 删除活动 | 社团管理员 |
| POST | /:id/checkin-code | 生成签到码 | 组织者/社团管理员 |
| GET | /:id/checkin-code | 导出签到码（含二维码） | 已登录 |
| GET | /:id/stats | 获取活动统计摘要 | 已登录 |

### 四、报名接口 (`/api/registrations`)

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | / | 获取报名列表 | 已登录 |
| GET | /:id | 获取报名详情 | 本人/管理员 |
| POST | / | 活动报名（满员自动加入候补） | 学生 |
| PUT | /:id | 修改报名答案 | 本人 |
| POST | /:id/cancel | 取消报名 | 本人 |
| GET | /event/:eventId/list | 获取活动报名名单（支持院系、年级、关键词筛选） | 社团管理员 |

### 五、候补接口 (`/api/waitlists`)

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | / | 获取候补列表 | 已登录 |
| POST | / | 加入候补队列 | 学生 |
| GET | /event/:eventId | 获取活动候补队列 | 社团管理员 |
| GET | /event/:eventId/position | 查询本人候补位次 | 学生 |
| POST | /event/:eventId/leave | 退出候补队列 | 学生 |
| POST | /promote | 批量将候补人员转为正式报名 | 社团管理员 |

### 六、签到接口 (`/api/checkins`)

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | / | 获取签到记录 | 已登录 |
| POST | /verify | 管理员现场核验签到 | 社团管理员 |
| POST | /self | 学生自助签到 | 学生 |
| POST | /makeup | 补签 | 社团管理员 |
| GET | /event/:eventId | 获取活动签到名单（支持筛选和统计） | 社团管理员 |
| GET | /event/:eventId/status | 查询本人签到状态 | 学生 |
| PUT | /:checkInId/late | 标记迟到 | 社团管理员 |

### 七、通知接口 (`/api/notifications`)

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| GET | / | 获取通知列表 | 已登录 |
| POST | / | 发送通知（可按人员类型筛选） | 社团管理员 |
| GET | /unread-count | 获取未读通知数 | 已登录 |
| GET | /event/:eventId/members | 按条件筛选活动成员（已报名/候补/未签到） | 社团管理员 |
| GET | /event/:eventId/summary | 获取活动统计摘要（院系分布、年级分布、出勤率等） | 社团管理员 |
| GET | /:notificationId | 获取通知详情 | 已登录 |
| POST | /:notificationId/read | 标记通知已读 | 已登录 |

## 核心功能说明

### 活动创建
创建活动时可配置：
- 基本信息：标题、描述、封面图、标签
- 时间地点：开始/结束时间、活动地点
- 人数限制：最大参与人数、是否开启候补、候补人数上限
- 报名配置：报名起止时间、自定义报名问题、取消规则
- 签到配置：签到起止时间、迟到判定阈值（分钟）

### 报名与候补自动流转
- 活动有空余名额时直接报名成功
- 名额已满时自动进入候补队列，返回当前位次
- 有人取消报名时，自动将候补队列首位转为正式报名，并更新后续位次

### 签到功能
- 支持学生自助扫码签到
- 支持管理员现场核验签到
- 自动判定是否迟到（超过设定阈值）
- 支持补签操作并记录补签原因
- 生成签到码和二维码，便于导出打印

### 通知系统
- 支持向已报名人员、候补人员、未签到人员或自定义人员发送通知
- 支持按院系、年级、关键词筛选目标人群
- 支持通知已读/未读状态追踪

### 数据统计
- 活动维度：报名人数、候补人数、签到人数、迟到数、补签数、出勤率
- 人员分布：按院系、按年级的分布统计

## 用户角色说明

| 角色 | 说明 | 权限范围 |
|------|------|----------|
| student | 普通学生 | 报名活动、签到、查看个人记录 |
| club_admin | 社团管理员 | 管理社团、创建活动、审核签到、发送通知 |
| admin | 系统管理员 | 全部权限 |

## 开发说明

### 添加新接口步骤

1. 在 `src/models/` 中定义数据模型（如需要）
2. 在 `src/controllers/` 中实现业务逻辑
3. 在 `src/routes/` 中定义路由并配置权限中间件
4. 在 `src/app.js` 中注册路由

### 数据模型扩展

所有模型使用 Mongoose Schema 定义，支持字段校验、索引和中间件钩子。可根据业务需求添加字段或方法。

## License

MIT
